# Admin: Invitar Cliente — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que el admin dé de alta nuevos clientes desde una pantalla del backoffice, con email de invitación, perfil pre-rellenado y plan opcional asignado en el mismo paso.

**Architecture:** Server actions con `SUPABASE_SERVICE_ROLE_KEY` que llaman a `auth.admin.inviteUserByEmail`. La fila en `profiles` la crea el trigger existente `on_auth_user_created`; la enriquecemos con un `UPDATE` en la misma action. Estado "invitación pendiente" se infiere de `auth.users.last_sign_in_at IS NULL`. Página pública `/accept-invite` para que el cliente fije contraseña.

**Tech Stack:** Next.js 15.5 (App Router) · React 19 · TypeScript · Supabase JS v2 + `@supabase/ssr` · Tailwind 3 · `lucide-react` · `next/font` (Orbitron / Roboto / Sora).

**Specs y referencias:**
- Spec: `docs/superpowers/specs/2026-04-28-admin-invitar-cliente-design.md`
- Patrón de página pública con set-password: `app/(auth)/reset-password/page.tsx`
- Patrón de server action admin: `app/actions/admin-tickets.ts`
- Patrón de lista admin: `app/(admin)/admin/clientes/page.tsx` (a modificar)

---

## File Structure

| Archivo | Op | Responsabilidad |
|---|---|---|
| `supabase/migrations/2026-04-28-add-nota-admin.sql` | Crear | Migration: añade `profiles.nota_admin text` |
| `types/database.ts` | Modificar | Añadir `nota_admin: string \| null` a Profile Row |
| `lib/supabase/admin.ts` | Crear | `createAdminClient()` con SERVICE_ROLE; `import 'server-only'` |
| `lib/supabase/mock.ts` | Modificar | Stubs para `auth.admin.inviteUserByEmail`, `deleteUser`, `listUsers` |
| `app/actions/admin-clientes.ts` | Crear | `invitarCliente`, `reenviarInvitacion`, `cancelarInvitacion` |
| `app/(admin)/admin/clientes/nuevo/page.tsx` | Crear | Server: carga catálogo de planes, render del Client Form |
| `app/(admin)/admin/clientes/nuevo/InvitarClienteForm.tsx` | Crear | Client: form con `useTransition`, llama a `invitarCliente` |
| `app/(auth)/accept-invite/page.tsx` | Crear | Client: cliente fija primera contraseña |
| `middleware.ts` | Modificar | Añadir `/accept-invite` a `isPublicRoute` |
| `app/(admin)/admin/clientes/page.tsx` | Modificar | Mezclar pendientes + activos; añadir botón CTA "Invitar cliente" |
| `components/admin/ClienteCard.tsx` | Modificar | Render condicional: si activo → drill-down; si pendiente → badge + acciones |
| `components/admin/InvitacionPendienteActions.tsx` | Crear | Client: botones "Reenviar" / "Cancelar" con confirm |

---

## Convenciones del repo (resumen rápido)

- **Estilo:** indentación 2 espacios, comillas simples, sin punto y coma final, lang=`es`.
- **Server actions** viven en `app/actions/*.ts` con `'use server'` arriba.
- **Client components** marcados con `'use client'` en la primera línea.
- **Auth:** `requireAdmin()` (de `lib/auth.ts`) en cada acción/página admin. Lanza redirect a `/dashboard` si no es admin.
- **Mock:** todo lo nuevo respeta `isMockMode()` y devuelve datos fake sin tocar Supabase.
- **Types:** `Database` viene de `types/database.ts`. Cualquier columna nueva se añade ahí.
- **Sin tests automatizados** (no hay infra). Se valida manualmente al final con la smoke list del spec.

---

## Task 1: Schema migration + actualizar tipos

**Files:**
- Create: `supabase/migrations/2026-04-28-add-nota-admin.sql`
- Modify: `types/database.ts:7-19` (Profile Row)

- [ ] **Step 1.1: Crear migration SQL**

Crear `supabase/migrations/2026-04-28-add-nota-admin.sql`:

```sql
-- ============================================================
-- nota_admin: nota interna del admin sobre un cliente.
-- No se muestra en el portal cliente (filtrado en frontend).
-- Aplicar vía: Supabase Dashboard → SQL Editor → paste → Run
-- ============================================================

alter table public.profiles
  add column if not exists nota_admin text;
```

- [ ] **Step 1.2: Actualizar tipo Profile en TS**

