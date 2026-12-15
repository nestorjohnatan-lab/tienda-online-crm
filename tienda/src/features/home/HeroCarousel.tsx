import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { resolveMediaUrl, useBanners, useProducts } from '../../shared/api/client';
import { getProductImage, money } from '../../shared/ui/molecules/ProductCard';

export function HeroCarousel() {
  const { data: banners, loading } = useBanners();
  const { data: showcasePool } = useProducts('?sort=bestsellers&page_size=8');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || banners.length < 2) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % banners.length), 6000);
    return () => clearInterval(id);
  }, [paused, banners.length]);

  useEffect(() => {
    if (index >= banners.length) setIndex(0);
  }, [banners.length, index]);

  if (loading) return <section className="amz-hero amz-hero--skeleton skeleton" aria-busy="true" />;
  if (banners.length === 0) return null;

  const go = (delta: number) => setIndex((i) => (i + delta + banners.length) % banners.length);

  return (
    <section
      className="amz-hero"
      aria-roledescription="carrusel"
      aria-label="Promociones destacadas"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === 'ArrowRight') go(1);
      }}
    >
      {banners.map((b, i) => {
        const hasCustomImage = Boolean(b.image_url && b.image_url.trim().length > 0);
        const bgUrl = hasCustomImage ? resolveMediaUrl(b.image_url) : '';
        const start = (i * 3) % Math.max(1, showcasePool.length);
        const showcaseItems = Array.from(
          { length: Math.min(3, showcasePool.length) },
          (_, k) => showcasePool[(start + k) % showcasePool.length],
        ).filter((item): item is NonNullable<typeof item> => item !== undefined);

        return (
          <div
            key={b.banner_id}
            className={`amz-hero__slide ${i === index ? 'is-active' : ''}`}
            aria-hidden={i !== index}
            role="group"
            aria-label={`${i + 1} de ${banners.length}`}
          >
            {hasCustomImage ? (
              <img
                src={bgUrl}
                alt={b.image_alt || b.title}
                className="amz-hero__img"
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
              />
            ) : (
              <div className="amz-hero__editorial-bg" aria-hidden="true" />
            )}
            <div className="amz-hero__scrim" aria-hidden="true" />

            <div className="container amz-hero__grid">
              <div className="amz-hero__content">
                {b.badge_text && (
                  <p className="eyebrow eyebrow--hero">
                    <span className="eyebrow__dot" aria-hidden="true" />
                    {b.badge_text}
                  </p>
                )}
                <h1>
                  {b.title}
                  {b.highlight_text && (
                    <>
                      <br />
                      <span className="accent">{b.highlight_text}</span>
                    </>
                  )}
                </h1>
                {b.subtitle && <p className="amz-hero__sub">{b.subtitle}</p>}
                <Link
                  to={b.cta_url}
                  className="btn btn--amz-gold btn--pill"
                  tabIndex={i === index ? 0 : -1}
                >
                  {b.cta_label}
                  <ArrowRight size={16} strokeWidth={2.4} />
                </Link>
              </div>

              {!hasCustomImage && showcaseItems.length > 0 && (
                <div className="amz-hero__showcase" aria-label="Productos destacados del banner">
                  {showcaseItems.map((prod) => (
                    <Link
                      key={prod.product_id}
                      to={`/producto/${prod.slug}`}
                      className="amz-hero__card"
                      tabIndex={i === index ? 0 : -1}
                    >
                      <div className="amz-hero__card-img">
                        <img src={getProductImage(prod)} alt={prod.name} loading="lazy" decoding="async" />
                      </div>
                      <span className="amz-hero__card-name">{prod.name}</span>
                      <strong className="amz-hero__card-price tabular-nums">{money(prod.price, prod.currency)}</strong>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {banners.length > 1 && (
        <>
          <button
            type="button"
            className="amz-hero__arrow amz-hero__arrow--prev"
            onClick={() => go(-1)}
            aria-label="Banner anterior"
          >
            <ChevronLeft size={26} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="amz-hero__arrow amz-hero__arrow--next"
            onClick={() => go(1)}
            aria-label="Banner siguiente"
          >
            <ChevronRight size={26} strokeWidth={1.8} />
          </button>
          <div className="amz-hero__dots">
            {banners.map((b, i) => (
              <button
                key={b.banner_id}
                type="button"
                className={i === index ? 'is-active' : ''}
                aria-label={`Ir al banner ${i + 1}`}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
