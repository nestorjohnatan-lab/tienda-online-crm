# Tienda Online de Refrigeración Vehicular & Accesorios (SVA Online)

Plataforma desacoplada compuesta por una **Tienda Online** especializada en refrigeración vehicular y productos variados para vehículos, integrada directamente con **SVA Online** (`../sva_online`) para la gestión de ventas, inventario, clientes, banners y configuración.

Inspiración visual de interfaz: [IU DESING/3cd2fbabf373bfa7c041f346ff0b5308.jpg](IU%20DESING/3cd2fbabf373bfa7c041f346ff0b5308.jpg)

---

## Estructura de Carpetas Separadas

```text
.
├── .agents/rules/           # Reglas del workspace (límites, roles y aislamiento)
├── IU DESING/               # Referencia visual original (solo lectura)
├── docs/
│   ├── architecture.md      # Arquitectura DDD + Ports & Adapters y flujos críticos
│   ├── api-contracts.md     # Contrato de Datos Inmutable v1 (API Contract First)
│   └── design-system.md     # Sistema visual extraído de IU DESING
├── database/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql       # Esquema MariaDB (InnoDB, ACID, FK, CHECK)
│   │   └── 002_least_privilege_user.sql # Usuario de aplicación PoLP (SELECT/INSERT/UPDATE)
│   └── seeds/
│       └── 001_catalog_seed.sql         # Categorías, productos A/C + variados y banners iniciales
├── backend/                 # API REST Node.js 22+ / TypeScript (DDD + Hexagonal)
│   ├── AGENTS.md            # Reglas estrictas de capa backend
│   ├── .env.example         # Variables de entorno (Twelve-Factor App)
│   └── src/
│       ├── shared/          # Contratos JSON, config fail-fast, DB pool, logger JSON, middlewares
│       └── modules/         # health, auth, catalog, banners, marketplace, sales, settings
└── tienda/                  # Frontend Tienda Online (React + Vite + TypeScript) — Puerto 5173
    ├── AGENTS.md            # Reglas estrictas de capa tienda
    ├── .env.example
    └── src/
        ├── app/             # Router y layout público
        ├── shared/          # Contratos API, tokens CSS (IU DESING) y Atomic Design
        └── features/        # home (carrusel dinámico), catalog, categories, product-detail, cart-checkout
```

---

## Puesta en Marcha de Base de Datos (MariaDB Local)

La tienda y la API consumen la base de datos compartida con **SVA Online** (`../sva_online`).

Configurar archivos `.env` locales (ignorados por Git):
```bash
cp backend/.env.example backend/.env
cp tienda/.env.example tienda/.env
```

---

## Arranque local

| App | Carpeta | URL | Comando |
| :--- | :--- | :--- | :--- |
| API REST | `backend/` | http://localhost:3100 | `cd backend && npm run dev` |
| Tienda | `tienda/` | http://localhost:5173 | `cd tienda && npm run dev` |
| SVA Online (ERP/Admin) | `../sva_online/` | — | Panel administrativo y gestión de catálogo/pedidos |

Primera vez: `npm install` en `backend/` y `tienda/`, copiar los `.env.example` a `.env` y verificar conexión con la base de datos de SVA Online.

Si la API no responde, la tienda muestra datos de ejemplo con el mismo contrato.
