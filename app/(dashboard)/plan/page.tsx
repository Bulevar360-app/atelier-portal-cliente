import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatDate, getDaysUntil } from '@/lib/utils'
import { Crown, Globe, Calendar, RefreshCw, Check, AlertTriangle } from 'lucide-react'
import type { Metadata } from 'next'
import type { Json } from '@/types/database'

export const metadata: Metadata = { title: 'Mi Plan' }

interface PlanCaracteristicas {
  mantenimiento?: boolean
  hosting?: boolean
  ssl?: boolean
  soporte_email?: boolean
  soporte_telefono?: boolean
  soporte_prioritario?: boolean
  actualizaciones?: string
  copias_seguridad?: string
  informes_mensuales?: boolean
  seo_mensual?: boolean
  gestor_dedicado?: boolean
}

const caracteristicaLabels: Record<string, string> = {
  mantenimiento: 'Mantenimiento web',
  hosting: 'Hosting incluido',
  ssl: 'Certificado SSL',
  soporte_email: 'Soporte por email',
  soporte_telefono: 'Soporte telefónico',
  soporte_prioritario: 'Soporte prioritario',
  informes_mensuales: 'Informes mensuales',
  seo_mensual: 'SEO mensual',
  gestor_dedicado: 'Gestor de cuenta dedicado',
}

