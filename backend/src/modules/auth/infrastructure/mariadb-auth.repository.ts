import crypto from 'node:crypto';
import { dbPool, withTransaction } from '../../../shared/infrastructure/database/pool.js';
import type { UserRole } from '../../../shared/infrastructure/http/middlewares.js';
import type {
  AuthRepositoryPort,
  RefreshTokenRecord,
  RegisterCustomerInput,
  UpdateCustomerProfileInput,
  UserEntity,
} from '../domain/auth.repository.js';

interface UserRow {
  user_id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  store_id: number | null;
  phone: string | null;
  shipping_address: string | null;
  city: string | null;
  document_id: string | null;
  is_active: number;
}

interface RefreshTokenRow {
  refresh_token_id: number;
  user_id: number;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

function mapSvaRole(svaRol: string): UserRole {
  switch (svaRol) {
    case 'admin':
    case 'gerente':
      return 'admin';
    case 'vendedor':
    case 'asesor':
      return 'vendedor';
    case 'almacen':
      return 'almacen';
    case 'cliente':
    default:
      return 'cliente';
  }
}

export class MariaDbAuthRepository implements AuthRepositoryPort {
  async findUserByEmail(email: string): Promise<UserEntity | null> {
    const rows = (await dbPool.query(
      `SELECT u.id AS user_id, u.nombre AS full_name, u.email, u.password AS password_hash,
              u.rol AS role, NULL AS store_id, IF(u.estado = 'activo', 1, 0) AS is_active,
              c.telefono AS phone, c.direccion AS shipping_address, NULL AS city, c.cedula_rif AS document_id
         FROM usuarios u
         LEFT JOIN clientes c ON c.id = u.cliente_id
        WHERE u.email = ?
        LIMIT 1`,
      [email.toLowerCase()],
    )) as UserRow[];

    const row = rows[0];
    return row ? this.mapUser(row) : null;
  }

  async findUserById(userId: number): Promise<UserEntity | null> {
    const rows = (await dbPool.query(
      `SELECT u.id AS user_id, u.nombre AS full_name, u.email, u.password AS password_hash,
              u.rol AS role, NULL AS store_id, IF(u.estado = 'activo', 1, 0) AS is_active,
              c.telefono AS phone, c.direccion AS shipping_address, NULL AS city, c.cedula_rif AS document_id
         FROM usuarios u
         LEFT JOIN clientes c ON c.id = u.cliente_id
        WHERE u.id = ?
        LIMIT 1`,
      [userId],
    )) as UserRow[];

    const row = rows[0];
    return row ? this.mapUser(row) : null;
  }

