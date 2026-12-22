import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, UserCircle2, X } from 'lucide-react';
import { useCategories } from '../../api/client';
import { useCustomerAuth } from '../../auth/CustomerAuthContext';

interface DepartmentsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function DepartmentsDrawer({ open, onClose }: DepartmentsDrawerProps) {
  const { data: categories } = useCategories();
  const { user } = useCustomerAuth();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const firstName = user?.full_name.trim().split(/\s+/)[0] || 'Identifícate';

  return (
    <div className="amz-dept-drawer" role="dialog" aria-modal="true" aria-label="Todos los departamentos">
      <button type="button" className="amz-dept-drawer__backdrop" aria-label="Cerrar menú" onClick={onClose} />
      <aside className="amz-dept-drawer__panel">
        <header className="amz-dept-drawer__head">
          <Link to="/mi-cuenta" className="amz-dept-drawer__user" onClick={onClose}>
            <UserCircle2 size={24} />
            <span>Hola, {firstName}</span>
          </Link>
          <button type="button" className="amz-dept-drawer__close" aria-label="Cerrar menú" onClick={onClose}>
            <X size={20} />
          </button>
        </header>

        <div className="amz-dept-drawer__body">
          <section className="amz-dept-group">
            <h3>Tendencias</h3>
            <ul>
              <li>
                <Link to="/catalogo?sort=bestsellers" onClick={onClose}>
                  <span>Más vendidos</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
              <li>
                <Link to="/catalogo?sort=newest" onClick={onClose}>
                  <span>Lo más nuevo</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
              <li>
                <Link to="/catalogo?sort=most_searched" onClick={onClose}>
                  <span>Más buscados</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
            </ul>
          </section>

          <section className="amz-dept-group">
            <h3>Comprar por departamento</h3>
            <ul>
              {categories.map((c) => (
                <li key={c.category_id}>
                  <Link to={`/catalogo?categoria=${c.slug}`} onClick={onClose}>
                    <span>{c.name}</span>
                    <ChevronRight size={16} />
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/categorias" className="amz-dept-group__more" onClick={onClose}>
                  <span>Ver todas las categorías</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
            </ul>
          </section>

          <section className="amz-dept-group">
            <h3>Programas y servicios</h3>
            <ul>
              <li>
                <Link to="/vender" onClick={onClose}>
                  <span>Vender en NEXORA</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
              <li>
                <Link to="/mis-compras" onClick={onClose}>
                  <span>Mis compras y seguimiento</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
              <li>
                <Link to="/carrito" onClick={onClose}>
                  <span>Mi carrito</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
            </ul>
          </section>

          <section className="amz-dept-group">
            <h3>Ayuda y cuenta</h3>
            <ul>
              <li>
                <Link to="/mi-cuenta" onClick={onClose}>
                  <span>Mi cuenta</span>
                  <ChevronRight size={16} />
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </aside>
    </div>
  );
}
