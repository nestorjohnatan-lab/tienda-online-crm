import { ValidationError } from '../domain/app-error.js';

const MAX_RECEIPT_BYTES = 2_500_000;

export interface ParsedReceipt {
  readonly ext: 'jpg' | 'png' | 'webp';
  readonly buffer: Buffer;
}

export function parseAndValidateReceipt(dataUrl: string): ParsedReceipt {
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match || !match[1] || !match[2]) {
    throw new ValidationError('Formato de comprobante inválido. Solo se permite JPEG, PNG o WebP', [
      { field: 'payment_receipt_data', issue: 'Tipo MIME o base64 no permitido' },
    ]);
  }

  const declaredExt = match[1].toLowerCase() === 'jpeg' ? 'jpg' : (match[1].toLowerCase() as 'jpg' | 'png' | 'webp');
  const buffer = Buffer.from(match[2], 'base64');

  if (buffer.length === 0 || buffer.length > MAX_RECEIPT_BYTES) {
    throw new ValidationError('El comprobante excede el tamaño máximo permitido (2.5 MB)', [
      { field: 'payment_receipt_data', issue: 'Tamaño inválido' },
    ]);
  }

  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (declaredExt === 'jpg' && !isJpeg) ||
    (declaredExt === 'png' && !isPng) ||
    (declaredExt === 'webp' && !isWebp)
  ) {
    throw new ValidationError('El contenido del comprobante no coincide con una imagen válida', [
      { field: 'payment_receipt_data', issue: 'Magic bytes inválidos' },
    ]);
  }

  return { ext: declaredExt, buffer };
}
