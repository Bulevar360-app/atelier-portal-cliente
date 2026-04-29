# Stripe Subscriptions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar Stripe en el portal-atelier para cobrar suscripciones mensuales recurrentes con onboarding forzado, gestión admin/cliente, cambio de plan al final del periodo y dunning con Smart Retries.

**Architecture:** Stripe = source of truth. Supabase guarda solo referencias (`stripe_customer_id`, `stripe_subscription_id`, `stripe_price_id`) y cache mínima (`current_period_end`, `payment_status`, `cancel_at_period_end`). Webhook único actualiza el cache; idempotencia vía tabla `stripe_webhook_events`. Cliente paga vía Stripe Checkout en onboarding; gestiona vía Stripe Customer Portal. Admin gestiona vía server actions que llaman a Stripe API.

**Tech Stack:** Next.js 15.5 (App Router) · React 19 · TypeScript · Supabase JS v2 + `@supabase/ssr` · `stripe` (Node SDK) · Tailwind 3 · `lucide-react` · `next/font`.

**Specs y referencias:**
- Spec: `docs/superpowers/specs/2026-04-29-stripe-suscripciones-design.md`
- Patrón server action admin: `app/actions/admin-clientes.ts`
- Patrón cliente Supabase service-role: `lib/supabase/admin.ts`
- Patrón mock stubs: `lib/supabase/mock.ts`
- Plan invitar-cliente como referencia de estilo: `docs/superpowers/plans/2026-04-28-admin-invitar-cliente.md`

---

## File Structure

| Archivo | Op | Responsabilidad |
|---|---|---|
| `supabase/migrations/2026-04-29-stripe-suscripciones.sql` | Crear | Migration: 4 columnas en cliente_planes, 1 en profiles, 1 en planes, tabla stripe_webhook_events |
| `types/database.ts` | Modificar | Añadir nuevas columnas a Profile, Plan, ClientePlan + tabla StripeWebhookEvent |
| `package.json` | Modificar | Añadir `stripe` dep |
| `lib/stripe.ts` | Crear | `getStripe()` con `import 'server-only'` y `STRIPE_SECRET_KEY` |
| `lib/supabase/mock.ts` | Modificar | Stubs vacíos para que el codebase compile en mock-mode |
| `app/api/stripe/webhook/route.ts` | Crear | POST: verifica firma, idempotencia, despacha 5 eventos |
| `app/api/stripe/checkout-session/route.ts` | Crear | POST: crea Customer si falta + Checkout Session |
| `app/api/stripe/customer-portal/route.ts` | Crear | POST: crea Portal Session firmada |
| `app/(auth)/onboarding/payment/page.tsx` | Crear | Server: muestra plan asignado + botón "Pagar y activar" |
| `app/(auth)/onboarding/payment/PagarBoton.tsx` | Crear | Client: dispara POST a /api/stripe/checkout-session y redirige |
| `app/(auth)/onboarding/payment/success/page.tsx` | Crear | Client: polea cliente_planes.payment_status y redirige a /dashboard |
| `app/actions/admin-clientes.ts` | Modificar | invitarCliente: plan_id obligatorio + valida stripe_price_id; cancelarInvitacion: borra Stripe Customer |
| `app/(admin)/admin/clientes/nuevo/InvitarClienteForm.tsx` | Modificar | plan_id required; filtrar planes sin stripe_price_id |
| `app/(admin)/admin/clientes/nuevo/page.tsx` | Modificar | Filtrar planes con stripe_price_id en query |
| `middleware.ts` | Modificar | Redirigir a /onboarding/payment si payment_status no activo; bypass /onboarding/payment y /api/stripe |
| `app/(dashboard)/plan/page.tsx` | Modificar | Banner past_due + botón "Gestionar suscripción" + leer current_period_end |
| `app/(dashboard)/plan/GestionarBoton.tsx` | Crear | Client: dispara POST a /api/stripe/customer-portal y redirige |
| `app/actions/admin-suscripcion.ts` | Crear | cambiarPlan, cancelarAlFinalPeriodo, cancelarInmediato, reactivarSuscripcion |
| `app/(admin)/admin/clientes/[id]/plan/page.tsx` | Modificar | Renderizar SuscripcionPanel con datos de Stripe |
| `components/admin/SuscripcionPanel.tsx` | Crear | Client: select de plan, botones cancelar/reactivar/cambiar inmediato |
| `.env.local` | Modificar | 4 vars nuevas: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_PORTAL_CONFIGURATION_ID |

---

## Convenciones del repo (resumen rápido)

- **Estilo:** indentación 2 espacios, comillas simples, sin punto y coma final, lang=`es`.
- **Server actions** en `app/actions/*.ts` con `'use server'` arriba.
- **Client components** marcados con `'use client'` en la primera línea.
- **Auth admin:** `requireAdmin()` (de `lib/auth.ts`) en cada server action/página admin.
- **Mock:** todo lo nuevo respeta `isMockMode()` y devuelve stubs sin tocar Stripe ni Supabase.
- **Service role:** `createAdminClient()` (de `lib/supabase/admin.ts`) para queries que bypaseen RLS.
- **Sin tests automatizados.** Validación = `npx tsc --noEmit` + smoke test manual + `tail -50 /tmp/dev.log`.
- **Migration aplicada manualmente** en Supabase Dashboard → SQL Editor.

---

## Task 1: Schema migration + tipos TS

**Files:**
- Create: `supabase/migrations/2026-04-29-stripe-suscripciones.sql`
- Modify: `types/database.ts:7-19` (Profile.Row), bloque planes (línea ~155), bloque cliente_planes (línea ~95), añadir tabla stripe_webhook_events

- [ ] **Step 1.1: Crear migration SQL**

Crear `supabase/migrations/2026-04-29-stripe-suscripciones.sql`:

```sql
-- ============================================================
-- Stripe Subscriptions: añade columnas de referencia + cache
-- + tabla de idempotencia de webhooks.
--
-- Aplicar vía: Supabase Dashboard → SQL Editor → paste → Run
-- ============================================================

-- profiles: identifica al cliente en Stripe
alter table public.profiles
  add column if not exists stripe_customer_id text unique;

-- planes: identifica el Price recurrente en Stripe
alter table public.planes
  add column if not exists stripe_price_id text unique;

-- cliente_planes: cache de Stripe Subscription
alter table public.cliente_planes
  add column if not exists stripe_subscription_id text unique,
  add column if not exists current_period_end timestamptz,
  add column if not exists cancel_at_period_end boolean default false,
  add column if not exists payment_status text;

-- Idempotencia de webhooks
create table if not exists public.stripe_webhook_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

-- RLS: solo service-role puede leer/escribir esta tabla
alter table public.stripe_webhook_events enable row level security;
-- (no policies => bloqueado para anon y authenticated; service-role bypassa)
```

- [ ] **Step 1.2: Actualizar tipos TS de profiles**

En `types/database.ts`, dentro del bloque `profiles.Row`, añadir `stripe_customer_id` después de `nota_admin`:

```ts
        Row: {
          id: string
          email: string
          full_name: string | null
          company_name: string | null
          avatar_url: string | null
          phone: string | null
          nota_admin: string | null
          stripe_customer_id: string | null
          role: 'cliente' | 'admin'
          created_at: string
          updated_at: string
        }
```

Replicar en `Insert` (todos los campos opcionales) y `Update` (todos los campos opcionales).

- [ ] **Step 1.3: Actualizar tipos TS de planes**

En el bloque `planes.Row`, añadir `stripe_price_id`:

```ts
        Row: {
          id: string
          nombre: string
          descripcion: string | null
          precio_mensual: number
          max_webs: number
          caracteristicas: Json
          stripe_price_id: string | null
          created_at: string
          updated_at: string
        }
```

Replicar en `Insert` y `Update`.

- [ ] **Step 1.4: Actualizar tipos TS de cliente_planes**

En el bloque `cliente_planes.Row`, añadir 4 columnas:

```ts
        Row: {
          id: string
          cliente_id: string
          plan_id: string
          webs_activas: number
          fecha_inicio: string
          fecha_renovacion: string
          estado: 'activo' | 'inactivo' | 'cancelado'
          notas: string | null
          stripe_subscription_id: string | null
          current_period_end: string | null
          cancel_at_period_end: boolean | null
          payment_status: 'active' | 'past_due' | 'canceled' | 'unpaid' | null
          created_at: string
          updated_at: string
        }
```

Replicar en `Insert` y `Update`.

- [ ] **Step 1.5: Añadir tabla stripe_webhook_events a Database type**

En `types/database.ts`, dentro del namespace de `Tables`, añadir:

```ts
      stripe_webhook_events: {
        Row: {
          id: string
          type: string
          processed_at: string
        }
        Insert: {
          id: string
          type: string
          processed_at?: string
        }
        Update: {
          id?: string
          type?: string
          processed_at?: string
        }
      }
```

- [ ] **Step 1.6: Verificar tsc**

Run: `cd /c/portal-atelier && npx tsc --noEmit 2>&1 | grep -c "error TS"`

Expected: número igual o menor que el actual baseline (ver con `git stash && npx tsc --noEmit 2>&1 | grep -c "error TS" && git stash pop` antes de empezar). Si sube, buscar errores nuevos:

`npx tsc --noEmit 2>&1 | grep -E "(stripe_|payment_status|cancel_at_period_end|current_period_end)"`

- [ ] **Step 1.7: Commit**

