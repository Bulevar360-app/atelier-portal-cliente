import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { responderTicket } from '@/app/actions/tickets'
import { formatDate } from '@/lib/utils'
import { ArrowLeft, User, Headphones } from 'lucide-react'
import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Ticket' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function TicketDetallePage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Ticket con mensajes
  const { data: ticket } = await supabase
    .from('tickets')
    .select('*')
    .eq('id', id)
    .eq('cliente_id', user.id)
    .single()

  if (!ticket) notFound()

  const { data: mensajes } = await supabase
    .from('ticket_mensajes')
    .select('*, profiles(full_name, company_name)')
    .eq('ticket_id', id)
    .order('created_at', { ascending: true })

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .single()

  const categoriaLabels: Record<string, string> = {
    web: 'Web', facturacion: 'Facturación',
    tecnico: 'Técnico', diseno: 'Diseño', otro: 'Otro',
  }

  const responderConId = responderTicket.bind(null, id)
  const cerrado = ticket.estado === 'cerrado'

  return (
    <div className="animate-fade-in">
      <Header
        title={ticket.asunto}
        subtitle={`Ticket #${id.slice(0, 8).toUpperCase()}`}
      />

      <div className="px-8 py-8 max-w-3xl space-y-6">
        <Link
          href="/tickets"
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft size={14} />
          Volver a tickets
        </Link>

        {/* Info del ticket */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6">
          <div className="flex flex-wrap gap-3 mb-4">
            <Badge variant={ticket.estado} />
            <Badge variant={ticket.prioridad} />
            {ticket.categoria && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border bg-zinc-200/60 text-zinc-500 border-zinc-300">
                {categoriaLabels[ticket.categoria]}
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-600 leading-relaxed">{ticket.descripcion}</p>
          <p className="text-xs text-zinc-900/25 mt-4">
            Abierto el {formatDate(ticket.created_at)} · Última actualización {formatDate(ticket.updated_at)}
          </p>
        </div>

        {/* Hilo de mensajes */}
        {mensajes && mensajes.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
              Conversación
            </h2>
            {mensajes.map((msg) => {
              const isStaff = msg.es_staff
              const authorProfile = msg.profiles as { full_name: string | null } | null
              return (
                <div
                  key={msg.id}
                  className={`flex gap-4 ${isStaff ? 'flex-row' : 'flex-row-reverse'}`}
                >
                  {/* Avatar */}
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    isStaff
                      ? 'bg-gold-subtle border border-gold/20'
                      : 'bg-zinc-200 border border-zinc-300'
                  }`}>
                    {isStaff
                      ? <Headphones size={14} className="text-gold" />
                      : <User size={14} className="text-zinc-500" />
                    }
                  </div>

                  {/* Burbuja */}
                  <div className={`flex-1 max-w-lg ${isStaff ? '' : 'items-end'}`}>
                    <div className={`rounded-2xl px-5 py-4 ${
                      isStaff
                        ? 'bg-zinc-100 border border-gold/10 rounded-tl-sm'
                        : 'bg-zinc-200 border border-zinc-300 rounded-tr-sm'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-xs font-medium ${isStaff ? 'text-gold' : 'text-zinc-600'}`}>
                          {isStaff ? 'Atelier Digital' : (authorProfile?.full_name ?? 'Tú')}
                        </span>
                        <span className="text-xs text-zinc-900/25">{formatDate(msg.created_at)}</span>
                      </div>
                      <p className="text-sm text-zinc-900/80 leading-relaxed whitespace-pre-line">
                        {msg.contenido}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Formulario de respuesta */}
        {!cerrado ? (
          <div className="bg-white border border-zinc-200 rounded-2xl p-6">
            <h3 className="text-sm font-semibold text-zinc-900 mb-4">Añadir respuesta</h3>
            <form action={responderConId} className="space-y-4">
              <textarea
                name="contenido"
                required
                rows={5}
                placeholder="Escribe tu mensaje…"
                className="input-dark w-full resize-none"
              />
              <button type="submit" className="btn-gold px-6 py-2.5 text-sm">
                Enviar respuesta
              </button>
            </form>
          </div>
        ) : (
          <div className="text-center py-6">
            <p className="text-sm text-zinc-400">Este ticket está cerrado. Para continuar, abre un nuevo ticket.</p>
          </div>
        )}
      </div>
    </div>
  )
}
