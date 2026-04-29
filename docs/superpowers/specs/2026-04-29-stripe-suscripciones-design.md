# Stripe Subscriptions — Design Spec

**Fecha:** 2026-04-29
**Autor:** Brainstorming session (admin: bulevar360@gmail.com)
**Estado:** Approved (pending plan)

## Goal

Permitir que el portal-atelier cobre suscripciones mensuales recurrentes a clientes vía Stripe. Admin y cliente pueden gestionar la suscripción (cambio de plan, cancelación, actualización de tarjeta). Onboarding fuerza la introducción de tarjeta antes del primer acceso al dashboard.

## Non-goals

- Generar facturas fiscales con IVA — el usuario las emite aparte (Holded / FacturaScripts / etc.). El portal solo refleja "cobrado/fallido".
- Soporte para múltiples planes simultáneos por cliente. 1 cliente = 1 suscripción activa.
- Trial period gratuito — todos los clientes pagan desde el día 1.
- Stripe Tax — IVA gestionado fuera del portal.
- Soporte multi-moneda — todo en EUR.
- UI para que admin edite el catálogo de planes — sigue editándose en Supabase Studio + Stripe Dashboard manualmente.

## Decisiones clave

| Tema | Elección |
|---|---|
| Procesador | Stripe (no Redsys, no Mollie) |
| Modelo de cobro | Auto-cobro mensual recurrente |
| Roles | Admin + cliente (Customer Portal) |
| IVA | Externalizado — usuario emite facturas aparte |
| Onboarding | Forzado en primer login (`/onboarding/payment`) |
| Cambio de plan | Al final del periodo (sin prorrateo) |
| Cobro fallido | Stripe Smart Retries + suspender al fallo definitivo |
| Trial | Sin trial period |
| Moneda y locale | EUR, `locale='es'` en Checkout y Customer |

## Arquitectura

**Patrón:** Stripe = source of truth para billing; Supabase guarda solo referencias y cache mínima.

```
┌──────────────────────────┐
│ Cliente browser          │
│ - /accept-invite         │
│ - /onboarding/payment    │ ────► /api/stripe/checkout-session ────► Stripe Checkout
│ - /dashboard/plan        │ ────► /api/stripe/customer-portal  ────► Stripe Portal
└──────────────────────────┘                                              │
                                                                          │
┌──────────────────────────┐                                              │
│ Admin browser            │                                              │
│ /admin/clientes/[id]/plan│ ────► server actions ──► Stripe API          │
└──────────────────────────┘                                              │
                                                                          ▼
┌──────────────────────────────────────────────────────────────────┐
│ Stripe events                                                     │
│ - checkout.session.completed                                      │
│ - invoice.payment_succeeded / failed                              │
│ - customer.subscription.updated / deleted                         │
└──────────────────────────────────────────────────────────────────┘
                              │
                              ▼
                /api/stripe/webhook ──► UPSERT cliente_planes
                                        Idempotencia vía stripe_webhook_events
```

## Schema changes

Migration única: `supabase/migrations/2026-04-29-stripe-suscripciones.sql`.

```sql
-- profiles: identifica al cliente en Stripe
alter table profiles
  add column stripe_customer_id text unique;

-- planes: identifica el Price en Stripe (admin pega el price_id manualmente)
alter table planes
  add column stripe_price_id text unique;

-- cliente_planes: cache de Stripe Subscription
alter table cliente_planes
  add column stripe_subscription_id text unique,
  add column current_period_end timestamptz,
  add column cancel_at_period_end boolean default false,
  add column payment_status text;
-- payment_status: 'active' | 'past_due' | 'canceled' | 'unpaid'

-- idempotencia de webhook
create table stripe_webhook_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);
```

**Mapeo de columnas existentes en `cliente_planes`:**

- `fecha_inicio` → conservada, NO se actualiza por webhook.
- `fecha_renovacion` → **deprecada**. La UI cambia a leer `current_period_end`. La columna se mantiene en BD por compatibilidad pero no se escribe nuevo. Eliminación en migration futura.
- `estado` ('activo'|'inactivo'|'cancelado') → derivado del webhook a partir de `payment_status`.
- `notas` → sin cambios. Sigue siendo nota interna del admin.

## Components & rutas

### Nuevas rutas cliente
- `app/(auth)/onboarding/payment/page.tsx` — server component. Muestra plan asignado + botón "Pagar y activar".
- `app/(auth)/onboarding/payment/success/page.tsx` — landing tras Stripe Checkout. Polea `cliente_planes.payment_status` cada 2s durante 30s; cuando `=active` redirige a `/dashboard`.

