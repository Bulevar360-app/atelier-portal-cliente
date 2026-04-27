-- ============================================================
-- PORTAL ATELIER DIGITAL — Esquema completo de base de datos
-- Ejecutar en: Supabase Dashboard → SQL Editor
-- ============================================================

-- Extensiones necesarias
create extension if not exists "uuid-ossp";

-- ============================================================
-- TABLA: profiles
-- Extiende auth.users con datos del cliente
-- ============================================================
create table public.profiles (
  id            uuid references auth.users(id) on delete cascade primary key,
  email         text not null,
  full_name     text,
  company_name  text,
  avatar_url    text,
  phone         text,
  created_at    timestamptz default now() not null,
  updated_at    timestamptz default now() not null
);

-- ============================================================
-- TABLA: facturas
-- ============================================================
create table public.facturas (
  id                uuid    default uuid_generate_v4() primary key,
  cliente_id        uuid    references public.profiles(id) on delete cascade not null,
  numero            text    not null unique,
  concepto          text    not null,
  importe           numeric(10,2) not null,
  iva               numeric(10,2) not null default 0,
  total             numeric(10,2) not null,
  estado            text    not null check (estado in ('pagada', 'pendiente', 'vencida')),
  fecha_emision     date    not null,
  fecha_vencimiento date,
  pdf_url           text,
  notas             text,
  created_at        timestamptz default now() not null
);

-- ============================================================
-- TABLA: tickets (soporte)
-- ============================================================
create table public.tickets (
  id          uuid default uuid_generate_v4() primary key,
  cliente_id  uuid references public.profiles(id) on delete cascade not null,
  asunto      text not null,
  descripcion text not null,
  estado      text not null check (estado in ('abierto', 'en_progreso', 'resuelto', 'cerrado')) default 'abierto',
  prioridad   text not null check (prioridad in ('baja', 'media', 'alta', 'urgente')) default 'media',
  categoria   text check (categoria in ('web', 'facturacion', 'tecnico', 'diseno', 'otro')),
  created_at  timestamptz default now() not null,
  updated_at  timestamptz default now() not null
);

-- ============================================================
-- TABLA: ticket_mensajes
-- ============================================================
create table public.ticket_mensajes (
  id          uuid default uuid_generate_v4() primary key,
  ticket_id   uuid references public.tickets(id) on delete cascade not null,
  autor_id    uuid references public.profiles(id) on delete cascade not null,
  contenido   text not null,
  es_staff    boolean default false not null,
  created_at  timestamptz default now() not null
);

-- ============================================================
-- TABLA: informes (informes mensuales)
-- ============================================================
create table public.informes (
  id                   uuid    default uuid_generate_v4() primary key,
  cliente_id           uuid    references public.profiles(id) on delete cascade not null,
  titulo               text    not null,
  mes                  integer not null check (mes between 1 and 12),
  anio                 integer not null,
  visitas              integer default 0,
  sesiones             integer default 0,
  usuarios_nuevos      integer default 0,
  tasa_rebote          numeric(5,2),
  tiempo_medio_sesion  integer, -- en segundos
  conversiones         integer default 0,
  resumen              text,
  pdf_url              text,
  created_at           timestamptz default now() not null,
  unique (cliente_id, mes, anio)
);

-- ============================================================
-- TABLA: planes (catálogo de planes WebExpress)
-- ============================================================
create table public.planes (
  id              uuid    default uuid_generate_v4() primary key,
  nombre          text    not null,
  descripcion     text,
  precio_mensual  numeric(10,2) not null,
  max_webs        integer not null,
  caracteristicas jsonb,
  created_at      timestamptz default now() not null
);

