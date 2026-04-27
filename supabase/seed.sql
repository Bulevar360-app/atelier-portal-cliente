-- ============================================================
-- SEED DE DATOS DEMO — Solo para desarrollo/testing
-- Ejecutar DESPUÉS de schema.sql
-- ============================================================
-- IMPORTANTE: Primero crea un usuario en Supabase Auth Dashboard
-- y reemplaza el UUID de abajo por el ID real del usuario.

-- Para crear el usuario demo: ve a Authentication > Users > Add user
-- Email: demo@atelierdigital.es | Password: Demo1234!

-- Sustituye este UUID por el ID real del usuario creado:
DO $$
DECLARE
  user_id uuid := '00000000-0000-0000-0000-000000000001'; -- CAMBIAR
  plan_starter_id uuid;
  ticket1_id uuid;
BEGIN

-- Actualizar perfil (el trigger ya lo habrá creado)
UPDATE public.profiles SET
  full_name = 'Carlos Martínez',
  company_name = 'Restaurante La Bodega',
  phone = '+34 912 345 678'
WHERE id = user_id;

-- Facturas
INSERT INTO public.facturas (cliente_id, numero, concepto, importe, iva, total, estado, fecha_emision, fecha_vencimiento)
VALUES
  (user_id, 'FAT-2025-001', 'Diseño web corporativa + identidad visual', 1800.00, 378.00, 2178.00, 'pagada', '2025-01-10', '2025-02-10'),
  (user_id, 'FAT-2025-002', 'Plan WebExpress Pro — Febrero 2025', 99.00, 20.79, 119.79, 'pagada', '2025-02-01', '2025-02-15'),
  (user_id, 'FAT-2025-003', 'Plan WebExpress Pro — Marzo 2025', 99.00, 20.79, 119.79, 'pagada', '2025-03-01', '2025-03-15'),
  (user_id, 'FAT-2025-004', 'Optimización SEO + Google My Business', 350.00, 73.50, 423.50, 'pendiente', '2025-03-10', '2025-04-10'),
  (user_id, 'FAT-2025-005', 'Plan WebExpress Pro — Abril 2025', 99.00, 20.79, 119.79, 'pendiente', '2025-04-01', '2025-04-15');

-- Tickets
INSERT INTO public.tickets (id, cliente_id, asunto, descripcion, estado, prioridad, categoria)
VALUES
  (gen_random_uuid(), user_id, 'Error 404 en página de contacto', 'Al hacer clic en el menú "Contacto" desde el móvil, aparece un error 404. Desde escritorio funciona bien.', 'resuelto', 'alta', 'web'),
  (gen_random_uuid(), user_id, 'Actualizar horario en la web', 'Necesito cambiar el horario de apertura. Ahora cerramos los lunes y abrimos hasta las 23h los viernes y sábados.', 'cerrado', 'baja', 'web');

SELECT id INTO ticket1_id FROM public.tickets WHERE cliente_id = user_id AND asunto LIKE '%horario%' LIMIT 1;

-- Mensaje en el ticket cerrado
INSERT INTO public.ticket_mensajes (ticket_id, autor_id, contenido, es_staff)
VALUES
  (ticket1_id, user_id, 'Necesito cambiar el horario de apertura urgentemente porque nos han salido en una guía y la info está desactualizada.', false);

-- Informe mensual
INSERT INTO public.informes (cliente_id, titulo, mes, anio, visitas, sesiones, usuarios_nuevos, tasa_rebote, tiempo_medio_sesion, conversiones, resumen)
VALUES (
  user_id,
  'Informe de rendimiento — Febrero 2025',
  2, 2025,
  1847, 2103, 612, 42.30, 187,
  23,
  'Febrero ha sido un mes muy positivo. El tráfico orgánico creció un 18% respecto a enero gracias a las mejoras SEO implementadas. La página de reservas es el punto de entrada más fuerte con 340 sesiones directas. Recomendamos añadir más fotos del local y del equipo para mejorar el tiempo de permanencia.'
);

-- Plan del cliente
SELECT id INTO plan_starter_id FROM public.planes WHERE nombre = 'WebExpress Pro' LIMIT 1;

INSERT INTO public.cliente_planes (cliente_id, plan_id, webs_activas, fecha_inicio, fecha_renovacion, estado)
VALUES (user_id, plan_starter_id, 1, '2025-01-15', '2026-01-15', 'activo');

END $$;
