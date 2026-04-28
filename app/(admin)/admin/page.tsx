import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { StatCard } from '@/components/ui/Card'
import { Users, MessageSquare, FileText, BarChart3 } from 'lucide-react'
import { formatMonthYear } from '@/lib/utils'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Overview' }

export default async function AdminOverviewPage() {
  await requireAdmin()
  const supabase = await createClient()

  const [clientesRes, ticketsRes, facturasRes, ultimoInformeRes] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'cliente'),
    supabase.from('tickets').select('id', { count: 'exact', head: true }).in('estado', ['abierto', 'en_progreso']),
    supabase.from('facturas').select('id', { count: 'exact', head: true }).eq('estado', 'vencida'),
    supabase.from('informes').select('mes, anio').order('anio', { ascending: false }).order('mes', { ascending: false }).limit(1).maybeSingle(),
  ])

  const totalClientes = clientesRes.count ?? 0
  const ticketsAbiertos = ticketsRes.count ?? 0
  const facturasVencidas = facturasRes.count ?? 0
  const ultimoInforme = ultimoInformeRes.data

  return (
    <div className="animate-fade-in">
      <Header
        title="Overview"
        subtitle="Resumen agregado de todos los clientes"
      />

      <div className="px-8 py-8 space-y-8">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Clientes"
            value={totalClientes}
            sub={totalClientes === 1 ? 'cliente registrado' : 'clientes registrados'}
            icon={<Users size={16} />}
          />
          <StatCard
            label="Tickets abiertos"
            value={ticketsAbiertos}
            sub={ticketsAbiertos === 0 ? 'Sin pendientes' : 'Requieren atención'}
            icon={<MessageSquare size={16} />}
          />
          <StatCard
            label="Facturas vencidas"
            value={facturasVencidas}
            sub={facturasVencidas === 0 ? 'Todo al día' : 'Hacer seguimiento'}
            icon={<FileText size={16} />}
          />
          <StatCard
            label="Último informe"
            value={ultimoInforme ? formatMonthYear(ultimoInforme.mes, ultimoInforme.anio) : '—'}
            sub={ultimoInforme ? 'publicado' : 'Sin informes'}
            icon={<BarChart3 size={16} />}
          />
        </div>

        <p className="text-xs text-zinc-400 text-center">
          Para acciones (responder tickets, navegar clientes) usa el menú lateral.
        </p>
      </div>
    </div>
  )
}
