# Contrato de Datos Inmutable — API REST v1

> **Regla de Gobernanza (Sección 7.2):** Este documento es la fuente única de verdad entre `backend/` y `tienda/`. Ninguna clave existente puede renombrarse o eliminarse sin versionar el endpoint (`/api/v2`).

## 1. Convenciones Globales

- **Base URL:** `/api/v1` (excepto healthchecks en raíz `/health/*`).
- **Content-Type:** `application/json; charset=utf-8`.
- **Cabeceras estándar:**
  - `X-Request-Id`: UUID v4 (generado por el cliente o por el servidor; siempre devuelto en la respuesta).
  - `Authorization: Bearer <access_token>`: obligatorio en endpoints autenticados (`/api/v1/auth/me`, `/api/v1/store/my/orders`, Q&A y reseñas).
  - `Idempotency-Key: <uuid-v4>`: obligatorio en operaciones críticas de escritura (`POST /api/v1/store/orders`).

### Formato de Respuesta JSON Estándar

**Éxito:**
```json
{
  "status": "success",
  "data": {},
  "message": "Operación completada correctamente"
}
```

**Error:**
```json
{
  "status": "error",
  "data": {
    "code": "VALIDATION_ERROR",
    "details": [
      { "field": "sku", "issue": "El SKU es obligatorio" }
    ]
  },
  "message": "Los datos enviados no son válidos"
}
```

### Códigos HTTP Soportados
- `200 OK`: Consulta o actualización exitosa.
- `201 Created`: Recurso creado exitosamente.
- `400 Bad Request`: Error de validación de frontera o cabecera `Idempotency-Key` faltante/inválida.
- `401 Unauthorized`: Token ausente, expirado o inválido.
- `403 Forbidden`: Usuario autenticado sin permisos para el rol/recurso.
- `404 Not Found`: Recurso inexistente o eliminado lógicamente.
- `409 Conflict`: Conflicto de unicidad (SKU, slug, email) o stock insuficiente.
- `422 Unprocessable Entity`: Violación de regla de dominio (ej. transición de estado de venta inválida).
- `429 Too Many Requests`: Límite de peticiones excedido.
- `500 Internal Server Error`: Error no controlado (sin filtrar trazas internas ni SQL).
- `503 Service Unavailable`: Fallo de dependencia crítica (ej. MariaDB no disponible en `/health/ready`).

---

## 2. Observabilidad (`/health`)

| Método | Ruta | Auth | Respuesta |
| :--- | :--- | :--- | :--- |
| `GET` | `/health/live` | Pública | `200` `{ status: "success", data: { uptime_seconds, timestamp }, message: "Service is alive" }` |
| `GET` | `/health/ready` | Pública | `200` / `503` `{ status: "success" \| "error", data: { database: "up" \| "down" }, message: "..." }` |

---

## 3. Autenticación (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- Registro público de cuenta para clientes de la tienda (`role: "cliente"`). Crea el usuario, registra/vincula su ficha en `customers` e inicia sesión devolviendo `access_token` y cookie `refresh_token`.
- **Request:**
  ```json
  {
    "full_name": "Nestor Alvarez",
    "email": "nestor@example.com",
    "password": "******",
    "phone": "04145617028",
    "document_id": "V-18234567",
    "shipping_address": "Calle Nicaragua #7",
    "city": "Ciudad Bolívar"
  }
  ```
- **Códigos:** `201`, `400`, `409` (correo ya registrado).

### `POST /api/v1/auth/login`
- **Request:**
  ```json
  {
    "email": "admin@autofrio.local",
    "password": "********"
  }
  ```
- **Response `200`:**
  ```json
  {
    "status": "success",
    "data": {
      "access_token": "<jwt>",
      "expires_in_seconds": 900,
      "user": {
        "user_id": 1,
        "full_name": "Administrador Principal",
        "email": "admin@autofrio.local",
        "role": "admin"
      }
    },
    "message": "Sesión iniciada correctamente"
  }
  ```
  *(El `refresh_token` se entrega en cookie `HttpOnly; Secure; SameSite=Strict`.)*

### `POST /api/v1/auth/refresh`
- Renueva `access_token` rotando el `refresh_token` almacenado con hash en MariaDB.
- **Códigos:** `200`, `401`.

### `POST /api/v1/auth/logout`
- Revoca el `refresh_token` actual en base de datos y limpia la cookie.
- **Códigos:** `200`, `401`.

### `GET /api/v1/auth/me`
- Devuelve el perfil actualizado del usuario autenticado (`user_id`, `full_name`, `email`, `role`, `store_id`, `phone`, `shipping_address`, `city`, `document_id`).
- **Códigos:** `200`, `401`.

### `PATCH /api/v1/auth/me`
- Actualiza el perfil del cliente autenticado (`full_name`, `phone`, `document_id`, `shipping_address`, `city`).
- **Códigos:** `200`, `400`, `401`.

