'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

export async function crearTicket(formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const asunto = formData.get('asunto') as string
  const descripcion = formData.get('descripcion') as string
  const prioridad = formData.get('prioridad') as 'baja' | 'media' | 'alta' | 'urgente'
  const categoria = formData.get('categoria') as 'web' | 'facturacion' | 'tecnico' | 'diseno' | 'otro'

  if (!asunto?.trim() || !descripcion?.trim()) {
    return { error: 'El asunto y la descripción son obligatorios.' }
  }

  const { data: ticket, error } = await supabase
    .from('tickets')
    .insert({
      cliente_id: user.id,
      asunto: asunto.trim(),
      descripcion: descripcion.trim(),
      prioridad: prioridad || 'media',
      categoria: categoria || null,
      estado: 'abierto',
    })
    .select('id')
    .single()

  if (error) {
    return { error: 'No se pudo crear el ticket. Inténtalo de nuevo.' }
  }

  revalidatePath('/tickets')
  redirect(`/tickets/${ticket.id}`)
}

export async function responderTicket(ticketId: string, formData: FormData) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const contenido = formData.get('contenido') as string

  if (!contenido?.trim()) {
    return { error: 'El mensaje no puede estar vacío.' }
  }

  // Verificar que el ticket pertenece al usuario
  const { data: ticket } = await supabase
    .from('tickets')
    .select('id, estado')
    .eq('id', ticketId)
    .eq('cliente_id', user.id)
    .single()

  if (!ticket) {
    return { error: 'Ticket no encontrado.' }
  }

  if (ticket.estado === 'cerrado') {
    return { error: 'Este ticket está cerrado.' }
  }

  const { error } = await supabase.from('ticket_mensajes').insert({
    ticket_id: ticketId,
    autor_id: user.id,
    contenido: contenido.trim(),
    es_staff: false,
  })

  if (error) {
    return { error: 'No se pudo enviar el mensaje.' }
  }

  revalidatePath(`/tickets/${ticketId}`)
  return { success: true }
}
