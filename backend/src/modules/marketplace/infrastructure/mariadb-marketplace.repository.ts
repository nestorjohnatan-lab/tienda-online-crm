import { ConflictError, ForbiddenError, NotFoundError } from '../../../shared/domain/app-error.js';
import {
  generateOrderTrackingToken,
  verifyOrderTrackingToken,
} from '../../../shared/domain/tracking-token.js';
import { dbPool, withTransaction } from '../../../shared/infrastructure/database/pool.js';
import type {
  MarketplaceRepositoryPort,
  OrderMessageRecord,
  ProductQuestionRecord,
  ProductReviewRecord,
  RegisterStoreTxInput,
  StoreSummary,
} from '../domain/marketplace.repository.js';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export class MariaDbMarketplaceRepository implements MarketplaceRepositoryPort {
  private async getOfficialStore(): Promise<StoreSummary> {
    const cfgRows = (await dbPool.query(
      `SELECT clave, valor FROM configuracion WHERE clave IN (
        'empresa_nombre', 'empresa_slogan', 'empresa_direccion', 'empresa_telefono', 'empresa_email', 'empresa_logo'
      )`,
    )) as { clave: string; valor: string }[];
    const cfg: Record<string, string> = {};
    for (const r of cfgRows) cfg[r.clave] = r.valor;

    const [prodCnt] = (await dbPool.query(
      `SELECT COUNT(*) AS cnt FROM productos WHERE estado = 'activo'`,
    )) as { cnt: number }[];
    const [salesCnt] = (await dbPool.query(
      `SELECT COUNT(*) AS cnt FROM pedidos WHERE estado <> 'rechazado'`,
    )) as { cnt: number }[];

    const name = cfg['empresa_nombre'] || 'NEXORA Oficial';
    return {
      store_id: 1,
      name,
      slug: 'nexora-oficial',
      description: cfg['empresa_slogan'] || 'Tienda principal verificada.',
      logo_url: cfg['empresa_logo'] || null,
      banner_url: null,
      city: cfg['empresa_direccion'] || 'Venezuela',
      phone: cfg['empresa_telefono'] || null,
      email: cfg['empresa_email'] || null,
      status: 'active',
      rating_average: 5.0,
      rating_count: 0,
      sales_count: Number(salesCnt?.cnt ?? 0),
      response_rate_pct: 100,
      is_verified: true,
      products_count: Number(prodCnt?.cnt ?? 0),
      created_at: new Date().toISOString(),
    };
  }

  async listPublicStores(): Promise<StoreSummary[]> {
    return [await this.getOfficialStore()];
  }

  async getPublicStoreBySlug(slug: string): Promise<StoreSummary | null> {
    const store = await this.getOfficialStore();
    if (slug === 'nexora-oficial' || slug === slugify(store.name)) {
      return store;
    }
    return null;
  }

  async getStoreById(storeId: number): Promise<StoreSummary | null> {
    if (storeId !== 1) return null;
    return this.getOfficialStore();
  }

  async findUserEmailExists(email: string): Promise<boolean> {
    const rows = (await dbPool.query(
      `SELECT 1 AS ok FROM usuarios WHERE email = ? LIMIT 1`,
      [email.toLowerCase()],
    )) as { ok: number }[];
    return rows.length > 0;
  }

  async findStoreSlugExists(slug: string): Promise<boolean> {
    const store = await this.getOfficialStore();
    return slug === 'nexora-oficial' || slug === slugify(store.name);
  }

  async registerStoreOwner(input: RegisterStoreTxInput) {
    const userId = await withTransaction(async (conn) => {
      const userRes = (await conn.query(
        `INSERT INTO usuarios (nombre, email, password, rol, estado)
         VALUES (?, ?, ?, 'vendedor', 'inactivo')`,
        [input.owner_name, input.owner_email.toLowerCase(), input.password_hash],
      )) as { insertId: number };
      const createdUserId = Number(userRes.insertId);

      await conn.query(
        `INSERT INTO sistema_registros
          (request_id, usuario_id, usuario_nombre, usuario_email, usuario_rol, canal,
           modulo, accion, severidad, estado_resultado, descripcion, entidad_tipo, entidad_id,
           metodo_http, ruta, codigo_http, duracion_ms, detalles_json)
         VALUES (?, ?, ?, ?, 'vendedor', 'api',
                 'tienda_marketplace', 'solicitud_tienda', 'info', 'exito', ?, 'usuario', ?,
                 'POST', '/api/v1/store/stores/register', 201, 0, ?)`,
        [
          `store-reg-${createdUserId}-${Date.now()}`,
          createdUserId,
          input.owner_name,
          input.owner_email.toLowerCase(),
          `Solicitud de tienda: ${input.store_name}`,
          String(createdUserId),
          JSON.stringify({
            store_name: input.store_name,
            store_slug: input.store_slug,
            city: input.city,
            phone: input.phone,
            description: input.description,
          }),
        ],
      );

      return createdUserId;
    });

    const store: StoreSummary = {
      store_id: 1,
      name: input.store_name,
      slug: input.store_slug,
      description: input.description,
      logo_url: input.logo_url,
      banner_url: null,
      city: input.city,
      phone: input.phone,
      email: input.owner_email.toLowerCase(),
      status: 'pending',
      rating_average: 0,
      rating_count: 0,
      sales_count: 0,
      response_rate_pct: 100,
      is_verified: false,
      products_count: 0,
      created_at: new Date().toISOString(),
    };

    return {
      user: {
        user_id: userId,
        full_name: input.owner_name,
        email: input.owner_email.toLowerCase(),
        role: 'vendedor' as const,
        store_id: 1,
      },
      store,
    };
  }

  async updateStore(
    storeId: number,
    input: {
      name: string;
      description: string | null;
      city: string | null;
      phone: string | null;
      email: string | null;
      logo_url: string | null;
      banner_url: string | null;
    },
  ): Promise<StoreSummary | null> {
    if (storeId !== 1) return null;
    const pairs: [string, string][] = [
      ['empresa_nombre', input.name],
      ['empresa_slogan', input.description ?? ''],
      ['empresa_direccion', input.city ?? ''],
      ['empresa_telefono', input.phone ?? ''],
      ['empresa_email', input.email ?? ''],
      ['empresa_logo', input.logo_url ?? ''],
    ];
    for (const [clave, valor] of pairs) {
      await dbPool.query(
        `INSERT INTO configuracion (clave, valor) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
        [clave, valor.slice(0, 255)],
      );
    }
    return this.getOfficialStore();
  }

  async getProductStoreId(productId: number): Promise<number | null> {
    const rows = (await dbPool.query(
      `SELECT id FROM productos WHERE id = ? AND estado = 'activo' LIMIT 1`,
      [productId],
    )) as { id: number }[];
    return rows[0] ? 1 : null;
  }

  async listProductQuestions(productId: number): Promise<ProductQuestionRecord[]> {
    const rows = (await dbPool.query(
      `SELECT id, producto_id, nombre_contacto, pregunta, respuesta, respondido_at, estado, created_at
         FROM producto_preguntas
        WHERE producto_id = ? AND estado <> 'oculta'
        ORDER BY created_at DESC
        LIMIT 50`,
      [productId],
    )) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapQuestion(r));
  }

  async createProductQuestion(input: {
    product_id: number;
    store_id: number;
    user_id: number | null;
    customer_name: string;
    customer_email: string | null;
    question_text: string;
  }): Promise<ProductQuestionRecord> {
    const res = (await dbPool.query(
      `INSERT INTO producto_preguntas
        (producto_id, usuario_id, nombre_contacto, contacto, pregunta, estado)
       VALUES (?, ?, ?, ?, ?, 'pendiente')`,
      [
        input.product_id,
        input.user_id,
        input.customer_name,
        input.customer_email,
        input.question_text,
      ],
    )) as { insertId: number };

    const rows = (await dbPool.query(
      `SELECT id, producto_id, nombre_contacto, pregunta, respuesta, respondido_at, estado, created_at
         FROM producto_preguntas WHERE id = ? LIMIT 1`,
      [Number(res.insertId)],
    )) as Array<Record<string, unknown>>;

    return this.mapQuestion(rows[0]!);
  }

  async listStoreQuestions(_storeId: number | null): Promise<ProductQuestionRecord[]> {
    const rows = (await dbPool.query(
      `SELECT id, producto_id, nombre_contacto, pregunta, respuesta, respondido_at, estado, created_at
         FROM producto_preguntas
        WHERE estado <> 'oculta'
        ORDER BY FIELD(estado, 'pendiente', 'respondida'), created_at DESC
        LIMIT 100`,
    )) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapQuestion(r));
  }

  async answerQuestion(
    questionId: number,
    storeId: number | null,
    answeredBy: number,
    answerText: string,
  ): Promise<ProductQuestionRecord | null> {
    return this.answerProductQuestion(questionId, storeId, answerText, answeredBy);
  }

  async answerProductQuestion(
    questionId: number,
    _storeId: number | null,
    answerText: string,
    answeredByUserId: number,
  ): Promise<ProductQuestionRecord | null> {
    const res = (await dbPool.query(
      `UPDATE producto_preguntas
          SET respuesta = ?, respondido_por_usuario_id = ?, respondido_at = NOW(3), estado = 'respondida'
        WHERE id = ?`,
      [answerText, answeredByUserId, questionId],
    )) as { affectedRows: number };
    if (res.affectedRows === 0) return null;

    const rows = (await dbPool.query(
      `SELECT id, producto_id, nombre_contacto, pregunta, respuesta, respondido_at, estado, created_at
         FROM producto_preguntas WHERE id = ? LIMIT 1`,
      [questionId],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? this.mapQuestion(rows[0]) : null;
  }

  async listProductReviews(productId: number): Promise<ProductReviewRecord[]> {
    const rows = (await dbPool.query(
      `SELECT id, entidad_id, detalles_json, created_at
         FROM sistema_registros
        WHERE modulo = 'tienda_product_review' AND accion = 'resena' AND entidad_id = ?
        ORDER BY created_at DESC
        LIMIT 50`,
      [String(productId)],
    )) as { id: number; entidad_id: string; detalles_json: string; created_at: Date }[];

    return rows.map((r) => this.mapReviewFromLog(r));
  }

  async createVerifiedReview(input: {
    product_id: number;
    order_number: string;
    contact: string;
    product_rating: number;
    seller_rating: number;
    title: string | null;
    comment: string;
  }): Promise<ProductReviewRecord> {
    const cleanContact = input.contact.trim().toLowerCase();
    const orderRows = (await dbPool.query(
      `SELECT pe.id AS order_id, pe.cliente_id, pe.estado, c.nombre AS customer_name, c.email, c.telefono
         FROM pedidos pe
         INNER JOIN clientes c ON c.id = pe.cliente_id
         INNER JOIN pedidos_detalles pd ON pd.pedido_id = pe.id AND pd.producto_id = ?
        WHERE pe.nro_pedido = ?
        LIMIT 1`,
      [input.product_id, input.order_number.trim()],
    )) as Array<{
      order_id: number;
      cliente_id: number;
      estado: string;
      customer_name: string;
      email: string | null;
      telefono: string | null;
    }>;

    const order = orderRows[0];
    if (!order) {
      throw new NotFoundError('No encontramos ese pedido con el producto seleccionado');
    }

    const emailMatch = order.email && order.email.toLowerCase() === cleanContact;
    const phoneMatch = order.telefono && order.telefono.replace(/\s+/g, '') === cleanContact.replace(/\s+/g, '');
    if (!emailMatch && !phoneMatch) {
      throw new ForbiddenError('El correo o teléfono no coincide con el comprador del pedido');
    }
    if (order.estado === 'rechazado' || order.estado === 'pendiente_verificacion') {
      throw new ForbiddenError('Solo puedes reseñar pedidos confirmados o entregados');
    }

    const dup = (await dbPool.query(
      `SELECT id FROM sistema_registros
        WHERE modulo = 'tienda_product_review' AND accion = 'resena' AND entidad_id = ?
          AND JSON_UNQUOTE(JSON_EXTRACT(detalles_json, '$.order_id')) = ?
        LIMIT 1`,
      [String(input.product_id), String(order.order_id)],
    )) as { id: number }[];
    if (dup.length > 0) {
      throw new ConflictError('Ya publicaste una reseña para este producto en ese pedido', 'REVIEW_EXISTS');
    }

    const payload = {
      order_id: Number(order.order_id),
      order_number: input.order_number.trim(),
      cliente_id: Number(order.cliente_id),
      reviewer_name: order.customer_name,
      product_rating: input.product_rating,
      seller_rating: input.seller_rating,
      title: input.title,
      comment: input.comment,
      seller_reply: null,
      seller_replied_at: null,
    };

    const res = (await dbPool.query(
      `INSERT INTO sistema_registros
        (request_id, usuario_id, usuario_nombre, usuario_email, usuario_rol, canal,
         modulo, accion, severidad, estado_resultado, descripcion, entidad_tipo, entidad_id,
         metodo_http, ruta, codigo_http, duracion_ms, detalles_json)
       VALUES (?, NULL, ?, ?, 'cliente', 'api',
               'tienda_product_review', 'resena', 'info', 'exito', ?, 'producto', ?,
               'POST', '/api/v1/store/products/reviews', 201, 0, ?)`,
      [
        `rev-${order.order_id}-${input.product_id}-${Date.now()}`,
        order.customer_name,
        order.email,
        `Reseña producto ${input.product_id}`,
        String(input.product_id),
        JSON.stringify(payload),
      ],
    )) as { insertId: number };

    const [created] = (await dbPool.query(
      `SELECT id, entidad_id, detalles_json, created_at FROM sistema_registros WHERE id = ? LIMIT 1`,
      [Number(res.insertId)],
    )) as { id: number; entidad_id: string; detalles_json: string; created_at: Date }[];

    return this.mapReviewFromLog(created!);
  }

  async listStoreReviews(_storeId: number | null): Promise<ProductReviewRecord[]> {
    const rows = (await dbPool.query(
      `SELECT id, entidad_id, detalles_json, created_at
         FROM sistema_registros
        WHERE modulo = 'tienda_product_review' AND accion = 'resena'
        ORDER BY created_at DESC
        LIMIT 100`,
    )) as { id: number; entidad_id: string; detalles_json: string; created_at: Date }[];

    return rows.map((r) => this.mapReviewFromLog(r));
  }

  async replyToReview(
    reviewId: number,
    _storeId: number | null,
    sellerReply: string,
  ): Promise<ProductReviewRecord | null> {
    const rows = (await dbPool.query(
      `SELECT id, entidad_id, detalles_json, created_at
         FROM sistema_registros
        WHERE id = ? AND modulo = 'tienda_product_review' AND accion = 'resena'
        LIMIT 1`,
      [reviewId],
    )) as { id: number; entidad_id: string; detalles_json: string; created_at: Date }[];
    const row = rows[0];
    if (!row) return null;

    const details = JSON.parse(row.detalles_json) as Record<string, unknown>;
    details['seller_reply'] = sellerReply;
    details['seller_replied_at'] = new Date().toISOString();

    await dbPool.query(`UPDATE sistema_registros SET detalles_json = ? WHERE id = ?`, [
      JSON.stringify(details),
      reviewId,
    ]);

    return this.mapReviewFromLog({ ...row, detalles_json: JSON.stringify(details) });
  }

  async verifyBuyerOrderAccess(
    orderNumber: string,
    contact: string,
    trackingToken?: string,
    authUserId?: number,
  ): Promise<{ order_id: number; store_id: number; customer_name: string } | null> {
    const rows = (await dbPool.query(
      `SELECT pe.id AS order_id, pe.nro_pedido, pe.cliente_id, pe.codigo_entrega,
              pe.telefono_contacto, c.nombre AS customer_name, c.email, c.telefono
         FROM pedidos pe
         INNER JOIN clientes c ON c.id = pe.cliente_id
        WHERE pe.nro_pedido = ?
        LIMIT 1`,
      [orderNumber.trim()],
    )) as Array<{
      order_id: number;
      nro_pedido: string;
      cliente_id: number;
      codigo_entrega: string | null;
      telefono_contacto: string | null;
      customer_name: string;
      email: string | null;
      telefono: string | null;
    }>;

    const row = rows[0];
    if (!row) return null;

    let authorized = false;

    if (trackingToken && verifyOrderTrackingToken(trackingToken, row.nro_pedido, Number(row.cliente_id), row.codigo_entrega)) {
      authorized = true;
    }

    if (!authorized && authUserId) {
      const userRows = (await dbPool.query(
        `SELECT cliente_id, email FROM usuarios WHERE id = ? LIMIT 1`,
        [authUserId],
      )) as { cliente_id: number | null; email: string }[];
      const u = userRows[0];
      if (u && (Number(u.cliente_id) === Number(row.cliente_id) || (row.email && u.email.toLowerCase() === row.email.toLowerCase()))) {
        authorized = true;
      }
    }

    if (!authorized && contact.trim().length >= 4) {
      const clean = contact.trim().toLowerCase();
      const emailOk = Boolean(row.email && row.email.toLowerCase() === clean);
      const phoneClean = clean.replace(/\s+/g, '');
      const phoneOk = Boolean(
        (row.telefono && row.telefono.replace(/\s+/g, '') === phoneClean) ||
          (row.telefono_contacto && row.telefono_contacto.replace(/\s+/g, '') === phoneClean),
      );
      authorized = emailOk || phoneOk;
    }

    if (!authorized) {
      throw new ForbiddenError('No tienes autorización para ver los mensajes de este pedido');
    }

    return {
      order_id: Number(row.order_id),
      store_id: 1,
      customer_name: row.customer_name,
    };
  }

  async verifySellerOrderAccess(
    orderId: number,
    _storeId: number | null,
  ): Promise<{ order_id: number; store_id: number } | null> {
    const rows = (await dbPool.query(
      `SELECT id FROM pedidos WHERE id = ? LIMIT 1`,
      [orderId],
    )) as { id: number }[];
    return rows[0] ? { order_id: Number(rows[0].id), store_id: 1 } : null;
  }

  async listOrderMessages(orderId: number): Promise<OrderMessageRecord[]> {
    const rows = (await dbPool.query(
      `SELECT id, entidad_id, detalles_json, created_at
         FROM sistema_registros
        WHERE modulo = 'tienda_order_chat' AND accion = 'mensaje' AND entidad_id = ?
        ORDER BY created_at ASC`,
      [String(orderId)],
    )) as { id: number; entidad_id: string; detalles_json: string; created_at: Date }[];

    return rows.map((r) => {
      const d = JSON.parse(r.detalles_json) as {
        sender_role: 'buyer' | 'seller';
        sender_name: string;
        message_text: string;
      };
      return {
        message_id: Number(r.id),
        order_id: orderId,
        store_id: 1,
        sender_role: d.sender_role,
        sender_name: d.sender_name,
        message_text: d.message_text,
        is_read: false,
        created_at: new Date(r.created_at).toISOString(),
      };
    });
  }

  async createOrderMessage(input: {
    order_id: number;
    store_id: number;
    sender_role: 'buyer' | 'seller';
    sender_name: string;
    sender_user_id: number | null;
    message_text: string;
  }): Promise<OrderMessageRecord> {
    const payload = {
      sender_role: input.sender_role,
      sender_name: input.sender_name,
      message_text: input.message_text,
    };
    const res = (await dbPool.query(
      `INSERT INTO sistema_registros
        (request_id, usuario_id, usuario_nombre, usuario_rol, canal,
         modulo, accion, severidad, estado_resultado, descripcion, entidad_tipo, entidad_id,
         metodo_http, ruta, codigo_http, duracion_ms, detalles_json)
       VALUES (?, ?, ?, ?, 'api',
               'tienda_order_chat', 'mensaje', 'info', 'exito', ?, 'pedido', ?,
               'POST', '/api/v1/store/orders/messages', 201, 0, ?)`,
      [
        `msg-${input.order_id}-${Date.now()}`,
        input.sender_user_id,
        input.sender_name,
        input.sender_role,
        `Mensaje en pedido ${input.order_id}`,
        String(input.order_id),
        JSON.stringify(payload),
      ],
    )) as { insertId: number };

    return {
      message_id: Number(res.insertId),
      order_id: input.order_id,
      store_id: 1,
      sender_role: input.sender_role,
      sender_name: input.sender_name,
      message_text: input.message_text,
      is_read: false,
      created_at: new Date().toISOString(),
    };
  }

  async listCustomerOrdersByEmail(email: string) {
    const orderRows = (await dbPool.query(
      `SELECT pe.id AS order_id, pe.nro_pedido, pe.cliente_id, pe.codigo_entrega,
              pe.estado, pe.total_usd, pe.created_at
         FROM pedidos pe
         INNER JOIN clientes c ON c.id = pe.cliente_id
        WHERE LOWER(c.email) = ?
        ORDER BY pe.created_at DESC
        LIMIT 30`,
      [email.toLowerCase()],
    )) as Array<{
      order_id: number;
      nro_pedido: string;
      cliente_id: number;
      codigo_entrega: string | null;
      estado: string;
      total_usd: number;
      created_at: Date;
    }>;

    if (orderRows.length === 0) return [];

    const orderIds = orderRows.map((o) => Number(o.order_id));
    const placeholders = orderIds.map(() => '?').join(', ');
    const itemRows = (await dbPool.query(
      `SELECT pd.pedido_id, pd.producto_id, pr.nombre AS product_name, pd.cantidad
         FROM pedidos_detalles pd
         INNER JOIN productos pr ON pr.id = pd.producto_id
        WHERE pd.pedido_id IN (${placeholders})`,
      orderIds,
    )) as Array<{
      pedido_id: number;
      producto_id: number;
      product_name: string;
      cantidad: number;
    }>;

    const itemsByOrder = new Map<number, Array<{ product_id: number; product_name: string; quantity: number }>>();
    for (const item of itemRows) {
      const oid = Number(item.pedido_id);
      const arr = itemsByOrder.get(oid) ?? [];
      arr.push({
        product_id: Number(item.producto_id),
        product_name: item.product_name,
        quantity: Number(item.cantidad),
      });
      itemsByOrder.set(oid, arr);
    }

    return orderRows.map((o) => ({
      order_id: Number(o.order_id),
      order_number: o.nro_pedido,
      order_status: o.estado,
      total_amount: Number(o.total_usd),
      currency: 'USD',
      store_name: 'Tienda Oficial',
      tracking_token: generateOrderTrackingToken(
        o.nro_pedido,
        Number(o.cliente_id),
        o.codigo_entrega,
      ),
      created_at: new Date(o.created_at).toISOString(),
      items: itemsByOrder.get(Number(o.order_id)) ?? [],
    }));
  }

  private mapQuestion(r: Record<string, unknown>): ProductQuestionRecord {
    const rawEstado = String(r['estado'] ?? 'pendiente');
    const status =
      rawEstado === 'respondida'
        ? 'answered'
        : rawEstado === 'oculta'
          ? 'hidden'
          : 'pending';
    return {
      question_id: Number(r['id']),
      product_id: Number(r['producto_id']),
      store_id: 1,
      customer_name: String(r['nombre_contacto'] ?? 'Cliente'),
      question_text: String(r['pregunta'] ?? ''),
      answer_text: r['respuesta'] ? String(r['respuesta']) : null,
      answered_at: r['respondido_at'] ? new Date(String(r['respondido_at'])).toISOString() : null,
      status,
      created_at: new Date(String(r['created_at'])).toISOString(),
    };
  }

  private mapReviewFromLog(r: {
    id: number;
    entidad_id: string;
    detalles_json: string;
    created_at: Date;
  }): ProductReviewRecord {
    const d = JSON.parse(r.detalles_json) as Record<string, unknown>;
    return {
      review_id: Number(r.id),
      product_id: Number(r.entidad_id),
      store_id: 1,
      order_id: Number(d['order_id'] ?? 0),
      reviewer_name: String(d['reviewer_name'] ?? 'Cliente'),
      product_rating: Number(d['product_rating'] ?? 5),
      seller_rating: Number(d['seller_rating'] ?? 5),
      title: d['title'] ? String(d['title']) : null,
      comment: String(d['comment'] ?? ''),
      seller_reply: d['seller_reply'] ? String(d['seller_reply']) : null,
      seller_replied_at: d['seller_replied_at'] ? String(d['seller_replied_at']) : null,
      is_verified_purchase: true,
      created_at: new Date(r.created_at).toISOString(),
    };
  }
}