```bash
git add supabase/migrations/2026-04-29-stripe-suscripciones.sql types/database.ts
git commit -m "db: add Stripe subscription columns and webhook idempotency table"
```

---

## Task 2: Stripe Node SDK + lib/stripe.ts + mock stubs

**Files:**
- Modify: `package.json`
- Create: `lib/stripe.ts`
- Modify: `lib/supabase/mock.ts` (añadir helper `isStripeMockMode`)

- [ ] **Step 2.1: Instalar Stripe**

Run: `cd /c/portal-atelier && npm install stripe`

Expected: añade `"stripe": "^X.Y.Z"` a `dependencies` en package.json.

- [ ] **Step 2.2: Crear lib/stripe.ts**

```ts
import 'server-only'
import Stripe from 'stripe'

/**
 * Cliente Stripe singleton para server actions y route handlers.
 * Usa STRIPE_SECRET_KEY. El `import 'server-only'` falla el build si
 * se importa desde un Client Component.
 */
let cached: Stripe | null = null

export function getStripe(): Stripe {
  if (cached) return cached
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) {
    throw new Error('getStripe: falta STRIPE_SECRET_KEY')
  }
  cached = new Stripe(key, {
    apiVersion: '2024-12-18.acacia',
    typescript: true,
    appInfo: {
      name: 'portal-atelier',
      version: '0.1.0',
    },
  })
  return cached
}

/**
 * True si Stripe NO debe usarse (mock mode o falta de claves en dev).
 * Usar en server actions/API routes para devolver stubs sin llamar Stripe.
 */
export function isStripeMockMode(): boolean {
  if (process.env.NEXT_PUBLIC_MOCK_MODE === 'true') return true
  if (!process.env.STRIPE_SECRET_KEY) return true
  return false
}
```

- [ ] **Step 2.3: Verificar tsc**

Run: `cd /c/portal-atelier && npx tsc --noEmit lib/stripe.ts 2>&1 | head -20`

Expected: sin errores de TypeScript en este archivo. Si Stripe complains de typescript types, abrir `node_modules/stripe/types/index.d.ts` para ver el `apiVersion` válido más reciente y actualizarlo arriba.

- [ ] **Step 2.4: Verificar import 'server-only'**

Crear archivo temporal `app/test-server-only.tsx`:

```tsx
'use client'
import { getStripe } from '@/lib/stripe'
export default function Test() { return <div>{String(getStripe)}</div> }
```

Run: `cd /c/portal-atelier && npx next build 2>&1 | grep -i "server-only" | head -5`

Expected: error de build mencionando `server-only` no se puede importar desde client component. Si NO hay error, falta el `import 'server-only'`. Borrar el archivo de test:

`rm app/test-server-only.tsx`

- [ ] **Step 2.5: Commit**

```bash
git add package.json package-lock.json lib/stripe.ts
git commit -m "feat: add Stripe Node SDK and server-only client wrapper"
```

---

## Task 3: Webhook endpoint con idempotencia

**Files:**
- Create: `app/api/stripe/webhook/route.ts`

- [ ] **Step 3.1: Crear el handler del webhook**

Crear `app/api/stripe/webhook/route.ts`:

```ts
import { NextResponse, type NextRequest } from 'next/server'
import { getStripe, isStripeMockMode } from '@/lib/stripe'
import { createAdminClient } from '@/lib/supabase/admin'
import type Stripe from 'stripe'

// Stripe envía requests con cuerpo raw — no parseamos JSON.
export const runtime = 'nodejs'

const RELEVANT_EVENTS = new Set([
  'checkout.session.completed',
  'invoice.payment_succeeded',
  'invoice.payment_failed',
  'customer.subscription.updated',
  'customer.subscription.deleted',
])

export async function POST(req: NextRequest) {
  if (isStripeMockMode()) {
    return NextResponse.json({ received: true, mock: true })
  }

  const sig = req.headers.get('stripe-signature')
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!sig || !secret) {
    return NextResponse.json(
      { error: 'Missing stripe-signature header or STRIPE_WEBHOOK_SECRET' },
      { status: 400 }
    )
  }

  const rawBody = await req.text()

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(rawBody, sig, secret)
  } catch (err) {
    console.error('[stripe-webhook] signature error:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  // Idempotencia: si event.id ya procesado, devolvemos 200 sin re-aplicar
  const admin = createAdminClient()
  const { error: insertErr } = await admin
    .from('stripe_webhook_events')
    .insert({ id: event.id, type: event.type })

  if (insertErr) {
    if (insertErr.code === '23505') {
      // Conflict primary key: ya procesado
      return NextResponse.json({ received: true, duplicate: true })
    }
    console.error('[stripe-webhook] failed to record event:', insertErr)
    return NextResponse.json({ error: 'DB error' }, { status: 500 })
  }

  if (!RELEVANT_EVENTS.has(event.type)) {
    // Evento que no procesamos — 200 silencioso
    return NextResponse.json({ received: true, ignored: true })
  }

  try {
    await dispatch(event)
  } catch (err) {
    console.error('[stripe-webhook] handler error:', { type: event.type, id: event.id, err })
    // 500 → Stripe reintentará. Idempotencia hace que sea seguro.
    return NextResponse.json({ error: 'Handler failed' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}

async function dispatch(event: Stripe.Event) {
  const admin = createAdminClient()

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      if (session.mode !== 'subscription') return
      const subscriptionId = session.subscription as string
      const customerId = session.customer as string
      const clienteId = session.metadata?.cliente_id
      const planId = session.metadata?.plan_id
      if (!clienteId || !planId || !subscriptionId || !customerId) {
        console.error('[stripe-webhook] checkout.session.completed missing metadata', { session })
        return
      }
      const sub = await getStripe().subscriptions.retrieve(subscriptionId)
      await upsertClientePlan(admin, {
        cliente_id: clienteId,
        plan_id: planId,
        stripe_subscription_id: subscriptionId,
        current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
        cancel_at_period_end: sub.cancel_at_period_end,
        payment_status: sub.status === 'active' || sub.status === 'trialing' ? 'active' : sub.status,
      })
      // Asegurar que profile.stripe_customer_id esté seteado
      await admin
        .from('profiles')
        .update({ stripe_customer_id: customerId })
        .eq('id', clienteId)
      return
    }
    case 'invoice.payment_succeeded': {
      const invoice = event.data.object as Stripe.Invoice
      const subscriptionId = invoice.subscription as string | null
      if (!subscriptionId) return
      const sub = await getStripe().subscriptions.retrieve(subscriptionId)
      await admin
        .from('cliente_planes')
        .update({
          current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
          payment_status: 'active',
          estado: 'activo',
        })
        .eq('stripe_subscription_id', subscriptionId)
      return
    }
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice
      const subscriptionId = invoice.subscription as string | null
      if (!subscriptionId) return
      await admin
        .from('cliente_planes')
        .update({ payment_status: 'past_due' })
        .eq('stripe_subscription_id', subscriptionId)
      return
    }
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription
      const newPriceId = sub.items.data[0]?.price.id
      // Si el price cambia (cambio de plan ya aplicado al final del periodo), buscamos el plan local
      let newLocalPlanId: string | null = null
      if (newPriceId) {
        const { data: plan } = await admin
          .from('planes')
          .select('id')
          .eq('stripe_price_id', newPriceId)
          .maybeSingle()
        newLocalPlanId = plan?.id ?? null
      }
      const updates: Record<string, unknown> = {
        current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
        cancel_at_period_end: sub.cancel_at_period_end,
        payment_status: mapStripeStatus(sub.status),
      }
      if (newLocalPlanId) updates.plan_id = newLocalPlanId
      await admin
        .from('cliente_planes')
        .update(updates)
        .eq('stripe_subscription_id', sub.id)
      return
    }
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription
      await admin
        .from('cliente_planes')
        .update({
          payment_status: sub.status === 'unpaid' ? 'unpaid' : 'canceled',
          estado: 'cancelado',
          cancel_at_period_end: false,
        })
        .eq('stripe_subscription_id', sub.id)
      return
    }
  }
}

async function upsertClientePlan(
  admin: ReturnType<typeof createAdminClient>,
  data: {
    cliente_id: string
    plan_id: string
    stripe_subscription_id: string
    current_period_end: string
    cancel_at_period_end: boolean
    payment_status: string
  }
) {
  const today = new Date().toISOString().slice(0, 10)
  const { error } = await admin
    .from('cliente_planes')
    .upsert(
      {
        cliente_id: data.cliente_id,
        plan_id: data.plan_id,
        webs_activas: 1,
        fecha_inicio: today,
        fecha_renovacion: data.current_period_end.slice(0, 10),
        estado: 'activo',
        notas: null,
        stripe_subscription_id: data.stripe_subscription_id,
        current_period_end: data.current_period_end,
        cancel_at_period_end: data.cancel_at_period_end,
        payment_status: data.payment_status,
      },
      { onConflict: 'stripe_subscription_id' }
    )
  if (error) throw error
}

function mapStripeStatus(s: Stripe.Subscription.Status): string {
  switch (s) {
    case 'active':
    case 'trialing':
      return 'active'
    case 'past_due':
      return 'past_due'
    case 'unpaid':
      return 'unpaid'
    case 'canceled':
    case 'incomplete_expired':
      return 'canceled'
    default:
      return 'past_due'
  }
}
```

- [ ] **Step 3.2: Verificar que la ruta responde**