export default async function PlanPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: clientePlan } = await supabase
    .from('cliente_planes')
    .select('*, planes(*)')
    .eq('cliente_id', user.id)
    .eq('estado', 'activo')
    .single()

  const plan = clientePlan?.planes as {
    nombre: string
    descripcion: string | null
    precio_mensual: number
    max_webs: number
    caracteristicas: Json
  } | null

  const caracteristicas = plan?.caracteristicas as PlanCaracteristicas | null
  const diasRenovacion = clientePlan ? getDaysUntil(clientePlan.fecha_renovacion) : null
  const proximaRenovacion = diasRenovacion !== null && diasRenovacion <= 30

  return (
    <div className="animate-fade-in">
      <Header
        title="Mi Plan"
        subtitle="Detalles de tu suscripción WebExpress"
      />

      <div className="px-8 py-8 space-y-6">
        {!clientePlan || !plan ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-zinc-100 border border-zinc-200 flex items-center justify-center mx-auto mb-5">
              <Crown size={22} className="text-zinc-400" />
            </div>
            <h3 className="text-base font-semibold text-zinc-600 mb-2">Sin plan activo</h3>
            <p className="text-sm text-zinc-400">
              Contacta con nosotros en{' '}
              <a href="mailto:hola@atelierdigital.es" className="text-gold/60 hover:text-gold transition-colors">
                hola@atelierdigital.es
              </a>{' '}
              para activar tu plan WebExpress.
            </p>
          </div>
        ) : (
          <>
            {/* Alerta renovación próxima */}
            {proximaRenovacion && (
              <div className="flex items-center gap-3 bg-amber-950/30 border border-amber-800/40 rounded-xl px-5 py-4">
                <AlertTriangle size={18} className="text-amber-400 shrink-0" />
                <p className="text-sm text-amber-300">
                  Tu plan se renueva en <strong>{diasRenovacion} días</strong> ({formatDate(clientePlan.fecha_renovacion)}).
                  Nos pondremos en contacto contigo pronto.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Tarjeta principal del plan */}
              <div className="lg:col-span-2 bg-white border border-gold/20 rounded-2xl overflow-hidden shadow-gold">
                {/* Header de la tarjeta */}
                <div className="bg-gradient-to-r from-dark-300 to-dark-200 border-b border-gold/10 px-7 py-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Crown size={16} className="text-gold" />
                        <span className="text-xs text-gold/60 uppercase tracking-widest font-medium">
                          Plan activo
                        </span>
                      </div>
                      <h2 className="font-serif text-2xl font-bold text-zinc-900">{plan.nombre}</h2>
                      {plan.descripcion && (
                        <p className="text-sm text-zinc-500 mt-1">{plan.descripcion}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-bold text-zinc-900">
                        {formatCurrency(plan.precio_mensual)}
                      </p>
                      <p className="text-xs text-zinc-400">/mes · IVA no incluido</p>
                    </div>
                  </div>
                </div>

                {/* Stats del plan */}
                <div className="grid grid-cols-3 divide-x divide-dark-400 border-b border-zinc-200">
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
                      <RefreshCw size={14} className={proximaRenovacion ? 'text-amber-400' : 'text-gold/60'} />
                      <span className="text-xs text-zinc-500 uppercase tracking-wider">Renovación</span>
                    </div>
                    <p className={`text-sm font-semibold ${proximaRenovacion ? 'text-amber-400' : 'text-zinc-900'}`}>
                      {formatDate(clientePlan.fecha_renovacion)}
                    </p>
                    {diasRenovacion !== null && (
                      <p className="text-xs text-zinc-400 mt-0.5">en {diasRenovacion} días</p>
                    )}
                  </div>
                </div>

                {/* Estado */}
                <div className="px-7 py-5 flex items-center gap-3">
                  <span className="text-xs text-zinc-500 uppercase tracking-wider">Estado:</span>
                  <Badge variant={clientePlan.estado} />
                </div>
              </div>

              {/* Características del plan */}
              <div className="bg-white border border-zinc-200 rounded-2xl p-6">
                <h3 className="text-sm font-semibold text-zinc-900 mb-5 flex items-center gap-2">
                  <Check size={14} className="text-gold" />
                  Incluido en tu plan
                </h3>
                <ul className="space-y-3">
                  {caracteristicas && Object.entries(caracteristicaLabels).map(([key, label]) => {
                    const value = caracteristicas[key as keyof PlanCaracteristicas]
                    if (value === undefined || value === false) return null
                    return (
                      <li key={key} className="flex items-start gap-3">
                        <div className="w-4 h-4 rounded-full bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0 mt-0.5">
                          <Check size={9} className="text-gold" />
                        </div>
                        <span className="text-sm text-zinc-600">{label}</span>
                      </li>
                    )
                  })}

                  {/* Actualizaciones */}
                  {caracteristicas?.actualizaciones && (
                    <li className="flex items-start gap-3">
                      <div className="w-4 h-4 rounded-full bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0 mt-0.5">
                        <Check size={9} className="text-gold" />
                      </div>
                      <span className="text-sm text-zinc-600">
                        Actualizaciones <span className="text-zinc-500">{caracteristicas.actualizaciones}</span>
                      </span>
                    </li>
                  )}

                  {/* Copias de seguridad */}
                  {caracteristicas?.copias_seguridad && (
                    <li className="flex items-start gap-3">
                      <div className="w-4 h-4 rounded-full bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0 mt-0.5">
                        <Check size={9} className="text-gold" />
                      </div>
                      <span className="text-sm text-zinc-600">
                        Copias de seguridad <span className="text-zinc-500">{caracteristicas.copias_seguridad}</span>
                      </span>
                    </li>
                  )}
                </ul>

                {clientePlan.notas && (
                  <div className="mt-6 pt-5 border-t border-zinc-200">
                    <p className="text-xs text-zinc-400 leading-relaxed">{clientePlan.notas}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Barra progreso webs */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium text-zinc-900 flex items-center gap-2">
                  <Globe size={14} className="text-gold" />
                  Webs en uso
                </h3>
                <span className="text-sm text-zinc-600">
                  {clientePlan.webs_activas} de {plan.max_webs}
                </span>
              </div>
              <div className="w-full bg-zinc-200 rounded-full h-2">
                <div
                  className="h-2 rounded-full bg-gold-gradient-v transition-all duration-500"
                  style={{ width: `${Math.min((clientePlan.webs_activas / plan.max_webs) * 100, 100)}%` }}
                />
              </div>
              {clientePlan.webs_activas >= plan.max_webs && (
                <p className="text-xs text-amber-400 mt-3">
                  Has alcanzado el límite de webs de tu plan. Contáctanos para ampliar.
                </p>
              )}
            </div>

            {/* CTA contacto */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-zinc-900">¿Quieres cambiar de plan?</p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Contáctanos y te asesoramos sin compromiso.
                </p>
              </div>
              <a
                href="mailto:hola@atelierdigital.es?subject=Solicitud%20cambio%20de%20plan"
                className="btn-outline inline-flex items-center gap-2 text-sm px-5 py-2.5 shrink-0"
              >
                Contactar
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
