import { useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Package,
  ShieldCheck,
  ShoppingCart,
  Snowflake,
  Sparkles,
  Truck,
} from 'lucide-react';
import { resolveMediaUrl, useCategories, useProducts } from '../../shared/api/client';
import type { StoreCategory, StoreProductSummary } from '../../shared/api/contracts';
import { useCustomerAuth } from '../../shared/auth/CustomerAuthContext';
import { useCart } from '../../shared/cart/CartContext';
import { getProductImage, money, ProductCard, ProductSkeleton } from '../../shared/ui/molecules/ProductCard';
import { HeroCarousel } from './HeroCarousel';

const TRUST_BENEFITS = [
  { Icon: Truck, title: 'Envíos nacionales', sub: 'Seguimiento por orden' },
  { Icon: ShieldCheck, title: 'Pagos seguros', sub: 'Idempotencia y respaldo' },
  { Icon: Snowflake, title: 'Stock en tiempo real', sub: 'Conectado a SVA Online' },
  { Icon: Award, title: 'Tiendas verificadas', sub: 'Garantía directa' },
] as const;

function BentoProductCard({
  title,
  products,
  loading,
  footerLabel,
  footerTo,
}: {
  title: string;
  products: readonly StoreProductSummary[];
  loading: boolean;
  footerLabel: string;
  footerTo: string;
}) {
  return (
    <article className="amz-bento-card">
      <h2>{title}</h2>
      <div className="amz-quad">
        {loading
          ? Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="amz-quad__item">
                <div className="amz-quad__img skeleton skeleton--light" />
                <span className="amz-quad__caption">Cargando…</span>
              </div>
            ))
          : products.slice(0, 4).map((p) => (
              <Link key={p.product_id} to={`/producto/${p.slug}`} className="amz-quad__item">
                <div className="amz-quad__img">
                  <img src={getProductImage(p)} alt={p.name} loading="lazy" decoding="async" />
                </div>
                <span className="amz-quad__caption">{p.name}</span>
                <strong className="amz-quad__price tabular-nums">{money(p.price, p.currency)}</strong>
              </Link>
            ))}
      </div>
      <Link to={footerTo} className="amz-bento-card__foot">
        {footerLabel}
      </Link>
    </article>
  );
}

function ProductShelf({
  title,
  linkLabel,
  linkTo,
  products,
  loading,
}: {
  title: string;
  linkLabel: string;
  linkTo: string;
  products: readonly StoreProductSummary[];
  loading: boolean;
}) {
  const railRef = useRef<HTMLDivElement>(null);

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(280, el.clientWidth * 0.78), behavior: 'smooth' });
  };

  return (
    <section className="container">
      <div className="amz-shelf">
        <header className="amz-shelf__head">
          <h2>{title}</h2>
          <Link to={linkTo}>{linkLabel}</Link>
        </header>

        <div className="amz-shelf__wrap">
          <button
            type="button"
            className="amz-shelf__btn amz-shelf__btn--prev"
            onClick={() => scrollRail(-1)}
            aria-label={`Desplazar ${title} a la izquierda`}
          >
            <ChevronLeft size={22} />
          </button>

          <div ref={railRef} className="amz-shelf__rail">
            {loading
              ? Array.from({ length: 5 }, (_, i) => (
                  <div key={i} className="amz-shelf__item">
                    <ProductSkeleton />
                  </div>
                ))
              : products.slice(0, 10).map((p) => (
                  <div key={p.product_id} className="amz-shelf__item">
                    <ProductCard product={p} compact />
                  </div>
                ))}
          </div>

          <button
            type="button"
            className="amz-shelf__btn amz-shelf__btn--next"
            onClick={() => scrollRail(1)}
            aria-label={`Desplazar ${title} a la derecha`}
          >
            <ChevronRight size={22} />
          </button>
        </div>
      </div>
    </section>
  );
}