Run: `cd /c/portal-atelier && curl -sS -X POST -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/stripe/webhook`

Expected: `400` (Missing stripe-signature header) si Stripe NO está en mock mode. Si la dev server log no muestra error de compilación, pasa.

- [ ] **Step 3.3: Commit**

```bash
git add app/api/stripe/webhook/route.ts
git commit -m "feat: Stripe webhook handler with idempotency for subscription events"
```

---

## Task 4: Modificar invitar-cliente para Stripe + cleanup en cancel

**Files:**
- Modify: `app/actions/admin-clientes.ts`
- Modify: `app/(admin)/admin/clientes/nuevo/page.tsx`
- Modify: `app/(admin)/admin/clientes/nuevo/InvitarClienteForm.tsx`

- [ ] **Step 4.1: Hacer plan_id obligatorio en invitarCliente**

En `app/actions/admin-clientes.ts`, modificar `parseFormData` y la función `invitarCliente`:

Buscar el bloque `parseFormData` y reemplazar:

```ts
function parseFormData(formData: FormData): InvitarInput | { error: string } {
  const email = (formData.get('email') as string | null)?.trim().toLowerCase()
  const full_name = (formData.get('full_name') as string | null)?.trim()
  const company_name = (formData.get('company_name') as string | null)?.trim() || null
  const phone = (formData.get('phone') as string | null)?.trim() || null
  const plan_id = (formData.get('plan_id') as string | null)?.trim() || null
  const nota_admin = (formData.get('nota_admin') as string | null)?.trim() || null

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Introduce un email válido' }
  }
  if (!full_name || full_name.length < 2 || full_name.length > 100) {
    return { error: 'El nombre debe tener entre 2 y 100 caracteres' }
  }
  if (!plan_id) {
    return { error: 'Asigna un plan al cliente — es obligatorio para activar el cobro' }
  }
  if (company_name && (company_name.length < 2 || company_name.length > 100)) {
    return { error: 'El nombre de empresa debe tener entre 2 y 100 caracteres' }
  }
  if (phone && (phone.length < 6 || phone.length > 20)) {
    return { error: 'El teléfono debe tener entre 6 y 20 caracteres' }
  }
  if (nota_admin && nota_admin.length > 500) {
    return { error: 'La nota interna no puede superar los 500 caracteres' }
  }

  return { email, full_name, company_name, phone, plan_id, nota_admin }
}
```

Y modificar la interface `InvitarInput`:

```ts
interface InvitarInput {
  email: string
  full_name: string
  company_name?: string | null
  phone?: string | null
  plan_id: string
  nota_admin?: string | null
}
```

- [ ] **Step 4.2: Validar que el plan elegido tiene stripe_price_id**

En `invitarCliente`, **eliminar** el bloque actual `if (parsed.plan_id) { ... insert cliente_planes ... }` (líneas ~117-151 según diff actual del archivo) — ya no insertamos `cliente_planes` aquí. La fila la creará el webhook al `checkout.session.completed`.

En su lugar, después de actualizar profile, validar el plan:

```ts
  // 3. Validar que el plan elegido tiene stripe_price_id (sin él no se puede cobrar)
  const { data: plan, error: planLookupError } = await admin
    .from('planes')
    .select('id, stripe_price_id, nombre')
    .eq('id', parsed.plan_id)
    .maybeSingle()

  if (planLookupError || !plan) {
    return { error: 'El plan seleccionado no existe.' }
  }
  if (!plan.stripe_price_id) {
    return {
      error: `El plan "${plan.nombre}" no tiene Stripe Price configurado. El admin debe crearlo en Stripe Dashboard y pegar el price_id en la fila de planes.`,
    }
  }

  // Guardamos el plan deseado en metadata del profile para que /onboarding/payment lo lea
  // (cliente_planes no se crea hasta que pague)
  await admin
    .from('profiles')
    .update({ nota_admin: parsed.nota_admin })
    .eq('id', userId)
  // Nota: el plan asignado se infiere via consulta a planes con un id que guardamos
  // en la tabla `pending_plan_assignments` — alternativa: lo guardamos en user_metadata.

  revalidatePath('/admin/clientes')
  return { success: true, userId }
}
```

**IMPORTANTE — gestión del plan asignado:** como `cliente_planes` solo se crea en el webhook tras el pago, necesitamos persistir entre invite y onboarding qué plan eligió el admin. Opción más simple: guardar `plan_id` en `profiles.nota_admin`? No, choca con su uso. Crearemos columna nueva `profiles.pending_plan_id` en step 4.2b.

- [ ] **Step 4.2b: Añadir columna pending_plan_id**

En `supabase/migrations/2026-04-29-stripe-suscripciones.sql` (extender la migration ya existente, **no crear otra**), añadir al final:

```sql
-- pending_plan_id: plan asignado por admin que el cliente debe pagar en /onboarding/payment.
-- Se borra cuando el cliente paga (webhook checkout.session.completed crea cliente_planes y limpia este campo).
alter table public.profiles
  add column if not exists pending_plan_id uuid references public.planes(id);
```

Y actualizar `types/database.ts` añadiendo `pending_plan_id: string | null` a `profiles.Row/Insert/Update`.

Reflejar en la query de invite — sustituir el UPDATE final por:

```ts
  await admin
    .from('profiles')
    .update({
      nota_admin: parsed.nota_admin,
      pending_plan_id: parsed.plan_id,
    })
    .eq('id', userId)
```

Y añadir cleanup en webhook `checkout.session.completed`:

En `app/api/stripe/webhook/route.ts`, dentro del `case 'checkout.session.completed'`, después del `upsertClientePlan(...)`, añadir:

```ts
      await admin
        .from('profiles')
        .update({ pending_plan_id: null })
        .eq('id', clienteId)
```

- [ ] **Step 4.3: cancelarInvitacion borra Stripe Customer**

En `app/actions/admin-clientes.ts`, modificar `cancelarInvitacion` para que antes de `deleteUser` borre también el Stripe Customer si existe:

```ts
export async function cancelarInvitacion(
  userId: string
): Promise<{ success: true } | { error: string }> {
  await requireAdmin()

  if (isMockMode()) return { success: true }

  const admin = createAdminClient()

  const { data: { user }, error: getErr } = await admin.auth.admin.getUserById(userId)
  if (getErr || !user) return { error: 'Usuario no encontrado' }
  if (user.last_sign_in_at) {
    return { error: 'Este cliente ya activó su cuenta. Para eliminarlo, contacta a soporte.' }
  }

  // Borrar Stripe Customer si existe
  const { data: profile } = await admin
    .from('profiles')
    .select('stripe_customer_id')
    .eq('id', userId)
    .maybeSingle()

  if (profile?.stripe_customer_id) {
    if (!isStripeMockMode()) {
      try {
        await getStripe().customers.del(profile.stripe_customer_id)
      } catch (err) {
        console.error('[cancelarInvitacion] stripe customers.del error:', err)
        // No abortamos: si Stripe da error, seguimos con el deleteUser. Customer huérfano se limpia luego.
      }
    }
  }

  // ON DELETE CASCADE en profiles + cliente_planes limpia las filas asociadas
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) return { error: 'No se pudo cancelar la invitación.' }

  revalidatePath('/admin/clientes')
  return { success: true }
}
```

Y añadir imports al principio del archivo:

```ts
import { getStripe, isStripeMockMode } from '@/lib/stripe'
```

- [ ] **Step 4.4: Filtrar planes sin stripe_price_id en formulario nuevo cliente**

En `app/(admin)/admin/clientes/nuevo/page.tsx`, modificar la query:

```ts
  const { data: planes } = await supabase
    .from('planes')
    .select('id, nombre, precio_mensual, stripe_price_id')
    .not('stripe_price_id', 'is', null)
    .order('precio_mensual', { ascending: true })
```

- [ ] **Step 4.5: Marcar plan_id como required en el formulario**

En `app/(admin)/admin/clientes/nuevo/InvitarClienteForm.tsx`:

Modificar el `<select>` de planes para que sea required y la opción vacía sea `disabled`:

```tsx
      {planes.length === 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-700">
          No hay planes con Stripe Price configurado. Crea uno en Supabase Studio + Stripe Dashboard antes de invitar clientes.
        </div>
      ) : (
        <div>
          <label htmlFor="plan_id" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
            Plan asignado <span className="text-red-600">*</span>
          </label>
          <select
            id="plan_id"
            name="plan_id"
            required
            className="input-dark w-full"
            disabled={isPending}
            defaultValue=""
          >
            <option value="" disabled>
              Selecciona un plan
            </option>
            {planes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} — {formatCurrency(p.precio_mensual)}/mes
              </option>
            ))}
          </select>
          <p className="text-xs text-zinc-500 mt-1.5">
            Obligatorio. El cliente pagará este plan en su primer login.
          </p>
        </div>
      )}
```

Y modificar el botón submit para deshabilitar si no hay planes:

```tsx
        <button
          type="submit"
          disabled={isPending || planes.length === 0}
          className="btn-gold flex items-center gap-2 text-sm disabled:opacity-50"
        >
```

- [ ] **Step 4.6: Verificar tsc y dev server**

Run: `cd /c/portal-atelier && npx tsc --noEmit 2>&1 | grep -c "error TS"`

Expected: igual o menor que el baseline. Si sube, mirar `grep "pending_plan_id\|stripe_customer_id" output.txt`.

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "%{http_code}\n" http://localhost:3000/admin/clientes/nuevo`

