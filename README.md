# Sistema de Restaurante — Módulo de Promociones y Lealtad

Aplicación web responsiva para la gestión de campañas promocionales, emisión y validación de cupones con código QR y acumulación de puntos de fidelidad.

## Tecnologías Utilizadas
- **Frontend:** Next.js (App Router), React, Tailwind CSS, Lucide Icons
- **Backend y Base de Datos:** Supabase (PostgreSQL + Supabase Realtime)
- **Servicios y Utilidades:** Resend (envío de correos), `html5-qrcode` (escáner QR en caja), QuickChart (generación de códigos QR)

## Funcionalidades por Rol

### 1. Inicio de Sesión (`/`)
- Autenticación contra la tabla `usuarios_mock` en Supabase.
- Persistencia de sesión en `localStorage` y redirección automática por rol (`admin`, `cajero`, `cliente`).
- Accesos rápidos con credenciales de prueba para demostración.

### 2. Administrador (`/admin`)
- **CRUD de Promociones:** Crear, editar, eliminar y activar/desactivar promociones de porcentaje (`%`) o monto fijo (`$`) con validación de fechas de vigencia.
- **Reglas Automáticas:** Configuración dinámica de la meta de puntos (`puntos_meta`) y selección de promociones activas y vigentes para **Fidelidad** y **Compensación por Retraso**.

### 3. Cajero — Punto de Venta (`/cajero`)
- Menú rápido, carrito de compras y cálculo automático de subtotal, descuento y total (sin permitir importes negativos).
- Validación de vigencia, estado activo y disponibilidad para promociones generales y cupones individuales mediante entrada manual o **escáner QR con cámara**.
- Eliminación automática de cupones individuales tras completar el cobro.
- Acumulación de puntos de fidelidad sobre el subtotal (`$100 MXN = 10 puntos`), conservación de puntos sobrantes al alcanzar la meta y emisión automática de cupón de recompensa.

### 4. Cliente (`/cliente`)
- Perfil de solo lectura vinculado a la sesión activa.
- Barra de progreso de puntos sincronizada con la meta definida por el administrador.
- Simulación de retraso (>15 min) con emisión de cupón de disculpa y envío opcional por correo electrónico.
- Visualización de cupones disponibles con código QR, control visual de cupones vencidos y actualización en tiempo real (`cupon` y `promocion`) mediante **Supabase Realtime**.

## Estructura de Base de Datos (Supabase)
- `usuarios_mock`: Usuarios de prueba y roles (`admin`, `cajero`, `cliente`).
- `promocion`: Campañas de descuento, tipo, valor, vigencia y estado.
- `cupon`: Códigos únicos de un solo uso vinculados a una promoción.
- `puntos_fidelidad`: Saldo actual de puntos y último cupón asignado por cliente.
- `historial_puntos`: Registro histórico de puntos ganados por compra.
- `configuracion_sistema`: Parámetros globales (meta de puntos y promociones asignadas a retraso/fidelidad).

## Instalación y Ejecución Local

1. Clonar el repositorio e instalar dependencias:
   ```bash
   git clone https://github.com/adrianguerrerozamora-beep/restaurante-promociones.git
   cd restaurante-promociones
   npm install
   ```

2. Crear el archivo `.env.local` en la raíz del proyecto con las credenciales correspondientes:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=tu_url_de_supabase
   NEXT_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key
   SUPABASE_SERVICE_ROLE_KEY=tu_service_role_key
   RESEND_API_KEY=tu_api_key_de_resend
   ```

3. Iniciar el servidor de desarrollo:
   ```bash
   npm run dev
   ```

4. Abrir [http://localhost:3000](http://localhost:3000) en el navegador.

## Credenciales de Prueba
| Rol | Correo | Contraseña |
| :--- | :--- | :--- |
| **Admin** | `admin@escom.mx` | `admin123` |
| **Cajero** | `cajero@escom.mx` | `caja123` |
| **Cliente** | `cliente@gmail.com` | `cliente123` |