---

## 4. Endpoints Públicos de la Tienda (`/api/v1/store`)

### 4.1 Carrusel de Banners (Alimentado desde SVA Online)
#### `GET /api/v1/store/banners`
- Devuelve los banners activos, dentro de su ventana de vigencia (`starts_at <= NOW() <= ends_at` si están definidos) y ordenados por `display_order ASC`.
- **Response `200`:**
  ```json
  {
    "status": "success",
    "data": {
      "items": [
        {
          "banner_id": 1,
          "badge_text": "REFRIGERACIÓN VEHICULAR PRO",
          "title": "Potencia el Frío de",
          "highlight_text": "Tu Vehículo",
          "subtitle": "Compresores, condensadores, gases refrigerantes y accesorios de alto rendimiento.",
          "image_url": "/media/banners/hero-ac-pro.webp",
          "image_alt": "Compresor de aire acondicionado automotriz de alto rendimiento",
          "cta_label": "Explorar Catálogo",
          "cta_url": "/catalogo?categoria=compresores-ac",
          "display_order": 1
        }
      ]
    },
    "message": "Banners activos obtenidos"
  }
  ```

### 4.2 Categorías
#### `GET /api/v1/store/categories`
- Query opcional: `?featured=true`.
- **Response `200`:**
  ```json
  {
    "status": "success",
    "data": {
      "items": [
        {
          "category_id": 1,
          "name": "Compresores A/C",
          "slug": "compresores-ac",
          "subtitle": "Máximo rendimiento térmico",
          "description": "Compresores nuevos y OEM para autos, camionetas y flotas.",
          "image_url": "/media/categories/compresores.webp",
          "product_line": "refrigeracion_vehicular",
          "display_order": 1,
          "active_products_count": 14
        }
      ]
    },
    "message": "Categorías obtenidas"
  }
  ```

### 4.3 Catálogo y Detalle de Producto
#### `GET /api/v1/store/products`
- Query params soportados:
  - `q`: búsqueda por nombre, SKU, código OEM o compatibilidad.
  - `category_slug`: filtrar por categoría.
  - `product_line`: `refrigeracion_vehicular` | `variados_vehiculos`.
  - `featured`: `true` | `false`.
  - `in_stock`: `true` | `false`.
  - `min_price`, `max_price`: rango decimal.
  - `sort`: `featured` | `popular` | `bestsellers` | `most_searched` | `price_asc` | `price_desc` | `newest` | `rating_desc`.
  - `page` (default `1`), `page_size` (default `12`, máx `48`).
  - Nota: cuando `q` tiene al menos 2 caracteres y `page=1`, el backend registra el término en `product_search_terms` e incrementa `search_count` en los productos coincidentes.
- **Response `200`:**
  ```json
  {
    "status": "success",
    "data": {
      "items": [
        {
          "product_id": 101,
          "sku": "AC-CMP-001",
          "oem_code": "88310-02710",
          "name": "Compresor A/C 6SEU14C 12V",
          "slug": "compresor-ac-6seu14c-12v",
          "category_id": 1,
          "category_name": "Compresores A/C",
          "product_line": "refrigeracion_vehicular",
          "brand": "Denso OEM",
          "vehicle_compatibility": "Toyota Corolla 1.8 (2014-2019)",
          "price": 245.00,
          "compare_at_price": 279.00,
          "currency": "USD",
          "stock_quantity": 8,
          "in_stock": true,
          "rating_average": 4.9,
          "rating_count": 34,
          "thumbnail_url": "/media/products/ac-cmp-001.webp",
          "is_featured": true,
          "sold_count": 18,
          "search_count": 42,
          "popularity_score": 117.4
        }
      ],
      "pagination": {
        "page": 1,
        "page_size": 12,
        "total_items": 42,
        "total_pages": 4
      }
    },
    "message": "Catálogo obtenido"
  }
  ```

#### `GET /api/v1/store/trending-searches`
- Query param opcional: `limit` (entero `1..12`, default `6`).
- **Response `200`:**
  ```json
  {
    "status": "success",
    "data": {
      "items": [
        { "term": "compresor", "search_count": 24 },
        { "term": "r134a", "search_count": 19 }
      ]
    },
    "message": "Búsquedas populares obtenidas"
  }
  ```

#### `GET /api/v1/store/products/:slug`
- Devuelve el detalle completo del producto incluyendo `description`, `technical_specs` (JSON estructurado: voltaje, refrigerante compatible `R134a`/`R1234yf`, aceite recomendado `PAG 46`, garantía) y galería `images`.
- **Códigos:** `200`, `404`.

