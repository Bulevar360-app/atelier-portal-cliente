# Admin Role MVP — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an `admin` role that can read every client's data across the portal and respond to support tickets as staff, behind a separate `/admin/*` route namespace.

**Architecture:** New `(admin)` route group parallel to `(dashboard)`. Role lives as a column on `profiles`, enforced via SQL RLS policies (`is_admin()` helper) and a server-side `requireAdmin()` guard for defense-in-depth. Login redirects users to `/admin` or `/dashboard` based on role.

**Tech Stack:** Next.js 15 (App Router, Server Components, Server Actions), Supabase (Postgres + Auth), Tailwind, TypeScript.

**Spec reference:** `docs/superpowers/specs/2026-04-27-admin-role-design.md`

---

## Notes for the implementer

1. **No test framework is set up in this codebase.** Steps that would normally be "write failing test → run → implement → verify" are replaced with "implement → manually verify". A retrofit test pass should be considered later for `lib/auth.ts` helpers and the SQL `is_admin()` function once a framework is added.

2. **Project is not a git repo.** Each task ends with a commit step that you should **skip if `git status` errors with "not a git repository"**, or run `git init && git add -A && git commit -m "initial: portal-atelier baseline"` before Task 1 to enable per-task commits. Either choice is fine.

3. **The Next.js dev server may be running** (`npm run dev` on http://localhost:3000) during the migration. Some queries will fail until SQL changes are applied — that's expected. After Task 1's SQL runs, refresh the browser.

4. **Real Supabase project info:**
   - URL: `https://hvhapbtpiwukildbqmlb.supabase.co`
   - SQL Editor: https://supabase.com/dashboard/project/hvhapbtpiwukildbqmlb/sql/new
   - Auth Users: https://supabase.com/dashboard/project/hvhapbtpiwukildbqmlb/auth/users
   - Admin user already exists: `bulevar360@gmail.com` (id `53101a80-70cb-46e7-9ec3-6a9faf416fd9`)

5. **All admin pages share the visual language of cliente pages.** Reuse `Header`, `Badge`, `Card`/`StatCard`, `EmptyState`. Match spacing and dark color palette (`bg-dark-200`, `border-dark-400`, `text-gold`, etc.).

---

## File Structure

### Created

```
supabase/migrations/2026-04-27-admin-role.sql       Schema migration (role + RLS + is_admin)
lib/auth.ts                                         requireAdmin() and getCurrentUserAndRole()
components/layout/AdminSidebar.tsx                  Admin sidebar variant with ADMIN badge
components/admin/ClienteCard.tsx                    Card with cliente summary stats
app/(admin)/layout.tsx                              Admin guard + AdminSidebar shell
app/(admin)/admin/page.tsx                          /admin overview
app/(admin)/admin/clientes/page.tsx                 /admin/clientes list
app/(admin)/admin/clientes/[id]/page.tsx            /admin/clientes/<id> detail
app/(admin)/admin/clientes/[id]/facturas/page.tsx
app/(admin)/admin/clientes/[id]/tickets/page.tsx
app/(admin)/admin/clientes/[id]/informes/page.tsx
app/(admin)/admin/clientes/[id]/plan/page.tsx
app/(admin)/admin/tickets/[id]/page.tsx             Ticket detail with staff response + state change
app/actions/admin-tickets.ts                        responderComoStaff, cambiarEstadoTicket
```

### Modified

```
types/database.ts                                   Add role to profiles Row
app/(auth)/login/page.tsx                           Redirect by role after login
app/page.tsx                                        Redirect by role from root
```

---

## Task 1: Database migration — role column, helper function, RLS policies

**Files:**
- Create: `supabase/migrations/2026-04-27-admin-role.sql`
- Run in: Supabase SQL Editor (https://supabase.com/dashboard/project/hvhapbtpiwukildbqmlb/sql/new)

- [ ] **Step 1: Create migration file**

Path: `supabase/migrations/2026-04-27-admin-role.sql`

```sql
-- ============================================================
-- Admin role MVP — adds role column, is_admin() helper,
-- and updates RLS policies to allow admins to read/manage
-- all clients' data.
-- Apply via: Supabase Dashboard → SQL Editor → paste → Run
-- ============================================================

-- 1. Role column on profiles
alter table public.profiles
  add column if not exists role text not null default 'cliente'
  check (role in ('cliente', 'admin'));

-- 2. Helper function used by RLS policies
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select role = 'admin' from public.profiles where id = auth.uid()),
    false
  )
$$;

-- 3. Recreate SELECT policies so admins see everything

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

-- tickets
drop policy if exists "Cliente ve sus propios tickets" on public.tickets;
create policy "Cliente ve sus propios tickets o admin ve todos"
  on public.tickets for select
  using (auth.uid() = cliente_id or public.is_admin());

-- ticket_mensajes
drop policy if exists "Cliente ve mensajes de sus tickets" on public.ticket_mensajes;
create policy "Cliente ve mensajes de sus tickets o admin ve todos"
  on public.ticket_mensajes for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.tickets t
      where t.id = ticket_mensajes.ticket_id
        and t.cliente_id = auth.uid()
    )
  );

-- informes
drop policy if exists "Cliente ve sus propios informes" on public.informes;
create policy "Cliente ve sus propios informes o admin ve todos"
  on public.informes for select
  using (auth.uid() = cliente_id or public.is_admin());

-- cliente_planes
drop policy if exists "Cliente ve su plan activo" on public.cliente_planes;
create policy "Cliente ve su plan activo o admin ve todos"
  on public.cliente_planes for select
  using (auth.uid() = cliente_id or public.is_admin());

-- 4. Admin-only INSERT/UPDATE policies

-- tickets: admin can update (change estado)
drop policy if exists "Admin actualiza tickets" on public.tickets;
create policy "Admin actualiza tickets"
  on public.tickets for update
  using (public.is_admin());

-- ticket_mensajes: admin can insert as staff
drop policy if exists "Admin responde como staff" on public.ticket_mensajes;
create policy "Admin responde como staff"
  on public.ticket_mensajes for insert
  with check (
    public.is_admin()
    and es_staff = true
    and auth.uid() = autor_id
  );

-- 5. Promote bulevar360@gmail.com to admin
update public.profiles
set role = 'admin'
where email = 'bulevar360@gmail.com';
```

- [ ] **Step 2: Apply migration in Supabase**

Open the SQL Editor URL above. Paste the entire file contents. Click **Run** (or `Ctrl+Enter`).

Expected result: `Success. No rows returned.` Multiple notices like `policy ... does not exist, skipping` are fine — the `drop policy if exists` is idempotent.

- [ ] **Step 3: Verify the migration applied**

Run this in the SQL Editor as a separate query:

```sql
-- Should return 1 row, role = 'admin'
select id, email, role from public.profiles where email = 'bulevar360@gmail.com';

-- Should return true (when the SQL editor runs as the postgres role,
-- auth.uid() is null so is_admin returns false — that's expected).
-- The real test happens via the app or with an authenticated session.
select public.is_admin();

-- List policies — should show updated names
select schemaname, tablename, policyname
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

- [ ] **Step 4: Commit (if git initialized)**

```bash
git add supabase/migrations/2026-04-27-admin-role.sql
git commit -m "db: add admin role + is_admin helper + updated RLS"
```

---

## Task 2: Update TypeScript types

**Files:**
- Modify: `types/database.ts`

- [ ] **Step 1: Add `role` to the `profiles` Row type**

In `types/database.ts`, find the `profiles.Row` block (around line 7-16) and replace it:

```ts
profiles: {
  Row: {
    id: string
    email: string
    full_name: string | null
    company_name: string | null
    avatar_url: string | null
    phone: string | null
    role: 'cliente' | 'admin'
    created_at: string
    updated_at: string
  }
  Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'>
  Update: Partial<Database['public']['Tables']['profiles']['Insert']>
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run from the project root:

```bash
npx tsc --noEmit
```

Expected: no errors. (If the dev server is running, it will hot-reload and may show transient errors — those are fine.)

- [ ] **Step 3: Commit**

```bash
git add types/database.ts
git commit -m "types: add role to profiles Row"
```

---

## Task 3: Auth helpers — `lib/auth.ts`

**Files:**
- Create: `lib/auth.ts`

- [ ] **Step 1: Create the helper module**

Path: `lib/auth.ts`

```ts
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/types/database'

export type Role = 'cliente' | 'admin'

export async function getCurrentUserAndRole(): Promise<{
  userId: string
  email: string
  role: Role
  profile: Profile
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/login')

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    role: profile.role,
    profile,
  }
}

export async function requireAdmin(): Promise<{
  userId: string
  profile: Profile
}> {
  const { userId, role, profile } = await getCurrentUserAndRole()
  if (role !== 'admin') redirect('/dashboard')
  return { userId, profile }
}
```

- [ ] **Step 2: Verify it imports cleanly**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add lib/auth.ts
git commit -m "feat: add getCurrentUserAndRole and requireAdmin helpers"
```

---

## Task 4: Login redirect by role

**Files:**
- Modify: `app/(auth)/login/page.tsx`
- Modify: `app/page.tsx`

- [ ] **Step 1: Update LoginPage to redirect based on role**

In `app/(auth)/login/page.tsx`, find the `handleSubmit` function (around line 22-51) and replace the success-path block:

Find:
```ts
      router.push('/dashboard')
      router.refresh()
```

Replace with:
```ts
      // Look up role from profiles to redirect to the right entry point
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', (await supabase.auth.getUser()).data.user!.id)
        .single()

      router.push(profile?.role === 'admin' ? '/admin' : '/dashboard')
      router.refresh()
```

- [ ] **Step 2: Update root page redirect**

Replace the entire contents of `app/page.tsx`:

```ts
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  redirect(profile?.role === 'admin' ? '/admin' : '/dashboard')
}
```

- [ ] **Step 3: Verify manually in browser**

In the browser:
1. Make sure dev server is running (`npm run dev`).
2. Open http://localhost:3000/login. If you have an active session, log out first (sidebar → "Cerrar sesión").
3. Log in with `bulevar360@gmail.com` + password.
4. **Expected:** brief flash of `/login`, then 404 on `/admin` (page doesn't exist yet — that's fine for now). The point of this task is verifying the redirect happens.

If instead you land on `/dashboard`, the redirect failed — check the Network tab for the profile query.

- [ ] **Step 4: Commit**

```bash
git add app/(auth)/login/page.tsx app/page.tsx
git commit -m "feat: redirect to /admin or /dashboard based on user role"
```

---

## Task 5: AdminSidebar component

**Files:**
- Create: `components/layout/AdminSidebar.tsx`

- [ ] **Step 1: Create the component**

Path: `components/layout/AdminSidebar.tsx`

```tsx
'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  LogOut,
  Shield,
} from 'lucide-react'

const navItems = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/clientes', label: 'Clientes', icon: Users },
  { href: '/admin/tickets', label: 'Soporte', icon: MessageSquare },
]

