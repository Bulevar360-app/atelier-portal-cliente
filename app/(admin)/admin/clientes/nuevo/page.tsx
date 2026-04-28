import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { InvitarClienteForm } from './InvitarClienteForm'

export const metadata: Metadata = { title: 'Admin · Invitar cliente' }

export default async function NuevoClientePage() {
  await requireAdmin()
  const supabase = await createClient()

  const { data: planes } = await supabase
    .from('planes')
    .select('id, nombre, precio_mensual')
    .order('precio_mensual', { ascending: true })

  return (
    <div className="animate-fade-in">
      <Header title="Invitar cliente" subtitle="Da de alta un nuevo cliente y envíale el email de bienvenida" />

      <div className="px-8 py-8 space-y-6 max-w-2xl">
        <Link
          href="/admin/clientes"
          className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft size={14} />
          Volver al listado
        </Link>

        <div className="bg-white border border-zinc-200 rounded-xl p-8 shadow-card">
          <InvitarClienteForm planes={planes ?? []} />
        </div>
      </div>
    </div>
  )
}
