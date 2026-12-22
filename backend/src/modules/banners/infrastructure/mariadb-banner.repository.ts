import { dbPool } from '../../../shared/infrastructure/database/pool.js';
import type { BannerEntity, BannerRepositoryPort } from '../domain/banner.repository.js';

interface BannerRow {
  banner_id: number;
  badge_text: string | null;
  title: string;
  highlight_text: string | null;
  subtitle: string | null;
  image_url: string;
  image_alt: string;
  cta_label: string;
  cta_url: string;
  display_order: number;
  is_active: number;
  starts_at: Date | null;
  ends_at: Date | null;
}

export class MariaDbBannerRepository implements BannerRepositoryPort {
  async listActiveForStore(): Promise<readonly BannerEntity[]> {
    const rows = (await dbPool.query(
      `SELECT id AS banner_id,
              tag AS badge_text,
              titulo AS title,
              texto_destacado AS highlight_text,
              subtitulo AS subtitle,
              COALESCE(imagen_url, '') AS image_url,
              titulo AS image_alt,
              COALESCE(texto_boton, 'Explorar Catálogo') AS cta_label,
              COALESCE(enlace_url, '/catalogo') AS cta_url,
              orden AS display_order,
              activo AS is_active,
              NULL AS starts_at,
              NULL AS ends_at
         FROM banners_carrusel
        WHERE activo = 1
        ORDER BY orden ASC, id ASC`,
    )) as BannerRow[];

    return rows.map((r) => this.mapRow(r));
  }

  private mapRow(row: BannerRow): BannerEntity {
    return {
      banner_id: Number(row.banner_id),
      badge_text: row.badge_text,
      title: row.title,
      highlight_text: row.highlight_text,
      subtitle: row.subtitle,
      image_url: row.image_url,
      image_alt: row.image_alt,
      cta_label: row.cta_label,
      cta_url: row.cta_url,
      display_order: Number(row.display_order),
      is_active: Boolean(row.is_active),
      starts_at: null,
      ends_at: null,
    };
  }
}