### Nuevas API routes
- `app/api/stripe/checkout-session/route.ts` — POST. Crea Stripe Customer si no existe (guarda en profiles), crea Checkout Session con success_url=`/onboarding/payment/success`, cancel_url=`/onboarding/payment`. Devuelve URL.
- `app/api/stripe/customer-portal/route.ts` — POST. Crea Portal Session firmada con configuration ID que tiene `proration_behavior='none'` y `cancellation_mode='at_period_end'`. Devuelve URL.
- `app/api/stripe/webhook/route.ts` — POST. Verifica firma con `STRIPE_WEBHOOK_SECRET`. Despacha eventos con UPSERT idempotente.

### Nuevos server actions
- `app/actions/admin-suscripcion.ts`:
  - `cambiarPlan(clienteId, nuevoPriceId)` → `stripe.subscriptions.update({proration_behavior:'none', items:[{price:nuevoPriceId}]})` con idempotency key.
  - `cancelarAlFinalPeriodo(clienteId)` → `subscriptions.update({cancel_at_period_end:true})`.
  - `cancelarInmediato(clienteId)` → `subscriptions.cancel()`.
  - `reactivarSuscripcion(clienteId)` → si `cancel_at_period_end=true`, llama `subscriptions.update({cancel_at_period_end:false})`. Si sub ya borrada, devuelve error pidiendo iniciar nueva.

### Rutas modificadas
- `app/(admin)/admin/clientes/[id]/plan/page.tsx` — añade controles de gestión: select de planes, botones cancel/reactivar/cambiar, muestra `payment_status`, muestra "Visa •••• 4242" leído de Stripe.
- `app/(admin)/admin/clientes/nuevo/page.tsx` + `InvitarClienteForm.tsx` — `plan_id` pasa de opcional a obligatorio. Solo aparecen planes con `stripe_price_id != null`.
- `app/actions/admin-clientes.ts` — `invitarCliente` valida `plan_id` requerido y rechaza si null o si plan no tiene `stripe_price_id`. `cancelarInvitacion` añade llamada `stripe.customers.del(stripe_customer_id)` antes de `auth.admin.deleteUser`.
- `middleware.ts` — añade chequeo: si user es cliente y no tiene `cliente_planes.payment_status='active'` (ni `'past_due'`), redirige a `/onboarding/payment` desde cualquier ruta protegida. Excepción: `/onboarding/payment` y `/api/stripe/*` pasan siempre.
- `app/(dashboard)/plan/page.tsx` — banner persistente si `payment_status='past_due'` con CTA al Customer Portal. Botón "Gestionar suscripción" → redirect a Customer Portal. Lee `current_period_end` en lugar de `fecha_renovacion`.
- `lib/supabase/mock.ts` — stubs de Stripe para que mock-mode siga compilando.

### Nuevo módulo
- `lib/stripe.ts` — `import 'server-only'`. Inicializa `Stripe` con `STRIPE_SECRET_KEY`, `apiVersion` fija. Exporta `getStripe()`.

### Variables de entorno

```
STRIPE_SECRET_KEY=sk_test_…
STRIPE_WEBHOOK_SECRET=whsec_…
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…
STRIPE_PORTAL_CONFIGURATION_ID=bpc_…   # Configuration creada manualmente con prorate=none + cancel=at_period_end
```

## Data flow

### Flujo 1 — Onboarding nuevo cliente

```
admin invita (plan_id obligatorio)
  → email cliente con link
  → cliente fija password en /accept-invite
  → middleware detecta payment_status != 'active' → redirige /onboarding/payment
  → muestra plan asignado + botón "Pagar y activar"
  → POST /api/stripe/checkout-session
       crea Stripe Customer si stripe_customer_id IS NULL
       guarda stripe_customer_id en profiles
       crea Checkout Session (mode=subscription, line_items=[{price:plan.stripe_price_id, quantity:1}])
       success_url=/onboarding/payment/success?cs_id={CHECKOUT_SESSION_ID}
       cancel_url=/onboarding/payment
       responde URL
  → cliente paga en Stripe Checkout
  → Stripe redirige a /onboarding/payment/success
  → success page polea cliente_planes.payment_status cada 2s
  → mientras: webhook recibe checkout.session.completed
       UPSERT cliente_planes (stripe_subscription_id, current_period_end, payment_status='active', estado='activo')
  → polea detecta active → redirect /dashboard
```

