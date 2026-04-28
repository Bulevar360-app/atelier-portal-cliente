-- ============================================================
-- nota_admin: nota interna del admin sobre un cliente.
-- No se muestra en el portal cliente (filtrado en frontend).
-- Aplicar vía: Supabase Dashboard → SQL Editor → paste → Run
-- ============================================================

alter table public.profiles
  add column if not exists nota_admin text;
