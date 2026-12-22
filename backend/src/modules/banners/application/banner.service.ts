import type { BannerRepositoryPort } from '../domain/banner.repository.js';

export class BannerService {
  constructor(private readonly bannerRepo: BannerRepositoryPort) {}

  async listForStore() {
    const banners = await this.bannerRepo.listActiveForStore();
    return banners.map((b) => ({
      banner_id: b.banner_id,
      badge_text: b.badge_text,
      title: b.title,
      highlight_text: b.highlight_text,
      subtitle: b.subtitle,
      image_url: b.image_url,
      image_alt: b.image_alt,
      cta_label: b.cta_label,
      cta_url: b.cta_url,
      display_order: b.display_order,
    }));
  }
}