En `types/database.ts`, dentro de `profiles.Row`, añadir `nota_admin` debajo de `phone`:

```ts
        Row: {
          id: string
          email: string
          full_name: string | null
          company_name: string | null
          avatar_url: string | null
          phone: string | null
          nota_admin: string | null
          role: 'cliente' | 'admin'
          created_at: string
          updated_at: string
        }
```

- [ ] **Step 1.3: Verificar que tsc no se rompe**

Run: `cd /c/portal-atelier && npx tsc --noEmit 2>&1 | grep -c "error TS"`

Expected: número igual o menor que el actual (222 según verificación previa). Si sube, ha aparecido un error nuevo causado por el cambio de tipo. Buscarlo con `npx tsc --noEmit 2>&1 | grep "nota_admin"`.

- [ ] **Step 1.4: Documentar paso manual + commit**

La migration se aplica manualmente en Supabase Dashboard → SQL Editor (no hay CLI configurado). Esto se le comunica al usuario al final de la implementación, no se ejecuta automáticamente.

```bash
git add supabase/migrations/2026-04-28-add-nota-admin.sql types/database.ts
git commit -m "db: add profiles.nota_admin column for admin internal notes"
```

---

## Task 2: Cliente Supabase con service role

**Files:**
- Create: `lib/supabase/admin.ts`

- [ ] **Step 2.1: Crear admin client**

Crear `lib/supabase/admin.ts`:

```ts
import 'server-only'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { Database } from '@/types/database'

/**
 * Cliente Supabase con SERVICE_ROLE_KEY.
 * Bypassa RLS. Usar SOLO desde server actions o route handlers.
 * El `import 'server-only'` falla el build si se importa desde un Client Component.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceRoleKey) {
    throw new Error(
      'createAdminClient: faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY'
    )
  }

  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}
```

- [ ] **Step 2.2: Verificar que arranca sin tocar nada**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "%{http_code}\n" http://localhost:3000/admin/clientes`

Expected: `307` (redirect a login porque curl no tiene cookie) o `200`. Si sale `500`, el archivo nuevo está rompiendo el build. Mirar el log del dev server.

- [ ] **Step 2.3: Commit**

```bash
git add lib/supabase/admin.ts
git commit -m "feat: add Supabase service-role admin client"
```

---

## Task 3: Server actions de invitación

**Files:**
- Create: `app/actions/admin-clientes.ts`
- Modify: `lib/supabase/mock.ts:202-219` (objeto `auth` del mock)

- [ ] **Step 3.1: Crear server actions**

Crear `app/actions/admin-clientes.ts`:

```ts
'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/auth'
import { isMockMode } from '@/lib/supabase/mock'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'

interface InvitarInput {
  email: string
  full_name: string
  company_name?: string | null
  phone?: string | null
  plan_id?: string | null
  nota_admin?: string | null
}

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

async function getOrigin(): Promise<string> {
  const h = await headers()
  const proto = h.get('x-forwarded-proto') ?? 'http'
  const host = h.get('host') ?? 'localhost:3000'
  return `${proto}://${host}`
}

export async function invitarCliente(
  formData: FormData
): Promise<{ success: true; userId: string } | { error: string }> {
  await requireAdmin()

  const parsed = parseFormData(formData)
  if ('error' in parsed) return parsed

  if (isMockMode()) {
    return { success: true, userId: 'mock-user-id' }
  }

  const admin = createAdminClient()
  const origin = await getOrigin()

  // 1. Invitar (Supabase crea auth.user + dispara trigger que crea profiles row)
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
    parsed.email,
    {
      redirectTo: `${origin}/accept-invite`,
      data: {
        full_name: parsed.full_name,
        company_name: parsed.company_name,
        phone: parsed.phone,
      },
    }
  )

  if (inviteError) {
    if (inviteError.message.toLowerCase().includes('already')) {
      return {
        error: 'Este email ya está dado de alta. Búscalo en la lista de clientes.',
      }
    }
    return { error: 'No se pudo enviar la invitación. Inténtalo de nuevo.' }
  }

  const userId = invited.user?.id
  if (!userId) {
    return { error: 'Supabase no devolvió un ID de usuario válido.' }
  }

  // 2. Enriquecer profile con datos completos (el trigger solo guarda email + full_name)
  const { error: profileError } = await admin
    .from('profiles')
    .update({
      full_name: parsed.full_name,
      company_name: parsed.company_name,
      phone: parsed.phone,
      nota_admin: parsed.nota_admin,
    })
    .eq('id', userId)

  if (profileError) {
    return {
      error: 'Cliente creado pero no se pudo guardar el perfil completo. Edítalo en Supabase.',
    }
  }

  // 3. Asignar plan si lo eligió
  if (parsed.plan_id) {
    const { data: plan } = await admin
      .from('planes')
      .select('id')
      .eq('id', parsed.plan_id)
      .maybeSingle()

    if (!plan) {
      return {
        error: 'El plan seleccionado ya no está disponible. Recarga la página.',
      }
    }

    const today = new Date()
    const renewal = new Date(today)
    renewal.setDate(today.getDate() + 30)
    const toIso = (d: Date) => d.toISOString().slice(0, 10) // YYYY-MM-DD

    const { error: planError } = await admin.from('cliente_planes').insert({
      cliente_id: userId,
      plan_id: parsed.plan_id,
      webs_activas: 1,
      fecha_inicio: toIso(today),
      fecha_renovacion: toIso(renewal),
      estado: 'activo',
      notas: null,
    })

    if (planError) {
      return {
        error: 'Cliente creado pero no se pudo asignar el plan. Asígnalo manualmente.',
      }
    }
  }

  revalidatePath('/admin/clientes')
  return { success: true, userId }
}

