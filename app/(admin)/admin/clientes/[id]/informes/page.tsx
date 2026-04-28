import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatMonthYear } from '@/lib/utils'
import { BarChart3, Download, ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Informes del cliente' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminClienteInformesPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const supabase = await createClient()

  const { data: cliente } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single()
  if (!cliente || cliente.role !== 'cliente') notFound()

  const { data: informes } = await supabase
    .from('informes')
    .select('*')
    .eq('cliente_id', id)
    .order('anio', { ascending: false })
    .order('mes', { ascending: false })

  return (
    <div className="animate-fade-in">
      <Header
        title="Informes"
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
          {!informes || informes.length === 0 ? (
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="Sin informes"
              description="Este cliente aún no tiene informes mensuales publicados."
            />
          ) : (
            <div className="divide-y divide-dark-400">
              {informes.map((i) => (
                <div key={i.id} className="flex items-center justify-between px-6 py-5">
                  <div>
                    <p className="text-sm font-medium text-zinc-900 capitalize">
                      {formatMonthYear(i.mes, i.anio)}
                    </p>
                    <div className="flex items-center gap-4 mt-1 text-xs text-zinc-500">
                      <span>{i.visitas.toLocaleString('es-ES')} visitas</span>
                      <span>{i.sesiones.toLocaleString('es-ES')} sesiones</span>
                      <span>{i.conversiones} conversiones</span>
                    </div>
                  </div>
                  {i.pdf_url && (
                    <a
                      href={i.pdf_url}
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
          )}
        </div>
      </div>
    </div>
  )
}
