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
    console.error('[invitarCliente] inviteUserByEmail error:', {
      message: inviteError.message,
      status: inviteError.status,
      name: inviteError.name,
      redirectTo: `${origin}/accept-invite`,
    })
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
    console.error('[invitarCliente] profile update error:', {
      message: profileError.message,
      code: profileError.code,
      details: profileError.details,
      hint: profileError.hint,
      userId,
    })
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
  try {
    await requireAdmin()

    if (isMockMode()) return { success: true }

    const admin = createAdminClient()
    const origin = await getOrigin()

    // Recuperar email del user
    const { data: { user }, error: getErr } = await admin.auth.admin.getUserById(userId)
    if (getErr || !user) {
      console.error('[reenviarInvitacion] getUserById error:', { userId, getErr })
      return { error: 'Usuario no encontrado' }
    }
    if (user.last_sign_in_at) {
      return { error: 'Este cliente ya activó su cuenta — no hace falta reenviar invitación.' }
    }

    const { error } = await admin.auth.admin.inviteUserByEmail(user.email!, {
      redirectTo: `${origin}/accept-invite`,
    })

    if (error) {
      console.error('[reenviarInvitacion] inviteUserByEmail error:', {
        userId,
        email: user.email,
        message: error.message,
        status: error.status,
        name: error.name,
      })
      return { error: 'No se pudo reenviar la invitación.' }
    }

    revalidatePath('/admin/clientes')
    return { success: true }
  } catch (e) {
    console.error('[reenviarInvitacion] uncaught exception:', e)
    return { error: 'Error inesperado reenviando la invitación. Mira la consola del servidor.' }
  }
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