export async function reenviarInvitacion(
  userId: string
): Promise<{ success: true } | { error: string }> {
  await requireAdmin()

  if (isMockMode()) return { success: true }

  const admin = createAdminClient()
  const origin = await getOrigin()

  // Recuperar email del user
  const { data: { user }, error: getErr } = await admin.auth.admin.getUserById(userId)
  if (getErr || !user) return { error: 'Usuario no encontrado' }
  if (user.last_sign_in_at) {
    return { error: 'Este cliente ya activó su cuenta — no hace falta reenviar invitación.' }
  }

  const { error } = await admin.auth.admin.inviteUserByEmail(user.email!, {
    redirectTo: `${origin}/accept-invite`,
  })

  if (error) return { error: 'No se pudo reenviar la invitación.' }

  revalidatePath('/admin/clientes')
  return { success: true }
}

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

  // ON DELETE CASCADE en profiles + cliente_planes limpia las filas asociadas
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) return { error: 'No se pudo cancelar la invitación.' }

  revalidatePath('/admin/clientes')
  return { success: true }
}
```

- [ ] **Step 3.2: Añadir mock stubs**

En `lib/supabase/mock.ts`, dentro del objeto retornado por `createMockClient()`, debajo del `auth` object existente, añadir el namespace `admin`. Buscar el bloque actual:

```ts
    auth: {
      async getUser() { ... },
      async signInWithPassword(...) { ... },
      async signOut() { ... },
      async resetPasswordForEmail(...) { ... },
      async updateUser(...) { ... },
      async getSession() { ... },
      onAuthStateChange(...) { ... },
    },
```

Y añadir como propiedad hermana de los métodos directos (sigue dentro de `auth`):

```ts
      admin: {
        async inviteUserByEmail(_email: string, _opts?: unknown) {
          return { data: { user: { id: 'mock-invited-user' } }, error: null }
        },
        async getUserById(_id: string) {
          return { data: { user: MOCK_USER }, error: null }
        },
        async deleteUser(_id: string) {
          return { data: {}, error: null }
        },
        async listUsers(_opts?: unknown) {
          return { data: { users: [] }, error: null }
        },
      },
```

- [ ] **Step 3.3: Verificar que el dev server sigue compilando**

Run: `tail -5 /c/Users/bulev/AppData/Local/Temp/claude/C--portal-atelier/b1430c3b-f41f-486b-8788-df4975ebdb80/tasks/by9oadmn3.output`

Expected: ninguna línea con "error" o "Error" o "Failed". Si `npm run dev` ya no corre en ese task, relanzarlo.

Run para validar tipo: `cd /c/portal-atelier && npx tsc --noEmit app/actions/admin-clientes.ts 2>&1 | head -20`

Expected: solo errores pre-existentes del codebase (los 222 conocidos), nada nuevo en el archivo.

- [ ] **Step 3.4: Commit**

```bash
git add app/actions/admin-clientes.ts lib/supabase/mock.ts
git commit -m "feat: server actions to invite, resend and cancel client invitations"
```

---

## Task 4: Página de formulario `/admin/clientes/nuevo`

**Files:**
- Create: `app/(admin)/admin/clientes/nuevo/page.tsx`
- Create: `app/(admin)/admin/clientes/nuevo/InvitarClienteForm.tsx`

- [ ] **Step 4.1: Crear server page que carga el catálogo de planes**

Crear `app/(admin)/admin/clientes/nuevo/page.tsx`:

```tsx
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { InvitarClienteForm } from './InvitarClienteForm'

