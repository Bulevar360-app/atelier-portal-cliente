# Diseño: Admin invita a un cliente con email de bienvenida

**Fecha:** 2026-04-28
**Proyecto:** portal-atelier
**Estado:** aprobado por el usuario, pendiente de plan de implementación

---

## Contexto

Tras la entrega del rol Admin MVP (lectura + respuesta a tickets, ver `2026-04-27-admin-role-design.md`), el propietario sigue sin poder dar de alta nuevos clientes desde la UI. El flujo actual obliga a entrar a Supabase Studio, crear el usuario en `auth.users`, copiar el UUID, ejecutar SQL para rellenar `profiles` y, si el cliente compra un plan, insertar manualmente en `cliente_planes`. Inviable comercialmente cuando empiece a vender.

Esta es la primera de las cuatro features P0 priorizadas en la sesión del 2026-04-28 (crear clientes → emitir facturas → notificaciones email → crear informes).

## Objetivo

Permitir que un admin, desde una sola pantalla del backoffice, dé de alta a un nuevo cliente: cuenta de Auth, perfil pre-rellenado, plan asignado opcionalmente, y email de invitación enviado. El cliente recibe el email, fija su contraseña, y queda listo para usar el portal.

**NO** se incluye en este sprint:

- CRUD del catálogo de planes (queda para P1 #5; se trabaja con lo que esté seedeado en `planes`).
- Edición de datos del cliente tras invitarlo (admin no puede modificar nombre/empresa/teléfono después).
- Cambio de plan o fechas tras la creación.
- Audit log de quién invitó a quién (queda para P2 #10).
- Notificaciones email post-creación distintas del invite (esas son P0 #3, feature aparte).

## Decisiones tomadas

| # | Pregunta | Elegido | Descartado |
|---|---|---|---|
| 1 | ¿Cómo se manda el email de invitación? | Supabase Auth `inviteUserByEmail` (built-in) | Resend custom + tabla `invitations` propia |
| 2 | ¿Qué campos pide el formulario? | Email + nombre + empresa + teléfono + plan opcional + nota interna | Solo email; o estándar sin plan |
| 3 | ¿Cómo se ven las invitaciones pendientes? | Lista única en `/admin/clientes` con badge "Invitación pendiente" | Dos secciones separadas; ruta aparte `/admin/invitaciones` |
| 4 | ¿Acciones sobre invitaciones pendientes? | Reenviar + Cancelar (con confirmación) | Solo reenviar; reenviar+editar+cancelar |

## Arquitectura

### Flujo

```
[Admin] /admin/clientes
        ↓ click "Invitar cliente"
        /admin/clientes/nuevo
        ↓ submit formulario
        Server action invitarCliente(formData)
          1. supabase.auth.admin.inviteUserByEmail(email, {
               redirectTo: `${origin}/accept-invite`,
               data: { full_name, company_name, phone }
             })
          2. UPDATE profiles SET full_name=, company_name=, phone=
             WHERE id = newUser.id
          3. (si plan_id) INSERT cliente_planes (cliente_id, plan_id,
                estado='activo', fecha_inicio=hoy, fecha_renovacion=hoy+30d)
        ↓
        Redirect /admin/clientes con flash "Invitación enviada a {email}"

[Cliente] recibe email → click link → /accept-invite#access_token=...
        Página pública. Espera evento PASSWORD_RECOVERY o sesión activa.
        Pide nueva contraseña + confirmación.
        ↓ submit
        supabase.auth.updateUser({ password })
        ↓
        router.push('/dashboard')

[Admin] vuelve a /admin/clientes
        Lista mezcla activos y pendientes.
        Pendientes: badge ámbar "Invitación pendiente" + acciones
                    "Reenviar" (server action) y "Cancelar" (con confirm).
```

### Archivos

| Archivo | Tipo | Propósito |
|---|---|---|
| `lib/supabase/admin.ts` | nuevo | `createAdminClient()` con `SUPABASE_SERVICE_ROLE_KEY`. Server-only. Throws si se usa fuera de server context. |
| `app/actions/admin-clientes.ts` | nuevo | Server actions: `invitarCliente`, `reenviarInvitacion`, `cancelarInvitacion`. Todas envueltas en `requireAdmin()`. |
| `app/(admin)/admin/clientes/nuevo/page.tsx` | nuevo | Formulario invitación. Server component que carga catálogo de planes, render de Client Component con form + action. |
| `app/(auth)/accept-invite/page.tsx` | nuevo | Página pública. Client Component. Sigue patrón de `/reset-password` (escucha `onAuthStateChange`, llama `updateUser`). Tras éxito redirige a `/dashboard`. |
| `app/(admin)/admin/clientes/page.tsx` | modificar | Llamar también a `auth.admin.listUsers()` para detectar pendientes. Ordenar pendientes primero. |
| `components/admin/ClienteCard.tsx` | modificar | Render condicional: si pendiente, muestra badge + acciones reenviar/cancelar; si activo, sigue siendo link al detalle. |
| `middleware.ts` | modificar | Añadir `/accept-invite` a `isPublicRoute`. |

### Server actions (firma)

```ts
// app/actions/admin-clientes.ts

export async function invitarCliente(formData: FormData): Promise<
  | { success: true; userId: string }
  | { error: string }
>
// Inputs: email, full_name, company_name?, phone?, plan_id?, nota_interna?
// Side effects: invita en Supabase Auth, actualiza profile, asigna plan si aplica.
// revalidatePath('/admin/clientes')

export async function reenviarInvitacion(userId: string): Promise<
  | { success: true }
  | { error: string }
>
// Llama a inviteUserByEmail otra vez. Falla si el usuario ya está confirmado.

export async function cancelarInvitacion(userId: string): Promise<
  | { success: true }
  | { error: string }
>
// auth.admin.deleteUser(userId). Borra en cascada profile y cliente_planes
// gracias a las FKs ON DELETE CASCADE existentes.
// Falla si el usuario ya tiene last_sign_in_at != null (ya activado).
```

### Modelo de datos

No se crea ninguna tabla nueva. Se usan las existentes:

- `auth.users` — la fuente de verdad sobre estado de invitación. Campos relevantes: `email`, `invited_at`, `confirmed_at`, `last_sign_in_at`.
- `public.profiles` — fila auto-creada por el trigger existente `on_auth_user_created` (verificado en `supabase/schema.sql`) al hacer `inviteUserByEmail`. La server action la **actualiza** con `full_name`, `company_name`, `phone`, `nota_admin`. El trigger ya guarda `email` y `full_name` (si viene en metadata), pero re-actualizamos por consistencia y para añadir los campos extra.
- `public.cliente_planes` — fila insertada solo si el admin eligió plan en el formulario.
- `public.planes` — solo lectura. Read-only desde el form.

#### Detección de "pendiente"

Un cliente es **pendiente** si `auth.users.last_sign_in_at IS NULL` AND `auth.users.confirmed_at IS NULL`. Una vez el cliente fija contraseña, ambos se rellenan.

### RLS

Las server actions usan `createAdminClient()` (service_role), que bypassa RLS. La página `/admin/clientes/nuevo` y los handlers están protegidos por `requireAdmin()`.

No se añaden ni modifican policies en esta feature.

### Validación del formulario

- `email`: requerido, formato email, lowercase + trim antes de pasar a Supabase.
- `full_name`: requerido, 2-100 caracteres.
- `company_name`: opcional, 2-100 caracteres.
- `phone`: opcional, 6-20 caracteres (no validamos formato internacional, dejamos al admin).
- `plan_id`: opcional, debe existir en `planes` y estar activo.
- `nota_interna`: opcional, max 500 caracteres. Se guarda en `profiles.nota_admin` (columna nueva — ver "Cambios de schema").

### Errores manejados

| Caso | Mensaje al admin |
|---|---|
| Email vacío o inválido | "Introduce un email válido" |
| Email ya registrado en `auth.users` | "Este email ya está dado de alta. Búscalo en la lista de clientes." |
| Plan no existe / inactivo | "El plan seleccionado ya no está disponible. Recarga la página." |
| Supabase error desconocido (red, etc.) | "No se pudo crear el cliente. Inténtalo de nuevo." |
| Cancelar invitación de usuario ya confirmado | "Este cliente ya ha activado su cuenta. Para eliminarlo, contacta a soporte." |

## Cambios de schema

Una sola columna nueva:

```sql
alter table public.profiles
  add column if not exists nota_admin text;
-- nota interna del admin sobre el cliente; no la ve el cliente
```

Y una policy nueva para que el cliente NO pueda leerla en su propio perfil (por simplicidad, lo restringimos a admins):

```sql
-- nota_admin solo la lee el admin, vía RLS implícito al hacer SELECT *.
-- Como ya tenemos policy "Usuario ve su propio perfil o admin ve todos",
-- el cliente la verá si hace SELECT *. Para ocultarla, en lugar de tocar
-- RLS, en el código del cliente NUNCA haremos SELECT con `nota_admin`.
-- Es aceptable porque el cliente no tiene UI para eso.
-- Si se necesitase ocultarla a nivel BD, sería una segunda capa: GRANT
-- col-level. Out-of-scope.
```

(Decisión consciente: simplicidad ahora > defensa en profundidad. Si en el futuro se filtra, se añade column-level grant o vista filtrada.)

## Configuración manual en Supabase Dashboard

Necesario antes de poder probar la feature en producción:

1. **Authentication → URL Configuration → Redirect URLs**: añadir
   - `http://localhost:3000/accept-invite` (desarrollo)
   - `https://<dominio-prod>/accept-invite` (cuando se despliegue)
   - El URL existente para reset-password ya está; este es adicional.

2. **Authentication → Email Templates → Invite user**: personalizar el copy y el branding. Plantilla sugerida:

   - Subject: `Has sido invitado a tu portal Atelier Digital`
   - Body HTML: incluir logotipo (texto "Atelier Digital" con Orbitron), texto de bienvenida, botón verde con `{{ .ConfirmationURL }}`, footer con email de soporte.

3. **(Opcional, recomendado >30 invitaciones/hora)** Authentication → SMTP Settings: configurar Resend o Sendgrid SMTP propio.

## Mock mode

Las server actions deben funcionar en `NEXT_PUBLIC_MOCK_MODE=true` sin intentar conectar a Supabase real. Estrategia: cada action chequea `isMockMode()` al inicio y, si es `true`, retorna `{ success: true }` sin side effects (o un fake ID en `invitarCliente`). No es necesario que el mock client implemente la API `auth.admin.*`. La feature queda usable en local sin Supabase real para probar la UI.

`auth.admin.listUsers()` (consumido por `/admin/clientes` para detectar pendientes) se mockea retornando array vacío en mock mode → todos los clientes mock aparecen como activos.

## Tests

Manual smoke test (no se añaden tests automatizados en este sprint):

1. Login como admin → `/admin/clientes/nuevo`
2. Rellenar formulario completo (con plan)
3. Submit → ver redirect + toast
4. Comprobar en `auth.users` que el usuario está creado e `invited_at` está
5. Comprobar en `profiles` que full_name, company_name, phone, nota_admin están
6. Comprobar en `cliente_planes` que la fila existe con estado='activo'
7. Comprobar en email del invitado que el mensaje llega
8. Click en email → caer en `/accept-invite` → fijar password → entrar a `/dashboard` con perfil pre-rellenado
9. Volver al admin → la lista ya muestra al cliente como activo (sin badge pendiente)
10. Repetir flujo SIN aceptar invite → admin ve badge "pendiente" → "Reenviar" funciona → "Cancelar" pide confirmación y elimina.

## Riesgos y mitigaciones

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| Service role key se filtra al cliente | Baja (server-only client) | `lib/supabase/admin.ts` solo se importa desde server actions / route handlers; usar `import 'server-only'` para que el bundler falle si se mete en un Client Component. |
| Supabase rate limit en SMTP por defecto | Media | Documentado: configurar SMTP propio si ritmo > 30/h. |
| Usuario invitado no recibe el email (spam) | Alta | Acción "Reenviar" + nota en UI sugiriendo revisar spam. |
| Dropdown de planes vacío bloquea creación | Baja | El campo plan es opcional. Sin planes en BD el campo se oculta. |
| Email de invitación caduca | Media | Documentado en email template. Admin puede reenviar. |

## Out-of-scope explícito

- **Crear/editar planes desde admin** — P1 #5. El catálogo es read-only desde esta feature.
- **Editar datos del cliente tras invitarlo** — futura P1.
- **Audit log de quién invitó** — P2 #10. Si en el futuro se añade, la columna `profiles.invitado_por uuid references profiles(id)` cubre la mayoría del caso.
- **Custom email templates por idioma** — P3, i18n.
- **Webhook hacia CRM externo cuando se crea cliente** — P3, integraciones.