-- ============================================================
-- TABLA: cliente_planes (plan activo de cada cliente)
-- ============================================================
create table public.cliente_planes (
  id               uuid default uuid_generate_v4() primary key,
  cliente_id       uuid references public.profiles(id) on delete cascade not null,
  plan_id          uuid references public.planes(id) not null,
  webs_activas     integer default 1,
  fecha_inicio     date not null,
  fecha_renovacion date not null,
  estado           text not null check (estado in ('activo', 'suspendido', 'cancelado')) default 'activo',
  notas            text,
  created_at       timestamptz default now() not null,
  updated_at       timestamptz default now() not null
);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- Cada cliente solo ve sus propios datos
-- ============================================================

alter table public.profiles       enable row level security;
alter table public.facturas        enable row level security;
alter table public.tickets         enable row level security;
alter table public.ticket_mensajes enable row level security;
alter table public.informes        enable row level security;
alter table public.planes          enable row level security;
alter table public.cliente_planes  enable row level security;

-- Profiles
create policy "Usuario ve su propio perfil"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Usuario actualiza su propio perfil"
  on public.profiles for update
  using (auth.uid() = id);

-- Facturas
create policy "Cliente ve sus propias facturas"
  on public.facturas for select
  using (auth.uid() = cliente_id);

-- Tickets
create policy "Cliente ve sus propios tickets"
  on public.tickets for select
  using (auth.uid() = cliente_id);

create policy "Cliente crea sus propios tickets"
  on public.tickets for insert
  with check (auth.uid() = cliente_id);

-- Ticket mensajes
create policy "Cliente ve mensajes de sus tickets"
  on public.ticket_mensajes for select
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_mensajes.ticket_id
        and t.cliente_id = auth.uid()
    )
  );

create policy "Cliente puede responder sus tickets"
  on public.ticket_mensajes for insert
  with check (
    auth.uid() = autor_id
    and exists (
      select 1 from public.tickets t
      where t.id = ticket_mensajes.ticket_id
        and t.cliente_id = auth.uid()
    )
  );

-- Informes
create policy "Cliente ve sus propios informes"
  on public.informes for select
  using (auth.uid() = cliente_id);

-- Planes (todos pueden ver el catálogo)
create policy "Todos pueden ver planes"
  on public.planes for select
  using (true);

-- Cliente planes
create policy "Cliente ve su plan activo"
  on public.cliente_planes for select
  using (auth.uid() = cliente_id);

-- ============================================================
-- TRIGGER: auto-crear perfil al registrar usuario
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- TRIGGER: updated_at automático
-- ============================================================
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.handle_updated_at();

create trigger tickets_updated_at
  before update on public.tickets
  for each row execute procedure public.handle_updated_at();

create trigger cliente_planes_updated_at
  before update on public.cliente_planes
  for each row execute procedure public.handle_updated_at();

-- ============================================================
-- DATOS DEMO: planes WebExpress
-- ============================================================
insert into public.planes (nombre, descripcion, precio_mensual, max_webs, caracteristicas)
values
  (
    'WebExpress Starter',
    'Ideal para pequeños negocios que empiezan su presencia digital.',
    49.00,
    1,
    '{"mantenimiento": true, "hosting": true, "ssl": true, "soporte_email": true, "actualizaciones": "mensuales", "copias_seguridad": "semanales"}'
  ),
  (
    'WebExpress Pro',
    'Para empresas que necesitan mayor control y múltiples proyectos.',
    99.00,
    3,
    '{"mantenimiento": true, "hosting": true, "ssl": true, "soporte_email": true, "soporte_telefono": true, "actualizaciones": "semanales", "copias_seguridad": "diarias", "informes_mensuales": true}'
  ),
  (
    'WebExpress Elite',
    'Solución premium para grandes empresas con requisitos avanzados.',
    199.00,
    10,
    '{"mantenimiento": true, "hosting": true, "ssl": true, "soporte_email": true, "soporte_telefono": true, "soporte_prioritario": true, "actualizaciones": "ilimitadas", "copias_seguridad": "diarias", "informes_mensuales": true, "seo_mensual": true, "gestor_dedicado": true}'
  );