export function HomePage() {
  const { user } = useCustomerAuth();
  const { count, setOpen } = useCart();

  const categories = useCategories();
  const bestSellers = useProducts('?sort=bestsellers&page_size=10');
  const mostSearched = useProducts('?sort=most_searched&page_size=10');
  const newest = useProducts('?sort=newest&page_size=4');
  const topRated = useProducts('?sort=rating_desc&page_size=4');
  const bestDeals = useProducts('?sort=price_asc&page_size=4');

  const firstName = (user?.full_name ?? '').trim().split(/\s+/)[0] || '';

  const categoryPhotoById = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of [...bestSellers.data, ...mostSearched.data]) {
      if (!map.has(p.category_id) && p.thumbnail_url) {
        map.set(p.category_id, getProductImage(p));
      }
    }
    return map;
  }, [bestSellers.data, mostSearched.data]);

  const sortedCategories = useMemo(() => {
    return [...categories.data].sort((a, b) => {
      const aHas = a.active_products_count > 0 ? 1 : 0;
      const bHas = b.active_products_count > 0 ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      return a.display_order - b.display_order;
    });
  }, [categories.data]);

  const resolveCategoryPhoto = (c: StoreCategory): string | null => {
    if (c.image_url) return resolveMediaUrl(c.image_url);
    return categoryPhotoById.get(c.category_id) ?? null;
  };

  const bestSellersTop4 = useMemo(() => bestSellers.data.slice(0, 4), [bestSellers.data]);

  const trendingDistinct4 = useMemo(() => {
    const usedIds = new Set(bestSellersTop4.map((p) => p.product_id));
    const freshFromSearched = mostSearched.data.filter((p) => !usedIds.has(p.product_id));
    const picked = [...freshFromSearched];
    for (const p of bestSellers.data) {
      if (picked.length >= 4) break;
      if (!usedIds.has(p.product_id) && !picked.some((x) => x.product_id === p.product_id)) {
        picked.push(p);
      }
    }
    if (picked.length < 4) {
      for (const p of mostSearched.data) {
        if (picked.length >= 4) break;
        if (!picked.some((x) => x.product_id === p.product_id)) {
          picked.push(p);
        }
      }
    }
    return picked.slice(0, 4);
  }, [bestSellers.data, bestSellersTop4, mostSearched.data]);

  return (
    <div className="amz-canvas amz-canvas--video">
      <div className="amz-home-bg" aria-hidden="true">
        <video
          className="amz-home-bg__video"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          poster="/media/home-bg-poster.jpg?v=2"
        >
          <source src="/media/home-bg.mp4?v=2" type="video/mp4" />
        </video>
        <div className="amz-home-bg__veil" />
      </div>
      <HeroCarousel />

      {/* Fila Bento 1 superpuesta al borde inferior del Hero */}
      <section className="container amz-bento-wrap">
        <div className="amz-bento-grid amz-bento-grid--overlap">
          <article className="amz-bento-card">
            <h2>Compra por categoría</h2>
            <div className="amz-quad">
              {categories.loading
                ? Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="amz-quad__item">
                      <div className="amz-quad__img skeleton skeleton--light" />
                      <span className="amz-quad__caption">Cargando…</span>
                    </div>
                  ))
                : sortedCategories.slice(0, 4).map((c) => {
                    const photo = resolveCategoryPhoto(c);
                    return (
                      <Link key={c.category_id} to={`/catalogo?categoria=${c.slug}`} className="amz-quad__item">
                        <div className="amz-quad__img">
                          {photo ? (
                            <img src={photo} alt={c.name} loading="lazy" decoding="async" />
                          ) : (
                            <span className="amz-quad__fallback" aria-hidden="true">
                              <Package size={24} strokeWidth={1.6} />
                            </span>
                          )}
                        </div>
                        <span className="amz-quad__caption">{c.name}</span>
                      </Link>
                    );
                  })}
            </div>
            <Link to="/categorias" className="amz-bento-card__foot">
              Ver todas las categorías
            </Link>
          </article>

          <BentoProductCard
            title="Los más vendidos"
            products={bestSellersTop4}
            loading={bestSellers.loading}
            footerLabel="Ver más vendidos"
            footerTo="/catalogo?sort=bestsellers"
          />

          <BentoProductCard
            title="Tendencias y destacados"
            products={trendingDistinct4}
            loading={mostSearched.loading}
            footerLabel="Explorar tendencias"
            footerTo="/catalogo?sort=most_searched"
          />

          <div className="amz-bento-stack">
            <article className="amz-bento-card amz-bento-card--auth">
              {user ? (
                <>
                  <h2>Hola, {firstName}</h2>
                  <p className="amz-bento-note">
                    Accede rápido a tus compras recientes y a tu carrito guardado.
                  </p>
                  <div className="amz-bento-actions">
                    <Link to="/mis-compras" className="btn btn--amz-gold btn--block">
                      <Package size={15} /> Mis pedidos
                    </Link>
                    <button
                      type="button"
                      className="btn amz-btn-ghost btn--block"
                      onClick={() => setOpen(true)}
                    >
                      <ShoppingCart size={15} /> Carrito ({count})
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2>Inicia sesión para vivir la mejor experiencia</h2>
                  <Link to="/mi-cuenta" className="btn btn--amz-gold btn--block">
                    Iniciar sesión de forma segura
                  </Link>
                  <Link to="/mi-cuenta" className="amz-bento-card__foot">
                    ¿Eres cliente nuevo? Crea tu cuenta
                  </Link>
                </>
              )}
            </article>

            <article className="amz-bento-promo">
              <span className="amz-bento-promo__badge">
                <Sparkles size={12} /> Especial Navidad
              </span>
              <h3>Vende tus productos en NEXORA</h3>
              <p>Publica tu catálogo con stock en tiempo real y recibe pedidos hoy.</p>
              <Link to="/vender" className="amz-bento-promo__cta">
                Abrir mi tienda →
              </Link>
            </article>
          </div>
        </div>
      </section>

      {/* Estantería horizontal 1: Más vendidos */}
      <ProductShelf
        title="Más vendidos en NEXORA"
        linkLabel="Ver todos"
        linkTo="/catalogo?sort=bestsellers"
        products={bestSellers.data}
        loading={bestSellers.loading}
      />

      {/* Estantería horizontal de categorías */}
      <section className="container">
        <div className="amz-shelf">
          <header className="amz-shelf__head">
            <h2>Explora departamentos y categorías</h2>
            <Link to="/categorias">Ver todas</Link>
          </header>
          <div className="amz-cat-rail">
            {categories.loading
              ? Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="amz-cat-pill skeleton skeleton--light" />
                ))
              : sortedCategories.map((c) => {
                  const photo = resolveCategoryPhoto(c);
                  return (
                    <Link key={c.category_id} to={`/catalogo?categoria=${c.slug}`} className="amz-cat-pill">
                      <div className="amz-cat-pill__img">
                        {photo ? (
                          <img src={photo} alt={c.name} loading="lazy" decoding="async" />
                        ) : (
                          <span className="amz-quad__fallback" aria-hidden="true">
                            <Package size={24} strokeWidth={1.6} />
                          </span>
                        )}
                      </div>
                      <strong>{c.name}</strong>
                      <small>{c.subtitle ?? 'Ver productos'}</small>
                    </Link>
                  );
                })}
          </div>
        </div>
      </section>

      {/* Fila Bento 2 */}
      <section className="container amz-bento-wrap">
        <div className="amz-bento-grid">
          <BentoProductCard
            title="Recién llegados"
            products={newest.data}
            loading={newest.loading}
            footerLabel="Ver novedades"
            footerTo="/catalogo?sort=newest"
          />

          <BentoProductCard
            title="Mejor valorados"
            products={topRated.data}
            loading={topRated.loading}
            footerLabel="Ver mejor valorados"
            footerTo="/catalogo?sort=rating_desc"
          />

          <BentoProductCard
            title="Precios destacados"
            products={bestDeals.data}
            loading={bestDeals.loading}
            footerLabel="Ver ofertas de Navidad"
            footerTo="/catalogo?sort=price_asc"
          />

          <article className="amz-bento-card">
            <h2>Compra con confianza en NEXORA</h2>
            <div className="amz-trust-grid">
              {TRUST_BENEFITS.map(({ Icon, title, sub }) => (
                <div key={title} className="amz-trust-item">
                  <span className="amz-trust-item__icon" aria-hidden="true">
                    <Icon size={18} strokeWidth={2} />
                  </span>
                  <strong>{title}</strong>
                  <small>{sub}</small>
                </div>
              ))}
            </div>
            <Link to="/catalogo" className="amz-bento-card__foot">
              Explorar todo el marketplace
            </Link>
          </article>
        </div>
      </section>

      {/* Estantería horizontal 2: Lo más buscado */}
      <ProductShelf
        title="Lo más buscado hoy"
        linkLabel="Ver catálogo"
        linkTo="/catalogo?sort=most_searched"
        products={mostSearched.data}
        loading={mostSearched.loading}
      />

      {/* Franja pre-footer */}
      <section className="amz-signin-band">
        <div className="container amz-signin-band__inner">
          {user ? (
            <>
              <p>Descubre más ofertas navideñas y productos recién ingresados</p>
              <Link to="/catalogo" className="btn btn--amz-gold amz-signin-band__btn">
                Explorar todo el catálogo
              </Link>
            </>
          ) : (
            <>
              <p>Ver recomendaciones personalizadas</p>
              <Link to="/mi-cuenta" className="btn btn--amz-gold amz-signin-band__btn">
                Identifícate
              </Link>
              <small>
                ¿Eres cliente nuevo? <Link to="/mi-cuenta">Empieza aquí.</Link>
              </small>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
