import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { StatCard } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatDate, getDaysUntil } from '@/lib/utils'
import {
  FileText,
  MessageSquare,
  BarChart3,
  Crown,
  AlertCircle,
  ArrowRight,
} from 'lucide-react'
import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Dashboard' }

export default async function DashboardPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Cargar datos en paralelo
  const [profileRes, facturasRes, ticketsRes, informesRes, planRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase
      .from('facturas')
      .select('id, numero, concepto, total, estado, fecha_emision, fecha_vencimiento')
      .eq('cliente_id', user.id)
      .order('fecha_emision', { ascending: false })
      .limit(5),
    supabase
      .from('tickets')
      .select('id, asunto, estado, prioridad, created_at')
      .eq('cliente_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('informes')
      .select('id, titulo, mes, anio, visitas')
      .eq('cliente_id', user.id)
      .order('anio', { ascending: false })
      .order('mes', { ascending: false })
      .limit(1),
    supabase
      .from('cliente_planes')
      .select('*, planes(*)')
      .eq('cliente_id', user.id)
      .eq('estado', 'activo')
      .single(),
  ])

  const profile = profileRes.data
  const facturas = facturasRes.data ?? []
  const tickets = ticketsRes.data ?? []
  const ultimoInforme = informesRes.data?.[0]
  const clientePlan = planRes.data

  // Calcular stats
  const facturasPendientes = facturas.filter((f) => f.estado === 'pendiente').length
  const facturasVencidas = facturas.filter((f) => f.estado === 'vencida').length
  const ticketsAbiertos = tickets.filter((t) => t.estado === 'abierto' || t.estado === 'en_progreso').length
  const diasRenovacion = clientePlan ? getDaysUntil(clientePlan.fecha_renovacion) : null

  const greeting = () => {
    const h = new Date().getHours()
    if (h < 14) return 'Buenos días'
    if (h < 21) return 'Buenas tardes'
    return 'Buenas noches'
  }

  return (
    <div className="animate-fade-in">
      <Header
        title={`${greeting()}, ${profile?.full_name?.split(' ')[0] ?? 'cliente'}`}
        subtitle="Aquí tienes el resumen de tu cuenta"
      />

      <div className="px-8 py-8 space-y-8">
        {/* Alertas */}
        {(facturasVencidas > 0 || ticketsAbiertos > 0) && (
          <div className="space-y-3">
            {facturasVencidas > 0 && (
              <div className="flex items-center gap-3 bg-red-950/30 border border-red-800/40 rounded-xl px-5 py-4">
                <AlertCircle size={18} className="text-red-400 shrink-0" />
                <p className="text-sm text-red-300">
                  Tienes <strong>{facturasVencidas}</strong> factura{facturasVencidas > 1 ? 's' : ''} vencida{facturasVencidas > 1 ? 's' : ''}.{' '}
                  <Link href="/facturas" className="underline underline-offset-2 hover:text-red-200">
                    Revisar facturas
                  </Link>
                </p>
              </div>
            )}
            {ticketsAbiertos > 0 && (
              <div className="flex items-center gap-3 bg-amber-950/30 border border-amber-800/40 rounded-xl px-5 py-4">
                <AlertCircle size={18} className="text-amber-400 shrink-0" />
                <p className="text-sm text-amber-300">
                  Tienes <strong>{ticketsAbiertos}</strong> ticket{ticketsAbiertos > 1 ? 's' : ''} pendiente{ticketsAbiertos > 1 ? 's' : ''} de resolución.{' '}
                  <Link href="/tickets" className="underline underline-offset-2 hover:text-amber-200">
                    Ver tickets
                  </Link>
                </p>
              </div>
            )}
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Facturas pendientes"
            value={facturasPendientes}
            sub={facturasVencidas > 0 ? `${facturasVencidas} vencidas` : 'Todo al día'}
            icon={<FileText size={16} />}
          />
          <StatCard
            label="Tickets abiertos"
            value={ticketsAbiertos}
            sub={ticketsAbiertos === 0 ? 'Sin incidencias' : 'Requieren atención'}
            icon={<MessageSquare size={16} />}
          />
          <StatCard
            label="Último informe"
            value={ultimoInforme ? `${ultimoInforme.visitas.toLocaleString('es-ES')} visitas` : '—'}
            sub={ultimoInforme ? `${['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][ultimoInforme.mes - 1]} ${ultimoInforme.anio}` : 'Sin informes'}
            icon={<BarChart3 size={16} />}
          />
          <StatCard
            label="Renovación del plan"
            value={diasRenovacion !== null ? `${diasRenovacion} días` : '—'}
            sub={clientePlan ? (clientePlan.planes as { nombre: string }).nombre : 'Sin plan activo'}
            icon={<Crown size={16} />}
          />
        </div>

        {/* Dos columnas: facturas recientes + tickets recientes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Facturas recientes */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-200">
              <h2 className="font-semibold text-zinc-900 text-sm">Facturas recientes</h2>
              <Link
                href="/facturas"
                className="text-xs text-gold/60 hover:text-gold flex items-center gap-1 transition-colors"
              >
                Ver todas <ArrowRight size={12} />
              </Link>
            </div>
            <div className="divide-y divide-dark-400">
              {facturas.length === 0 ? (
                <p className="text-zinc-400 text-sm px-6 py-8 text-center">No hay facturas</p>
              ) : (
                facturas.slice(0, 4).map((factura) => (
                  <Link
                    key={factura.id}
                    href="/facturas"
                    className="flex items-center justify-between px-6 py-4 hover:bg-zinc-100 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900 truncate">{factura.concepto}</p>
                      <p className="text-xs text-zinc-500 mt-0.5">{factura.numero} · {formatDate(factura.fecha_emision)}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 ml-4">
                      <span className="text-sm font-semibold text-zinc-900">
                        {formatCurrency(factura.total)}
                      </span>
                      <Badge variant={factura.estado} />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>

          {/* Tickets recientes */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-200">
              <h2 className="font-semibold text-zinc-900 text-sm">Tickets de soporte</h2>
              <Link
                href="/tickets"
                className="text-xs text-gold/60 hover:text-gold flex items-center gap-1 transition-colors"
              >
                Ver todos <ArrowRight size={12} />
              </Link>
            </div>
            <div className="divide-y divide-dark-400">
              {tickets.length === 0 ? (
                <p className="text-zinc-400 text-sm px-6 py-8 text-center">No hay tickets</p>
              ) : (
                tickets.slice(0, 4).map((ticket) => (
                  <Link
                    key={ticket.id}
                    href={`/tickets/${ticket.id}`}
                    className="flex items-center justify-between px-6 py-4 hover:bg-zinc-100 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900 truncate">{ticket.asunto}</p>
                      <p className="text-xs text-zinc-500 mt-0.5">{formatDate(ticket.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-4">
                      <Badge variant={ticket.prioridad} />
                      <Badge variant={ticket.estado} />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