interface AdminSidebarProps {
  userName?: string | null
  email?: string | null
}

export function AdminSidebar({ userName, email }: AdminSidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <aside className="w-64 h-screen bg-dark-100 border-r border-dark-400 flex flex-col sticky top-0 shrink-0">
      {/* Logo + ADMIN badge */}
      <div className="px-6 py-7 border-b border-dark-400">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-dark-300 border border-gold/30 flex items-center justify-center shadow-gold">
            <span className="font-serif text-gold font-bold text-lg leading-none">A</span>
          </div>
          <div className="min-w-0">
            <p className="font-serif text-sm font-bold text-white leading-tight">Atelier Digital</p>
            <p className="text-[10px] text-gold uppercase tracking-widest flex items-center gap-1">
              <Shield size={9} />
              Admin
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive =
            pathname === item.href ||
            (item.href !== '/admin' && pathname.startsWith(item.href + '/')) ||
            (item.href === '/admin' && pathname === '/admin')

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn('sidebar-link', isActive && 'sidebar-link-active')}
            >
              <Icon size={17} className={isActive ? 'text-gold' : ''} />
              <span>{item.label}</span>
              {isActive && <span className="ml-auto w-1 h-1 rounded-full bg-gold" />}
            </Link>
          )
        })}
      </nav>

      {/* User + logout */}
      <div className="px-3 pb-5 border-t border-dark-400 pt-4 space-y-2">
        <div className="px-3 py-3 rounded-lg bg-dark-300 border border-gold/30">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gold-subtle border border-gold/30 flex items-center justify-center shrink-0">
              <Shield size={12} className="text-gold" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">
                {userName || 'Administrador'}
              </p>
              {email && <p className="text-[10px] text-gold/60 truncate">{email}</p>}
            </div>
          </div>
        </div>

        <button
          onClick={handleSignOut}
          className="sidebar-link w-full text-left hover:text-red-400"
        >
          <LogOut size={16} />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
  )
}
```

- [ ] **Step 2: TypeScript check**

```bash
npx tsc --noEmit
```

Expected: no errors. (The component won't render yet because no page imports it — that's fine.)

- [ ] **Step 3: Commit**

```bash
git add components/layout/AdminSidebar.tsx
git commit -m "feat: add AdminSidebar component with ADMIN badge"
```

---

## Task 6: Admin layout group with guard

**Files:**
- Create: `app/(admin)/layout.tsx`

- [ ] **Step 1: Create the layout**

Path: `app/(admin)/layout.tsx`

```tsx
import { requireAdmin } from '@/lib/auth'
import { AdminSidebar } from '@/components/layout/AdminSidebar'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { profile } = await requireAdmin()

  return (
    <div className="flex min-h-screen bg-dark">
      <AdminSidebar
        userName={profile.full_name}
        email={profile.email}
      />
      <main className="flex-1 min-w-0 overflow-y-auto">{children}</main>
    </div>
  )
}
```

- [ ] **Step 2: Manual check that layout file is recognized**

Layout alone doesn't render any route yet. Move to the next task to add `/admin/page.tsx`.

- [ ] **Step 3: Commit**

```bash
git add app/(admin)/layout.tsx
git commit -m "feat: add admin layout group with requireAdmin guard"
```

---

## Task 7: `/admin` overview page

**Files:**
- Create: `app/(admin)/admin/page.tsx`

- [ ] **Step 1: Create the page**

Path: `app/(admin)/admin/page.tsx`

```tsx
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { StatCard } from '@/components/ui/Card'
import { Users, MessageSquare, FileText, BarChart3 } from 'lucide-react'
import { formatMonthYear } from '@/lib/utils'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Overview' }