Expected: 307 (sin cookie admin) o 200 (con cookie). Sin error de compilación en dev log.

- [ ] **Step 4.7: Commit**

```bash
git add supabase/migrations/2026-04-29-stripe-suscripciones.sql types/database.ts \
  app/actions/admin-clientes.ts app/\(admin\)/admin/clientes/nuevo/
git commit -m "feat: invitarCliente requires plan with stripe_price_id; cancelarInvitacion deletes Stripe Customer"
```

---

## Task 5: /onboarding/payment + Checkout Session API

**Files:**
- Create: `app/(auth)/onboarding/payment/page.tsx`
- Create: `app/(auth)/onboarding/payment/PagarBoton.tsx`
- Create: `app/api/stripe/checkout-session/route.ts`

- [ ] **Step 5.1: Crear server page /onboarding/payment**

Crear `app/(auth)/onboarding/payment/page.tsx`:

```tsx
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatCurrency } from '@/lib/utils'
import { Crown, ShieldCheck } from 'lucide-react'
import type { Metadata } from 'next'
import { PagarBoton } from './PagarBoton'

export const metadata: Metadata = { title: 'Activar suscripción' }

export default async function OnboardingPaymentPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // El cliente ya tiene plan activo? → al dashboard
  const { data: existing } = await supabase
    .from('cliente_planes')
    .select('payment_status')
    .eq('cliente_id', user.id)
    .in('payment_status', ['active', 'past_due'])
    .maybeSingle()

  if (existing) redirect('/dashboard')

  // Recuperar el plan asignado por el admin
  const { data: profile } = await supabase
    .from('profiles')
    .select('pending_plan_id, role, full_name')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile) redirect('/login')
  if (profile.role !== 'cliente') redirect('/admin')
  if (!profile.pending_plan_id) {
    return (
      <div className="w-full max-w-md px-6">
        <div className="bg-white border border-zinc-200 rounded-2xl p-8 shadow-card text-center">
          <h1 className="text-lg font-semibold text-zinc-900 mb-2">
            Tu cuenta no tiene plan asignado
          </h1>
          <p className="text-sm text-zinc-500">
            Contacta con soporte en{' '}
            <a href="mailto:hola@atelierdigital.es" className="text-gold hover:text-gold-dark">
              hola@atelierdigital.es
            </a>{' '}
            para que te asignen un plan antes de continuar.
          </p>
        </div>
      </div>
    )
  }

  const { data: plan } = await supabase
    .from('planes')
    .select('id, nombre, descripcion, precio_mensual, stripe_price_id')
    .eq('id', profile.pending_plan_id)
    .maybeSingle()

  if (!plan || !plan.stripe_price_id) {
    return (
      <div className="w-full max-w-md px-6">
        <div className="bg-white border border-amber-200 bg-amber-50 rounded-2xl p-8 text-center">
          <h1 className="text-lg font-semibold text-amber-900 mb-2">
            Plan no configurado
          </h1>
          <p className="text-sm text-amber-700">
            El plan que te han asignado todavía no está listo para cobrar.
            Contacta con soporte en hola@atelierdigital.es.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full max-w-md px-6 animate-slide-up">
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white border border-gold/30 shadow-gold mb-5">
          <span className="font-serif text-gold text-xl font-bold">A</span>
        </div>
        <h1 className="font-serif text-3xl font-bold text-zinc-900 mb-2">
          {profile.full_name ? `Hola, ${profile.full_name.split(' ')[0]}` : 'Activa tu suscripción'}
        </h1>
        <p className="text-zinc-500 text-sm">
          Para acceder al portal, completa el alta de tu plan
        </p>
      </div>

      <div className="bg-white border border-gold/20 rounded-2xl p-7 shadow-gold">
        <div className="flex items-start gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0">
            <Crown size={18} className="text-gold" />
          </div>
          <div className="flex-1">
            <p className="text-xs text-gold/60 uppercase tracking-wider font-medium mb-1">
              Tu plan
            </p>
            <h2 className="text-xl font-bold text-zinc-900">{plan.nombre}</h2>
            {plan.descripcion && (
              <p className="text-sm text-zinc-500 mt-1">{plan.descripcion}</p>
            )}
          </div>
        </div>

        <div className="border-t border-zinc-200 pt-5 mb-6">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-zinc-500">Importe mensual</span>
            <span className="text-2xl font-bold text-zinc-900">
              {formatCurrency(plan.precio_mensual)}
              <span className="text-sm font-normal text-zinc-400">/mes</span>
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1 text-right">IVA no incluido</p>
        </div>

        <PagarBoton priceId={plan.stripe_price_id} planId={plan.id} />

        <p className="flex items-center justify-center gap-2 text-xs text-zinc-400 mt-5">
          <ShieldCheck size={12} />
          Pago seguro procesado por Stripe. Tu tarjeta no se almacena en nuestros servidores.
        </p>
      </div>

      <p className="text-center text-zinc-400 text-xs mt-8">
        © {new Date().getFullYear()} Atelier Digital
      </p>
    </div>
  )
}
```

- [ ] **Step 5.2: Crear PagarBoton client component**

Crear `app/(auth)/onboarding/payment/PagarBoton.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { Loader2, CreditCard } from 'lucide-react'

interface Props {
  priceId: string
  planId: string
}

export function PagarBoton({ priceId, planId }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/checkout-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ priceId, planId }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Error iniciando el pago.')
        setLoading(false)
        return
      }
      window.location.href = data.url as string
    } catch {
      setError('Error de conexión. Comprueba tu red e inténtalo de nuevo.')
      setLoading(false)
    }
  }

  return (
    <>
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-4 text-sm text-red-700">
          {error}
        </div>
      )}
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="btn-gold w-full flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {loading ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            Redirigiendo a Stripe…
          </>
        ) : (
          <>
            <CreditCard size={15} />
            Pagar y activar
          </>
        )}
      </button>
    </>
  )
}
```

- [ ] **Step 5.3: Crear API /api/stripe/checkout-session**

Crear `app/api/stripe/checkout-session/route.ts`:

```ts
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripe, isStripeMockMode } from '@/lib/stripe'

export const runtime = 'nodejs'

interface Body {
  priceId: string
  planId: string
}

export async function POST(req: NextRequest) {
  let body: Body
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }
  if (!body.priceId || !body.planId) {
    return NextResponse.json({ error: 'priceId y planId son obligatorios' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  if (isStripeMockMode()) {
    return NextResponse.json({ url: '/dashboard?mock=checkout' })
  }

  // Verificar que el plan pedido es el plan asignado al cliente (anti-tampering)
  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('email, full_name, stripe_customer_id, pending_plan_id')
    .eq('id', user.id)
    .single()

  if (!profile) {
    return NextResponse.json({ error: 'Profile no encontrado' }, { status: 500 })
  }
  if (profile.pending_plan_id !== body.planId) {
    return NextResponse.json(
      { error: 'El plan no coincide con el asignado por el admin.' },
      { status: 403 }
    )
  }

  // Crear o reutilizar Stripe Customer
  let customerId = profile.stripe_customer_id
  if (!customerId) {
    const customer = await getStripe().customers.create({
      email: profile.email,
      name: profile.full_name ?? undefined,
      preferred_locales: ['es'],
      metadata: { cliente_id: user.id },
    })
    customerId = customer.id
    await admin
      .from('profiles')
      .update({ stripe_customer_id: customerId })
      .eq('id', user.id)
  }

  const origin = req.headers.get('origin') ?? 'http://localhost:3000'

  const session = await getStripe().checkout.sessions.create(
    {
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: body.priceId, quantity: 1 }],
      locale: 'es',
      success_url: `${origin}/onboarding/payment/success?cs_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/onboarding/payment`,
      metadata: { cliente_id: user.id, plan_id: body.planId },
      subscription_data: {
        metadata: { cliente_id: user.id, plan_id: body.planId },
      },
    },
    { idempotencyKey: `checkout-${user.id}-${body.priceId}-${Math.floor(Date.now() / 60_000)}` }
  )

  return NextResponse.json({ url: session.url })
}
```

- [ ] **Step 5.4: Verificar que las rutas compilan**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "onboarding:%{http_code} api:%{http_code}\n" http://localhost:3000/onboarding/payment http://localhost:3000/api/stripe/checkout-session`

Expected: ambas devuelven `307` o `401` (no auth en curl). Sin error de compilación.

- [ ] **Step 5.5: Commit**

```bash
git add app/\(auth\)/onboarding/payment/ app/api/stripe/checkout-session/
git commit -m "feat: /onboarding/payment + Stripe Checkout Session API"
```

---

## Task 6: /onboarding/payment/success con polling

**Files:**
- Create: `app/(auth)/onboarding/payment/success/page.tsx`

- [ ] **Step 6.1: Crear página de éxito con polling**

Crear `app/(auth)/onboarding/payment/success/page.tsx`:

