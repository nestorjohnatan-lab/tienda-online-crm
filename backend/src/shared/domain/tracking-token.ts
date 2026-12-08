import crypto from 'node:crypto';
import { env } from '../infrastructure/config/env.js';

export function generateOrderTrackingToken(
  orderNumber: string,
  customerId: number,
  deliveryCode: string | null,
): string {
  return crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(`${orderNumber}:${customerId}:${deliveryCode ?? ''}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyOrderTrackingToken(
  providedToken: string,
  orderNumber: string,
  customerId: number,
  deliveryCode: string | null,
): boolean {
  const clean = providedToken.trim();
  if (clean.length !== 32) return false;
  const expected = generateOrderTrackingToken(orderNumber, customerId, deliveryCode);
  return crypto.timingSafeEqual(Buffer.from(clean), Buffer.from(expected));
}
