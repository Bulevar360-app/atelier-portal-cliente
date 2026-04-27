import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { ClienteCard } from '@/components/admin/ClienteCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { Users } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Clientes' }

export default async function AdminClientesPage() {
  await requireAdmin()
  const supabase = await createClient()

  const { data: clientes } = await supabase
    .from('profiles')
    .select('id, email, full_name, company_name')
    .eq('role', 'cliente')
    .order('full_name', { ascending: true })

  const summaries = await Promise.all(
    (clientes ?? []).map(async (c) => {
      const [ticketsRes, facturasRes, planRes] = await Promise.all([
        supabase
          .from('tickets')
          .select('id', { count: 'exact', head: true })
          .eq('cliente_id', c.id)
          .in('estado', ['abierto', 'en_progreso']),
        supabase
          .from('facturas')
          .select('id', { count: 'exact', head: true })
          .eq('cliente_id', c.id)
          .in('estado', ['pendiente', 'vencida']),
        supabase
          .from('cliente_planes')
          .select('planes(nombre)')
          .eq('cliente_id', c.id)
          .eq('estado', 'activo')
          .maybeSingle(),
      ])
      const planNombre =
        (planRes.data?.planes as { nombre: string } | null)?.nombre ?? null
      return {
        ...c,
        ticketsAbiertos: ticketsRes.count ?? 0,
        facturasPendientes: facturasRes.count ?? 0,
        planNombre,
      }
    })
  )

  return (
    <div className="animate-fade-in">
      <Header title="Clientes" subtitle="Listado completo de clientes registrados" />

      <div className="px-8 py-8">
        <div className="bg-dark-200 border border-dark-400 rounded-xl overflow-hidden">
          {summaries.length === 0 ? (
            <EmptyState
              icon={<Users size={22} />}
              title="Sin clientes"
              description="Aún no hay perfiles con rol 'cliente'. Crea uno desde Authentication → Users."
            />
          ) : (
            <div className="divide-y divide-dark-400">
              {summaries.map((c) => (
                <ClienteCard
                  key={c.id}
                  id={c.id}
                  fullName={c.full_name}
                  companyName={c.company_name}
                  email={c.email}
                  planNombre={c.planNombre}
                  ticketsAbiertos={c.ticketsAbiertos}
                  facturasPendientes={c.facturasPendientes}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
