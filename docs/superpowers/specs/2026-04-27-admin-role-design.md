# Diseño: Rol Admin — Backoffice MVP (lectura + respuesta a tickets)

**Fecha:** 2026-04-27
**Proyecto:** portal-atelier
**Estado:** aprobado por el usuario, pendiente de plan de implementación

---

## Contexto

Portal cliente actual de Atelier Digital. Un único rol implícito (`cliente`): cada usuario autenticado solo ve sus propios datos vía RLS (`auth.uid() = cliente_id`). Stack: Next.js 15 (App Router) + Supabase (Postgres + Auth) + Tailwind + TypeScript.

El propietario del producto (Atelier Digital) necesita un **modo administrador** para inspeccionar todos los clientes desde la misma app sin entrar a Supabase Studio, y para **responder a tickets de soporte como staff** desde una UI bonita.

## Objetivo

Añadir un rol `admin` que:
1. Vea de **forma agregada** los datos de cualquier cliente (facturas, tickets, informes, plan).
2. Pueda **responder a tickets** marcándose como staff (`es_staff = true` → burbuja dorada en el hilo).
3. Pueda **cambiar el estado** de un ticket (abierto / en_progreso / resuelto / cerrado).

Es un MVP. **NO** se incluyen formularios de creación de facturas/informes/planes ni gestión de usuarios desde la UI: eso se sigue haciendo en Supabase Studio hasta que el dolor justifique construirlo.

## Decisiones tomadas

| Decisión | Elegido | Descartado |
|---|---|---|
| Identificación de rol | Columna `role` en `profiles` | env var, tabla aparte, JWT claim |
| Estructura de rutas | Namespace separado `/admin/*` | rutas compartidas con branching, híbrido |
| Alcance v1 | Read + responder tickets | crear facturas/informes/planes, bandeja global de tickets, edición de perfiles |

## Modelo de datos

### Cambios en schema

```sql
-- 1. Columna role
alter table public.profiles
  add column role text not null default 'cliente'
  check (role in ('cliente', 'admin'));

-- 2. Helper para policies
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select coalesce(
    (select role = 'admin' from public.profiles where id = auth.uid()),
    false
  )
$$;
```

### Cambios en RLS

Cada policy de `select` se amplía con `or public.is_admin()`:

```sql
-- profiles
drop policy if exists "Usuario ve su propio perfil" on public.profiles;
create policy "Usuario ve su propio perfil o admin ve todos"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

-- facturas
drop policy if exists "Cliente ve sus propias facturas" on public.facturas;
create policy "Cliente ve sus propias facturas o admin ve todas"
  on public.facturas for select
  using (auth.uid() = cliente_id or public.is_admin());

-- tickets, ticket_mensajes, informes, cliente_planes: mismo patrón
```

### Permisos extra solo para admin

```sql
-- tickets: admin puede actualizar (cambiar estado)
create policy "Admin actualiza tickets"
  on public.tickets for update
  using (public.is_admin());

-- ticket_mensajes: admin puede insertar como staff
create policy "Admin responde como staff"
  on public.ticket_mensajes for insert
  with check (public.is_admin() and es_staff = true and auth.uid() = autor_id);
```

La policy existente `"Cliente puede responder sus tickets"` sigue activa para `es_staff = false`.

### Migración manual inicial

Tras crear el rol, marcar manualmente al usuario admin:

```sql
update public.profiles
set role = 'admin'
where email = 'bulevar360@gmail.com';
```

## Estructura de rutas y componentes

### Layout group nuevo

```
app/
├── (auth)/login/
├── (dashboard)/                   ← portal cliente, sin cambios funcionales
│   ├── dashboard/
│   ├── facturas/
│   ├── tickets/
│   ├── informes/
│   └── plan/
└── (admin)/                       ← NUEVO
    ├── layout.tsx                 ← AdminSidebar + requireAdmin()
    └── admin/
        ├── page.tsx               ← /admin: overview global
        ├── clientes/
        │   ├── page.tsx           ← lista de clientes
        │   └── [id]/
        │       ├── page.tsx       ← resumen del cliente
        │       ├── facturas/page.tsx
        │       ├── tickets/page.tsx
        │       ├── informes/page.tsx
        │       └── plan/page.tsx
        └── tickets/[id]/page.tsx  ← detalle con respuesta staff + cambio estado
```

### Componentes nuevos

- `components/layout/AdminSidebar.tsx` — variante de `Sidebar.tsx` con navegación admin (Overview, Clientes, Soporte) y badge dorado **"ADMIN"** junto al nombre del usuario.
- `components/admin/ClienteCard.tsx` — tarjeta de cliente con nombre, empresa, plan activo y stats inline (tickets abiertos, facturas pendientes).

### Reutilizados sin tocar

`Badge`, `Button`, `Card`, `EmptyState`, `Header` y la mayoría de los layouts visuales de las páginas de cliente — la diferencia es la query (`WHERE` distinto), no la presentación.

## Auth y guards

### Helper `lib/auth.ts`

```ts
// Devuelve user + role o redirige a /login
async function getCurrentUserAndRole(): Promise<{
  user: User
  role: 'cliente' | 'admin'
  profile: Profile
}>

// Usar en páginas /admin/*. Redirige a /dashboard si role !== 'admin'
async function requireAdmin(): Promise<{ user: User; profile: Profile }>
```

### Punto de entrada

