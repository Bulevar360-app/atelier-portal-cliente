import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatCurrency, formatDateShort } from '@/lib/utils'
import { FileText, Download } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Facturas' }

interface FacturaRow {
  id: string
  numero: string
  concepto: string
  fecha_emision: string
  fecha_vencimiento: string | null
  total: number
  estado: 'pagada' | 'pendiente' | 'vencida'
  pdf_url: string | null
  cliente_id: string
  cliente: {
    full_name: string | null
    company_name: string | null
    email: string
  } | null
}

export default async function AdminFacturasPage() {
  await requireAdmin()
  const supabase = await createClient()

  const { data: facturas } = await supabase
    .from('facturas')
    .select('id, numero, concepto, fecha_emision, fecha_vencimiento, total, estado, pdf_url, cliente_id, cliente:profiles!cliente_id(full_name, company_name, email)')
    .order('fecha_emision', { ascending: false })

  const rows = (facturas ?? []) as unknown as FacturaRow[]

  const totalEmitido = rows.reduce((sum, f) => sum + f.total, 0)
  const pendienteTotal = rows
    .filter((f) => f.estado === 'pendiente' || f.estado === 'vencida')
    .reduce((sum, f) => sum + f.total, 0)
  const pagadoTotal = rows
    .filter((f) => f.estado === 'pagada')
    .reduce((sum, f) => sum + f.total, 0)

  return (
    <div className="animate-fade-in">
      <Header
        title="Facturas"
        subtitle="Histórico completo de facturas emitidas a clientes"
      />

      <div className="px-8 py-8 space-y-6">
        {rows.length > 0 && (
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Total facturas</p>
              <p className="text-2xl font-bold text-zinc-900">{rows.length}</p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Total emitido</p>
              <p className="text-2xl font-bold text-zinc-900">{formatCurrency(totalEmitido)}</p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Pendiente / vencido</p>
              <p className="text-2xl font-bold text-amber-600">{formatCurrency(pendienteTotal)}</p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-zinc-500 uppercase tracking-wider mb-2">Cobrado</p>
              <p className="text-2xl font-bold text-emerald-600">{formatCurrency(pagadoTotal)}</p>
            </div>
          </div>
        )}

        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="Sin facturas"
              description="Aún no se ha emitido ninguna factura. Crea facturas desde Supabase o desde un cliente concreto."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Número</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Cliente</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Concepto</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Emisión</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Vencimiento</th>
                    <th className="text-right px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Total</th>
                    <th className="text-center px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Estado</th>
                    <th className="px-6 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {rows.map((f) => {
                    const clienteLabel =
                      f.cliente?.full_name ?? f.cliente?.email ?? 'Cliente desconocido'
                    return (
                      <tr key={f.id} className="hover:bg-zinc-100 transition-colors">
                        <td className="px-6 py-4">
                          <span className="text-xs font-mono text-gold/70">{f.numero}</span>
                        </td>
                        <td className="px-6 py-4">
                          <Link
                            href={`/admin/clientes/${f.cliente_id}/facturas`}
                            className="block group"
                          >
                            <p className="text-sm font-medium text-zinc-900 group-hover:text-gold transition-colors">
                              {clienteLabel}
                            </p>
                            {f.cliente?.company_name && (
                              <p className="text-xs text-zinc-500">{f.cliente.company_name}</p>
                            )}
                          </Link>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-zinc-700">{f.concepto}</p>
                        </td>
                        <td className="px-6 py-4 text-sm text-zinc-600">
                          {formatDateShort(f.fecha_emision)}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          {f.fecha_vencimiento ? (
                            <span className={f.estado === 'vencida' ? 'text-red-600' : 'text-zinc-600'}>
                              {formatDateShort(f.fecha_vencimiento)}
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right text-sm font-semibold text-zinc-900">
                          {formatCurrency(f.total)}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <Badge variant={f.estado} />
                        </td>
                        <td className="px-6 py-4 text-right">
                          {f.pdf_url ? (
                            <a
                              href={f.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs text-gold/70 hover:text-gold transition-colors"
                            >
                              <Download size={13} />
                              PDF
                            </a>
                          ) : (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