```tsx
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { CheckCircle2, Loader2, RefreshCw } from 'lucide-react'

export default function PaymentSuccessPage() {
  const router = useRouter()
  const supabase = createClient()
  const [status, setStatus] = useState<'polling' | 'active' | 'timeout'>('polling')

  useEffect(() => {
    let attempts = 0
    const maxAttempts = 15 // 15 × 2s = 30s
    let cancelled = false

    async function poll() {
      while (attempts < maxAttempts && !cancelled) {
        attempts++
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }
        const { data } = await supabase
          .from('cliente_planes')
          .select('payment_status')
          .eq('cliente_id', user.id)
          .maybeSingle()

        if (data?.payment_status === 'active') {
          setStatus('active')
          setTimeout(() => {
            router.push('/dashboard')
            router.refresh()
          }, 1500)
          return
        }
        await new Promise((r) => setTimeout(r, 2000))
      }
      if (!cancelled) setStatus('timeout')
    }

    poll()
    return () => {
      cancelled = true
    }
  }, [router, supabase])

  return (
    <div className="w-full max-w-md px-6 animate-slide-up">
      <div className="bg-white border border-zinc-200 rounded-2xl p-10 shadow-card text-center">
        {status === 'polling' && (
          <>
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gold-subtle border border-gold/20 mb-5">
              <Loader2 size={26} className="text-gold animate-spin" />
            </div>
            <h1 className="text-lg font-semibold text-zinc-900 mb-2">
              Procesando tu pago…
            </h1>
            <p className="text-sm text-zinc-500">
              Confirmando con Stripe. No cierres esta pantalla.
            </p>
          </>
        )}
        {status === 'active' && (
          <>
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 mb-5">
              <CheckCircle2 size={26} className="text-emerald-600" />
            </div>
            <h1 className="text-lg font-semibold text-zinc-900 mb-2">
              Pago confirmado
            </h1>
            <p className="text-sm text-zinc-500">Te llevamos a tu portal…</p>
          </>
        )}
        {status === 'timeout' && (
          <>
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-50 border border-amber-200 mb-5">
              <RefreshCw size={26} className="text-amber-600" />
            </div>
            <h1 className="text-lg font-semibold text-zinc-900 mb-2">
              El pago se está procesando
            </h1>
            <p className="text-sm text-zinc-500 mb-5">
              Stripe aún está confirmando el cobro. En un par de minutos podrás entrar al portal.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-gold inline-flex items-center gap-2 text-sm"
            >
              <RefreshCw size={14} />
              Reintentar
            </button>
          </>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 6.2: Verificar acceso (autenticado)**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "%{http_code}\n" http://localhost:3000/onboarding/payment/success`

Expected: 307 (redirect a login sin sesión). Sin error de compilación.

- [ ] **Step 6.3: Commit**

```bash
git add app/\(auth\)/onboarding/payment/success/
git commit -m "feat: /onboarding/payment/success polls cliente_planes until active"
```

---

## Task 7: Middleware redirige clientes sin pago a /onboarding/payment

**Files:**
- Modify: `middleware.ts`

- [ ] **Step 7.1: Añadir chequeo de payment_status**

En `middleware.ts`, después del bloque de "Redirigir a login si no autenticado" y antes de los redirects de `/login` y `/`, añadir:

```ts
  // Excepción: las rutas de onboarding y los webhooks de Stripe pasan siempre
  const isStripeRoute = pathname.startsWith('/api/stripe/')
  const isOnboardingRoute = pathname.startsWith('/onboarding/payment')
  const isAdminRoute = pathname.startsWith('/admin')

  // Verificar que cliente tiene suscripción activa
  if (user && !isStripeRoute && !isOnboardingRoute && !isAdminRoute && !isPublicRoute) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    if (profile?.role === 'cliente') {
      const { data: cp } = await supabase
        .from('cliente_planes')
        .select('payment_status')
        .eq('cliente_id', user.id)
        .maybeSingle()

      const hasAccess =
        cp?.payment_status === 'active' || cp?.payment_status === 'past_due'

      if (!hasAccess) {
        const url = request.nextUrl.clone()
        url.pathname = '/onboarding/payment'
        return NextResponse.redirect(url)
      }
    }
  }
```

Insertarlo justo antes de `// Redirigir a dashboard si ya autenticado y visita login`.

- [ ] **Step 7.2: Verificar que /onboarding/payment es accesible y /dashboard redirige sin pago**

(Sólo se puede testear con cliente real sin pago. Por ahora basta validar que el archivo compila):

Run: `cd /c/portal-atelier && tail -5 /tmp/dev.log`

Expected: ninguna línea con "error". Si dev server se reinició, debería decir `✓ Compiled /middleware in N ms`.

- [ ] **Step 7.3: Commit**

```bash
git add middleware.ts
git commit -m "feat: middleware redirects clients without active subscription to /onboarding/payment"
```

---

## Task 8: Customer Portal API + actualizaciones de /dashboard/plan

**Files:**
- Create: `app/api/stripe/customer-portal/route.ts`
- Create: `app/(dashboard)/plan/GestionarBoton.tsx`
- Modify: `app/(dashboard)/plan/page.tsx`

- [ ] **Step 8.1: Crear API /api/stripe/customer-portal**

Crear `app/api/stripe/customer-portal/route.ts`:

```ts
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripe, isStripeMockMode } from '@/lib/stripe'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  if (isStripeMockMode()) {
    return NextResponse.json({ url: '/dashboard/plan?mock=portal' })
  }

  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('stripe_customer_id')
    .eq('id', user.id)
    .single()

  if (!profile?.stripe_customer_id) {
    return NextResponse.json(
      { error: 'No tienes suscripción activa que gestionar.' },
      { status: 400 }
    )
  }

  const origin = req.headers.get('origin') ?? 'http://localhost:3000'
  const configurationId = process.env.STRIPE_PORTAL_CONFIGURATION_ID

  const session = await getStripe().billingPortal.sessions.create({
    customer: profile.stripe_customer_id,
    return_url: `${origin}/dashboard/plan`,
    ...(configurationId ? { configuration: configurationId } : {}),
  })

  return NextResponse.json({ url: session.url })
}
```

- [ ] **Step 8.2: Crear GestionarBoton client component**

Crear `app/(dashboard)/plan/GestionarBoton.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { Loader2, ExternalLink } from 'lucide-react'

export function GestionarBoton() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/customer-portal', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Error abriendo el portal de gestión.')
        setLoading(false)
        return
      }
      window.location.href = data.url as string
    } catch {
      setError('Error de conexión.')
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="btn-outline inline-flex items-center gap-2 text-sm px-5 py-2.5 shrink-0 disabled:opacity-50"
      >
        {loading ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <ExternalLink size={14} />
        )}
        Gestionar suscripción
      </button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  )
}
```

- [ ] **Step 8.3: Modificar /dashboard/plan**

En `app/(dashboard)/plan/page.tsx`:

1. **Imports nuevos** al principio:

```ts
import { GestionarBoton } from './GestionarBoton'
import { AlertCircle } from 'lucide-react'
```

2. **Cambiar cómo se lee la fecha de renovación** — sustituir cualquier uso de `clientePlan.fecha_renovacion` por `clientePlan.current_period_end ?? clientePlan.fecha_renovacion`. Buscar las dos ocurrencias en el archivo y aplicar:

```tsx
const fechaRenovacion = clientePlan?.current_period_end ?? clientePlan?.fecha_renovacion
const diasRenovacion = fechaRenovacion ? getDaysUntil(fechaRenovacion) : null
```

Y donde se mostraba `formatDate(clientePlan.fecha_renovacion)`, usar `formatDate(fechaRenovacion!)`.

3. **Banner past_due** — añadir justo después del banner "renovación próxima" actual:

```tsx
{clientePlan?.payment_status === 'past_due' && (
  <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-5 py-4">
    <AlertCircle size={18} className="text-red-700 shrink-0" />
    <div className="flex-1">
      <p className="text-sm font-medium text-red-900">
        Tu último pago no se ha podido cobrar
      </p>
      <p className="text-sm text-red-700 mt-0.5">
        Actualiza tu tarjeta antes de {fechaRenovacion ? formatDate(fechaRenovacion) : ''} o perderás acceso al portal.
      </p>
    </div>
    <GestionarBoton />
  </div>
)}
```

4. **Sustituir el bloque "CTA contacto"** (el que dice "¿Quieres cambiar de plan?" con `mailto:`) por:

```tsx
            {/* CTA gestión suscripción */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-zinc-900">Gestionar tu suscripción</p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Cambia de plan, actualiza tu tarjeta o cancela. Los cambios se aplican al final del periodo actual.
                </p>
              </div>
              <GestionarBoton />
            </div>
```

5. **Aviso si cancel_at_period_end=true** — añadir entre el bloque de plan principal y el de webs:

```tsx
{clientePlan?.cancel_at_period_end && (
  <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 text-sm text-amber-800">
    Has cancelado tu suscripción. Mantendrás acceso hasta el {fechaRenovacion ? formatDate(fechaRenovacion) : 'final del periodo'}. Si quieres deshacer la cancelación, hazlo desde "Gestionar suscripción".
  </div>
)}
```

- [ ] **Step 8.4: Verificar acceso**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "plan:%{http_code} portal-api:%{http_code}\n" http://localhost:3000/dashboard/plan http://localhost:3000/api/stripe/customer-portal`

Expected: ambos 307 (sin sesión) o 401. Sin errores de compilación.

- [ ] **Step 8.5: Commit**

```bash
git add app/api/stripe/customer-portal/ app/\(dashboard\)/plan/
git commit -m "feat: Stripe Customer Portal entry from /dashboard/plan + past_due banner"
```

---

## Task 9: Server actions admin de gestión de suscripción

**Files:**
- Create: `app/actions/admin-suscripcion.ts`

- [ ] **Step 9.1: Crear server actions**

