import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDate } from '@/lib/utils'
import { MessageSquare, Plus, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Soporte' }

export default async function TicketsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: tickets } = await supabase
    .from('tickets')
    .select('*')
    .eq('cliente_id', user.id)
    .order('created_at', { ascending: false })

  const abiertos = tickets?.filter((t) => t.estado === 'abierto' || t.estado === 'en_progreso').length ?? 0
  const resueltos = tickets?.filter((t) => t.estado === 'resuelto' || t.estado === 'cerrado').length ?? 0

  const categoriaLabels: Record<string, string> = {
    web: 'Web',
    facturacion: 'Facturación',
    tecnico: 'Técnico',
    diseno: 'Diseño',
    otro: 'Otro',
  }

  return (
    <div className="animate-fade-in">
      <Header
        title="Soporte"
        subtitle="Gestiona tus peticiones de soporte"
        action={
          <Link
            href="/tickets/nuevo"
            className="btn-gold flex items-center gap-2 text-sm px-5 py-2.5"
          >
            <Plus size={15} />
            Nuevo ticket
          </Link>
        }
      />

      <div className="px-8 py-8 space-y-6">
        {/* Stats rápidas */}
        {tickets && tickets.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-dark-200 border border-dark-400 rounded-xl p-5">
              <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Total tickets</p>
              <p className="text-2xl font-bold text-white">{tickets.length}</p>
            </div>
            <div className="bg-dark-200 border border-dark-400 rounded-xl p-5">
              <p className="text-xs text-white/40 uppercase tracking-wider mb-2">En curso</p>
              <p className="text-2xl font-bold text-blue-400">{abiertos}</p>
            </div>
            <div className="bg-dark-200 border border-dark-400 rounded-xl p-5">
              <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Resueltos</p>
              <p className="text-2xl font-bold text-emerald-400">{resueltos}</p>
            </div>
          </div>
        )}

        {/* Lista de tickets */}
        <div className="bg-dark-200 border border-dark-400 rounded-xl overflow-hidden">
          {!tickets || tickets.length === 0 ? (
            <EmptyState
              icon={<MessageSquare size={22} />}
              title="Sin tickets"
              description="¿Tienes alguna duda o incidencia? Abre tu primer ticket y te atenderemos."
              action={
                <Link href="/tickets/nuevo" className="btn-gold inline-flex items-center gap-2 text-sm px-5 py-2.5">
                  <Plus size={15} />
                  Nuevo ticket
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-dark-400">
              {tickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  href={`/tickets/${ticket.id}`}
                  className="flex items-center gap-4 px-6 py-5 hover:bg-dark-300 transition-colors group"
                >
                  {/* Icono estado */}
                  <div className={`w-2 h-2 rounded-full shrink-0 ${
                    ticket.estado === 'abierto' ? 'bg-blue-400' :
                    ticket.estado === 'en_progreso' ? 'bg-purple-400' :
                    ticket.estado === 'resuelto' ? 'bg-emerald-400' : 'bg-white/20'
                  }`} />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white group-hover:text-gold transition-colors truncate">
                          {ticket.asunto}
                        </p>
                        <div className="flex items-center gap-3 mt-1.5">
                          <span className="text-xs text-white/30">{formatDate(ticket.created_at)}</span>
                          {ticket.categoria && (
                            <span className="text-xs text-white/30">
                              · {categoriaLabels[ticket.categoria]}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={ticket.prioridad} />
                        <Badge variant={ticket.estado} />
                        <ChevronRight size={14} className="text-white/20 group-hover:text-gold/40 transition-colors" />
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
