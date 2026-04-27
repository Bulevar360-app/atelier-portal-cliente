# Portal Cliente — Atelier Digital

Portal privado para clientes de Atelier Digital. Stack: **Next.js 15**, **Supabase**, **Tailwind CSS**, **TypeScript**.

## Setup rápido

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

```bash
cp .env.local.example .env.local
```

Rellena `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` con los valores de tu proyecto Supabase.

### 3. Crear la base de datos

En el **SQL Editor** de Supabase, ejecuta en orden:

1. `supabase/schema.sql` — Crea todas las tablas, RLS y triggers
2. `supabase/seed.sql` — (Opcional) Inserta datos de demo

> Para el seed: primero crea un usuario en **Authentication > Users**, copia su UUID y reemplázalo en `seed.sql`.

### 4. Arrancar el proyecto

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

---

## Módulos

| Ruta | Descripción |
|------|-------------|
| `/login` | Autenticación con email + contraseña |
| `/dashboard` | Resumen general con stats y alertas |
| `/facturas` | Listado de facturas con estados y descarga PDF |
| `/tickets` | Tickets de soporte: crear, ver, responder |
| `/informes` | Informes mensuales con KPIs de rendimiento |
| `/plan` | Plan WebExpress activo: webs, renovación, features |

## Estructura del proyecto

```
app/
├── (auth)/login/          # Página de login
├── (dashboard)/           # Layout con sidebar
│   ├── dashboard/         # Home del portal
│   ├── facturas/          # Módulo facturas
│   ├── tickets/           # Módulo soporte
│   │   ├── nuevo/         # Crear ticket
│   │   └── [id]/          # Detalle del ticket
│   ├── informes/          # Módulo informes
│   └── plan/              # Módulo plan
├── actions/               # Server Actions
└── globals.css

components/
├── layout/                # Sidebar, Header
└── ui/                    # Badge, Button, Card, EmptyState

lib/supabase/              # Clientes servidor/cliente
types/database.ts          # Tipos TypeScript del schema
middleware.ts              # Protección de rutas
supabase/
├── schema.sql             # Schema completo + RLS
└── seed.sql               # Datos de demo
```
