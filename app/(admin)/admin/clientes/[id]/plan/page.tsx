import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatDate, getDaysUntil } from '@/lib/utils'
import { Crown, Globe, Calendar, RefreshCw, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Plan del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClientePlanPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single()
  if (!cliente || cliente.role !== 'cliente') notFound()

  const { data: clientePlan } = await supabase
    .from('cliente_planes')
    .select('*, planes(*)')
    .eq('cliente_id', id)
    .eq('estado', 'activo')
    .maybeSingle()

  const plan = clientePlan?.planes as {
    nombre: string
    descripcion: string | null
    precio_mensual: number
    max_webs: number
  } | null

  const diasRenovacion = clientePlan ? getDaysUntil(clientePlan.fecha_renovacion) : null

  return (
    <div className="animate-fade-in">
      <Header
        title="Plan"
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

        {!clientePlan || !plan ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center">
            <Crown size={22} className="text-zinc-400 mx-auto mb-4" />
            <h3 className="text-base font-semibold text-zinc-600">Sin plan activo</h3>
            <p className="text-sm text-zinc-400 mt-2">
              Asigna un plan a este cliente desde Supabase Studio (tabla <code className="text-gold/60">cliente_planes</code>).
            </p>
          </div>
        ) : (
          <div className="bg-white border border-gold/20 rounded-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-dark-300 to-dark-200 border-b border-gold/10 px-7 py-6">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Crown size={16} className="text-gold" />
                    <span className="text-xs text-gold/60 uppercase tracking-widest font-medium">Plan activo</span>
                  </div>
                  <h2 className="font-serif text-2xl font-bold text-zinc-900">{plan.nombre}</h2>
                  {plan.descripcion && <p className="text-sm text-zinc-500 mt-1">{plan.descripcion}</p>}
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold text-zinc-900">{formatCurrency(plan.precio_mensual)}</p>
                  <p className="text-xs text-zinc-400">/mes · IVA no incluido</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-dark-400">
              <div className="px-6 py-5">
                <div className="flex items-center gap-2 mb-1">
                  <Globe size={14} className="text-gold/60" />
                  <span className="text-xs text-zinc-500 uppercase tracking-wider">Webs activas</span>
                </div>
                <p className="text-xl font-bold text-zinc-900">
                  {clientePlan.webs_activas}
                  <span className="text-sm font-normal text-zinc-400"> / {plan.max_webs}</span>
                </p>
              </div>
              <div className="px-6 py-5">
                <div className="flex items-center gap-2 mb-1">
                  <Calendar size={14} className="text-gold/60" />
                  <span className="text-xs text-zinc-500 uppercase tracking-wider">Desde</span>
                </div>
                <p className="text-sm font-semibold text-zinc-900">{formatDate(clientePlan.fecha_inicio)}</p>
              </div>
              <div className="px-6 py-5">
                <div className="flex items-center gap-2 mb-1">
                  <RefreshCw size={14} className="text-gold/60" />
                  <span className="text-xs text-zinc-500 uppercase tracking-wider">Renovación</span>
                </div>
                <p className="text-sm font-semibold text-zinc-900">{formatDate(clientePlan.fecha_renovacion)}</p>
                {diasRenovacion !== null && <p className="text-xs text-zinc-400 mt-0.5">en {diasRenovacion} días</p>}
              </div>
            </div>

            <div className="px-7 py-5 border-t border-zinc-200 flex items-center gap-3">
              <span className="text-xs text-zinc-500 uppercase tracking-wider">Estado:</span>
              <Badge variant={clientePlan.estado} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