export default async function AdminOverviewPage() {
  await requireAdmin()
  const supabase = await createClient()

  const [clientesRes, ticketsRes, facturasRes, ultimoInformeRes] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'cliente'),
    supabase.from('tickets').select('id', { count: 'exact', head: true }).in('estado', ['abierto', 'en_progreso']),
    supabase.from('facturas').select('id', { count: 'exact', head: true }).eq('estado', 'vencida'),
    supabase.from('informes').select('mes, anio').order('anio', { ascending: false }).order('mes', { ascending: false }).limit(1).maybeSingle(),
  ])

  const totalClientes = clientesRes.count ?? 0
  const ticketsAbiertos = ticketsRes.count ?? 0
  const facturasVencidas = facturasRes.count ?? 0
  const ultimoInforme = ultimoInformeRes.data

  return (
    <div className="animate-fade-in">
      <Header
        title="Overview"
        subtitle="Resumen agregado de todos los clientes"
      />

      <div className="px-8 py-8 space-y-8">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Clientes"
            value={totalClientes}
            sub={totalClientes === 1 ? 'cliente registrado' : 'clientes registrados'}
            icon={<Users size={16} />}
          />
          <StatCard
            label="Tickets abiertos"
            value={ticketsAbiertos}
            sub={ticketsAbiertos === 0 ? 'Sin pendientes' : 'Requieren atención'}
            icon={<MessageSquare size={16} />}
          />
          <StatCard
            label="Facturas vencidas"
            value={facturasVencidas}
            sub={facturasVencidas === 0 ? 'Todo al día' : 'Hacer seguimiento'}
            icon={<FileText size={16} />}
          />
          <StatCard
            label="Último informe"
            value={ultimoInforme ? formatMonthYear(ultimoInforme.mes, ultimoInforme.anio) : '—'}
            sub={ultimoInforme ? 'publicado' : 'Sin informes'}
            icon={<BarChart3 size={16} />}
          />
        </div>

        <p className="text-xs text-white/30 text-center">
          Para acciones (responder tickets, navegar clientes) usa el menú lateral.
        </p>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify in browser**

Make sure the dev server is running. As `bulevar360@gmail.com`:
1. Visit http://localhost:3000/admin.
2. Expected: AdminSidebar on the left with **ADMIN** badge dorado, "Overview" highlighted, page shows 4 stat cards (likely all 0 or 1 since no clients/tickets/facturas exist yet besides the admin's own row in profiles).
3. Try visiting as a logged-out user → should redirect to `/login`.

- [ ] **Step 3: Commit**

```bash
git add app/(admin)/admin/page.tsx
git commit -m "feat: add /admin overview page with aggregated stats"
```

---

## Task 8: `/admin/clientes` list page

**Files:**
- Create: `app/(admin)/admin/clientes/page.tsx`
- Create: `components/admin/ClienteCard.tsx`

- [ ] **Step 1: Create the cliente card component**

Path: `components/admin/ClienteCard.tsx`

```tsx
import Link from 'next/link'
import { Building2, ChevronRight, Crown } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'

interface ClienteCardProps {
  id: string
  fullName: string | null
  companyName: string | null
  email: string
  planNombre?: string | null
  ticketsAbiertos: number
  facturasPendientes: number
}

export function ClienteCard({
  id,
  fullName,
  companyName,
  email,
  planNombre,
  ticketsAbiertos,
  facturasPendientes,
}: ClienteCardProps) {
  return (
    <Link
      href={`/admin/clientes/${id}`}
      className="flex items-center gap-4 px-6 py-5 hover:bg-dark-300 transition-colors group"
    >
      <div className="w-10 h-10 rounded-full bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0">
        <span className="text-gold text-sm font-semibold uppercase">
          {fullName?.charAt(0) ?? email.charAt(0)}
        </span>
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white group-hover:text-gold transition-colors truncate">
          {fullName ?? email}
        </p>
        <div className="flex items-center gap-3 mt-1 text-xs text-white/40">
          {companyName && (
            <span className="flex items-center gap-1">
              <Building2 size={11} />
              {companyName}
            </span>
          )}
          {planNombre && (
            <span className="flex items-center gap-1">
              <Crown size={11} className="text-gold/60" />
              {planNombre}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {ticketsAbiertos > 0 && (
          <Badge variant="abierto">{ticketsAbiertos} ticket{ticketsAbiertos > 1 ? 's' : ''}</Badge>
        )}
        {facturasPendientes > 0 && (
          <Badge variant="pendiente">{facturasPendientes} factura{facturasPendientes > 1 ? 's' : ''}</Badge>
        )}
        <ChevronRight size={14} className="text-white/20 group-hover:text-gold/40 transition-colors" />
      </div>
    </Link>
  )
}
```

> Note: `Badge` currently takes a `variant` prop. If `Badge` does not support a `children` override and only renders fixed labels, replace the inline counts above with separate styled spans matching the project's badge style. Check `components/ui/Badge.tsx` first.

- [ ] **Step 2: Create the list page**

Path: `app/(admin)/admin/clientes/page.tsx`

```tsx
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { ClienteCard } from '@/components/admin/ClienteCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { Users } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Clientes' }

export default async function AdminClientesPage() {
  await requireAdmin()
  const supabase = await createClient()

  const { data: clientes } = await supabase
    .from('profiles')
    .select('id, email, full_name, company_name')
    .eq('role', 'cliente')
    .order('full_name', { ascending: true })

  // For each cliente, fetch summary stats in parallel.
  const summaries = await Promise.all(
    (clientes ?? []).map(async (c) => {
      const [ticketsRes, facturasRes, planRes] = await Promise.all([
        supabase
          .from('tickets')
          .select('id', { count: 'exact', head: true })
          .eq('cliente_id', c.id)
          .in('estado', ['abierto', 'en_progreso']),
        supabase
          .from('facturas')
          .select('id', { count: 'exact', head: true })
          .eq('cliente_id', c.id)
          .in('estado', ['pendiente', 'vencida']),
        supabase
          .from('cliente_planes')
          .select('planes(nombre)')
          .eq('cliente_id', c.id)
          .eq('estado', 'activo')
          .maybeSingle(),
      ])
      const planNombre =
        (planRes.data?.planes as { nombre: string } | null)?.nombre ?? null
      return {
        ...c,
        ticketsAbiertos: ticketsRes.count ?? 0,
        facturasPendientes: facturasRes.count ?? 0,
        planNombre,
      }
    })
  )

  return (
    <div className="animate-fade-in">
      <Header title="Clientes" subtitle="Listado completo de clientes registrados" />

      <div className="px-8 py-8">
        <div className="bg-dark-200 border border-dark-400 rounded-xl overflow-hidden">
          {summaries.length === 0 ? (
            <EmptyState
              icon={<Users size={22} />}
              title="Sin clientes"
              description="Aún no hay perfiles con rol 'cliente'. Crea uno desde Authentication → Users."
            />
          ) : (
            <div className="divide-y divide-dark-400">
              {summaries.map((c) => (
                <ClienteCard
                  key={c.id}
                  id={c.id}
                  fullName={c.full_name}
                  companyName={c.company_name}
                  email={c.email}
                  planNombre={c.planNombre}
                  ticketsAbiertos={c.ticketsAbiertos}
                  facturasPendientes={c.facturasPendientes}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Verify in browser**

Visit http://localhost:3000/admin/clientes.

Expected: empty state ("Sin clientes") because no profile has role 'cliente' yet — the only profile is admin. Task 16 will seed a demo cliente. For now, the empty state itself is the proof the page works.

- [ ] **Step 4: Commit**

```bash
git add app/(admin)/admin/clientes/page.tsx components/admin/ClienteCard.tsx
git commit -m "feat: add /admin/clientes list page"
```

---

## Task 9: `/admin/clientes/[id]` cliente detail

**Files:**
- Create: `app/(admin)/admin/clientes/[id]/page.tsx`

- [ ] **Step 1: Create the page**

Path: `app/(admin)/admin/clientes/[id]/page.tsx`

```tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { StatCard } from '@/components/ui/Card'
import { formatCurrency, formatDate, getDaysUntil } from '@/lib/utils'
import {
  FileText,
  MessageSquare,
  BarChart3,
  Crown,
  ArrowLeft,
  ArrowRight,
  Mail,
  Phone,
  Building2,
} from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClienteDetailPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .eq('role', 'cliente')
    .single()

  if (!cliente) notFound()

  const [facturasRes, ticketsRes, informesRes, planRes] = await Promise.all([
    supabase.from('facturas').select('id, estado, total').eq('cliente_id', id),
    supabase.from('tickets').select('id, estado').eq('cliente_id', id),
    supabase.from('informes').select('id, mes, anio, visitas').eq('cliente_id', id).order('anio', { ascending: false }).order('mes', { ascending: false }).limit(1),
    supabase.from('cliente_planes').select('*, planes(nombre)').eq('cliente_id', id).eq('estado', 'activo').maybeSingle(),
  ])

  const facturasPendientes = (facturasRes.data ?? []).filter((f) => f.estado === 'pendiente').length
  const facturasVencidas = (facturasRes.data ?? []).filter((f) => f.estado === 'vencida').length
  const ticketsAbiertos = (ticketsRes.data ?? []).filter((t) => t.estado === 'abierto' || t.estado === 'en_progreso').length
  const ultimoInforme = informesRes.data?.[0]
  const clientePlan = planRes.data
  const diasRenovacion = clientePlan ? getDaysUntil(clientePlan.fecha_renovacion) : null

  const subSecciones = [
    { href: `/admin/clientes/${id}/facturas`, label: 'Ver facturas', icon: FileText, count: facturasRes.data?.length ?? 0 },
    { href: `/admin/clientes/${id}/tickets`, label: 'Ver tickets', icon: MessageSquare, count: ticketsRes.data?.length ?? 0 },
    { href: `/admin/clientes/${id}/informes`, label: 'Ver informes', icon: BarChart3, count: informesRes.data?.length ?? 0 },
    { href: `/admin/clientes/${id}/plan`, label: 'Ver plan', icon: Crown, count: clientePlan ? 1 : 0 },
  ]

  return (
    <div className="animate-fade-in">
      <Header
        title={cliente.full_name ?? cliente.email}
        subtitle={cliente.company_name ?? cliente.email}
      />

      <div className="px-8 py-8 space-y-8">
        <Link
          href="/admin/clientes"
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          Volver a clientes
        </Link>

        {/* Datos de contacto */}
        <div className="bg-dark-200 border border-dark-400 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex items-center gap-3">
            <Mail size={14} className="text-gold/60 shrink-0" />
            <span className="text-sm text-white/70 truncate">{cliente.email}</span>
          </div>
          {cliente.phone && (
            <div className="flex items-center gap-3">
              <Phone size={14} className="text-gold/60 shrink-0" />
              <span className="text-sm text-white/70">{cliente.phone}</span>
            </div>
          )}
          {cliente.company_name && (
            <div className="flex items-center gap-3">
              <Building2 size={14} className="text-gold/60 shrink-0" />
              <span className="text-sm text-white/70 truncate">{cliente.company_name}</span>
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Facturas pendientes"
            value={facturasPendientes}
            sub={facturasVencidas > 0 ? `${facturasVencidas} vencidas` : 'Todo al día'}
            icon={<FileText size={16} />}
          />
          <StatCard
            label="Tickets abiertos"
            value={ticketsAbiertos}
            sub={ticketsAbiertos === 0 ? 'Sin incidencias' : 'Requieren atención'}
            icon={<MessageSquare size={16} />}
          />
          <StatCard
            label="Último informe"
            value={ultimoInforme ? `${ultimoInforme.visitas.toLocaleString('es-ES')} visitas` : '—'}
            sub={ultimoInforme ? `${['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][ultimoInforme.mes - 1]} ${ultimoInforme.anio}` : 'Sin informes'}
            icon={<BarChart3 size={16} />}
          />
          <StatCard
            label="Renovación del plan"
            value={diasRenovacion !== null ? `${diasRenovacion} días` : '—'}
            sub={clientePlan ? (clientePlan.planes as { nombre: string } | null)?.nombre ?? '—' : 'Sin plan'}
            icon={<Crown size={16} />}
          />
        </div>

        {/* Sub-secciones */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {subSecciones.map((sec) => {
            const Icon = sec.icon
            return (
              <Link
                key={sec.href}
                href={sec.href}
                className="bg-dark-200 border border-dark-400 rounded-xl px-5 py-4 flex items-center gap-3 hover:bg-dark-300 transition-colors group"
              >
                <Icon size={18} className="text-gold/60" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white">{sec.label}</p>
                  <p className="text-xs text-white/40">{sec.count} elemento{sec.count !== 1 ? 's' : ''}</p>
                </div>
                <ArrowRight size={14} className="text-white/30 group-hover:text-gold/60 transition-colors" />
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify**

Visit http://localhost:3000/admin/clientes/53101a80-70cb-46e7-9ec3-6a9faf416fd9

Expected: 404 page (because the admin user has role='admin', not 'cliente'). That's correct behaviour. After Task 16 seeds a demo cliente, this same URL pattern with the cliente's id will render the page.

- [ ] **Step 3: Commit**

```bash
git add app/(admin)/admin/clientes/[id]/page.tsx
git commit -m "feat: add /admin/clientes/[id] detail page"
```

---

## Task 10: `/admin/clientes/[id]/facturas`

**Files:**
- Create: `app/(admin)/admin/clientes/[id]/facturas/page.tsx`

- [ ] **Step 1: Create the page**

Path: `app/(admin)/admin/clientes/[id]/facturas/page.tsx`

```tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatCurrency, formatDateShort } from '@/lib/utils'
import { FileText, Download, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Facturas del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClienteFacturasPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('id', id)
    .eq('role', 'cliente')
    .single()
  if (!cliente) notFound()

  const { data: facturas } = await supabase
    .from('facturas')
    .select('*')
    .eq('cliente_id', id)
    .order('fecha_emision', { ascending: false })

  return (
    <div className="animate-fade-in">
      <Header
        title="Facturas"
        subtitle={`Cliente: ${cliente.full_name ?? cliente.email}`}
      />

      <div className="px-8 py-8 space-y-6">
        <Link
          href={`/admin/clientes/${id}`}
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al cliente
        </Link>

        <div className="bg-dark-200 border border-dark-400 rounded-xl overflow-hidden">
          {!facturas || facturas.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="Sin facturas"
              description="Este cliente aún no tiene facturas emitidas."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-dark-400">
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">Número</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">Concepto</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">Emisión</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">Vencimiento</th>
                    <th className="text-right px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">Total</th>
                    <th className="text-center px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">Estado</th>
                    <th className="px-6 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-400">
                  {facturas.map((f) => (
                    <tr key={f.id} className="hover:bg-dark-300 transition-colors">
                      <td className="px-6 py-4">
                        <span className="text-xs font-mono text-gold/70">{f.numero}</span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-medium text-white">{f.concepto}</p>
                      </td>
                      <td className="px-6 py-4 text-sm text-white/60">{formatDateShort(f.fecha_emision)}</td>
                      <td className="px-6 py-4 text-sm">
                        {f.fecha_vencimiento ? (
                          <span className={f.estado === 'vencida' ? 'text-red-400' : 'text-white/60'}>
                            {formatDateShort(f.fecha_vencimiento)}
                          </span>
                        ) : (
                          <span className="text-white/20">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right text-sm font-semibold text-white">{formatCurrency(f.total)}</td>
                      <td className="px-6 py-4 text-center"><Badge variant={f.estado} /></td>
                      <td className="px-6 py-4 text-right">
                        {f.pdf_url ? (
                          <a href={f.pdf_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-gold/60 hover:text-gold transition-colors">
                            <Download size={13} />
                            PDF
                          </a>
                        ) : (
                          <span className="text-xs text-white/20">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add app/(admin)/admin/clientes/[id]/facturas/page.tsx
git commit -m "feat: add /admin/clientes/[id]/facturas page"
```

---

## Task 11: `/admin/clientes/[id]/tickets`

**Files:**
- Create: `app/(admin)/admin/clientes/[id]/tickets/page.tsx`

- [ ] **Step 1: Create the page**

Path: `app/(admin)/admin/clientes/[id]/tickets/page.tsx`

```tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDate } from '@/lib/utils'
import { MessageSquare, ChevronRight, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Tickets del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

const categoriaLabels: Record<string, string> = {
  web: 'Web', facturacion: 'Facturación', tecnico: 'Técnico', diseno: 'Diseño', otro: 'Otro',
}

export default async function AdminClienteTicketsPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('id', id)
    .eq('role', 'cliente')
    .single()
  if (!cliente) notFound()

  const { data: tickets } = await supabase
    .from('tickets')
    .select('*')
    .eq('cliente_id', id)
    .order('created_at', { ascending: false })

  return (
    <div className="animate-fade-in">
      <Header
        title="Tickets"
        subtitle={`Cliente: ${cliente.full_name ?? cliente.email}`}
      />

      <div className="px-8 py-8 space-y-6">
        <Link
          href={`/admin/clientes/${id}`}
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al cliente
        </Link>

        <div className="bg-dark-200 border border-dark-400 rounded-xl overflow-hidden">
          {!tickets || tickets.length === 0 ? (
            <EmptyState
              icon={<MessageSquare size={22} />}
              title="Sin tickets"
              description="Este cliente aún no ha abierto tickets de soporte."
            />
          ) : (
            <div className="divide-y divide-dark-400">
              {tickets.map((t) => (
                <Link
                  key={t.id}
                  href={`/admin/tickets/${t.id}`}
                  className="flex items-center gap-4 px-6 py-5 hover:bg-dark-300 transition-colors group"
                >
                  <div className={`w-2 h-2 rounded-full shrink-0 ${
                    t.estado === 'abierto' ? 'bg-blue-400' :
                    t.estado === 'en_progreso' ? 'bg-purple-400' :
                    t.estado === 'resuelto' ? 'bg-emerald-400' : 'bg-white/20'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white group-hover:text-gold transition-colors truncate">
                          {t.asunto}
                        </p>
                        <div className="flex items-center gap-3 mt-1.5 text-xs text-white/30">
                          <span>{formatDate(t.created_at)}</span>
                          {t.categoria && <span>· {categoriaLabels[t.categoria]}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={t.prioridad} />
                        <Badge variant={t.estado} />
                        <ChevronRight size={14} className="text-white/20 group-hover:text-gold/40 transition-colors" />
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add app/(admin)/admin/clientes/[id]/tickets/page.tsx
git commit -m "feat: add /admin/clientes/[id]/tickets page"
```

---

## Task 12: `/admin/clientes/[id]/informes`

**Files:**
- Create: `app/(admin)/admin/clientes/[id]/informes/page.tsx`

- [ ] **Step 1: Create the page**

Path: `app/(admin)/admin/clientes/[id]/informes/page.tsx`

```tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatMonthYear } from '@/lib/utils'
import { BarChart3, Download, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Informes del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClienteInformesPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('id', id)
    .eq('role', 'cliente')
    .single()
  if (!cliente) notFound()

  const { data: informes } = await supabase
    .from('informes')
    .select('*')
    .eq('cliente_id', id)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false })

  return (
    <div className="animate-fade-in">
      <Header
        title="Informes"
        subtitle={`Cliente: ${cliente.full_name ?? cliente.email}`}
      />

      <div className="px-8 py-8 space-y-6">
        <Link
          href={`/admin/clientes/${id}`}
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al cliente
        </Link>

        <div className="bg-dark-200 border border-dark-400 rounded-xl overflow-hidden">
          {!informes || informes.length === 0 ? (
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="Sin informes"
              description="Este cliente aún no tiene informes mensuales publicados."
            />
          ) : (
            <div className="divide-y divide-dark-400">
              {informes.map((i) => (
                <div key={i.id} className="flex items-center justify-between px-6 py-5">
                  <div>
                    <p className="text-sm font-medium text-white capitalize">
                      {formatMonthYear(i.mes, i.anio)}
                    </p>
                    <div className="flex items-center gap-4 mt-1 text-xs text-white/40">
                      <span>{i.visitas.toLocaleString('es-ES')} visitas</span>
                      <span>{i.sesiones.toLocaleString('es-ES')} sesiones</span>
                      <span>{i.conversiones} conversiones</span>
                    </div>
                  </div>
                  {i.pdf_url && (
                    <a
                      href={i.pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-gold/60 hover:text-gold transition-colors"
                    >
                      <Download size={13} />
                      PDF
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add app/(admin)/admin/clientes/[id]/informes/page.tsx
git commit -m "feat: add /admin/clientes/[id]/informes page"
```

---

## Task 13: `/admin/clientes/[id]/plan`

**Files:**
- Create: `app/(admin)/admin/clientes/[id]/plan/page.tsx`

- [ ] **Step 1: Create the page**

Path: `app/(admin)/admin/clientes/[id]/plan/page.tsx`

```tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatDate, getDaysUntil } from '@/lib/utils'
import { Crown, Globe, Calendar, RefreshCw, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Plan del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClientePlanPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('id', id)
    .eq('role', 'cliente')
    .single()
  if (!cliente) notFound()

  const { data: clientePlan } = await supabase
    .from('cliente_planes')
    .select('*, planes(*)')
    .eq('cliente_id', id)
    .eq('estado', 'activo')
    .maybeSingle()

  const plan = clientePlan?.planes as {
    nombre: string
    descripcion: string | null
    precio_mensual: number
    max_webs: number
  } | null

  const diasRenovacion = clientePlan ? getDaysUntil(clientePlan.fecha_renovacion) : null

  return (
    <div className="animate-fade-in">
      <Header
        title="Plan"
        subtitle={`Cliente: ${cliente.full_name ?? cliente.email}`}
      />

      <div className="px-8 py-8 space-y-6">
        <Link
          href={`/admin/clientes/${id}`}
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al cliente
        </Link>

        {!clientePlan || !plan ? (
          <div className="bg-dark-200 border border-dark-400 rounded-xl p-12 text-center">
            <Crown size={22} className="text-white/20 mx-auto mb-4" />
            <h3 className="text-base font-semibold text-white/60">Sin plan activo</h3>
            <p className="text-sm text-white/30 mt-2">
              Asigna un plan a este cliente desde Supabase Studio (tabla <code className="text-gold/60">cliente_planes</code>).
            </p>
          </div>
        ) : (
          <div className="bg-dark-200 border border-gold/20 rounded-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-dark-300 to-dark-200 border-b border-gold/10 px-7 py-6">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Crown size={16} className="text-gold" />
                    <span className="text-xs text-gold/60 uppercase tracking-widest font-medium">Plan activo</span>
                  </div>
                  <h2 className="font-serif text-2xl font-bold text-white">{plan.nombre}</h2>
                  {plan.descripcion && <p className="text-sm text-white/40 mt-1">{plan.descripcion}</p>}
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold text-white">{formatCurrency(plan.precio_mensual)}</p>
                  <p className="text-xs text-white/30">/mes · IVA no incluido</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-dark-400">
              <div className="px-6 py-5">
                <div className="flex items-center gap-2 mb-1">
                  <Globe size={14} className="text-gold/60" />
                  <span className="text-xs text-white/40 uppercase tracking-wider">Webs activas</span>
                </div>
                <p className="text-xl font-bold text-white">
                  {clientePlan.webs_activas}
                  <span className="text-sm font-normal text-white/30"> / {plan.max_webs}</span>
                </p>
              </div>
              <div className="px-6 py-5">
                <div className="flex items-center gap-2 mb-1">
                  <Calendar size={14} className="text-gold/60" />
                  <span className="text-xs text-white/40 uppercase tracking-wider">Desde</span>
                </div>
                <p className="text-sm font-semibold text-white">{formatDate(clientePlan.fecha_inicio)}</p>
              </div>
              <div className="px-6 py-5">
                <div className="flex items-center gap-2 mb-1">
                  <RefreshCw size={14} className="text-gold/60" />
                  <span className="text-xs text-white/40 uppercase tracking-wider">Renovación</span>
                </div>
                <p className="text-sm font-semibold text-white">{formatDate(clientePlan.fecha_renovacion)}</p>
                {diasRenovacion !== null && <p className="text-xs text-white/30 mt-0.5">en {diasRenovacion} días</p>}
              </div>
            </div>

            <div className="px-7 py-5 border-t border-dark-400 flex items-center gap-3">
              <span className="text-xs text-white/40 uppercase tracking-wider">Estado:</span>
              <Badge variant={clientePlan.estado} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add app/(admin)/admin/clientes/[id]/plan/page.tsx
git commit -m "feat: add /admin/clientes/[id]/plan page"
```

---

## Task 14: Server actions for admin tickets

**Files:**
- Create: `app/actions/admin-tickets.ts`

- [ ] **Step 1: Create the actions file**

Path: `app/actions/admin-tickets.ts`

```ts
'use server'

import { createClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

const ESTADOS_VALIDOS = ['abierto', 'en_progreso', 'resuelto', 'cerrado'] as const
type Estado = typeof ESTADOS_VALIDOS[number]

export async function responderComoStaff(ticketId: string, formData: FormData) {
  const { userId } = await requireAdmin()
  const supabase = await createClient()

  const contenido = formData.get('contenido') as string
  if (!contenido?.trim()) {
    return { error: 'El mensaje no puede estar vacío.' }
  }

  const { data: ticket } = await supabase
    .from('tickets')
    .select('id, estado')
    .eq('id', ticketId)
    .single()

  if (!ticket) return { error: 'Ticket no encontrado.' }
  if (ticket.estado === 'cerrado') return { error: 'Este ticket está cerrado.' }

  const { error } = await supabase.from('ticket_mensajes').insert({
    ticket_id: ticketId,
    autor_id: userId,
    contenido: contenido.trim(),
    es_staff: true,
  })

  if (error) return { error: 'No se pudo enviar el mensaje.' }

  revalidatePath(`/admin/tickets/${ticketId}`)
  return { success: true }
}

export async function cambiarEstadoTicket(ticketId: string, formData: FormData) {
  await requireAdmin()
  const supabase = await createClient()

  const nuevoEstado = formData.get('estado') as string
  if (!ESTADOS_VALIDOS.includes(nuevoEstado as Estado)) {
    return { error: 'Estado inválido.' }
  }

  const { error } = await supabase
    .from('tickets')
    .update({ estado: nuevoEstado as Estado })
    .eq('id', ticketId)

  if (error) return { error: 'No se pudo actualizar el estado.' }

  revalidatePath(`/admin/tickets/${ticketId}`)
  return { success: true }
}
```

- [ ] **Step 2: TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add app/actions/admin-tickets.ts
git commit -m "feat: add admin server actions for tickets"
```

---

## Task 15: `/admin/tickets/[id]` detail with admin actions

**Files:**
- Create: `app/(admin)/admin/tickets/[id]/page.tsx`

- [ ] **Step 1: Create the page**

Path: `app/(admin)/admin/tickets/[id]/page.tsx`

```tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import {
  responderComoStaff,
  cambiarEstadoTicket,
} from '@/app/actions/admin-tickets'
import { formatDate } from '@/lib/utils'
import { ArrowLeft, User, Headphones } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Ticket' }

interface Props {
  params: Promise<{ id: string }>
}

const categoriaLabels: Record<string, string> = {
  web: 'Web', facturacion: 'Facturación', tecnico: 'Técnico', diseno: 'Diseño', otro: 'Otro',
}

export default async function AdminTicketDetailPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: ticket } = await supabase
    .from('tickets')
    .select('*, profiles!tickets_cliente_id_fkey(id, full_name, company_name, email)')
    .eq('id', id)
    .single()

  if (!ticket) notFound()

  const { data: mensajes } = await supabase
    .from('ticket_mensajes')
    .select('*, profiles(full_name, company_name)')
    .eq('ticket_id', id)
    .order('created_at', { ascending: true })

  const cliente = ticket.profiles as {
    id: string
    full_name: string | null
    company_name: string | null
    email: string
  } | null

  const responder = responderComoStaff.bind(null, id)
  const cambiarEstado = cambiarEstadoTicket.bind(null, id)
  const cerrado = ticket.estado === 'cerrado'

  return (
    <div className="animate-fade-in">
      <Header
        title={ticket.asunto}
        subtitle={`Cliente: ${cliente?.full_name ?? cliente?.email ?? '—'} · #${id.slice(0, 8).toUpperCase()}`}
      />

      <div className="px-8 py-8 max-w-3xl space-y-6">
        <Link
          href={cliente ? `/admin/clientes/${cliente.id}/tickets` : '/admin/clientes'}
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          Volver a tickets del cliente
        </Link>

        {/* Info del ticket */}
        <div className="bg-dark-200 border border-dark-400 rounded-2xl p-6">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <Badge variant={ticket.estado} />
            <Badge variant={ticket.prioridad} />
            {ticket.categoria && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border bg-dark-400/60 text-white/50 border-dark-600">
                {categoriaLabels[ticket.categoria]}
              </span>
            )}
          </div>
          <p className="text-sm text-white/60 leading-relaxed">{ticket.descripcion}</p>
          <p className="text-xs text-white/25 mt-4">
            Abierto el {formatDate(ticket.created_at)} · Última actualización {formatDate(ticket.updated_at)}
          </p>
        </div>

        {/* Cambiar estado */}
        <form action={cambiarEstado} className="bg-dark-200 border border-dark-400 rounded-xl p-5 flex items-center gap-4">
          <label htmlFor="estado" className="text-xs font-medium text-white/50 uppercase tracking-wider">
            Cambiar estado
          </label>
          <select
            id="estado"
            name="estado"
            defaultValue={ticket.estado}
            className="input-dark text-sm flex-1 max-w-xs"
          >
            <option value="abierto">Abierto</option>
            <option value="en_progreso">En progreso</option>
            <option value="resuelto">Resuelto</option>
            <option value="cerrado">Cerrado</option>
          </select>
          <button type="submit" className="btn-outline px-4 py-2 text-sm">
            Actualizar
          </button>
        </form>

        {/* Hilo de mensajes */}
        {mensajes && mensajes.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xs font-medium text-white/40 uppercase tracking-wider">Conversación</h2>
            {mensajes.map((msg) => {
              const isStaff = msg.es_staff
              const author = msg.profiles as { full_name: string | null } | null
              return (
                <div key={msg.id} className={`flex gap-4 ${isStaff ? 'flex-row' : 'flex-row-reverse'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    isStaff ? 'bg-gold-subtle border border-gold/20' : 'bg-dark-400 border border-dark-600'
                  }`}>
                    {isStaff
                      ? <Headphones size={14} className="text-gold" />
                      : <User size={14} className="text-white/40" />
                    }
                  </div>
                  <div className={`flex-1 max-w-lg ${isStaff ? '' : 'items-end'}`}>
                    <div className={`rounded-2xl px-5 py-4 ${
                      isStaff ? 'bg-dark-300 border border-gold/10 rounded-tl-sm' : 'bg-dark-400 border border-dark-600 rounded-tr-sm'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-xs font-medium ${isStaff ? 'text-gold' : 'text-white/60'}`}>
                          {isStaff ? 'Atelier Digital' : (author?.full_name ?? 'Cliente')}
                        </span>
                        <span className="text-xs text-white/25">{formatDate(msg.created_at)}</span>
                      </div>
                      <p className="text-sm text-white/80 leading-relaxed whitespace-pre-line">
                        {msg.contenido}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Form respuesta staff */}
        {!cerrado ? (
          <div className="bg-dark-200 border border-gold/20 rounded-2xl p-6">
            <h3 className="text-sm font-semibold text-gold mb-4 flex items-center gap-2">
              <Headphones size={14} />
              Responder como Atelier Digital (staff)
            </h3>
            <form action={responder} className="space-y-4">
              <textarea
                name="contenido"
                required
                rows={5}
                placeholder="Escribe tu respuesta para el cliente…"
                className="input-dark w-full resize-none"
              />
              <button type="submit" className="btn-gold px-6 py-2.5 text-sm">
                Enviar respuesta
              </button>
            </form>
          </div>
        ) : (
          <div className="text-center py-6">
            <p className="text-sm text-white/30">Este ticket está cerrado.</p>
          </div>
        )}
      </div>
    </div>
  )
}
```

> Note: the foreign-key alias `profiles!tickets_cliente_id_fkey(...)` assumes the FK is named `tickets_cliente_id_fkey` (Postgres default for `cliente_id uuid references public.profiles(id)`). If Supabase complains about ambiguity, replace with `profiles(...)` (it should resolve since there's only one FK from tickets to profiles).

- [ ] **Step 2: TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add app/(admin)/admin/tickets/[id]/page.tsx
git commit -m "feat: add /admin/tickets/[id] page with staff response and state change"
```

---

## Task 16: Demo cliente seed and end-to-end manual test

**Files:**
- Create: `supabase/seed-cliente-demo.sql` (no auto-applied; for manual run)

- [ ] **Step 1: Create a second user in Supabase Auth**

Open: https://supabase.com/dashboard/project/hvhapbtpiwukildbqmlb/auth/users

Click **Add user → Create new user**:
- Email: `cliente-demo@bulevar360.eu` (or any other you want)
- Password: pick one — write it down for the test
- ✅ Auto Confirm User

Click **Create user**. Copy the resulting user UUID — you'll need it.

- [ ] **Step 2: Create the seed file**

Path: `supabase/seed-cliente-demo.sql`

```sql
-- Replace with the UUID of the cliente-demo user created above
DO $$
DECLARE
  cliente_uuid uuid := '00000000-0000-0000-0000-000000000000'; -- CAMBIAR
  pro_id uuid;
  ticket1_id uuid;
BEGIN

UPDATE public.profiles SET
  full_name = 'Lucía García',
  company_name = 'Estudio Norte',
  phone = '+34 600 123 456'
WHERE id = cliente_uuid;

INSERT INTO public.facturas (cliente_id, numero, concepto, importe, iva, total, estado, fecha_emision, fecha_vencimiento) VALUES
  (cliente_uuid, 'F-2026-0042', 'Mantenimiento web — Abril 2026', 250, 52.5, 302.5, 'pendiente', current_date - 5, current_date + 25),
  (cliente_uuid, 'F-2026-0028', 'Mantenimiento web — Marzo 2026', 250, 52.5, 302.5, 'pagada', current_date - 35, current_date - 5),
  (cliente_uuid, 'F-2025-0312', 'Auditoría SEO técnico', 800, 168, 968, 'vencida', current_date - 95, current_date - 65);

INSERT INTO public.tickets (id, cliente_id, asunto, descripcion, estado, prioridad, categoria) VALUES
  (gen_random_uuid(), cliente_uuid, 'Error 500 al guardar producto', 'Desde ayer no puedo guardar productos en la tienda. Aparece un error 500.', 'abierto', 'alta', 'tecnico'),
  (gen_random_uuid(), cliente_uuid, 'Cambiar imagen del banner', 'Os adjunto la nueva imagen para la home.', 'abierto', 'media', 'diseno');

SELECT id INTO ticket1_id FROM public.tickets WHERE cliente_id = cliente_uuid AND asunto LIKE '%Error 500%' LIMIT 1;

INSERT INTO public.ticket_mensajes (ticket_id, autor_id, contenido, es_staff) VALUES
  (ticket1_id, cliente_uuid, 'Acabo de probar de nuevo y sigue fallando. Adjunto captura.', false);

INSERT INTO public.informes (cliente_id, titulo, mes, anio, visitas, sesiones, usuarios_nuevos, tasa_rebote, tiempo_medio_sesion, conversiones, resumen) VALUES
  (cliente_uuid, 'Informe Marzo 2026', 3, 2026, 18420, 22150, 12340, 42, 165, 87, 'El tráfico crece un 12% por la campaña de marca.');

SELECT id INTO pro_id FROM public.planes WHERE nombre = 'WebExpress Pro' LIMIT 1;
INSERT INTO public.cliente_planes (cliente_id, plan_id, webs_activas, fecha_inicio, fecha_renovacion, estado)
VALUES (cliente_uuid, pro_id, 2, current_date - 120, current_date + 22, 'activo');

END $$;
```

- [ ] **Step 3: Edit the UUID and run the seed**

Open `supabase/seed-cliente-demo.sql` and replace `00000000-0000-0000-0000-000000000000` on line 4 with the UUID copied in Step 1.

Then paste the file in the Supabase SQL Editor and click **Run**.

Expected: `Success. No rows returned.`

- [ ] **Step 4: End-to-end manual test**

In the browser (logged out, dev server running):

1. Visit http://localhost:3000 → redirected to `/login`.
2. Log in as `bulevar360@gmail.com`. **Expected:** redirected to `/admin`. AdminSidebar visible with **ADMIN** badge.
3. Click **Clientes** in the sidebar. **Expected:** the cliente-demo row appears with `2 ticket(s)` and `1 factura` badges (or whatever counts match).
4. Click on `Lucía García`. **Expected:** detail page with email/phone/company, 4 stat cards, 4 sub-section links.
5. Click **Ver tickets**. **Expected:** 2 tickets listed.
6. Click on the "Error 500" ticket. **Expected:** ticket detail. The message from the cliente shows on the right side (gris). The state-change form is visible. The respuesta-as-staff form is visible (gold border).
7. Type a response and submit. **Expected:** page reloads, your message appears as gold staff bubble on the left.
8. Change estado to `en_progreso` → click Actualizar. **Expected:** badge changes.
9. Logout. Log in as `cliente-demo@bulevar360.eu`. **Expected:** redirected to `/dashboard`, see only Lucía's data.
10. Open the ticket where you replied. **Expected:** the gold staff bubble appears with your reply. Estado shows `en_progreso`.
11. Try `/admin` directly while logged in as cliente-demo. **Expected:** redirected to `/dashboard`.

- [ ] **Step 5: RLS sanity check from REST**

Get the cliente's anon JWT (sign in as cliente-demo via curl/PowerShell), then attempt to read another row:

```powershell
$body = '{"email":"cliente-demo@bulevar360.eu","password":"YOUR_PASSWORD"}'
$apikey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh2aGFwYnRwaXd1a2lsZGJxbWxiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyOTg2NjIsImV4cCI6MjA5Mjg3NDY2Mn0.i_qn0Flhiv4-lrfdEyj1oZ63U5N2c-rO1zpAEO1gezQ"
$auth = Invoke-RestMethod -Uri "https://hvhapbtpiwukildbqmlb.supabase.co/auth/v1/token?grant_type=password" -Method POST -Headers @{ apikey = $apikey; "Content-Type" = "application/json" } -Body $body
$token = $auth.access_token
# Try to read all profiles (should only return cliente-demo's own row)
Invoke-RestMethod -Uri "https://hvhapbtpiwukildbqmlb.supabase.co/rest/v1/profiles?select=id,email,role" -Headers @{ apikey = $apikey; Authorization = "Bearer $token" }
```

Expected: returns 1 row only (cliente-demo). RLS confirmed.

- [ ] **Step 6: Commit**

```bash
git add supabase/seed-cliente-demo.sql
git commit -m "test: add cliente-demo seed and end-to-end smoke test"
```

---

## Self-review

**Spec coverage:**
- Schema migration (role + is_admin + RLS) → Task 1 ✓
- Type updates → Task 2 ✓
- `lib/auth.ts` helpers → Task 3 ✓
- Login & root redirect by role → Task 4 ✓
- AdminSidebar with ADMIN badge → Task 5 ✓
- `(admin)/layout.tsx` guard → Task 6 ✓
- `/admin` overview → Task 7 ✓
- `/admin/clientes` list with ClienteCard → Task 8 ✓
- `/admin/clientes/[id]` detail → Task 9 ✓
- 4 cliente sub-pages → Tasks 10-13 ✓
- Server actions for admin tickets → Task 14 ✓
- `/admin/tickets/[id]` with staff response + estado → Task 15 ✓
- E2E manual test plan → Task 16 ✓

**Out of scope (per spec):** create facturas/informes/planes from UI, global tickets inbox, edit profiles, promote admins from UI, email notifications. Not included — correct.

**Placeholder scan:** None found. All steps include the actual code or commands.

**Type consistency:**
- `getCurrentUserAndRole` and `requireAdmin` signatures consistent across tasks.
- `responderComoStaff(ticketId, formData)` and `cambiarEstadoTicket(ticketId, formData)` consistent between Task 14 (definition) and Task 15 (consumption via `.bind`).
- `Profile` type used in `lib/auth.ts` matches the updated `Database['public']['Tables']['profiles']['Row']` from Task 2.
