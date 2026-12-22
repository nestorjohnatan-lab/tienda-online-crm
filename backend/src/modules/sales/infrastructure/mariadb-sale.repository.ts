import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PoolConnection } from 'mariadb';
import { ConflictError, NotFoundError, ValidationError } from '../../../shared/domain/app-error.js';
import { parseAndValidateReceipt } from '../../../shared/domain/receipt-validation.js';
import { generateOrderTrackingToken } from '../../../shared/domain/tracking-token.js';
import { env } from '../../../shared/infrastructure/config/env.js';
import { dispatchStoreNotification } from '../../../shared/infrastructure/notifications/notification.service.js';
import {
  type CreatedOrderSummary,
  type CreateOrderInTxInput,
  type OrderStatus,
  type SaleRepositoryPort,
} from '../domain/sale.repository.js';

interface SvaPedidoRow {
  id: number;
  nro_pedido: string;
  cliente_id: number;
  cliente_nombre: string;
  tipo_entrega: string;
  direccion_delivery: string | null;
  telefono_contacto: string | null;
  forma_pago: string;
  referencia_pago: string | null;
  subtotal_usd: number;
  delivery_usd: number;
  total_usd: number;
  tasa_bcv_dia: number;
  estado: string;
  codigo_entrega: string | null;
  notas: string | null;
  created_at: Date;
}

function mapSvaEstadoToStatus(estado: string): OrderStatus {
  switch (estado) {
    case 'pendiente_verificacion':
      return 'pendiente';
    case 'pago_aprobado':
    case 'listo_para_retirar':
      return 'confirmado';
    case 'en_delivery':
      return 'despachado';
    case 'entregado':
      return 'entregado';
    case 'rechazado':
      return 'cancelado';
    default:
      return 'pendiente';
  }
}

function mapStatusToSvaEstado(status: OrderStatus): string {
  switch (status) {
    case 'pendiente':
      return 'pendiente_verificacion';
    case 'confirmado':
      return 'pago_aprobado';
    case 'pagado':
      return 'pago_aprobado';
    case 'despachado':
      return 'en_delivery';
    case 'entregado':
      return 'entregado';
    case 'cancelado':
      return 'rechazado';
    default:
      return 'pendiente_verificacion';
  }
}

