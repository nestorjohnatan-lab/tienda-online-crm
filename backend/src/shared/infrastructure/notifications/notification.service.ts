import { env } from '../config/env.js';
import { dbPool } from '../database/pool.js';
import { logger } from '../logging/logger.js';

export interface NotificationEvent {
  readonly event_type: 'order_created' | 'order_status_changed';
  readonly order_id: number;
  readonly order_number: string;
  readonly recipient_email?: string | null;
  readonly payload: Record<string, unknown>;
}

export async function dispatchStoreNotification(event: NotificationEvent): Promise<void> {
  try {
    await dbPool.query(
      `INSERT INTO sistema_registros
        (request_id, usuario_id, usuario_nombre, usuario_email, usuario_rol, canal,
         modulo, accion, severidad, estado_resultado, descripcion, entidad_tipo, entidad_id,
         metodo_http, ruta, codigo_http, duracion_ms, detalles_json)
       VALUES (?, NULL, 'Tienda Online', ?, 'sistema', 'api',
               'tienda_notificacion', ?, 'info', 'exito', ?, 'pedido', ?,
               'POST', '/api/v1/store/orders', 201, 0, ?)`,
      [
        `notif-${event.order_id}-${Date.now()}`,
        event.recipient_email ?? null,
        event.event_type,
        `Notificación ${event.event_type} para ${event.order_number}`,
        String(event.order_id),
        JSON.stringify(event.payload),
      ],
    );
  } catch (err) {
    logger.warn({ err, order_id: event.order_id }, 'No se pudo registrar notificación en sistema_registros');
  }

  if (env.NOTIFICATION_WEBHOOK_URL) {
    try {
      await fetch(env.NOTIFICATION_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(3000),
      });
    } catch (err) {
      logger.warn({ err, order_id: event.order_id }, 'Fallo al enviar webhook de notificación');
    }
  }
}