- `/login` sigue siendo el único punto de entrada para cliente y admin.
- Tras login exitoso, `LoginPage` lee el rol y redirige:
  - `role = 'admin'` → `/admin`
  - `role = 'cliente'` → `/dashboard`
- `app/page.tsx` (raíz) hace lo mismo.

### Defense in depth

- **Capa 1 — RLS:** Postgres bloquea queries de cross-cliente sin admin.
- **Capa 2 — Guard de rol en cada page admin:** `requireAdmin()` al inicio de la función. Y en `(admin)/layout.tsx` como red doble.
- **Capa 3 — UI:** `AdminSidebar` solo se renderiza dentro del grupo `(admin)`.

## Páginas y queries

| Ruta | Qué muestra | Query principal |
|---|---|---|
| `/admin` | nº clientes, tickets abiertos totales, facturas vencidas totales, último informe publicado | `count(*)` agregados sobre cada tabla |
| `/admin/clientes` | tabla de clientes con nombre, empresa, plan, tickets abiertos, facturas pendientes | `profiles` con joins agregados |
| `/admin/clientes/[id]` | header con datos del cliente + 4 cards resumen + links a sub-secciones | `profiles` + summaries filtrados por `cliente_id` |
| `/admin/clientes/[id]/facturas` | tabla de facturas (solo lectura) | `facturas where cliente_id = id` |
| `/admin/clientes/[id]/tickets` | lista de tickets con links a `/admin/tickets/[ticketId]` | `tickets where cliente_id = id` |
| `/admin/clientes/[id]/informes` | lista de informes | `informes where cliente_id = id` |
| `/admin/clientes/[id]/plan` | tarjeta del plan activo (solo lectura) | `cliente_planes where cliente_id = id` |
| `/admin/tickets/[id]` | detalle de ticket + form respuesta staff + selector estado | `tickets` + `ticket_mensajes` |

## Server actions nuevas

`app/actions/admin-tickets.ts`:

```ts
// Inserta mensaje con es_staff = true
responderComoStaff(ticketId: string, formData: FormData)

// Actualiza tickets.estado (validar transición lógica)
cambiarEstadoTicket(ticketId: string, nuevoEstado: 'abierto' | 'en_progreso' | 'resuelto' | 'cerrado')
```

Ambas validan `is_admin()` de forma redundante a nivel de aplicación antes de ejecutar (RLS las protege a nivel BD).

## Edge cases

| Caso | Comportamiento |
|---|---|
| Cliente intenta entrar a `/admin/...` | `requireAdmin()` → redirige a `/dashboard` |
| Sesión expirada en `/admin/...` | `getCurrentUserAndRole()` → redirige a `/login` (vía middleware) |
| `[id]` de cliente que no existe | `notFound()` → 404 |
| Ticket inexistente o de otro cliente | `notFound()` → 404 (RLS lo devuelve vacío, página detecta y llama notFound) |
| Cliente con `role` distinto en futuro (ej. `staff`) | Comprobación binaria `role === 'admin'` — el resto cae a portal cliente |
| Form de respuesta sin contenido | error inline, mismo patrón que `crearTicket` |
| Cambio de estado a un valor inválido | la action rechaza por TypeScript + check constraint en BD |

## Distinción visual

- **Sidebar diferente** (señal principal): items distintos, color/iconografía sutil-dorada.
- **Badge "ADMIN" dorado** junto al nombre del usuario en el sidebar.
- **Sin banners ruidosos.** El usuario admin sabe que está en modo admin porque la URL es `/admin/*` y la navegación es distinta.

## Plan de testing manual

1. Crear segundo usuario "cliente" en Supabase Auth (ej. `cliente-demo@bulevar360.eu`).
2. Insertar facturas / tickets / informes / plan a su nombre vía un seed SQL (a generar como parte del plan).
3. Login con `bulevar360@gmail.com` (admin) → debe redirigir a `/admin`.
4. Verificar `/admin/clientes` lista ambos perfiles.
5. Drill-down a `cliente-demo` → ver sus facturas, tickets, informes, plan.
6. Abrir un ticket suyo → responder como staff → confirmar burbuja dorada.
7. Cambiar estado del ticket a `resuelto` → ver el cambio.
8. Logout, login con `cliente-demo` → debe redirigir a `/dashboard`.
9. Intentar acceso directo a `/admin/clientes` con sesión cliente → redirige a `/dashboard`.
10. Llamar al REST de Supabase con anon key del cliente intentando leer una fila ajena → 0 filas (RLS).

## Fuera de alcance (segunda fase si se necesita)

- Crear facturas, subir informes, asignar planes desde el admin.
- Bandeja `/admin/tickets` global con filtros.
- Editar perfiles de clientes.
- Promocionar otros usuarios a admin desde UI.
- Notificaciones por email al responder ticket.
- Audit log de acciones admin.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Olvidar actualizar una RLS policy y exponer datos a admin/cliente sin querer | Lista checklist de policies en el plan de implementación, una a una |
| Admin promocionado por error queda atrapado si solo hay 1 admin y se desmarca | Documentar el `UPDATE` SQL para revertir; sin auto-democión desde UI |
| `is_admin()` con `security definer` mal escrita podría hacer escalada de privilegios | La función es `stable` y solo lee `profiles.role`; revisada en code review |
| Cliente ve el flicker de `/admin` antes del redirect | El guard está en server component → la redirección es server-side, sin flicker |