export class MariaDbSaleRepository implements SaleRepositoryPort {
  async createOrderInTx(
    conn: PoolConnection,
    input: CreateOrderInTxInput,
  ): Promise<CreatedOrderSummary> {
    const customerId = await this.resolveCustomerId(conn, input);

    // Consolidar cantidades
    const aggregated = new Map<number, number>();
    for (const item of input.items) {
      aggregated.set(item.product_id, (aggregated.get(item.product_id) ?? 0) + item.quantity);
    }

    const lockedLines: {
      product_id: number;
      sku: string;
      name: string;
      quantity: number;
      unit_price: number;
      unit_cost: number;
      stock_before: number;
      line_total: number;
    }[] = [];

    let subtotal = 0;
    const sortedProductIds = [...aggregated.keys()].sort((a, b) => a - b);

    const depositos = (await conn.query(
      `SELECT id FROM depositos WHERE es_principal = 1 AND estado = 'activo' LIMIT 1`,
    )) as { id: number }[];
    const depositoId = env.DEFAULT_DEPOSITO_ID ?? Number(depositos[0]?.id ?? 1);

    for (const productId of sortedProductIds) {
      const qty = aggregated.get(productId)!;
      const rows = (await conn.query(
        `SELECT id, codigo, nombre, precio_usd, costo_usd, stock_actual, estado
           FROM productos
          WHERE id = ?
          LIMIT 1 FOR UPDATE`,
        [productId],
      )) as {
        id: number;
        codigo: string;
        nombre: string;
        precio_usd: number;
        costo_usd: number;
        stock_actual: number;
        estado: string;
      }[];

      const prod = rows[0];
      if (!prod || prod.estado !== 'activo') {
        throw new NotFoundError(`Producto ${productId} no disponible`);
      }

      await conn.query(
        `SELECT id, stock_actual FROM productos_depositos WHERE producto_id = ? AND deposito_id = ? LIMIT 1 FOR UPDATE`,
        [productId, depositoId],
      );

      const stockBefore = Number(prod.stock_actual);
      if (stockBefore < qty) {
        throw new ConflictError(
          `Stock insuficiente para ${prod.codigo} (${prod.nombre}): disponible ${stockBefore}, solicitado ${qty}`,
          'INSUFFICIENT_STOCK',
        );
      }

      const unitPrice = Number(prod.precio_usd);
      const lineTotal = Number((unitPrice * qty).toFixed(2));
      subtotal = Number((subtotal + lineTotal).toFixed(2));

      lockedLines.push({
        product_id: Number(prod.id),
        sku: prod.codigo,
        name: prod.nombre,
        quantity: qty,
        unit_price: unitPrice,
        unit_cost: Number(prod.costo_usd),
        stock_before: stockBefore,
        line_total: lineTotal,
      });
    }

    const discount = Math.min(Number(input.discount_amount.toFixed(2)), subtotal);
    const taxAmount = 0;

    // Obtener tasa BCV, Binance y reglas de envío desde configuración SVA
    const configRows = (await conn.query(
      `SELECT clave, valor FROM configuracion WHERE clave IN (
        'tasa_bcv', 'tasa_binance',
        'tienda_free_shipping_threshold', 'tienda_free_shipping_enabled', 'tienda_delivery_fee_usd'
      )`,
    )) as { clave: string; valor: string }[];
    let tasaBcv = 88.00;
    let tasaBinance = 95.00;
    let freeShippingThreshold = 150;
    let freeShippingEnabled = true;
    let baseDeliveryFee = 0;
    for (const cr of configRows) {
      if (cr.clave === 'tasa_bcv') tasaBcv = Number(cr.valor) || 88.00;
      if (cr.clave === 'tasa_binance') tasaBinance = Number(cr.valor) || 95.00;
      if (cr.clave === 'tienda_free_shipping_threshold') freeShippingThreshold = Number(cr.valor) || 150;
      if (cr.clave === 'tienda_free_shipping_enabled') freeShippingEnabled = cr.valor !== '0' && cr.valor !== 'false';
      if (cr.clave === 'tienda_delivery_fee_usd') baseDeliveryFee = Math.max(0, Number(cr.valor) || 0);
    }

    const deliveryType = input.delivery_type ?? (input.shipping_address ? 'delivery' : 'retira_tienda');
    const qualifiesFreeShipping =
      deliveryType === 'retira_tienda' ||
      (freeShippingEnabled && subtotal >= freeShippingThreshold);
    const deliveryFee = qualifiesFreeShipping ? 0 : baseDeliveryFee;
    const totalAmount = Number((subtotal - discount + taxAmount + deliveryFee).toFixed(2));

    const orderNumber = this.generateOrderNumber();
    const codigoEntrega = Math.floor(100000 + Math.random() * 900000).toString();
    const customerPhone = input.customer?.phone ?? '';
    const shippingAddress = input.shipping_address ?? input.customer?.shipping_address ?? 'Retiro en mostrador';
    const notesWithAgency = input.shipping_agency
      ? `[Agencia: ${input.shipping_agency}] ${input.notes ?? ''}`.trim()
      : (input.notes ?? null);

    let comprobantePath: string | null = null;
    let referenciaPago: string | null = input.payment_reference?.trim() || null;

    if (input.payment_receipt_data) {
      const parsed = parseAndValidateReceipt(input.payment_receipt_data);
      const uploadsRoot = env.UPLOADS_DIR
        ? path.resolve(env.UPLOADS_DIR)
        : path.resolve(process.cwd(), 'uploads');
      const dir = path.join(uploadsRoot, 'comprobantes');
      fs.mkdirSync(dir, { recursive: true });
      const fileName = `pago_${orderNumber}.${parsed.ext}`;
      fs.writeFileSync(path.join(dir, fileName), parsed.buffer);
      comprobantePath = `/media/uploads/comprobantes/${fileName}`;
      if (!referenciaPago) {
        referenciaPago = `PAGO-WEB-${orderNumber}`;
      }
    }

    const orderRes = (await conn.query(
      `INSERT INTO pedidos
        (nro_pedido, cliente_id, usuario_id, tipo_entrega, direccion_delivery,
         telefono_contacto, forma_pago, referencia_pago, comprobante_pago, subtotal_usd, delivery_usd,
         total_usd, tasa_bcv_dia, tasa_binance_dia, estado, codigo_entrega, notas)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente_verificacion', ?, ?)`,
      [
        orderNumber,
        customerId,
        input.assigned_user_id ?? 1,
        deliveryType,
        shippingAddress,
        customerPhone,
        input.payment_method,
        referenciaPago,
        comprobantePath,
        subtotal,
        deliveryFee,
        totalAmount,
        tasaBcv,
        tasaBinance,
        codigoEntrega,
        notesWithAgency,
      ],
    )) as { insertId: number };

    const orderId = Number(orderRes.insertId);

    for (const line of lockedLines) {
      await conn.query(
        `INSERT INTO pedidos_detalles
          (pedido_id, producto_id, cantidad, precio_unitario_usd, total_linea_usd)
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, line.product_id, line.quantity, line.unit_price, line.line_total],
      );

      const stockAfter = line.stock_before - line.quantity;
      await conn.query(`UPDATE productos SET stock_actual = ? WHERE id = ?`, [
        stockAfter,
        line.product_id,
      ]);

      await conn.query(
        `UPDATE productos_depositos SET stock_actual = ? WHERE producto_id = ? AND deposito_id = ?`,
        [stockAfter, line.product_id, depositoId],
      );

      await conn.query(
        `INSERT INTO inventario_movimientos
          (producto_id, deposito_id, tipo, cantidad, stock_anterior, stock_resultante, stock_global_resultante, motivo, origen_modulo, referencia_tipo, referencia_id, referencia_codigo, usuario_id)
         VALUES (?, ?, 'descargo', ?, ?, ?, ?, ?, 'tienda_online', 'pedido', ?, ?, ?)`,
        [
          line.product_id,
          depositoId,
          line.quantity,
          line.stock_before,
          stockAfter,
          stockAfter,
          `Venta Web Tienda Online ${orderNumber}`,
          orderId,
          orderNumber,
          input.assigned_user_id ?? 1,
        ],
      );
    }

    const trackingToken = generateOrderTrackingToken(orderNumber, customerId, codigoEntrega);
    void dispatchStoreNotification({
      event_type: 'order_created',
      order_id: orderId,
      order_number: orderNumber,
      recipient_email: input.customer?.email ?? null,
      payload: {
        total_amount: totalAmount,
        payment_method: input.payment_method,
        delivery_type: deliveryType,
      },
    });

    return {
      order_id: orderId,
      order_number: orderNumber,
      order_status: 'pendiente',
      subtotal,
      tax_amount: taxAmount,
      delivery_fee: deliveryFee,
      shipping_agency: input.shipping_agency ?? null,
      discount_amount: discount,
      total_amount: totalAmount,
      currency: 'USD',
      tracking_token: trackingToken,
      created_at: new Date().toISOString(),
    };
  }

  private async resolveCustomerId(
    conn: PoolConnection,
    input: CreateOrderInTxInput,
  ): Promise<number> {
    if (input.authenticated_user_id) {
      const userRows = (await conn.query(
        `SELECT cliente_id FROM usuarios WHERE id = ? LIMIT 1`,
        [input.authenticated_user_id],
      )) as { cliente_id: number | null }[];
      if (userRows[0]?.cliente_id) {
        return Number(userRows[0].cliente_id);
      }
    }

    if (input.customer_id) {
      const existing = (await conn.query(
        `SELECT id FROM clientes WHERE id = ? LIMIT 1`,
        [input.customer_id],
      )) as { id: number }[];
      if (existing[0]) return Number(existing[0].id);
    }

    if (!input.customer) {
      throw new ValidationError('Debe indicar customer_id o los datos del cliente');
    }

    const email = input.customer.email ? input.customer.email.toLowerCase() : null;
    if (email) {
      const byEmail = (await conn.query(
        `SELECT id FROM clientes WHERE email = ? LIMIT 1`,
        [email],
      )) as { id: number }[];
      if (byEmail[0]) return Number(byEmail[0].id);
    }

    const docId =
      input.customer.document_id?.trim() ||
      `WEB-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    const inserted = (await conn.query(
      `INSERT INTO clientes
        (cedula_rif, nombre, direccion, telefono, whatsapp, email)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        docId,
        input.customer.full_name,
        input.customer.shipping_address,
        input.customer.phone,
        input.customer.phone,
        email,
      ],
    )) as { insertId: number };

    return Number(inserted.insertId);
  }

  private generateOrderNumber(): string {
    const year = new Date().getUTCFullYear();
    const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `PED-${year}-${randomPart}`;
  }
}
