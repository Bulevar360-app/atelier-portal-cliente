import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDate } from '@/lib/utils'
import { MessageSquare, ChevronRight, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Tickets del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

const categoriaLabels: Record<string, string> = {
  web: 'Web', facturacion: 'Facturación', tecnico: 'Técnico', diseno: 'Diseño', otro: 'Otro',
}

export default async function AdminClienteTicketsPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single()
  if (!cliente || cliente.role !== 'cliente') notFound()

  const { data: tickets } = await supabase
    .from('tickets')
    .select('*')
    .eq('cliente_id', id)
    .order('created_at', { ascending: false })

  return (
    <div className="animate-fade-in">
      <Header
        title="Tickets"
        subtitle={`Cliente: ${cliente.full_name ?? cliente.email}`}
      />

      <div className="px-8 py-8 space-y-6">
        <Link
          href={`/admin/clientes/${id}`}
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al cliente
        </Link>

        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          {!tickets || tickets.length === 0 ? (
            <EmptyState
              icon={<MessageSquare size={22} />}
              title="Sin tickets"
              description="Este cliente aún no ha abierto tickets de soporte."
            />
          ) : (
            <div className="divide-y divide-dark-400">
              {tickets.map((t) => (
                <Link
                  key={t.id}
                  href={`/admin/tickets/${t.id}`}
                  className="flex items-center gap-4 px-6 py-5 hover:bg-zinc-100 transition-colors group"
                >
                  <div className={`w-2 h-2 rounded-full shrink-0 ${
                    t.estado === 'abierto' ? 'bg-blue-400' :
                    t.estado === 'en_progreso' ? 'bg-purple-400' :
                    t.estado === 'resuelto' ? 'bg-emerald-400' : 'bg-white/20'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 group-hover:text-gold transition-colors truncate">
                          {t.asunto}
                        </p>
                        <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-400">
                          <span>{formatDate(t.created_at)}</span>
                          {t.categoria && <span>· {categoriaLabels[t.categoria]}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={t.prioridad} />
                        <Badge variant={t.estado} />
                        <ChevronRight size={14} className="text-zinc-400 group-hover:text-gold/40 transition-colors" />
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