### 4.4 Creación de Pedido Online (Idempotente)
#### `POST /api/v1/store/orders`
- **Headers obligatorios:** `Idempotency-Key: <uuid-v4>`
- **Request:**
  ```json
  {
    "customer": {
      "full_name": "Carlos Méndez",
      "email": "carlos.mendez@example.com",
      "phone": "+584121234567",
      "document_id": "V-18234567",
      "shipping_address": "Av. Bolívar, Edif. Centro, Local 4",
      "city": "Valencia"
    },
    "payment_method": "transferencia",
    "notes": "Confirmar compatibilidad con Corolla 2017 antes de despachar",
    "items": [
      { "product_id": 101, "quantity": 1 }
    ]
  }
  ```
- **Response `201`:**
  ```json
  {
    "status": "success",
    "data": {
      "order_id": 5001,
      "order_number": "ORD-2026-005001",
      "order_status": "pendiente",
      "subtotal": 245.00,
      "tax_amount": 0.00,
      "total_amount": 245.00,
      "currency": "USD",
      "created_at": "2026-11-19T14:30:00Z"
    },
    "message": "Pedido registrado correctamente"
  }
  ```
- **Códigos:** `201`, `400`, `409` (stock insuficiente), `422`.

### `POST /api/v1/store/cart/validate`
- Revalida precios y stock vigentes en SVA para una lista de `product_ids` (`{ product_ids: number[] }`, máx. 50).
- **Response `200`:** `{ items: [{ product_id, price, stock_quantity, in_stock, is_active }] }`.

### `POST /api/v1/store/orders/:order_number/messages/lookup`
- Consulta segura de mensajes/seguimiento de pedido sin exponer PII en query string.
- Acepta `Authorization: Bearer <token>` (dueño del pedido) o body `{ tracking_token?, contact? }`.
- **Códigos:** `200`, `400`, `403`, `404`, `429`.

### 4.5 Configuración Pública de la Tienda (`/api/v1/store/settings`)
#### `GET /api/v1/store/settings`
- Devuelve parámetros públicos configurables desde SVA Online (como el umbral de envío gratis, moneda, tasa BCV, `whatsapp_phone`, `shipping_agencies[]` y `payment_accounts`).
- **Response `200`:**
  ```json
  {
    "status": "success",
    "data": {
      "free_shipping_threshold": 150.00,
      "free_shipping_enabled": true,
      "currency": "USD",
      "bcv_rate": 50.0000,
      "show_bs_prices": true
    },
    "message": "Configuración de tienda obtenida"
  }
  ```

> **Nota de arquitectura:** La gestión administrativa (dashboard, inventario, ventas, clientes, banners y configuración) se realiza directamente desde **SVA Online** (`../sva_online`).

---

## 5. Marketplace SaaS Multi-Tienda, Q&A, Mensajería y Reseñas (v1.1)

### 5.1 Tiendas Públicas y Registro de Vendedor (`/api/v1/store/stores`)
| Método | Ruta | Descripción | Códigos |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/store/stores` | Lista tiendas activas del marketplace con reputación (`rating_average`, `rating_count`, `sales_count`). | `200` |
| `GET` | `/api/v1/store/stores/:slug` | Perfil público de una tienda y sus productos activos. | `200`, `404` |
| `POST` | `/api/v1/store/stores/register` | Registro público SaaS: crea una nueva tienda + usuario dueño (`role: admin`, `store_id`) y devuelve tokens JWT. | `201`, `400`, `409`, `422` |

### 5.2 Detalle de Producto, Galería Multi-Foto, Q&A y Reseñas
| Método | Ruta | Descripción | Códigos |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/store/products/:slug` | Incluye `images[]` (galería multi-foto), `store` (resumen de tienda vendedora), `questions[]` (Q&A público) y `reviews[]` (reseñas verificadas). | `200`, `404` |
| `GET` | `/api/v1/store/products/:product_id/questions` | Lista preguntas públicas del producto. | `200`, `404` |
| `POST` | `/api/v1/store/products/:product_id/questions` | Cliente publica una pregunta sobre el producto (`customer_name`, `question_text`, opcional `customer_email`). | `201`, `400`, `404` |
| `GET` | `/api/v1/store/products/:product_id/reviews` | Lista reseñas verificadas del producto con resumen de estrellas y atención de tienda. | `200`, `404` |
| `POST` | `/api/v1/store/products/:product_id/reviews` | Cliente que compró el producto publica reseña verificada (`order_number`, `customer_email_or_phone`, `product_rating` 1-5, `seller_rating` 1-5, `title`, `comment`). | `201`, `400`, `403`, `404`, `409` |

### 5.3 Seguimiento y Chat Privado de Pedido (Comprador ↔ Tienda)
| Método | Ruta | Descripción | Códigos |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/store/orders/:order_number/messages?contact=...` | Lista mensajes del pedido verificando número de orden + teléfono/correo del comprador. | `200`, `403`, `404` |
| `POST` | `/api/v1/store/orders/:order_number/messages` | Comprador envía mensaje privado a la tienda del pedido. | `201`, `400`, `403`, `404` |
