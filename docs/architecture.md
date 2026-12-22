# Arquitectura del Sistema: Tienda Online (Integrada con SVA Online)

## 1. Visión General

El sistema consta de dos aplicaciones desacopladas dentro de carpetas independientes, respaldadas por la base de datos MariaDB compartida con **SVA Online** (`../sva_online`):

- **`tienda/`**: Tienda online pública especializada en **refrigeración vehicular** (compresores A/C, condensadores, evaporadores, gases refrigerantes, aceites PAG/POE, válvulas de expansión, filtros deshidratadores) y **productos variados para vehículos** (iluminación LED, cuidado automotriz, accesorios de interior y exterior).
- **`backend/`**: API REST stateless en Node.js + TypeScript que centraliza las reglas de negocio de la tienda online bajo **DDD (Domain-Driven Design)** y arquitectura **Hexagonal (Ports & Adapters)**.
- **`SVA Online` (`../sva_online`)**: ERP & POS donde el equipo interno gestiona **ventas/pedidos**, **control de inventario (stock y kardex)**, **clientes**, **banners** y **configuración de la tienda**.
- **`database/`**: Migraciones SQL y configuración de permisos de mínimo privilegio (PoLP) para **MariaDB**.

```mermaid
flowchart LR
    Cliente["Cliente Web (Navegador)"] --> Tienda["tienda/ (React + Vite)"]
    Equipo["Equipo Interno (Admin / Vendedor / Almacén)"] --> SVA["SVA Online (ERP / POS)"]
    Tienda -- "HTTP JSON /api/v1/store/* + /api/v1/auth/*" --> API["backend/ (API REST Node.js + TS)"]
    API -- "SQL Parametrizado (PoLP: SELECT/INSERT/UPDATE)" --> DB[("MariaDB (SVA Online)")]
    SVA -- "Gestión directa ERP/POS" --> DB
```

---

## 2. Bounded Contexts (DDD) en `backend/src/modules/`

Cada módulo de negocio se organiza en tres capas estrictas:
- `domain/`: Entidades, Value Objects inmutables, errores de dominio e interfaces (Ports) de repositorio. **Cero dependencias de frameworks ni SQL.**
- `application/`: Casos de uso (Use Cases / Services) y DTOs de entrada/salida. Orquesta transacciones e invariantes.
- `infrastructure/`: Adaptadores concretos (repositorios MariaDB con consultas preparadas, controladores HTTP, validadores de frontera y mapeadores).

| Módulo | Responsabilidad Principal | Consumidores |
| :--- | :--- | :--- |
| `health` | Probes `/health/live` (proceso vivo) y `/health/ready` (conectividad a MariaDB). | Infraestructura / Monitoreo |
| `auth` | Registro de clientes, login, refresh tokens rotativos en DB, JWT stateless y perfil `/auth/me`. | `tienda/` |
| `catalog` | Categorías y productos (refrigeración vehicular + accesorios, SKU, compatibilidad vehicular, precio, atributos técnicos). | `tienda/` |
| `banners` | Lectura pública de slides activos del carrusel principal (gestionados desde SVA Online). | `tienda/` |
| `marketplace` | Tiendas públicas, registro de tienda vendedora, Q&A, reseñas verificadas y mensajería comprador-tienda. | `tienda/` |
| `sales` | Creación idempotente de pedidos web (`POST /api/v1/store/orders`) y descuento atómico de inventario en tablas SVA. | `tienda/` |
| `settings` | Lectura pública de parámetros configurables en SVA Online (envío gratis, moneda, tasa BCV, cuentas de pago). | `tienda/` |

---

## 3. Flujo Crítico: Carrusel de Banners (SVA Online -> Tienda)

1. Un administrador gestiona los banners directamente desde **SVA Online** en la base de datos compartida.
2. Al abrir la portada en `tienda/`, esta consulta `GET /api/v1/store/banners`.
3. El backend devuelve únicamente los banners activos (`is_active = 1`, `deleted_at IS NULL`) y dentro de su ventana `[starts_at, ends_at]`, ordenados ascendentemente por `display_order`.

---

## 4. Flujo Crítico: Venta + Descuento de Inventario Idempotente

```mermaid
sequenceDiagram
    participant Client as Tienda
    participant API as Backend API
    participant DB as MariaDB (ACID)

    Client->>API: POST /api/v1/store/orders (Header: Idempotency-Key)
    API->>API: Validación Fail-Fast (payload y UUID)
    API->>DB: Verificar idempotency_keys (key + endpoint)
    alt Clave ya procesada
        DB-->>API: Respuesta almacenada
        API-->>Client: Respuesta original (sin duplicar orden ni stock)
    else Nueva operación
        API->>DB: BEGIN TRANSACTION
        API->>DB: SELECT stock_actual FROM productos FOR UPDATE
        API->>API: Verificar invariante de stock suficiente
        API->>DB: INSERT pedidos + pedidos_detalles
        API->>DB: UPDATE productos SET stock_actual = stock_actual - qty
        API->>DB: INSERT inventario_movimientos (tipo: salida)
        API->>DB: INSERT idempotency_keys (status_code, response_body)
        API->>DB: COMMIT
        API-->>Client: 201 Created { status: "success", data, message }
    end
```

---

## 5. Principios de Seguridad y Resiliencia Aplicados

1. **Zero Trust & Deny by Default:** Las rutas autenticadas (`/api/v1/auth/me`, `/api/v1/store/my/orders`, Q&A y reseñas) exigen JWT válido. Las rutas públicas se limitan a lectura de catálogo/categorías/banners/configuración y creación de órdenes de cliente.
2. **Principle of Least Privilege (PoLP):** La API se conecta a MariaDB con un usuario restringido únicamente a `SELECT, INSERT, UPDATE` (sin `DROP`, `ALTER`, `DELETE` físico).
3. **Defense in Depth:** Proxy/rate-limit -> Cabeceras seguras (HSTS, CSP, `X-Content-Type-Options`) -> Validación tipada de entrada -> Consultas preparadas parametrizadas -> Transacciones ACID y restricciones `CHECK`/`FK` en DB.
4. **Database as Storage, not Business Logic:** Toda la lógica de validación de estados, cálculos de totales y reglas de descuento vive en TypeScript dentro de `backend/src/modules/*/domain` y `application`.
5. **Observabilidad:** Cada petición recibe un `X-Request-Id` que viaja en todos los logs JSON estructurados y se devuelve en cabecera de respuesta para correlación.
