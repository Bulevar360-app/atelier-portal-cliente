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
drop policy if exists "Usuario ve su propio perfil o admin ve todos" on public.profiles;
create policy "Usuario ve su propio perfil o admin ve todos"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

-- facturas
drop policy if exists "Cliente ve sus propias facturas" on public.facturas;
drop policy if exists "Cliente ve sus propias facturas o admin ve todas" on public.facturas;
create policy "Cliente ve sus propias facturas o admin ve todas"
  on public.facturas for select
  using (auth.uid() = cliente_id or public.is_admin());

-- tickets
drop policy if exists "Cliente ve sus propios tickets" on public.tickets;
drop policy if exists "Cliente ve sus propios tickets o admin ve todos" on public.tickets;
create policy "Cliente ve sus propios tickets o admin ve todos"
  on public.tickets for select
  using (auth.uid() = cliente_id or public.is_admin());

-- ticket_mensajes
drop policy if exists "Cliente ve mensajes de sus tickets" on public.ticket_mensajes;
drop policy if exists "Cliente ve mensajes de sus tickets o admin ve todos" on public.ticket_mensajes;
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
drop policy if exists "Cliente ve sus propios informes o admin ve todos" on public.informes;
create policy "Cliente ve sus propios informes o admin ve todos"
  on public.informes for select
  using (auth.uid() = cliente_id or public.is_admin());

-- cliente_planes
drop policy if exists "Cliente ve su plan activo" on public.cliente_planes;
drop policy if exists "Cliente ve su plan activo o admin ve todos" on public.cliente_planes;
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
