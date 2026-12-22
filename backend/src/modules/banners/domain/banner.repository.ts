export interface BannerEntity {
  readonly banner_id: number;
  readonly badge_text: string | null;
  readonly title: string;
  readonly highlight_text: string | null;
  readonly subtitle: string | null;
  readonly image_url: string;
  readonly image_alt: string;
  readonly cta_label: string;
  readonly cta_url: string;
  readonly display_order: number;
  readonly is_active: boolean;
  readonly starts_at: string | null;
  readonly ends_at: string | null;
}

export interface BannerRepositoryPort {
  listActiveForStore(): Promise<readonly BannerEntity[]>;
}