### Flujo 2 — Renovación mensual

Stripe cobra en `current_period_end` → webhook `invoice.payment_succeeded` → UPDATE `current_period_end` y `payment_status='active'`. Sin UI involucrada.

### Flujo 3 — Cambio de plan

Admin: `cambiarPlan` server action → `stripe.subscriptions.update({proration_behavior:'none', items:[{id:item_id, price:nuevoPriceId}]})`.
Cliente: Customer Portal con configuration que ya tiene `proration_behavior='none'`.

Ambos disparan `customer.subscription.updated` → UPDATE `cliente_planes`.

Stripe maneja el switch real al final del periodo. La UI muestra "Cambio programado a [Plan X] el DD/MM" leyendo `pending_update` o `schedule` de la subscription al hidratar.

### Flujo 4 — Cancelación al final del periodo

Action → `subscriptions.update({cancel_at_period_end:true})` → webhook `customer.subscription.updated` → `cliente_planes.cancel_at_period_end=true`. Cliente sigue accediendo hasta `current_period_end`. En esa fecha Stripe borra la sub → webhook `customer.subscription.deleted` → `payment_status='canceled'`, `estado='inactivo'`. Próximo login bloqueado.

### Flujo 5 — Cancelación inmediata (solo admin)

Action → `subscriptions.cancel()` con confirm UI → webhook `customer.subscription.deleted` → `payment_status='canceled'`. Bloqueo instantáneo en siguiente request.

### Flujo 6 — Smart Retries y suspensión

Stripe falla cobro → webhook `invoice.payment_failed` → `payment_status='past_due'`. Cliente sigue accediendo (gracia) con banner persistente. Stripe envía emails de Smart Retries. Tras 3 fallos finales, Stripe cancela sub → webhook `customer.subscription.deleted` → `payment_status='unpaid'`, bloqueo.

### Flujo 7 — Eliminación total (admin)

`cancelarInvitacion` extendido: si `stripe_customer_id IS NOT NULL`, llama `stripe.customers.del()` antes de `auth.admin.deleteUser`. CASCADE limpia el resto.

## Error handling

### Webhook
- **Firma inválida** → 400. Stripe no reintenta los 4xx (excepto 408/429).
- **Excepción interna** → 500 + log. Stripe reintenta con backoff (~3 días). Idempotencia hace que sea seguro.
- **Evento desconocido** → 200 sin error. Solo procesamos los 5 listados.
- **Eventos en orden inesperado** → handlers usan UPSERT en `cliente_planes (stripe_subscription_id)`, idempotentes y order-independent.
- **Mismo event.id 2 veces** → primera vez UPSERT en `stripe_webhook_events`; segunda vez detecta conflict y devuelve 200 sin re-aplicar.

### Server actions y API routes
- **Stripe API timeout/down** → action devuelve `{error:"Servicio de pagos temporalmente no disponible"}`. NO crea filas locales si Stripe falla.
- **Plan con `stripe_price_id=null`** → `/onboarding/payment` muestra "Plan no configurado, contacta soporte". `cambiarPlan` rechaza antes de llamar Stripe.
- **Plan eliminado en Stripe pero referenciado en local** → Checkout/Update lanza error de Stripe → traducir a "Plan no disponible. El admin debe reasignar."
- **Idempotency keys** → todas las llamadas mutación a Stripe usan key `${action}-${clienteId}-${timestamp_redondeado_minuto}`.

### Edge cases UX
- **Cliente abandona Stripe Checkout** → Session expira en 24h. Próximo login → middleware redirige otra vez. Mismo flujo se reinicia.
- **Webhook llega tarde a la success page** → polling 2s × 30s. Tras 30s muestra "Pago en proceso, refresca en unos minutos" con botón manual.
- **Cliente con `payment_status=past_due`** → SIGUE accediendo. Banner persistente con CTA al Portal para actualizar tarjeta.
- **Cliente cancela y se arrepiente** → Customer Portal o admin pueden reactivar mientras `cancel_at_period_end=true` y aún en periodo activo. Tras `subscription.deleted`, NO hay reactivación; debe iniciar nuevo Checkout.

## Testing & validación

Sin infra de tests automatizados. Validación = smoke list manual con Stripe Test Mode.

### Setup local