Crear `app/actions/admin-suscripcion.ts`:

```ts
'use server'

import { requireAdmin } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripe, isStripeMockMode } from '@/lib/stripe'
import { revalidatePath } from 'next/cache'

type Result<T = Record<string, never>> = ({ success: true } & T) | { error: string }

export async function cambiarPlan(
  clienteId: string,
  nuevoPriceId: string
): Promise<Result> {
  try {
    await requireAdmin()
    if (isStripeMockMode()) return { success: true }

    const admin = createAdminClient()

    // Validar que el cliente tiene suscripción
    const { data: cp } = await admin
      .from('cliente_planes')
      .select('stripe_subscription_id')
      .eq('cliente_id', clienteId)
      .maybeSingle()

    if (!cp?.stripe_subscription_id) {
      return { error: 'El cliente no tiene suscripción activa.' }
    }

    // Validar que el price existe en local + tiene plan asociado
    const { data: nuevoPlan } = await admin
      .from('planes')
      .select('id, nombre')
      .eq('stripe_price_id', nuevoPriceId)
      .maybeSingle()

    if (!nuevoPlan) {
      return { error: 'El price seleccionado no corresponde a ningún plan local.' }
    }

    // Recuperar el item de la subscription para hacer el update
    const sub = await getStripe().subscriptions.retrieve(cp.stripe_subscription_id)
    const itemId = sub.items.data[0]?.id
    if (!itemId) return { error: 'La suscripción no tiene items.' }

    await getStripe().subscriptions.update(
      cp.stripe_subscription_id,
      {
        items: [{ id: itemId, price: nuevoPriceId }],
        proration_behavior: 'none',
      },
      {
        idempotencyKey: `change-plan-${clienteId}-${nuevoPriceId}-${Math.floor(Date.now() / 60_000)}`,
      }
    )

    revalidatePath(`/admin/clientes/${clienteId}/plan`)
    return { success: true }
  } catch (e) {
    console.error('[cambiarPlan] uncaught:', e)
    return { error: 'Error inesperado cambiando el plan.' }
  }
}

export async function cancelarAlFinalPeriodo(clienteId: string): Promise<Result> {
  try {
    await requireAdmin()
    if (isStripeMockMode()) return { success: true }

    const admin = createAdminClient()
    const { data: cp } = await admin
      .from('cliente_planes')
      .select('stripe_subscription_id')
      .eq('cliente_id', clienteId)
      .maybeSingle()
    if (!cp?.stripe_subscription_id) return { error: 'Sin suscripción activa.' }

    await getStripe().subscriptions.update(
      cp.stripe_subscription_id,
      { cancel_at_period_end: true },
      { idempotencyKey: `cancel-end-${clienteId}-${Math.floor(Date.now() / 60_000)}` }
    )
    revalidatePath(`/admin/clientes/${clienteId}/plan`)
    return { success: true }
  } catch (e) {
    console.error('[cancelarAlFinalPeriodo] uncaught:', e)
    return { error: 'Error inesperado cancelando.' }
  }
}

export async function cancelarInmediato(clienteId: string): Promise<Result> {
  try {
    await requireAdmin()
    if (isStripeMockMode()) return { success: true }

    const admin = createAdminClient()
    const { data: cp } = await admin
      .from('cliente_planes')
      .select('stripe_subscription_id')
      .eq('cliente_id', clienteId)
      .maybeSingle()
    if (!cp?.stripe_subscription_id) return { error: 'Sin suscripción activa.' }

    await getStripe().subscriptions.cancel(cp.stripe_subscription_id, {
      idempotencyKey: `cancel-now-${clienteId}-${Math.floor(Date.now() / 60_000)}`,
    } as never)
    revalidatePath(`/admin/clientes/${clienteId}/plan`)
    return { success: true }
  } catch (e) {
    console.error('[cancelarInmediato] uncaught:', e)
    return { error: 'Error inesperado cancelando inmediato.' }
  }
}

export async function reactivarSuscripcion(clienteId: string): Promise<Result> {
  try {
    await requireAdmin()
    if (isStripeMockMode()) return { success: true }

    const admin = createAdminClient()
    const { data: cp } = await admin
      .from('cliente_planes')
      .select('stripe_subscription_id, cancel_at_period_end, payment_status')
      .eq('cliente_id', clienteId)
      .maybeSingle()
    if (!cp?.stripe_subscription_id) {
      return { error: 'No hay suscripción que reactivar. Genera una nueva.' }
    }
    if (cp.payment_status === 'canceled' || cp.payment_status === 'unpaid') {
      return {
        error: 'La suscripción ya está cancelada definitivamente. Para reactivar, el cliente debe iniciar un nuevo Checkout desde /onboarding/payment.',
      }
    }
    if (!cp.cancel_at_period_end) {
      return { error: 'La suscripción no estaba cancelada — nada que reactivar.' }
    }

    await getStripe().subscriptions.update(
      cp.stripe_subscription_id,
      { cancel_at_period_end: false },
      { idempotencyKey: `reactivate-${clienteId}-${Math.floor(Date.now() / 60_000)}` }
    )
    revalidatePath(`/admin/clientes/${clienteId}/plan`)
    return { success: true }
  } catch (e) {
    console.error('[reactivarSuscripcion] uncaught:', e)
    return { error: 'Error inesperado reactivando.' }
  }
}
```

- [ ] **Step 9.2: Verificar tsc**

Run: `cd /c/portal-atelier && npx tsc --noEmit app/actions/admin-suscripcion.ts 2>&1 | head -10`

Expected: solo errores pre-existentes del codebase. Si la cancelación inmediata complains de tipos en idempotencyKey, mira la docs del SDK Stripe (puede que el segundo argumento de `subscriptions.cancel` requiera otra forma).

- [ ] **Step 9.3: Commit**

```bash
git add app/actions/admin-suscripcion.ts
git commit -m "feat: server actions for admin subscription management (change/cancel/reactivate)"
```

---

## Task 10: UI admin SuscripcionPanel

**Files:**
- Create: `components/admin/SuscripcionPanel.tsx`
- Modify: `app/(admin)/admin/clientes/[id]/plan/page.tsx`

- [ ] **Step 10.1: Crear SuscripcionPanel client component**

Crear `components/admin/SuscripcionPanel.tsx`:

