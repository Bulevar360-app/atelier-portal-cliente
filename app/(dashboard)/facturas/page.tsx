import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatCurrency, formatDate, formatDateShort } from '@/lib/utils'
import { FileText, Download, ExternalLink } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Facturas' }

export default async function FacturasPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: facturas } = await supabase
    .from('facturas')
    .select('*')
    .eq('cliente_id', user.id)
    .order('fecha_emision', { ascending: false })

  const pendienteTotal = facturas
    ?.filter((f) => f.estado === 'pendiente')
    .reduce((sum, f) => sum + f.total, 0) ?? 0

  const pagadaTotal = facturas
    ?.filter((f) => f.estado === 'pagada')
    .reduce((sum, f) => sum + f.total, 0) ?? 0

  return (
    <div className="animate-fade-in">
      <Header title="Facturas" subtitle="Historial completo de tus facturas" />

      <div className="px-8 py-8 space-y-6">
        {/* Resumen */}
        {facturas && facturas.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-dark-200 border border-dark-400 rounded-xl p-5">
              <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Total facturas</p>
              <p className="text-2xl font-bold text-white">{facturas.length}</p>
            </div>
            <div className="bg-dark-200 border border-dark-400 rounded-xl p-5">
              <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Pendiente de pago</p>
              <p className="text-2xl font-bold text-amber-400">{formatCurrency(pendienteTotal)}</p>
            </div>
            <div className="bg-dark-200 border border-dark-400 rounded-xl p-5">
              <p className="text-xs text-white/40 uppercase tracking-wider mb-2">Total pagado</p>
              <p className="text-2xl font-bold text-emerald-400">{formatCurrency(pagadaTotal)}</p>
            </div>
          </div>
        )}

        {/* Tabla */}
        <div className="bg-dark-200 border border-dark-400 rounded-xl overflow-hidden">
          {!facturas || facturas.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="Sin facturas"
              description="Cuando se emitan tus facturas aparecerán aquí."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-dark-400">
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      Número
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      Concepto
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      Fecha emisión
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      Vencimiento
                    </th>
                    <th className="text-right px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      Importe
                    </th>
                    <th className="text-right px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      IVA
                    </th>
                    <th className="text-right px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      Total
                    </th>
                    <th className="text-center px-6 py-4 text-xs font-medium text-white/40 uppercase tracking-wider">
                      Estado
                    </th>
                    <th className="px-6 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-400">
                  {facturas.map((factura) => (
                    <tr
                      key={factura.id}
                      className="hover:bg-dark-300 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <span className="text-xs font-mono text-gold/70">{factura.numero}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <p className="text-sm font-medium text-white">{factura.concepto}</p>
                          {factura.notas && (
                            <p className="text-xs text-white/30 mt-0.5 truncate max-w-xs">{factura.notas}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-white/60">{formatDateShort(factura.fecha_emision)}</span>
                      </td>
                      <td className="px-6 py-4">
                        {factura.fecha_vencimiento ? (
                          <span className={`text-sm ${
                            factura.estado === 'vencida' ? 'text-red-400' : 'text-white/60'
                          }`}>
                            {formatDateShort(factura.fecha_vencimiento)}
                          </span>
                        ) : (
                          <span className="text-white/20">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm text-white/70">{formatCurrency(factura.importe)}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm text-white/50">{formatCurrency(factura.iva)}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-sm font-semibold text-white">{formatCurrency(factura.total)}</span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <Badge variant={factura.estado} />
                      </td>
                      <td className="px-6 py-4 text-right">
                        {factura.pdf_url ? (
                          <a
                            href={factura.pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-gold/60 hover:text-gold transition-colors"
                          >
                            <Download size={13} />
                            PDF
                          </a>
                        ) : (
                          <span className="text-xs text-white/20">Sin PDF</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <p className="text-xs text-white/20 text-center">
          Para cualquier consulta sobre una factura, abre un ticket de soporte.
        </p>
      </div>
    </div>
  )
}