```bash
# 1) Forwarding de webhooks local
stripe listen --forward-to localhost:3000/api/stripe/webhook
# Imprime whsec_… → pegar en .env.local como STRIPE_WEBHOOK_SECRET

# 2) Test cards
# 4242 4242 4242 4242 → cobra OK
# 4000 0000 0000 0341 → declined
# 4000 0027 6000 3184 → fuerza 3DS
```

### Smoke test list (14 casos)

1. Admin invita cliente con plan → email llega, /accept-invite redirige a /onboarding/payment.
2. Cliente paga con 4242 → Checkout OK, /success polea, redirige a /dashboard.
3. DB: `cliente_planes` tiene `stripe_subscription_id`, `current_period_end`, `payment_status='active'`.
4. Cliente click "Gestionar suscripción" → Stripe Customer Portal carga.
5. Cliente cambia plan en Portal → "Cambio programado para DD/MM" en UI.
6. Admin "Cancelar al final del periodo" → `cancel_at_period_end=true`, cliente sigue accediendo.
7. Forzar `subscription.deleted` (Stripe CLI) → `payment_status='canceled'`, middleware bloquea.
8. Cliente paga con 4000…0341 → Checkout error, sin cambios en BD.
9. Forzar `invoice.payment_failed` → `payment_status='past_due'`, banner.
10. 3 fallos → sub cancelada, `payment_status='unpaid'`, bloqueo.
11. Admin "Cancelar inmediato" → bloqueo instantáneo.
12. Admin "Eliminar cliente" → Stripe Customer + auth.user borrados.
13. Idempotencia webhook: `stripe events resend evt_…` → segundo intento no-op.
14. Mock mode → Stripe nunca llamado, UI con stubs.

### Tests de regresión del invite flow existente

- `invitarCliente` con `plan_id=null` → rechazo claro "Plan obligatorio".
- `cancelarInvitacion` con `stripe_customer_id` set → borra también en Stripe.

## Manual setup en Stripe Dashboard (paso del usuario)

Antes de poder probar, el admin debe:

1. **Crear cuenta Stripe** (si no existe) y completar onboarding (datos fiscales, IBAN).
2. **API Keys** → copiar Test mode `Secret key` y `Publishable key` a `.env.local`.
3. **Webhook endpoint** → Developers → Webhooks → Add endpoint → URL `https://<dominio>/api/stripe/webhook` (en local, usa `stripe listen`). Eventos a suscribir:
   - `checkout.session.completed`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   Copiar el signing secret a `.env.local` como `STRIPE_WEBHOOK_SECRET`.
4. **Customer Portal Configuration** → Settings → Billing → Customer portal → Create configuration:
   - Subscriptions → Allow customers to switch plans: ON, `proration_behavior=None`.
   - Subscriptions → Allow customers to cancel: ON, `cancellation_mode=At period end`.
   - Payment methods → Allow update: ON.
   - Invoice history → Show: ON.
   Copiar el `Configuration ID` a `.env.local` como `STRIPE_PORTAL_CONFIGURATION_ID`.
5. **Crear Products + Prices** para cada plan en `planes` (uno por plan):
   - Product name = `plan.nombre`.
   - Price = recurring monthly EUR.
   - Copiar `price_id` a la fila correspondiente en `planes.stripe_price_id`.
6. **Activar live mode** cuando estés listo: repetir pasos 2-5 con keys live (`sk_live_…`, `pk_live_…`). Reemplazar `.env.local` en producción.

## Rollout plan

1. Aplicar migration en Supabase.
2. Setup manual Stripe (pasos arriba).
3. Deploy con `STRIPE_*` env vars.
4. Smoke test list completo en Test Mode.
5. Crear primer cliente real con tarjeta real en Live Mode → verificar primera factura llega bien.
6. Comunicar a clientes existentes (si los hay) que deben pasar por `/onboarding/payment` en su próximo login.

## Outstanding questions resueltas durante brainstorm

Todas las decisiones tomadas y registradas arriba. Sin TBD.

## Out of scope (hacer en specs futuras)

- UI admin para editar catálogo de planes (sigue manual en Supabase Studio).
- Notificación email/Slack al admin cuando un cliente pasa a `past_due` o `unpaid`.
- Página `/admin/sistema/sanity` para detectar customers huérfanos en Stripe.
- Drop columna `cliente_planes.fecha_renovacion` en migration futura.
- Soporte para anuales con descuento (1 plan = 1 precio mensual hoy).
- IVA automático vía Stripe Tax.
- Plantillas custom de email Stripe con branding Atelier Digital.
- Audit trail explícito de quién cambió qué (rely on Stripe Dashboard logs).