export const metadata: Metadata = { title: 'Admin · Invitar cliente' }

export default async function NuevoClientePage() {
  await requireAdmin()
  const supabase = await createClient()

  const { data: planes } = await supabase
    .from('planes')
    .select('id, nombre, precio_mensual')
    .order('precio_mensual', { ascending: true })

  return (
    <div className="animate-fade-in">
      <Header title="Invitar cliente" subtitle="Da de alta un nuevo cliente y envíale el email de bienvenida" />

      <div className="px-8 py-8 space-y-6 max-w-2xl">
        <Link
          href="/admin/clientes"
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al listado
        </Link>

        <div className="bg-white border border-zinc-200 rounded-xl p-8 shadow-card">
          <InvitarClienteForm planes={planes ?? []} />
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4.2: Crear el client component del formulario**

Crear `app/(admin)/admin/clientes/nuevo/InvitarClienteForm.tsx`:

```tsx
'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { invitarCliente } from '@/app/actions/admin-clientes'
import { Loader2, Send } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'

interface PlanOption {
  id: string
  nombre: string
  precio_mensual: number
}

interface Props {
  planes: PlanOption[]
}

export function InvitarClienteForm({ planes }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(formData: FormData) {
    setError(null)
    startTransition(async () => {
      const result = await invitarCliente(formData)
      if ('error' in result) {
        setError(result.error)
        return
      }
      router.push(`/admin/clientes?invited=${encodeURIComponent(formData.get('email') as string)}`)
      router.refresh()
    })
  }

  return (
    <form action={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="email" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
          Email <span className="text-red-600">*</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="off"
          placeholder="cliente@empresa.com"
          className="input-dark w-full"
          disabled={isPending}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="full_name" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
            Nombre completo <span className="text-red-600">*</span>
          </label>
          <input
            id="full_name"
            name="full_name"
            type="text"
            required
            minLength={2}
            maxLength={100}
            placeholder="Carlos Martínez"
            className="input-dark w-full"
            disabled={isPending}
          />
        </div>
        <div>
          <label htmlFor="phone" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
            Teléfono
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            minLength={6}
            maxLength={20}
            placeholder="+34 912 345 678"
            className="input-dark w-full"
            disabled={isPending}
          />
        </div>
      </div>

      <div>
        <label htmlFor="company_name" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
          Empresa
        </label>
        <input
          id="company_name"
          name="company_name"
          type="text"
          minLength={2}
          maxLength={100}
          placeholder="Restaurante La Bodega"
          className="input-dark w-full"
          disabled={isPending}
        />
      </div>

      {planes.length > 0 && (
        <div>
          <label htmlFor="plan_id" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
            Plan asignado
          </label>
          <select
            id="plan_id"
            name="plan_id"
            className="input-dark w-full"
            disabled={isPending}
            defaultValue=""
          >
            <option value="">Sin plan (asignar después)</option>
            {planes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} — {formatCurrency(p.precio_mensual)}/mes
              </option>
            ))}
          </select>
          <p className="text-xs text-zinc-500 mt-1.5">
            Si asignas plan ahora, fecha de inicio = hoy y renovación = +30 días.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="nota_admin" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
          Nota interna (no la ve el cliente)
        </label>
        <textarea
          id="nota_admin"
          name="nota_admin"
          maxLength={500}
          rows={3}
          placeholder="Cliente referido por X. Plan especial acordado por email…"
          className="input-dark w-full resize-none"
          disabled={isPending}
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={() => history.back()}
          className="btn-ghost text-sm"
          disabled={isPending}
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="btn-gold flex items-center gap-2 text-sm disabled:opacity-50"
        >
          {isPending ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              Enviando…
            </>
          ) : (
            <>
              <Send size={15} />
              Enviar invitación
            </>
          )}
        </button>
      </div>
    </form>
  )
}
```

- [ ] **Step 4.3: Verificar que la ruta responde**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "%{http_code}\n" http://localhost:3000/admin/clientes/nuevo`

Expected: `307` (sin cookie de admin) o `200` (con cookie de admin si ya estás logueado en la sesión del navegador).

Mirar el log del dev server tras la primera petición: debe haber `✓ Compiled /admin/clientes/nuevo in N ms` sin errores.

- [ ] **Step 4.4: Commit**

```bash
git add app/\(admin\)/admin/clientes/nuevo/
git commit -m "feat: /admin/clientes/nuevo form to invite new clients"
```

---

## Task 5: Página pública `/accept-invite` + middleware

**Files:**
- Create: `app/(auth)/accept-invite/page.tsx`
- Modify: `middleware.ts:41-46` (lista `isPublicRoute`)

- [ ] **Step 5.1: Crear página accept-invite**

Crear `app/(auth)/accept-invite/page.tsx`. Esta página es prácticamente igual a `/reset-password` pero con copy distinto y redirect final a `/dashboard` en lugar de `/login`:

```tsx
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Eye, EyeOff, Loader2, CheckCircle2 } from 'lucide-react'

export default function AcceptInvitePage() {
  const router = useRouter()
  const supabase = createClient()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [tokenReady, setTokenReady] = useState(false)

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
        setTokenReady(true)
      }
    })

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setTokenReady(true)
    })

    return () => subscription.subscription.unsubscribe()
  }, [supabase])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setError('No se ha podido fijar la contraseña. El enlace puede haber expirado.')
        return
      }
      setDone(true)
      setTimeout(() => {
        router.push('/dashboard')
        router.refresh()
      }, 2000)
    } catch {
      setError('Error de conexión. Comprueba tu red.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md px-6 animate-slide-up">
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white border border-gold/30 shadow-gold mb-5">
          <span className="font-serif text-gold text-xl font-bold">A</span>
        </div>
        <h1 className="font-serif text-3xl font-bold text-zinc-900 mb-2">
          Bienvenido a Atelier Digital
        </h1>
        <p className="text-zinc-500 text-sm">
          Define tu contraseña para activar el acceso al portal
        </p>
      </div>

      <div className="bg-white border border-zinc-200 rounded-2xl p-8 shadow-card">
        {done ? (
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 mb-4">
              <CheckCircle2 size={22} className="text-emerald-600" />
            </div>
            <h2 className="text-lg font-semibold text-zinc-900 mb-2">
              Cuenta activada
            </h2>
            <p className="text-zinc-500 text-sm">
              Te llevamos a tu portal…
            </p>
          </div>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-zinc-900 mb-1">
              Tu primera contraseña
            </h2>
            <p className="text-zinc-500 text-sm mb-7">
              Mínimo 8 caracteres. La usarás cada vez que entres al portal.
            </p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="password" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input-dark w-full pr-12"
                    disabled={loading || !tokenReady}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  Confirmar contraseña
                </label>
                <input
                  id="confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  className="input-dark w-full"
                  disabled={loading || !tokenReady}
                />
              </div>

              {!tokenReady && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-700">
                  Esperando enlace válido… Si no llegaste aquí desde un email de invitación, pide a tu admin que te reenvíe la invitación.
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !password || !confirm || !tokenReady}
                className="btn-gold w-full flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Activando…
                  </>
                ) : (
                  'Activar mi cuenta'
                )}
              </button>
            </form>

            <Link
              href="/login"
              className="mt-6 inline-block text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
            >
              Cancelar
            </Link>
          </>
        )}
      </div>

      <p className="text-center text-zinc-400 text-xs mt-8">
        © {new Date().getFullYear()} Atelier Digital · Todos los derechos reservados
      </p>
    </div>
  )
}
```

- [ ] **Step 5.2: Añadir `/accept-invite` a rutas públicas del middleware**

En `middleware.ts:41-46`, modificar el bloque `isPublicRoute`:

```ts
  const isPublicRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/accept-invite') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon')
```

- [ ] **Step 5.3: Verificar acceso público a la página**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "%{http_code}\n" http://localhost:3000/accept-invite`

Expected: `200`. Si sale `307`, el middleware no incluye la ruta.

- [ ] **Step 5.4: Commit**

```bash
git add app/\(auth\)/accept-invite/ middleware.ts
git commit -m "feat: /accept-invite public page for first-time password setup"
```

---

## Task 6: Listar pendientes en `/admin/clientes` + CTA

**Files:**
- Modify: `app/(admin)/admin/clientes/page.tsx` (rewrite completo, recogiendo el patrón actual)
- Modify: `components/admin/ClienteCard.tsx` (añadir prop `pending` y render condicional)
- Create: `components/admin/InvitacionPendienteActions.tsx` (botones de reenviar/cancelar)

- [ ] **Step 6.1: Crear el client component de acciones**

Crear `components/admin/InvitacionPendienteActions.tsx`:

```tsx
'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { reenviarInvitacion, cancelarInvitacion } from '@/app/actions/admin-clientes'
import { Loader2, RotateCw, X } from 'lucide-react'

interface Props {
  userId: string
  email: string
}

export function InvitacionPendienteActions({ userId, email }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [resent, setResent] = useState(false)

  function handleReenviar(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setError(null)
    setResent(false)
    startTransition(async () => {
      const result = await reenviarInvitacion(userId)
      if ('error' in result) {
        setError(result.error)
        return
      }
      setResent(true)
      setTimeout(() => setResent(false), 3000)
      router.refresh()
    })
  }

  function handleCancelar(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setError(null)
    if (!confirm(`¿Cancelar la invitación de ${email}? Se borrará la cuenta y el email quedará libre para invitarlo de nuevo.`)) {
      return
    }
    startTransition(async () => {
      const result = await cancelarInvitacion(userId)
      if ('error' in result) {
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="flex items-center gap-2">
      {resent && <span className="text-xs text-emerald-600 font-medium">Reenviado ✓</span>}
      {error && <span className="text-xs text-red-700 truncate max-w-[200px]" title={error}>{error}</span>}
      <button
        type="button"
        onClick={handleReenviar}
        disabled={isPending}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-zinc-200 text-zinc-700 hover:border-gold/40 hover:text-zinc-900 disabled:opacity-50 transition-colors"
        title="Reenviar email de invitación"
      >
        {isPending ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />}
        Reenviar
      </button>
      <button
        type="button"
        onClick={handleCancelar}
        disabled={isPending}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors"
        title="Cancelar invitación (elimina la cuenta)"
      >
        <X size={12} />
        Cancelar
      </button>
    </div>
  )
}
```

- [ ] **Step 6.2: Modificar ClienteCard para soportar estado pendiente**

Sustituir `components/admin/ClienteCard.tsx` por:

```tsx
import Link from 'next/link'
import { Building2, ChevronRight, Crown, Clock } from 'lucide-react'
import { InvitacionPendienteActions } from './InvitacionPendienteActions'

interface ClienteCardProps {
  id: string
  fullName: string | null
  companyName: string | null
  email: string
  planNombre?: string | null
  ticketsAbiertos: number
  facturasPendientes: number
  pending?: boolean
}

export function ClienteCard({
  id,
  fullName,
  companyName,
  email,
  planNombre,
  ticketsAbiertos,
  facturasPendientes,
  pending = false,
}: ClienteCardProps) {
  if (pending) {
    return (
      <div className="flex items-center gap-4 px-6 py-5 bg-amber-50/40">
        <div className="w-10 h-10 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
          <Clock size={16} className="text-amber-700" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-zinc-900 truncate">
              {fullName ?? email}
            </p>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border bg-amber-50 text-amber-700 border-amber-200 uppercase tracking-wider">
              Invitación pendiente
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
            <span>{email}</span>
            {companyName && (
              <span className="flex items-center gap-1">
                <Building2 size={11} />
                {companyName}
              </span>
            )}
          </div>
        </div>

        <InvitacionPendienteActions userId={id} email={email} />
      </div>
    )
  }

  return (
    <Link
      href={`/admin/clientes/${id}`}
      className="flex items-center gap-4 px-6 py-5 hover:bg-zinc-100 transition-colors group"
    >
      <div className="w-10 h-10 rounded-full bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0">
        <span className="text-gold text-sm font-semibold uppercase">
          {fullName?.charAt(0) ?? email.charAt(0)}
        </span>
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-zinc-900 group-hover:text-gold transition-colors truncate">
          {fullName ?? email}
        </p>
        <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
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
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border bg-blue-50 text-blue-700 border-blue-200">
            {ticketsAbiertos} ticket{ticketsAbiertos > 1 ? 's' : ''}
          </span>
        )}
        {facturasPendientes > 0 && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200">
            {facturasPendientes} factura{facturasPendientes > 1 ? 's' : ''}
          </span>
        )}
        <ChevronRight size={14} className="text-zinc-400 group-hover:text-gold/40 transition-colors" />
      </div>
    </Link>
  )
}
```

- [ ] **Step 6.3: Modificar `/admin/clientes/page.tsx` para mezclar pendientes y añadir CTA**

Sustituir el contenido completo de `app/(admin)/admin/clientes/page.tsx` por:

```tsx
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isMockMode } from '@/lib/supabase/mock'
import { Header } from '@/components/layout/Header'
import { ClienteCard } from '@/components/admin/ClienteCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { UserPlus, Users } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Clientes' }

interface SearchParams {
  invited?: string
}

export default async function AdminClientesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireAdmin()
  const supabase = await createClient()
  const { invited } = await searchParams

  const { data: clientes } = await supabase
    .from('profiles')
    .select('id, email, full_name, company_name')
    .eq('role', 'cliente')
    .order('full_name', { ascending: true })

  // Detectar pendientes vía service-role listUsers().
  // Pendiente = auth.users.last_sign_in_at IS NULL
  const pendingIds = new Set<string>()
  if (!isMockMode()) {
    const admin = createAdminClient()
    const { data: usersList } = await admin.auth.admin.listUsers({ perPage: 1000 })
    for (const u of usersList?.users ?? []) {
      if (!u.last_sign_in_at) pendingIds.add(u.id)
    }
  }

  // Para cada cliente sacamos su resumen (tickets abiertos, facturas pendientes, plan)
  const summaries = await Promise.all(
    (clientes ?? []).map(async (c) => {
      const isPending = pendingIds.has(c.id)
      // Para pendientes saltamos las queries de resumen — aún no han generado nada
      if (isPending) {
        return {
          ...c,
          ticketsAbiertos: 0,
          facturasPendientes: 0,
          planNombre: null,
          pending: true,
        }
      }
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
        pending: false,
      }
    })
  )

  // Pendientes primero, luego activos
  summaries.sort((a, b) => {
    if (a.pending !== b.pending) return a.pending ? -1 : 1
    return (a.full_name ?? a.email).localeCompare(b.full_name ?? b.email)
  })

  return (
    <div className="animate-fade-in">
      <Header
        title="Clientes"
        subtitle="Listado completo de clientes registrados e invitaciones pendientes"
        action={
          <Link
            href="/admin/clientes/nuevo"
            className="btn-gold flex items-center gap-2 text-sm px-5 py-2.5"
          >
            <UserPlus size={15} />
            Invitar cliente
          </Link>
        }
      />

      <div className="px-8 py-8 space-y-4">
        {invited && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-sm text-emerald-700">
            Invitación enviada a <span className="font-medium">{invited}</span>. Aparecerá en la lista como "pendiente" hasta que active su cuenta.
          </div>
        )}

        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          {summaries.length === 0 ? (
            <EmptyState
              icon={<Users size={22} />}
              title="Sin clientes"
              description="Aún no hay perfiles con rol 'cliente'. Pulsa 'Invitar cliente' para empezar."
            />
          ) : (
            <div className="divide-y divide-zinc-200">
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
                  pending={c.pending}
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

- [ ] **Step 6.4: Verificar que la página compila y carga**

Run: `cd /c/portal-atelier && curl -sS -o /dev/null -w "%{http_code}\n" http://localhost:3000/admin/clientes`

Expected: `307` o `200` según sesión. Mirar log del dev server: `✓ Compiled /admin/clientes in N ms` sin errores.

- [ ] **Step 6.5: Commit**

```bash
git add app/\(admin\)/admin/clientes/page.tsx components/admin/ClienteCard.tsx components/admin/InvitacionPendienteActions.tsx
git commit -m "feat: list shows pending invitations with resend/cancel actions"
```

---

## Task 7: Manual smoke test + paso manual al usuario

Esta tarea no produce código. Es la validación end-to-end con Supabase real, y la lista de configuraciones que el usuario debe tocar en Supabase Dashboard antes de probar.

- [ ] **Step 7.1: Pasar al usuario los pasos manuales en Supabase Dashboard**

Comunicar al usuario (no ejecutar):

1. **Aplicar la migration** en Supabase Dashboard → SQL Editor → pegar:
   ```sql
   alter table public.profiles
     add column if not exists nota_admin text;
   ```
2. **URL Configuration → Redirect URLs**: añadir `http://localhost:3000/accept-invite`
3. **Authentication → Email Templates → Invite user**: opcionalmente personalizar el copy con branding Atelier Digital. Plantilla mínima sugerida:
   - Subject: `Has sido invitado a tu portal Atelier Digital`
   - Body: incluir saludo, explicación, botón con `{{ .ConfirmationURL }}`, footer con email de soporte.

- [ ] **Step 7.2: Ejecutar smoke test (cuando el usuario confirme que aplicó los pasos manuales)**

Seguir la lista de la sección "Tests" del spec, que se reproduce aquí:

1. Login como admin → ir a `/admin/clientes`
2. Click "Invitar cliente" → llega a `/admin/clientes/nuevo`
3. Rellenar formulario completo (con plan)
4. Submit → redirige a `/admin/clientes` con banner verde "Invitación enviada a X"
5. Verificar en lista: aparece arriba con badge ámbar "Invitación pendiente" + acciones Reenviar/Cancelar
6. Comprobar en Supabase → `auth.users` que existe el usuario e `invited_at` está; `last_sign_in_at` es null
7. Comprobar en Supabase → `public.profiles` que `full_name`, `company_name`, `phone`, `nota_admin` están
8. Comprobar (si plan asignado) en Supabase → `public.cliente_planes` que la fila existe con `estado='activo'`
9. Comprobar en bandeja de entrada del email invitado que llega el mensaje
10. Click en el link del email → caer en `/accept-invite` con mensaje "Esperando enlace válido…" si no hay token, o pidiendo password si lo hay
11. Fijar password → redirige a `/dashboard`, perfil pre-rellenado en sidebar
12. Volver al admin → la lista ya lo muestra como activo (sin badge pendiente)
13. Probar invitación duplicada: invitar otra vez al mismo email → debe salir "Este email ya está dado de alta"
14. Probar reenviar: invitar email nuevo, en lista pulsar "Reenviar" → confirmar visualmente "Reenviado ✓" y que llega segundo email
15. Probar cancelar: pulsar "Cancelar" → confirm → la fila desaparece, en `auth.users` no existe ya, email queda libre

- [ ] **Step 7.3: Si todo pasa, commit final con notas**

Si el smoke test pasa sin retoques, no hay nada que commitear de Task 7. Si aparecen ajustes (copy, paddings, validación extra), hacerlos en commits separados con prefijo `fix:` o `polish:`.

```bash
# Ejemplo si hubo retoques:
# git add <archivos>
# git commit -m "polish: tweak invitation form spacing and copy"
```

---

## Self-Review

**Spec coverage:**
- Decisión 1 (email vía Supabase Auth invite) → Task 3, paso 3.1, llamada `auth.admin.inviteUserByEmail`. ✓
- Decisión 2 (formulario con email + nombre + empresa + teléfono + plan + nota) → Task 4, paso 4.2, todos los campos presentes. ✓
- Decisión 3 (lista única con badge pendiente) → Task 6, pasos 6.2 y 6.3. ✓
- Decisión 4 (acciones reenviar + cancelar) → Task 6, paso 6.1 + Task 3, server actions. ✓
- Schema change `nota_admin` → Task 1. ✓
- Página pública `/accept-invite` → Task 5. ✓
- Middleware update → Task 5, paso 5.2. ✓
- Mock mode → Task 3, paso 3.1 (chequeos `isMockMode()`) y paso 3.2 (stubs). ✓
- Smoke test list → Task 7. ✓
- Configuración manual en Supabase Dashboard → Task 7, paso 7.1. ✓

**Placeholder scan:** ningún TBD/TODO/"implement later" en el plan. Cada step contiene código completo o comando exacto.

**Type consistency:**
- `invitarCliente` retorna `{ success: true; userId: string } | { error: string }`. El form (paso 4.2) hace `if ('error' in result)` — coincide.
- `reenviarInvitacion` y `cancelarInvitacion` retornan `{ success: true } | { error: string }`. El componente de acciones (paso 6.1) hace `if ('error' in result)` — coincide.
- `Profile` type: `nota_admin: string | null` añadido en Task 1, usado en Task 3 al hacer `.update({ nota_admin: ... })` — coincide.
- `ClienteCard` añade prop opcional `pending?: boolean`, llamantes existentes en `/admin/clientes` se actualizan en el rewrite del paso 6.3. No hay otros llamantes en el codebase (verificado con `grep ClienteCard`).

Sin gaps detectados.

---

## Execution Handoff

Plan completo guardado en `docs/superpowers/plans/2026-04-28-admin-invitar-cliente.md`. Dos opciones de ejecución:

**1. Subagent-Driven (recomendado)** — despacho un subagent fresco por tarea, reviso entre tareas, iteración rápida.

**2. Inline Execution** — ejecuto las tareas en esta misma sesión usando executing-plans, con checkpoints para revisar.

¿Cuál prefieres?
