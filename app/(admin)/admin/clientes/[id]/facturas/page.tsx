import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatCurrency, formatDateShort } from '@/lib/utils'
import { FileText, Download, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Facturas del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClienteFacturasPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single()
  if (!cliente || cliente.role !== 'cliente') notFound()

  const { data: facturas } = await supabase
    .from('facturas')
    .select('*')
    .eq('cliente_id', id)
    .order('fecha_emision', { ascending: false })

  return (
    <div className="animate-fade-in">
      <Header
        title="Facturas"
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
          {!facturas || facturas.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="Sin facturas"
              description="Este cliente aún no tiene facturas emitidas."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Número</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Concepto</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Emisión</th>
                    <th className="text-left px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Vencimiento</th>
                    <th className="text-right px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Total</th>
                    <th className="text-center px-6 py-4 text-xs font-medium text-zinc-500 uppercase tracking-wider">Estado</th>
                    <th className="px-6 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-400">
                  {facturas.map((f) => (
                    <tr key={f.id} className="hover:bg-zinc-100 transition-colors">
                      <td className="px-6 py-4">
                        <span className="text-xs font-mono text-gold/70">{f.numero}</span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-medium text-zinc-900">{f.concepto}</p>
                      </td>
                      <td className="px-6 py-4 text-sm text-zinc-600">{formatDateShort(f.fecha_emision)}</td>
                      <td className="px-6 py-4 text-sm">
                        {f.fecha_vencimiento ? (
                          <span className={f.estado === 'vencida' ? 'text-red-400' : 'text-zinc-600'}>
                            {formatDateShort(f.fecha_vencimiento)}
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right text-sm font-semibold text-zinc-900">{formatCurrency(f.total)}</td>
                      <td className="px-6 py-4 text-center"><Badge variant={f.estado} /></td>
                      <td className="px-6 py-4 text-right">
                        {f.pdf_url ? (
                          <a href={f.pdf_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-gold/60 hover:text-gold transition-colors">
                            <Download size={13} />
                            PDF
                          </a>
                        ) : (
                          <span className="text-xs text-zinc-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
