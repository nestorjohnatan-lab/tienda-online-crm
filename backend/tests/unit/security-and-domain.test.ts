import { describe, expect, it } from 'vitest';
import { hashRequestPayload } from '../../src/shared/domain/idempotency-hash.js';
import { parseAndValidateReceipt } from '../../src/shared/domain/receipt-validation.js';
import {
  generateOrderTrackingToken,
  verifyOrderTrackingToken,
} from '../../src/shared/domain/tracking-token.js';
import { safeUrlSchema } from '../../src/shared/infrastructure/http/middlewares.js';

describe('Seguridad y dominio de tienda', () => {
  it('hashRequestPayload es canónico independiente del orden de claves', () => {
    const h1 = hashRequestPayload({ b: 2, a: { y: 1, x: 0 } });
    const h2 = hashRequestPayload({ a: { x: 0, y: 1 }, b: 2 });
    expect(h1).toBe(h2);
  });

  it('parseAndValidateReceipt acepta PNG válido y rechaza SVG', () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const valid = parseAndValidateReceipt(`data:image/png;base64,${pngBytes.toString('base64')}`);
    expect(valid.ext).toBe('png');
    expect(valid.buffer.length).toBe(pngBytes.length);

    const svgPayload = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
    expect(() => parseAndValidateReceipt(`data:image/svg+xml;base64,${svgPayload}`)).toThrow();
    expect(() =>
      parseAndValidateReceipt(`data:image/png;base64,${Buffer.from('not-a-png').toString('base64')}`),
    ).toThrow();
  });

  it('safeUrlSchema acepta rutas relativas y https, rechaza javascript:', () => {
    expect(safeUrlSchema.safeParse('/media/banners/hero.jpg').success).toBe(true);
    expect(safeUrlSchema.safeParse('https://cdn.example.com/img.png').success).toBe(true);
    expect(safeUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(safeUrlSchema.safeParse('data:text/html,<script>').success).toBe(false);
  });

  it('generateOrderTrackingToken y verifyOrderTrackingToken funcionan de forma determinística', () => {
    const token = generateOrderTrackingToken('PED-2026-ABCDEF', 42, '123456');
    expect(token).toHaveLength(32);
    expect(verifyOrderTrackingToken(token, 'PED-2026-ABCDEF', 42, '123456')).toBe(true);
    expect(verifyOrderTrackingToken(token, 'PED-2026-ABCDEF', 43, '123456')).toBe(false);
    expect(verifyOrderTrackingToken('short', 'PED-2026-ABCDEF', 42, '123456')).toBe(false);
  });
});