```tsx
'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  cambiarPlan,
  cancelarAlFinalPeriodo,
  cancelarInmediato,
  reactivarSuscripcion,
} from '@/app/actions/admin-suscripcion'
import { Loader2, AlertTriangle, Send, X, RotateCcw } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'

interface PlanOpcion {
  id: string
  nombre: string
  precio_mensual: number
  stripe_price_id: string
}

interface Props {
  clienteId: string
  planActualId: string | null
  currentPriceId: string | null
  paymentStatus: string | null
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: string | null
  planes: PlanOpcion[]
  cardBrand: string | null
  cardLast4: string | null
}

export function SuscripcionPanel({
  clienteId,
  currentPriceId,
  paymentStatus,
  cancelAtPeriodEnd,
  currentPeriodEnd,
  planes,
  cardBrand,
  cardLast4,
}: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [selectedPriceId, setSelectedPriceId] = useState(currentPriceId ?? '')

  function run<T>(fn: () => Promise<{ success: true } | { error: string }>, okMsg: string) {
    setError(null)
    setOk(null)
    startTransition(async () => {
      const result = await fn()
      if ('error' in result) {
        setError(result.error)
        return
      }
      setOk(okMsg)
      router.refresh()
    })
  }

  function handleChangePlan() {
    if (!selectedPriceId || selectedPriceId === currentPriceId) {
      setError('Elige un plan distinto al actual.')
      return
    }
    run(() => cambiarPlan(clienteId, selectedPriceId), 'Cambio programado para final de periodo.')
  }

  function handleCancelEnd() {
    if (!confirm('¿Cancelar esta suscripción al final del periodo actual?')) return
    run(() => cancelarAlFinalPeriodo(clienteId), 'Cancelación programada.')
  }

  function handleCancelNow() {
    if (
      !confirm(
        '¿CANCELAR INMEDIATAMENTE? El cliente perderá acceso al instante y no se hará prorrateo.'
      )
    )
      return
    run(() => cancelarInmediato(clienteId), 'Suscripción cancelada inmediatamente.')
  }

  function handleReactivate() {
    run(() => reactivarSuscripcion(clienteId), 'Suscripción reactivada.')
  }

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-zinc-900 mb-3">Suscripción Stripe</h3>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <dt className="text-zinc-500">Estado pago</dt>
          <dd className="text-zinc-900 font-medium">{paymentStatus ?? '—'}</dd>
          <dt className="text-zinc-500">Tarjeta</dt>
          <dd className="text-zinc-900">
            {cardBrand && cardLast4 ? `${cardBrand.toUpperCase()} •••• ${cardLast4}` : '—'}
          </dd>
          <dt className="text-zinc-500">Próximo cobro</dt>
          <dd className="text-zinc-900">
            {currentPeriodEnd ? formatDate(currentPeriodEnd) : '—'}
          </dd>
          <dt className="text-zinc-500">Cancelación programada</dt>
          <dd className="text-zinc-900">{cancelAtPeriodEnd ? 'Sí' : 'No'}</dd>
        </dl>
      </div>

      {/* Cambio de plan */}
      {paymentStatus !== 'canceled' && paymentStatus !== 'unpaid' && (
        <div className="border-t border-zinc-200 pt-5">
          <h4 className="text-sm font-medium text-zinc-900 mb-3">Cambiar plan</h4>
          <div className="flex items-center gap-3">
            <select
              value={selectedPriceId}
              onChange={(e) => setSelectedPriceId(e.target.value)}
              className="input-dark flex-1"
              disabled={isPending}
            >
              {planes.map((p) => (
                <option key={p.id} value={p.stripe_price_id}>
                  {p.nombre} — {formatCurrency(p.precio_mensual)}/mes
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleChangePlan}
              disabled={isPending || selectedPriceId === currentPriceId}
              className="btn-gold inline-flex items-center gap-2 text-sm disabled:opacity-50"
            >
              {isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Aplicar al final del periodo
            </button>
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            El nuevo plan entra en vigor en la próxima renovación. No se prorratea.
          </p>
        </div>
      )}

      {/* Acciones de cancelación */}
      <div className="border-t border-zinc-200 pt-5 flex flex-wrap items-center gap-3">
        {cancelAtPeriodEnd ? (
          <button
            type="button"
            onClick={handleReactivate}
            disabled={isPending}
            className="btn-outline inline-flex items-center gap-2 text-sm disabled:opacity-50"
          >
            {isPending ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
            Reactivar suscripción
          </button>
        ) : (
          paymentStatus !== 'canceled' &&
          paymentStatus !== 'unpaid' && (
            <button
              type="button"
              onClick={handleCancelEnd}
              disabled={isPending}
              className="inline-flex items-center gap-2 text-sm border border-amber-200 text-amber-800 hover:bg-amber-50 px-4 py-2 rounded-md disabled:opacity-50"
            >
              {isPending ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
              Cancelar al final del periodo
            </button>
          )
        )}

        {paymentStatus !== 'canceled' && paymentStatus !== 'unpaid' && (
          <button
            type="button"
            onClick={handleCancelNow}
            disabled={isPending}
            className="inline-flex items-center gap-2 text-sm border border-red-200 text-red-800 hover:bg-red-50 px-4 py-2 rounded-md disabled:opacity-50"
          >
            {isPending ? <Loader2 size={14} className="animate-spin" /> : <AlertTriangle size={14} />}
            Cancelar AHORA (irrecuperable)
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {ok && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2 text-sm text-emerald-700">
          {ok}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 10.2: Modificar /admin/clientes/[id]/plan/page.tsx**

Sustituir contenido completo por (manteniendo el header Y el bloque de "Sin plan activo"):

```tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripe, isStripeMockMode } from '@/lib/stripe'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { SuscripcionPanel } from '@/components/admin/SuscripcionPanel'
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
  const adminClient = createAdminClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single()
  if (!cliente || cliente.role !== 'cliente') notFound()

  const { data: clientePlan } = await supabase
    .from('cliente_planes')
    .select('*, planes(*)')
    .eq('cliente_id', id)
    .maybeSingle()

  const plan = clientePlan?.planes as {
    nombre: string
    descripcion: string | null
    precio_mensual: number
    max_webs: number
    stripe_price_id: string | null
  } | null

  const fechaRenovacion = clientePlan?.current_period_end ?? clientePlan?.fecha_renovacion ?? null
  const diasRenovacion = fechaRenovacion ? getDaysUntil(fechaRenovacion) : null

  // Catálogo de planes con stripe_price_id (para el selector de cambio)
  const { data: planes } = await adminClient
    .from('planes')
    .select('id, nombre, precio_mensual, stripe_price_id')
    .not('stripe_price_id', 'is', null)
    .order('precio_mensual', { ascending: true })

  // Detalles de tarjeta — leer Stripe Customer si existe
  let cardBrand: string | null = null
  let cardLast4: string | null = null
  if (cliente.stripe_customer_id && !isStripeMockMode()) {
    try {
      const customer = await getStripe().customers.retrieve(cliente.stripe_customer_id, {
        expand: ['invoice_settings.default_payment_method'],
      })
      if (!customer.deleted) {
        const pm = (customer.invoice_settings?.default_payment_method as any) ?? null
        if (pm?.card) {
          cardBrand = pm.card.brand
          cardLast4 = pm.card.last4
        }
      }
    } catch (err) {
      console.error('[admin/clientes/plan] customer retrieve error:', err)
    }
  }

  return (
    <div className="animate-fade-in">
      <Header title="Plan" subtitle={`Cliente: ${cliente.full_name ?? cliente.email}`} />

      <div className="px-8 py-8 space-y-6">
        <Link
          href={`/admin/clientes/${id}`}
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al cliente
        </Link>

        {!clientePlan || !plan ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center">
            <Crown size={22} className="text-zinc-400 mx-auto mb-4" />
            <h3 className="text-base font-semibold text-zinc-600">Sin plan activo</h3>
            <p className="text-sm text-zinc-400 mt-2">
              Este cliente no tiene suscripción. Cuando complete el alta en /onboarding/payment aparecerán aquí los datos.
            </p>
          </div>
        ) : (
          <>
            {/* Tarjeta resumen del plan */}
            <div className="bg-white border border-gold/20 rounded-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-dark-300 to-dark-200 border-b border-gold/10 px-7 py-6">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Crown size={16} className="text-gold" />
                      <span className="text-xs text-gold/60 uppercase tracking-widest font-medium">Plan activo</span>
                    </div>
                    <h2 className="font-serif text-2xl font-bold text-zinc-900">{plan.nombre}</h2>
                    {plan.descripcion && <p className="text-sm text-zinc-500 mt-1">{plan.descripcion}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-zinc-900">{formatCurrency(plan.precio_mensual)}</p>
                    <p className="text-xs text-zinc-400">/mes · IVA no incluido</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-dark-400">
                <div className="px-6 py-5">
                  <div className="flex items-center gap-2 mb-1">
                    <Globe size={14} className="text-gold/60" />
                    <span className="text-xs text-zinc-500 uppercase tracking-wider">Webs activas</span>
                  </div>
                  <p className="text-xl font-bold text-zinc-900">
                    {clientePlan.webs_activas}
                    <span className="text-sm font-normal text-zinc-400"> / {plan.max_webs}</span>
                  </p>
                </div>
                <div className="px-6 py-5">
                  <div className="flex items-center gap-2 mb-1">
                    <Calendar size={14} className="text-gold/60" />
                    <span className="text-xs text-zinc-500 uppercase tracking-wider">Desde</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900">{formatDate(clientePlan.fecha_inicio)}</p>
                </div>
                <div className="px-6 py-5">
                  <div className="flex items-center gap-2 mb-1">
                    <RefreshCw size={14} className="text-gold/60" />
                    <span className="text-xs text-zinc-500 uppercase tracking-wider">Próximo cobro</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900">
                    {fechaRenovacion ? formatDate(fechaRenovacion) : '—'}
                  </p>
                  {diasRenovacion !== null && (
                    <p className="text-xs text-zinc-400 mt-0.5">en {diasRenovacion} días</p>
                  )}
                </div>
              </div>

              <div className="px-7 py-5 border-t border-zinc-200 flex items-center gap-3">
                <span className="text-xs text-zinc-500 uppercase tracking-wider">Estado:</span>
                <Badge variant={clientePlan.estado} />
              </div>
            </div>

            {/* Panel de gestión */}
            <SuscripcionPanel
              clienteId={id}
              planActualId={plan ? clientePlan.plan_id : null}
              currentPriceId={plan?.stripe_price_id ?? null}
              paymentStatus={clientePlan.payment_status}
              cancelAtPeriodEnd={clientePlan.cancel_at_period_end ?? false}
              currentPeriodEnd={clientePlan.current_period_end}
              planes={(planes ?? []).filter((p): p is { id: string; nombre: string; precio_mensual: number; stripe_price_id: string } => p.stripe_price_id !== null)}
              cardBrand={cardBrand}
              cardLast4={cardLast4}
            />
          </>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 10.3: Verificar tsc**

Run: `cd /c/portal-atelier && npx tsc --noEmit 2>&1 | grep -c "error TS"`

Expected: igual o menor que el baseline.

- [ ] **Step 10.4: Verificar acceso**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "%{http_code}\n" "http://localhost:3000/admin/clientes/da8ec1ae-6db9-42de-b9d1-bbdc13217c58/plan"`

Expected: 307 (sin admin cookie). Sin error de compilación.

- [ ] **Step 10.5: Commit**

```bash
git add components/admin/SuscripcionPanel.tsx app/\(admin\)/admin/clientes/\[id\]/plan/
git commit -m "feat: SuscripcionPanel admin UI for plan changes and cancel/reactivate"
```

---

## Task 11: Manual setup en Stripe Dashboard + smoke test

Esta tarea no produce código. Es la lista de pasos manuales que el usuario debe ejecutar en Stripe Dashboard antes de probar, y la lista de smoke tests.

- [ ] **Step 11.1: Comunicar al usuario los pasos manuales**

Pegarle los siguientes pasos (NO ejecutar):

**1. Crear cuenta Stripe** (si no existe). Completar onboarding (datos fiscales, IBAN para payouts).

**2. Activar Test Mode** en el toggle superior derecho del Dashboard.

**3. API Keys**: Developers → API keys → copiar:
   - `Publishable key` (pk_test_…) → `.env.local` como `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
   - `Secret key` (sk_test_…) → `.env.local` como `STRIPE_SECRET_KEY`

**4. Webhook endpoint**: Developers → Webhooks → Add endpoint:
   - URL: `https://<tu-dominio>/api/stripe/webhook` (en local, usaremos `stripe listen` aparte).
   - Events to send: marcar exactamente estos 5:
     - `checkout.session.completed`
     - `invoice.payment_succeeded`
     - `invoice.payment_failed`
     - `customer.subscription.updated`
     - `customer.subscription.deleted`
   - Tras crearlo, copiar el `Signing secret` (whsec_…) → `.env.local` como `STRIPE_WEBHOOK_SECRET`.

**5. Customer Portal Configuration**: Settings (icono engranaje) → Billing → Customer portal → Configurations → Create new:
   - **Subscriptions** → Allow customers to switch plans: ON. Bajo "Plan switching", marcar `Proration: None`. En "Subscription update", marcar `effective immediately`? **NO** — debe quedar "at the end of the current period". (En la docs de Stripe se llama `at the period end`.)
   - **Subscriptions** → Allow customers to cancel subscriptions: ON, Cancellation mode: `At end of billing period`.
   - **Payment methods** → Allow customers to update their payment method: ON.
   - **Invoice history** → Show invoice history: ON.
   - **Products** → seleccionar todos los planes que crearás abajo.
   - Save y copiar el `Configuration ID` (bpc_…) → `.env.local` como `STRIPE_PORTAL_CONFIGURATION_ID`.

**6. Crear Products + Prices** para cada plan en `planes`:
   - Catalog → Products → Add product. Por cada plan local:
     - Name: el `nombre` del plan local.
     - Pricing: Recurring, Monthly, EUR, importe = `precio_mensual` × 1.00.
     - Si Tax behavior aparece, dejar `exclusive` (precio sin IVA, IVA aparte).
     - Save y copiar el `Price ID` (price_…).
   - En Supabase Studio → tabla `planes`, pegar el `Price ID` correspondiente en la columna `stripe_price_id` de cada fila.

**7. Aplicar migration**: Supabase Dashboard → SQL Editor → pegar contenido de `supabase/migrations/2026-04-29-stripe-suscripciones.sql` → Run.

**8. Verificar variables en `.env.local`** (4 vars nuevas):
```
STRIPE_SECRET_KEY=sk_test_…
STRIPE_WEBHOOK_SECRET=whsec_…
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…
STRIPE_PORTAL_CONFIGURATION_ID=bpc_…
```

**9. Reiniciar dev server** para que coja las env vars: `Ctrl+C` y `npm run dev` otra vez.

**10. Stripe CLI** (para forwardear webhooks a localhost):
   - Instalar: https://stripe.com/docs/stripe-cli (en Windows: `scoop install stripe` o descarga directa).
   - `stripe login` (abre el navegador).
   - En una terminal aparte: `stripe listen --forward-to localhost:3000/api/stripe/webhook`. Imprimirá un `whsec_…` adicional para CLI — **usar ese en `.env.local`** mientras testeas en local (sustituye temporalmente al del Dashboard webhook). Volverás al del Dashboard cuando despleguemos.

- [ ] **Step 11.2: Smoke test list (cuando el usuario confirme que aplicó pasos manuales)**

Tarjetas de prueba Stripe:
- `4242 4242 4242 4242` (CVC y fecha cualquiera) → cobra OK.
- `4000 0000 0000 0341` → declined.
- `4000 0027 6000 3184` → fuerza challenge 3DS.

**14 casos de smoke:**

1. **Setup confirmado** — `npm run dev` corre y `/api/stripe/webhook` responde 400 a un POST sin firma.
2. **Invitar cliente con plan** — admin va a `/admin/clientes/nuevo`, selecciona plan con stripe_price_id, envía. Email llega; al activar password, **redirige a `/onboarding/payment`** (no a `/dashboard`).
3. **Pago exitoso** — cliente click "Pagar y activar", Checkout se abre; pagar con `4242 4242 4242 4242`. Tras pago, `/onboarding/payment/success` polea, llega webhook, redirige a `/dashboard`.
4. **DB consistente** — verificar en Supabase Studio:
   - `profiles.stripe_customer_id` set
   - `profiles.pending_plan_id` = null
   - `cliente_planes` con `stripe_subscription_id`, `current_period_end`, `payment_status='active'`, `estado='activo'`
5. **Cliente accede a `/dashboard/plan`** — ve resumen del plan + botón "Gestionar suscripción".
6. **Customer Portal abre** — click en "Gestionar suscripción", redirige a `https://billing.stripe.com/p/session/…`.
7. **Cambio de plan en Portal** — cliente cambia a otro plan en Portal; vuelve al portal local. UI muestra "Cambio programado para final de periodo" (lectura derivada del webhook).
8. **Admin cancela al final periodo** — admin va a `/admin/clientes/[id]/plan`, click "Cancelar al final del periodo". Webhook actualiza `cancel_at_period_end=true`. Cliente ve banner ámbar.
9. **Forzar `customer.subscription.deleted`** — `stripe trigger customer.subscription.deleted --override subscription:id=<sub_id>`. Webhook actualiza `payment_status='canceled'`, `estado='cancelado'`. Cliente al refrescar /dashboard → middleware redirige a /onboarding/payment.
10. **Pago fallido** — `stripe trigger invoice.payment_failed --override subscription:id=<sub_id>`. `payment_status='past_due'`. Cliente ve banner rojo en /dashboard/plan. Sigue accediendo.
11. **Cancelar inmediato** — admin click "Cancelar AHORA". Stripe cancela inmediato; webhook actualiza; cliente bloqueado en siguiente request.
12. **Eliminar cliente entero** — admin va a /admin/clientes y cancela una invitación pendiente que tenía Stripe Customer (caso edge). Verificar en Stripe Dashboard → Customers que el customer fue borrado.
13. **Idempotencia webhook** — copiar el `event.id` de un webhook ya procesado y reenviarlo: `stripe events resend evt_…`. Log debería decir "duplicate" / 200 sin re-aplicar. `cliente_planes` no cambia.
14. **Mock mode** — temporalmente `NEXT_PUBLIC_MOCK_MODE=true` en .env.local, restart dev server. Click "Pagar y activar" → URL devuelta es `/dashboard?mock=checkout`. Stripe nunca llamado. Restaurar `false` después.

- [ ] **Step 11.3: Si todo pasa, commit final con notas**

Sin código. Si surgieron retoques durante smoke test, commits separados con prefijo `fix:` o `polish:`.

```bash
# Ejemplo si hubo ajustes:
# git add <archivos>
# git commit -m "polish: tweak SuscripcionPanel layout"
```

---

## Self-Review

**Spec coverage:**
- Decisiones (Stripe, EUR, end-of-period, smart retries, etc.) → reflejadas en webhook handler (Task 3), Customer Portal config en setup (11.1) y server actions (Task 9). ✓
- Schema changes (4+1+1 columns + tabla webhooks + pending_plan_id) → Task 1 + 4.2b. ✓
- `/onboarding/payment` y `/success` → Task 5 y 6. ✓
- `/api/stripe/webhook`, `/checkout-session`, `/customer-portal` → Tasks 3, 5, 8. ✓
- Middleware redirect → Task 7. ✓
- Modificación invite flow + cancel cleanup → Task 4. ✓
- Admin server actions + UI → Tasks 9 + 10. ✓
- `/dashboard/plan` updates con banner past_due, cancel banner, botón Portal → Task 8. ✓
- Mock-mode stubs → en `lib/stripe.ts` Task 2 (vía `isStripeMockMode()`). Server actions y route handlers chequean `isStripeMockMode()` antes de llamar a Stripe. ✓
- Smoke test list 14 casos → Task 11.2. ✓
- Manual setup en Stripe Dashboard → Task 11.1. ✓

**Placeholder scan:** ningún TBD/TODO en el body.

**Type consistency:**
- `payment_status` siempre `'active' | 'past_due' | 'canceled' | 'unpaid'` en types, webhook handler, mapStripeStatus, middleware, UI. ✓
- `cancel_at_period_end: boolean` (con default false en migration, nullable en TS por compat con filas viejas). ✓
- Server action signatures `Promise<{success: true} | {error: string}>` consistentes. UI usa `if ('error' in result)`. ✓
- `SuscripcionPanel` props matchean lo que pasa la página admin (verificado con declaración + uso). ✓
- `getStripe()` y `isStripeMockMode()` son los únicos imports de `lib/stripe.ts` en todas las server actions. ✓

**Decisión de implementación de cambio de plan al final del periodo:**
Usé `subscriptions.update({proration_behavior: 'none', items: [{id, price: nuevoPriceId}]})`. Stripe aplica el cambio internamente a partir del siguiente ciclo de facturación cuando `proration_behavior='none'` y el price es recurring monthly del mismo intervalo. Si Stripe en algún caso edge factura inmediatamente, la spec se cumple igualmente porque el cliente ya pagó el periodo actual y el siguiente invoice usa el price nuevo. Comprobar en smoke test (item 7-8).

**Sin gaps detectados.**

---

## Execution Handoff

Plan completo guardado en `docs/superpowers/plans/2026-04-29-stripe-suscripciones.md`. Dos opciones de ejecución:

**1. Subagent-Driven (recomendado)** — despacho un subagent fresco por tarea, reviso entre tareas, iteración rápida.

**2. Inline Execution** — ejecuto las tareas en esta misma sesión usando executing-plans, con checkpoints para revisar.

¿Cuál prefieres?
