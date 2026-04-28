import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatMonthYear, formatDuration } from '@/lib/utils'
import { BarChart3, Download, TrendingUp, Users, Eye, Clock, Target } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Informes' }

export default async function InformesPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: informes } = await supabase
    .from('informes')
    .select('*')
    .eq('cliente_id', user.id)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false })

  const ultimoInforme = informes?.[0]

  return (
    <div className="animate-fade-in">
      <Header
        title="Informes mensuales"
        subtitle="Rendimiento de tu presencia digital"
      />

      <div className="px-8 py-8 space-y-8">
        {!informes || informes.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-xl">
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="Sin informes disponibles"
              description="Los informes de rendimiento mensuales se publicarán aquí a partir del próximo mes."
            />
          </div>
        ) : (
          <>
            {/* Informe destacado: el más reciente */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif text-lg font-bold text-zinc-900">
                  Último informe —{' '}
                  <span className="text-gold">{formatMonthYear(ultimoInforme.mes, ultimoInforme.anio)}</span>
                </h2>
                {ultimoInforme.pdf_url && (
                  <a
                    href={ultimoInforme.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-outline flex items-center gap-2 text-sm px-4 py-2"
                  >
                    <Download size={14} />
                    Descargar PDF
                  </a>
                )}
              </div>

              {/* KPIs en grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Eye size={15} className="text-gold" />
                    <span className="text-xs text-zinc-500 uppercase tracking-wider">Visitas</span>
                  </div>
                  <p className="text-2xl font-bold text-zinc-900">
                    {ultimoInforme.visitas.toLocaleString('es-ES')}
                  </p>
                </div>

                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <TrendingUp size={15} className="text-gold" />
                    <span className="text-xs text-zinc-500 uppercase tracking-wider">Sesiones</span>
                  </div>
                  <p className="text-2xl font-bold text-zinc-900">
                    {ultimoInforme.sesiones.toLocaleString('es-ES')}
                  </p>
                </div>

                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Users size={15} className="text-gold" />
                    <span className="text-xs text-zinc-500 uppercase tracking-wider">Nuevos usuarios</span>
                  </div>
                  <p className="text-2xl font-bold text-zinc-900">
                    {ultimoInforme.usuarios_nuevos.toLocaleString('es-ES')}
                  </p>
                </div>

                {ultimoInforme.tasa_rebote !== null && (
                  <div className="bg-white border border-zinc-200 rounded-xl p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <BarChart3 size={15} className="text-gold" />
                      <span className="text-xs text-zinc-500 uppercase tracking-wider">Tasa rebote</span>
                    </div>
                    <p className="text-2xl font-bold text-zinc-900">
                      {ultimoInforme.tasa_rebote}%
                    </p>
                  </div>
                )}

                {ultimoInforme.tiempo_medio_sesion !== null && (
                  <div className="bg-white border border-zinc-200 rounded-xl p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <Clock size={15} className="text-gold" />
                      <span className="text-xs text-zinc-500 uppercase tracking-wider">Tiempo medio</span>
                    </div>
                    <p className="text-2xl font-bold text-zinc-900">
                      {formatDuration(ultimoInforme.tiempo_medio_sesion)}
                    </p>
                  </div>
                )}

                {ultimoInforme.conversiones > 0 && (
                  <div className="bg-white border border-zinc-200 rounded-xl p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <Target size={15} className="text-gold" />
                      <span className="text-xs text-zinc-500 uppercase tracking-wider">Conversiones</span>
                    </div>
                    <p className="text-2xl font-bold text-zinc-900">
                      {ultimoInforme.conversiones}
                    </p>
                  </div>
                )}
              </div>

              {/* Resumen */}
              {ultimoInforme.resumen && (
                <div className="mt-4 bg-white border border-gold/10 rounded-xl p-6">
                  <h3 className="text-xs font-medium text-gold/60 uppercase tracking-wider mb-3">
                    Análisis del equipo
                  </h3>
                  <p className="text-sm text-zinc-600 leading-relaxed whitespace-pre-line">
                    {ultimoInforme.resumen}
                  </p>
                </div>
              )}
            </div>

            {/* Histórico */}
            {informes.length > 1 && (
              <div>
                <h2 className="font-serif text-base font-bold text-zinc-900 mb-4">Histórico</h2>
                <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-dark-400 overflow-hidden">
                  {informes.slice(1).map((informe) => (
                    <div
                      key={informe.id}
                      className="flex items-center justify-between px-6 py-4 hover:bg-zinc-100 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-medium text-zinc-900 capitalize">
                          {formatMonthYear(informe.mes, informe.anio)}
                        </p>
                        <div className="flex items-center gap-4 mt-1">
                          <span className="text-xs text-zinc-500">
                            {informe.visitas.toLocaleString('es-ES')} visitas
                          </span>
                          <span className="text-xs text-zinc-500">
                            {informe.sesiones.toLocaleString('es-ES')} sesiones
                          </span>
                        </div>
                      </div>
                      {informe.pdf_url && (
                        <a
                          href={informe.pdf_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-gold/60 hover:text-gold transition-colors"
                        >
                          <Download size={13} />
                          PDF
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
