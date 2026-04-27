-- ============================================================
-- Seed cliente-demo para testing del admin MVP
-- INSTRUCCIONES:
--   1. Crear usuario en Authentication → Users con email "cliente-demo@bulevar360.eu"
--      (o el que prefieras), marca Auto Confirm.
--   2. Copia el UUID del usuario recién creado.
--   3. Sustituye el UUID de la línea 13 por ese.
--   4. Pega este archivo en SQL Editor → Run.
-- ============================================================

DO $$
DECLARE
  cliente_uuid uuid := '00000000-0000-0000-0000-000000000000'; -- ⚠️ CAMBIAR por el UUID real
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
  (gen_random_uuid(), cliente_uuid, 'Error 500 al guardar producto', 'Desde ayer no puedo guardar productos en la tienda. Aparece un error 500. He probado en Chrome y Firefox.', 'abierto', 'alta', 'tecnico'),
  (gen_random_uuid(), cliente_uuid, 'Cambiar imagen del banner', 'Os adjunto la nueva imagen para la home — versión vertical para móvil.', 'abierto', 'media', 'diseno');

SELECT id INTO ticket1_id FROM public.tickets WHERE cliente_id = cliente_uuid AND asunto LIKE '%Error 500%' LIMIT 1;

INSERT INTO public.ticket_mensajes (ticket_id, autor_id, contenido, es_staff) VALUES
  (ticket1_id, cliente_uuid, 'Acabo de probar de nuevo y sigue fallando. Adjunto captura.', false);

INSERT INTO public.informes (cliente_id, titulo, mes, anio, visitas, sesiones, usuarios_nuevos, tasa_rebote, tiempo_medio_sesion, conversiones, resumen) VALUES
  (cliente_uuid, 'Informe Marzo 2026', 3, 2026, 18420, 22150, 12340, 42, 165, 87, 'El tráfico crece un 12% por la campaña de marca. Conversiones suben 18%.');

SELECT id INTO pro_id FROM public.planes WHERE nombre = 'WebExpress Pro' LIMIT 1;
INSERT INTO public.cliente_planes (cliente_id, plan_id, webs_activas, fecha_inicio, fecha_renovacion, estado)
VALUES (cliente_uuid, pro_id, 2, current_date - 120, current_date + 22, 'activo');

END $$;
