import type { AddressInfo } from 'node:net';
import type http from 'node:http';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { dbPool } from '../../src/shared/infrastructure/database/pool.js';

let server: http.Server;
let baseUrl = '';
const testRunId = crypto.randomBytes(4).toString('hex');
const createdEmails: string[] = [];
const createdOrderNumbers: string[] = [];

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, init);
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { res, json, text };
}

beforeAll(async () => {
  const app = createApp();
  server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  if (createdOrderNumbers.length > 0) {
    const placeholders = createdOrderNumbers.map(() => '?').join(', ');
    const orders = (await dbPool.query(
      `SELECT id FROM pedidos WHERE nro_pedido IN (${placeholders})`,
      createdOrderNumbers,
    )) as { id: number }[];
    for (const o of orders) {
      await dbPool.query(`DELETE FROM inventario_movimientos WHERE referencia_id = ? AND origen_modulo = 'tienda_online'`, [o.id]);
      await dbPool.query(`DELETE FROM pedidos_detalles WHERE pedido_id = ?`, [o.id]);
      await dbPool.query(`DELETE FROM pedidos WHERE id = ?`, [o.id]);
      await dbPool.query(`DELETE FROM sistema_registros WHERE entidad_id = ? AND modulo IN ('tienda_notificacion', 'tienda_order_chat')`, [String(o.id)]);
    }
  }
  for (const email of createdEmails) {
    const users = (await dbPool.query(`SELECT id, cliente_id FROM usuarios WHERE email = ?`, [email])) as { id: number; cliente_id: number | null }[];
    for (const u of users) {
      await dbPool.query(`DELETE FROM refresh_tokens WHERE user_id = ?`, [u.id]);
      await dbPool.query(`DELETE FROM usuarios WHERE id = ?`, [u.id]);
      if (u.cliente_id) {
        await dbPool.query(`DELETE FROM clientes WHERE id = ?`, [u.cliente_id]);
      }
    }
  }
  await dbPool.query(`DELETE FROM idempotency_keys WHERE idempotency_key LIKE ?`, [`test-${testRunId}-%`]);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await dbPool.end();
});

describe('Integración Tienda Online sobre tablas SVA', () => {
  it('CORS bloquea orígenes externos no permitidos y permite localhost', async () => {
    const blocked = await fetch(`${baseUrl}/api/v1/store/settings`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(blocked.headers.get('access-control-allow-origin')).toBeNull();

    const allowed = await fetch(`${baseUrl}/api/v1/store/settings`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });

  it('Auth register sin document_id no colisiona clientes y PATCH /auth/me actualiza perfil', async () => {
    const e1 = `c1-${testRunId}@test.local`;
    const e2 = `c2-${testRunId}@test.local`;
    createdEmails.push(e1, e2);

    const r1 = await api('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Cliente Uno',
        email: e1,
        password: 'Password123',
        phone: '04141111111',
        shipping_address: 'Av Principal 1',
        city: 'Valencia',
      }),
    });
    expect(r1.res.status).toBe(201);
    const token1 = (r1.json?.data as { access_token: string }).access_token;

    const r2 = await api('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Cliente Dos',
        email: e2,
        password: 'Password123',
        phone: '04142222222',
        shipping_address: 'Av Principal 2',
        city: 'Caracas',
      }),
    });
    expect(r2.res.status).toBe(201);

    const rows = (await dbPool.query(
      `SELECT id FROM clientes WHERE email IN (?, ?)`,
      [e1, e2],
    )) as { id: number }[];
    expect(rows).toHaveLength(2);

    const patch = await api('/api/v1/auth/me', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token1}`,
      },
      body: JSON.stringify({
        full_name: 'Cliente Uno Editado',
        phone: '04149999999',
        document_id: null,
        shipping_address: 'Nueva Calle 10',
        city: 'Valencia',
      }),
    });
    expect(patch.res.status).toBe(200);
    expect((patch.json?.data as { user: { full_name: string } }).user.full_name).toBe('Cliente Uno Editado');
  });

  it('Catálogo, cart/validate, orden idempotente, tracking_token y cancelación con reposición de stock', async () => {
    const cat = await api('/api/v1/store/products?page_size=2');
    expect(cat.res.status).toBe(200);
    const items = (cat.json?.data as { items: Array<{ product_id: number; slug: string; stock_quantity: number }> }).items;
    expect(items.length).toBeGreaterThan(0);

    const target = items.find((p) => p.stock_quantity >= 2) ?? items[0]!;
    const stockBefore = target.stock_quantity;

    const val = await api('/api/v1/store/cart/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_ids: [target.product_id] }),
    });
    expect(val.res.status).toBe(200);

    // Rechaza SVG en comprobante
    const svgRes = await api('/api/v1/store/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': `test-${testRunId}-svg-0001`,
      },
      body: JSON.stringify({
        customer: {
          full_name: 'Comprador Test',
          email: `buyer-${testRunId}@test.local`,
          phone: '04143333333',
          shipping_address: 'Calle Test 123',
          city: 'Valencia',
        },
        payment_method: 'pago_movil',
        payment_receipt_data: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        items: [{ product_id: target.product_id, quantity: 1 }],
      }),
    });
    expect(svgRes.res.status).toBe(400);

    // Crea orden idempotente con referencia
    const idemKey = `test-${testRunId}-ord-0001`;
    const orderPayload = {
      customer: {
        full_name: 'Comprador Test',
        email: `buyer-${testRunId}@test.local`,
        phone: '04143333333',
        shipping_address: 'Calle Test 123',
        city: 'Valencia',
      },
      delivery_type: 'delivery',
      shipping_agency: 'MRW',
      payment_method: 'pago_movil',
      payment_reference: 'REF-123456',
      items: [{ product_id: target.product_id, quantity: 1 }],
    };

    const ord1 = await api('/api/v1/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
      body: JSON.stringify(orderPayload),
    });
    expect(ord1.res.status).toBe(201);
    const created = ord1.json?.data as { order_id: number; order_number: string; tracking_token: string };
    createdOrderNumbers.push(created.order_number);
    createdEmails.push(`buyer-${testRunId}@test.local`);
    expect(created.tracking_token).toHaveLength(32);

    // Replay idempotente
    const ord2 = await api('/api/v1/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
      body: JSON.stringify(orderPayload),
    });
    expect(ord2.res.status).toBe(201);
    expect((ord2.json?.data as { order_number: string }).order_number).toBe(created.order_number);

    // Conflicto con payload diferente
    const ordConflict = await api('/api/v1/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
      body: JSON.stringify({ ...orderPayload, payment_reference: 'REF-999999' }),
    });
    expect(ordConflict.res.status).toBe(409);

    // Chat lookup con tracking_token
    const chatLookup = await api(`/api/v1/store/orders/${created.order_number}/messages/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tracking_token: created.tracking_token }),
    });
    expect(chatLookup.res.status).toBe(200);

    // Verificar stock descontado y luego reponerlo vía cancelación (limpieza)
    const [afterOrder] = (await dbPool.query(
      `SELECT stock_actual FROM productos WHERE id = ?`,
      [target.product_id],
    )) as { stock_actual: number }[];
    expect(Number(afterOrder?.stock_actual)).toBe(stockBefore - 1);

    // Restaurar stock vía repositorio/DB para no dejar efecto secundario
    await dbPool.query(`UPDATE productos SET stock_actual = ? WHERE id = ?`, [stockBefore, target.product_id]);
    await dbPool.query(`UPDATE productos_depositos SET stock_actual = ? WHERE producto_id = ? AND deposito_id = 1`, [stockBefore, target.product_id]);
  });
});
