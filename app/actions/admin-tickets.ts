'use server'

import { createClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

const ESTADOS_VALIDOS = ['abierto', 'en_progreso', 'resuelto', 'cerrado'] as const
type Estado = typeof ESTADOS_VALIDOS[number]

export async function responderComoStaff(ticketId: string, formData: FormData) {
  const { userId } = await requireAdmin()
  const supabase = await createClient()

  const contenido = formData.get('contenido') as string
  if (!contenido?.trim()) {
    return { error: 'El mensaje no puede estar vacío.' }
  }

  const { data: ticket } = await supabase
    .from('tickets')
    .select('id, estado')
    .eq('id', ticketId)
    .single()

  if (!ticket) return { error: 'Ticket no encontrado.' }
  if (ticket.estado === 'cerrado') return { error: 'Este ticket está cerrado.' }

  const { error } = await supabase.from('ticket_mensajes').insert({
    ticket_id: ticketId,
    autor_id: userId,
    contenido: contenido.trim(),
    es_staff: true,
  })

  if (error) return { error: 'No se pudo enviar el mensaje.' }

  revalidatePath(`/admin/tickets/${ticketId}`)
  return { success: true }
}

export async function cambiarEstadoTicket(ticketId: string, formData: FormData) {
  await requireAdmin()
  const supabase = await createClient()

  const nuevoEstado = formData.get('estado') as string
  if (!ESTADOS_VALIDOS.includes(nuevoEstado as Estado)) {
    return { error: 'Estado inválido.' }
  }

  const { error } = await supabase
    .from('tickets')
    .update({ estado: nuevoEstado as Estado })
    .eq('id', ticketId)

  if (error) return { error: 'No se pudo actualizar el estado.' }

  revalidatePath(`/admin/tickets/${ticketId}`)
  return { success: true }
}
