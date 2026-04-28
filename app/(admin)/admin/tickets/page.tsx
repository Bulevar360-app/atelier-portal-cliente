import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDate } from '@/lib/utils'
import { MessageSquare, ChevronRight, Building2 } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Soporte' }

const categoriaLabels: Record<string, string> = {
  web: 'Web',
  facturacion: 'Facturación',
  tecnico: 'Técnico',
  diseno: 'Diseño',
  otro: 'Otro',
}

interface TicketRow {
  id: string
  asunto: string
  estado: 'abierto' | 'en_progreso' | 'resuelto' | 'cerrado'
  prioridad: 'baja' | 'media' | 'alta' | 'urgente'
  categoria: string | null
  created_at: string
  cliente_id: string
  cliente: {
    full_name: string | null
    company_name: string | null
    email: string
  } | null
}

export default async function AdminTicketsPage() {
  await requireAdmin()
  const supabase = await createClient()

  const { data: tickets } = await supabase
    .from('tickets')
    .select('id, asunto, estado, prioridad, categoria, created_at, cliente_id, cliente:profiles!cliente_id(full_name, company_name, email)')
    .order('created_at', { ascending: false })

  const rows = (tickets ?? []) as unknown as TicketRow[]

  const abiertos = rows.filter((t) => t.estado === 'abierto').length
  const enProgreso = rows.filter((t) => t.estado === 'en_progreso').length
  const cerrados = rows.filter((t) => t.estado === 'resuelto' || t.estado === 'cerrado').length

  return (
    <div className="animate-fade-in">
      <Header
        title="Soporte"
        subtitle="Todos los tickets abiertos por los clientes"
      />

      <div className="px-8 py-8 space-y-6">
        {rows.length > 0 && (
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Total</p>
              <p className="text-2xl font-bold text-zinc-900">{rows.length}</p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Abiertos</p>
              <p className="text-2xl font-bold text-blue-600">{abiertos}</p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">En progreso</p>
              <p className="text-2xl font-bold text-purple-600">{enProgreso}</p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Cerrados</p>
              <p className="text-2xl font-bold text-emerald-600">{cerrados}</p>
            </div>
          </div>
        )}

        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState
              icon={<MessageSquare size={22} />}
              title="Sin tickets"
              description="Cuando un cliente abra un ticket de soporte aparecerá aquí."
            />
          ) : (
            <div className="divide-y divide-zinc-200">
              {rows.map((t) => {
                const clienteLabel =
                  t.cliente?.full_name ?? t.cliente?.email ?? 'Cliente desconocido'
                return (
                  <Link
                    key={t.id}
                    href={`/admin/tickets/${t.id}`}
                    className="flex items-center gap-4 px-6 py-5 hover:bg-zinc-100 transition-colors group"
                  >
                    <div
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        t.estado === 'abierto'
                          ? 'bg-blue-500'
                          : t.estado === 'en_progreso'
                          ? 'bg-purple-500'
                          : t.estado === 'resuelto'
                          ? 'bg-emerald-500'
                          : 'bg-zinc-300'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-zinc-900 group-hover:text-gold transition-colors truncate">
                            {t.asunto}
                          </p>
                          <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-500">
                            <span className="font-medium text-zinc-700">{clienteLabel}</span>
                            {t.cliente?.company_name && (
                              <span className="flex items-center gap-1">
                                <Building2 size={11} />
                                {t.cliente.company_name}
                              </span>
                            )}
                            <span>· {formatDate(t.created_at)}</span>
                            {t.categoria && (
                              <span>· {categoriaLabels[t.categoria] ?? t.categoria}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant={t.prioridad} />
                          <Badge variant={t.estado} />
                          <ChevronRight
                            size={14}
                            className="text-zinc-400 group-hover:text-gold/40 transition-colors"
                          />
                        </div>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
