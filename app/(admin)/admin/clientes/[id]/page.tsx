import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { StatCard } from '@/components/ui/Card'
import { getDaysUntil } from '@/lib/utils'
import {
  FileText,
  MessageSquare,
  BarChart3,
  Crown,
  ArrowLeft,
  ArrowRight,
  Mail,
  Phone,
  Building2,
} from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClienteDetailPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single()

  if (!cliente || cliente.role !== 'cliente') notFound()

  const [facturasRes, ticketsRes, informesRes, planRes] = await Promise.all([
    supabase.from('facturas').select('*').eq('cliente_id', id),
    supabase.from('tickets').select('*').eq('cliente_id', id),
    supabase.from('informes').select('*').eq('cliente_id', id).order('anio', { ascending: false }).order('mes', { ascending: false }).limit(1),
    supabase.from('cliente_planes').select('*, planes(nombre)').eq('cliente_id', id).eq('estado', 'activo').maybeSingle(),
  ])

  const facturasPendientes = (facturasRes.data ?? []).filter((f) => f.estado === 'pendiente').length
  const facturasVencidas = (facturasRes.data ?? []).filter((f) => f.estado === 'vencida').length
  const ticketsAbiertos = (ticketsRes.data ?? []).filter((t) => t.estado === 'abierto' || t.estado === 'en_progreso').length
  const ultimoInforme = informesRes.data?.[0]
  const clientePlan = planRes.data
  const diasRenovacion = clientePlan ? getDaysUntil(clientePlan.fecha_renovacion) : null

  const subSecciones = [
    { href: `/admin/clientes/${id}/facturas`, label: 'Ver facturas', icon: FileText, count: facturasRes.data?.length ?? 0 },
    { href: `/admin/clientes/${id}/tickets`, label: 'Ver tickets', icon: MessageSquare, count: ticketsRes.data?.length ?? 0 },
    { href: `/admin/clientes/${id}/informes`, label: 'Ver informes', icon: BarChart3, count: informesRes.data?.length ?? 0 },
    { href: `/admin/clientes/${id}/plan`, label: 'Ver plan', icon: Crown, count: clientePlan ? 1 : 0 },
  ]

  return (
    <div className="animate-fade-in">
      <Header
        title={cliente.full_name ?? cliente.email}
        subtitle={cliente.company_name ?? cliente.email}
      />

      <div className="px-8 py-8 space-y-8">
        <Link
          href="/admin/clientes"
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft size={14} />
          Volver a clientes
        </Link>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex items-center gap-3">
            <Mail size={14} className="text-gold/60 shrink-0" />
            <span className="text-sm text-zinc-700 truncate">{cliente.email}</span>
          </div>
          {cliente.phone && (
            <div className="flex items-center gap-3">
              <Phone size={14} className="text-gold/60 shrink-0" />
              <span className="text-sm text-zinc-700">{cliente.phone}</span>
            </div>
          )}
          {cliente.company_name && (
            <div className="flex items-center gap-3">
              <Building2 size={14} className="text-gold/60 shrink-0" />
              <span className="text-sm text-zinc-700 truncate">{cliente.company_name}</span>
            </div>
          )}
        </div>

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
            sub={clientePlan ? (clientePlan.planes as { nombre: string } | null)?.nombre ?? '—' : 'Sin plan'}
            icon={<Crown size={16} />}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {subSecciones.map((sec) => {
            const Icon = sec.icon
            return (
              <Link
                key={sec.href}
                href={sec.href}
                className="bg-white border border-zinc-200 rounded-xl px-5 py-4 flex items-center gap-3 hover:bg-zinc-100 transition-colors group"
              >
                <Icon size={18} className="text-gold/60" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-zinc-900">{sec.label}</p>
                  <p className="text-xs text-zinc-500">{sec.count} elemento{sec.count !== 1 ? 's' : ''}</p>
                </div>
                <ArrowRight size={14} className="text-zinc-400 group-hover:text-gold/60 transition-colors" />
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