  async registerCustomer(input: RegisterCustomerInput): Promise<UserEntity> {
    const emailLower = input.email.toLowerCase();
    const docId =
      input.document_id?.trim() ||
      `WEB-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    const userId = await withTransaction(async (conn) => {
      let clienteId: number;
      const existingCli = (await conn.query(
        `SELECT id FROM clientes WHERE email = ? LIMIT 1`,
        [emailLower],
      )) as { id: number }[];

      if (existingCli[0]) {
        clienteId = Number(existingCli[0].id);
      } else {
        const cliRes = (await conn.query(
          `INSERT INTO clientes (cedula_rif, nombre, direccion, telefono, whatsapp, email)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            docId,
            input.full_name,
            `${input.shipping_address} (${input.city})`,
            input.phone,
            input.phone,
            emailLower,
          ],
        )) as { insertId: number };
        clienteId = Number(cliRes.insertId);
      }

      const userRes = (await conn.query(
        `INSERT INTO usuarios (nombre, email, password, rol, cedula, cliente_id, estado)
         VALUES (?, ?, ?, 'cliente', ?, ?, 'activo')`,
        [
          input.full_name,
          emailLower,
          input.password_hash,
          docId,
          clienteId,
        ],
      )) as { insertId: number };

      return Number(userRes.insertId);
    });

    const created = await this.findUserById(userId);
    if (!created) throw new Error('Invariant broken: usuario cliente recién creado no encontrado');
    return created;
  }

  async updateCustomerProfile(
    userId: number,
    input: UpdateCustomerProfileInput,
  ): Promise<UserEntity | null> {
    await withTransaction(async (conn) => {
      const rows = (await conn.query(
        `SELECT id, email, cliente_id FROM usuarios WHERE id = ? LIMIT 1 FOR UPDATE`,
        [userId],
      )) as { id: number; email: string; cliente_id: number | null }[];
      const user = rows[0];
      if (!user) return;

      const addressFull = `${input.shipping_address} (${input.city})`;
      const docTrimmed = input.document_id?.trim() || null;

      await conn.query(
        `UPDATE usuarios SET nombre = ?, cedula = COALESCE(?, cedula) WHERE id = ?`,
        [input.full_name, docTrimmed, userId],
      );

      if (user.cliente_id) {
        await conn.query(
          `UPDATE clientes
              SET nombre = ?, telefono = ?, whatsapp = ?, direccion = ?,
                  cedula_rif = COALESCE(?, cedula_rif)
            WHERE id = ?`,
          [input.full_name, input.phone, input.phone, addressFull, docTrimmed, user.cliente_id],
        );
      } else {
        const docForInsert =
          docTrimmed || `WEB-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
        const cliRes = (await conn.query(
          `INSERT INTO clientes (cedula_rif, nombre, direccion, telefono, whatsapp, email)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [docForInsert, input.full_name, addressFull, input.phone, input.phone, user.email],
        )) as { insertId: number };
        await conn.query(`UPDATE usuarios SET cliente_id = ? WHERE id = ?`, [
          Number(cliRes.insertId),
          userId,
        ]);
      }
    });

    return this.findUserById(userId);
  }

  async updateLastLogin(_userId: number): Promise<void> {
    // SVA no tiene columna last_login_at en usuarios, operación no bloqueante
  }

  async saveRefreshToken(params: {
    userId: number;
    tokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
  }): Promise<void> {
    await dbPool.query(
      `INSERT INTO refresh_tokens
        (user_id, token_hash, user_agent, ip_address, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [
        params.userId,
        params.tokenHash,
        params.userAgent,
        params.ipAddress,
        params.expiresAt,
      ],
    );
  }

  async findValidRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const rows = (await dbPool.query(
      `SELECT refresh_token_id, user_id, token_hash, expires_at, revoked_at
         FROM refresh_tokens
        WHERE token_hash = ?
          AND revoked_at IS NULL
          AND expires_at > NOW(3)
        LIMIT 1`,
      [tokenHash],
    )) as RefreshTokenRow[];

    const row = rows[0];
    if (!row) return null;

    return {
      refresh_token_id: Number(row.refresh_token_id),
      user_id: Number(row.user_id),
      token_hash: row.token_hash,
      expires_at: new Date(row.expires_at),
      revoked_at: row.revoked_at ? new Date(row.revoked_at) : null,
    };
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await dbPool.query(
      `UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE token_hash = ?`,
      [tokenHash],
    );
  }

  async revokeAllUserRefreshTokens(userId: number): Promise<void> {
    await dbPool.query(
      `UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE user_id = ? AND revoked_at IS NULL`,
      [userId],
    );
  }

  private mapUser(row: UserRow): UserEntity {
    return {
      user_id: Number(row.user_id),
      full_name: row.full_name,
      email: row.email,
      password_hash: row.password_hash,
      role: mapSvaRole(String(row.role)),
      store_id: row.store_id != null ? Number(row.store_id) : null,
      phone: row.phone ?? null,
      shipping_address: row.shipping_address ?? null,
      city: row.city ?? null,
      document_id: row.document_id ?? null,
      is_active: Boolean(row.is_active),
    };
  }
}
