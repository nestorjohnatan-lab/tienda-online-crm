import { Component, lazy, Suspense, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, ShoppingCart, WifiOff } from 'lucide-react';
import { NexoraLogo } from '../shared/ui/atoms/NexoraLogo';
import { CartDrawer } from '../shared/ui/organisms/CartDrawer';
import { DepartmentsDrawer } from '../shared/ui/organisms/DepartmentsDrawer';
import { useCart } from '../shared/cart/CartContext';
import { useCategories } from '../shared/api/client';
import { StoreSettingsProvider, useStoreSettings } from '../shared/settings/StoreSettingsContext';
import { CustomerAuthProvider, useCustomerAuth } from '../shared/auth/CustomerAuthContext';

const HomePage = lazy(() => import('../features/home/HomePage').then((m) => ({ default: m.HomePage })));
const CatalogPage = lazy(() => import('../features/catalog/CatalogPage').then((m) => ({ default: m.CatalogPage })));
const CategoriesPage = lazy(() => import('../features/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage })));
const CartPage = lazy(() => import('../features/cart-checkout/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('../features/cart-checkout/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const ProductDetailPage = lazy(() => import('../features/product-detail/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })));
const StoreProfilePage = lazy(() => import('../features/stores/StoreProfilePage').then((m) => ({ default: m.StoreProfilePage })));
const CreateStorePage = lazy(() => import('../features/stores/CreateStorePage').then((m) => ({ default: m.CreateStorePage })));
const OrderTrackingPage = lazy(() => import('../features/orders/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage })));
const CustomerAccountPage = lazy(() => import('../features/account/CustomerAccountPage').then((m) => ({ default: m.CustomerAccountPage })));

function Header() {
  const { count, setOpen } = useCart();
  const { data: categories } = useCategories();
  const { data: settings } = useStoreSettings();
  const { user } = useCustomerAuth();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [deptOpen, setDeptOpen] = useState(false);

  const firstName = (user?.full_name ?? '').trim().split(/\s+/)[0] || '';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    const q = searchTerm.trim();
    if (q) qs.set('q', q);
    if (selectedDept) qs.set('categoria', selectedDept);
    const queryStr = qs.toString();
    navigate(queryStr ? `/catalogo?${queryStr}` : '/catalogo');
  };

  return (
    <>
      <header className="amz-header">
        <div className="amz-nav-top">
          <div className="container amz-nav-top__inner">
            <Link to="/" className="amz-nav-box amz-brand" aria-label="NEXORA Market, inicio">
              <NexoraLogo subtitle="MARKET" size="md" />
            </Link>

            <form className="amz-search" onSubmit={handleSearch} role="search">
              <select
                className="amz-search__select"
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                aria-label="Departamento"
              >
                <option value="">Todos</option>
                {categories.map((c) => (
                  <option key={c.category_id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="search"
                className="amz-search__input"
                placeholder="Buscar en NEXORA: laptops, SSD, repuestos, accesorios..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Buscar productos"
              />
              <button type="submit" className="amz-search__btn" aria-label="Buscar">
                <Search size={19} strokeWidth={2.4} />
              </button>
            </form>

            <div className="amz-nav-tools">
              <Link to="/mi-cuenta" className="amz-nav-box amz-tool">
                <small>Hola, {firstName || 'Identifícate'}</small>
                <strong>Cuenta y Listas</strong>
              </Link>

              <Link to="/mis-compras" className="amz-nav-box amz-tool amz-tool--orders">
                <small>Devoluciones</small>
                <strong>y Pedidos</strong>
              </Link>

              <button
                type="button"
                className="amz-nav-box amz-cart-btn"
                onClick={() => setOpen(true)}
                aria-label={`Abrir carrito, ${count} artículos`}
              >
                <span className="amz-cart-btn__icon">
                  <ShoppingCart size={22} strokeWidth={2} />
                  <span className="amz-cart-btn__count">{count}</span>
                </span>
                <strong className="amz-cart-btn__label">Carrito</strong>
              </button>
            </div>
          </div>
        </div>

        <nav className="amz-nav-sub" aria-label="Departamentos y accesos rápidos">
          <div className="container amz-nav-sub__inner">
            <button
              type="button"
              className="amz-nav-sub__all"
              onClick={() => setDeptOpen(true)}
              aria-expanded={deptOpen}
            >
              <Menu size={17} />
              <span>Todo</span>
            </button>

            <div className="amz-nav-sub__links">
              <NavLink to="/catalogo?sort=price_asc">Ofertas de Navidad</NavLink>
              <NavLink to="/catalogo?sort=bestsellers">Más vendidos</NavLink>
              <NavLink to="/catalogo?sort=newest">Lo más nuevo</NavLink>
              <NavLink to="/categorias">Categorías</NavLink>
              <NavLink to="/vender">Vender en NEXORA</NavLink>
              {categories
                .filter((c) => c.active_products_count > 0)
                .slice(0, 3)
                .map((c) => (
                  <Link key={c.category_id} to={`/catalogo?categoria=${c.slug}`}>
                    {c.name}
                  </Link>
                ))}
            </div>

            <Link to="/catalogo" className="amz-nav-sub__promo">
              Especial Navidad · Envío gratis desde ${settings.free_shipping_threshold}
            </Link>
          </div>
        </nav>
      </header>

      <DepartmentsDrawer open={deptOpen} onClose={() => setDeptOpen(false)} />
    </>
  );
}

function Footer() {
  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <footer className="amz-footer">
      <button type="button" className="amz-footer__top" onClick={scrollToTop}>
        Inicio de página
      </button>

      <div className="amz-footer__cols">
        <div className="container amz-footer__grid">
          <div>
            <h3>Conócenos</h3>
            <ul>
              <li><Link to="/">Inicio</Link></li>
              <li><Link to="/catalogo">Catálogo completo</Link></li>
              <li><Link to="/categorias">Departamentos y categorías</Link></li>
              <li><Link to="/catalogo?sort=bestsellers">Los más vendidos</Link></li>
            </ul>
          </div>
          <div>
            <h3>Gana dinero con NEXORA</h3>
            <ul>
              <li><Link to="/vender">Vende tus productos en NEXORA</Link></li>
              <li><Link to="/catalogo?sort=most_searched">Tendencias del mercado</Link></li>
              <li><Link to="/catalogo?sort=newest">Novedades de temporada</Link></li>
            </ul>
          </div>
          <div>
            <h3>Métodos de pago NEXORA</h3>
            <ul>
              <li><Link to="/checkout">Pago móvil y Transferencia</Link></li>
              <li><Link to="/checkout">Zelle y Binance Pay</Link></li>
              <li><Link to="/checkout">Precios en USD y Bs. BCV</Link></li>
            </ul>
          </div>
          <div>
            <h3>Podemos ayudarte</h3>
            <ul>
              <li><Link to="/mi-cuenta">Tu cuenta</Link></li>
              <li><Link to="/mis-compras">Tus pedidos y seguimiento</Link></li>
              <li><Link to="/carrito">Carrito y envíos</Link></li>
              <li><Link to="/checkout">Finalizar compra</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="amz-footer__base">
        <div className="container amz-footer__base-inner">
          <NexoraLogo subtitle="MARKET" size="sm" />
          <span className="amz-footer__locale">USD · Bs. BCV · Venezuela</span>
          <small>© 2026 NEXORA Marketplace · Todos los derechos reservados</small>
        </div>
      </div>
    </footer>
  );
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function OfflineBanner() {
  const { isFallback, loading } = useStoreSettings();
  if (loading || !isFallback) return null;
  return (
    <div className="offline-banner" role="status">
      <div className="container offline-banner__inner">
        <WifiOff size={15} />
        <span>Modo sin conexión: mostrando catálogo de respaldo. Algunas acciones en vivo pueden no estar disponibles.</span>
      </div>
    </div>
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary capturó un error de renderizado:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="section section--page" style={{ padding: '4rem 1rem', textAlign: 'center' }}>
          <div className="container">
            <h1 className="page-title">Ocurrió un problema al cargar la tienda</h1>
            <p className="muted" style={{ marginTop: 8 }}>{this.state.message || 'Error inesperado de renderizado.'}</p>
            <button
              type="button"
              className="btn btn--primary"
              style={{ marginTop: 16 }}
              onClick={() => window.location.reload()}
            >
              Recargar página
            </button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <AppErrorBoundary>
      <StoreSettingsProvider>
        <CustomerAuthProvider>
          <ScrollTop />
          <Header />
          <OfflineBanner />
          <main>
            <Suspense
              fallback={
                <section className="section section--page">
                  <div className="container">
                    <div className="skeleton-line" style={{ width: '40%', height: 28 }} />
                    <div className="skeleton-card" style={{ marginTop: 16, height: 240 }} />
                  </div>
                </section>
              }
            >
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/catalogo" element={<CatalogPage />} />
                <Route path="/producto/:slug" element={<ProductDetailPage />} />
                <Route path="/tienda/:slug" element={<StoreProfilePage />} />
                <Route path="/vender" element={<CreateStorePage />} />
                <Route path="/mis-compras" element={<OrderTrackingPage />} />
                <Route path="/mi-cuenta" element={<CustomerAccountPage />} />
                <Route path="/categorias" element={<CategoriesPage />} />
                <Route path="/carrito" element={<CartPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route
                  path="*"
                  element={
                    <section className="section section--dark section--page">
                      <div className="container">
                        <h1 className="page-title">Página no encontrada</h1>
                        <Link to="/" className="link-arrow link-arrow--dark">Volver al inicio →</Link>
                      </div>
                    </section>
                  }
                />
              </Routes>
            </Suspense>
          </main>
          <Footer />
          <CartDrawer />
        </CustomerAuthProvider>
      </StoreSettingsProvider>
    </AppErrorBoundary>
  );
}
