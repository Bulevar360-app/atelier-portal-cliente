import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isMockMode } from '@/lib/supabase/mock'
import { Header } from '@/components/layout/Header'
import { ClienteCard } from '@/components/admin/ClienteCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { UserPlus, Users } from 'lucide-react'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Admin · Clientes' }

interface SearchParams {
  invited?: string
}

export default async function AdminClientesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireAdmin()
  const supabase = await createClient()
  const { invited } = await searchParams

  const { data: clientes } = await supabase
    .from('profiles')
    .select('id, email, full_name, company_name')
    .eq('role', 'cliente')
    .order('full_name', { ascending: true })

  // Detectar pendientes vía service-role listUsers().
  // Pendiente = auth.users.last_sign_in_at IS NULL
  const pendingIds = new Set<string>()
  if (!isMockMode()) {
    const admin = createAdminClient()
    const { data: usersList } = await admin.auth.admin.listUsers({ perPage: 1000 })
    for (const u of usersList?.users ?? []) {
      if (!u.last_sign_in_at) pendingIds.add(u.id)
    }
  }

  // Para cada cliente sacamos su resumen (tickets abiertos, facturas pendientes, plan)
  const summaries = await Promise.all(
    (clientes ?? []).map(async (c) => {
      const isPending = pendingIds.has(c.id)
      // Para pendientes saltamos las queries de resumen — aún no han generado nada
      if (isPending) {
        return {
          ...c,
          ticketsAbiertos: 0,
          facturasPendientes: 0,
          planNombre: null,
          pending: true,
        }
      }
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
        pending: false,
      }
    })
  )

  // Pendientes primero, luego activos
  summaries.sort((a, b) => {
    if (a.pending !== b.pending) return a.pending ? -1 : 1
    return (a.full_name ?? a.email).localeCompare(b.full_name ?? b.email)
  })

  return (
    <div className="animate-fade-in">
      <Header
        title="Clientes"
        subtitle="Listado completo de clientes registrados e invitaciones pendientes"
        action={
          <Link
            href="/admin/clientes/nuevo"
            className="btn-gold flex items-center gap-2 text-sm px-5 py-2.5"
          >
            <UserPlus size={15} />
            Invitar cliente
          </Link>
        }
      />

      <div className="px-8 py-8 space-y-4">
        {invited && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-sm text-emerald-700">
            Invitación enviada a <span className="font-medium">{invited}</span>. Aparecerá en la lista como "pendiente" hasta que active su cuenta.
          </div>
        )}

        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          {summaries.length === 0 ? (
            <EmptyState
              icon={<Users size={22} />}
              title="Sin clientes"
              description="Aún no hay perfiles con rol 'cliente'. Pulsa 'Invitar cliente' para empezar."
            />
          ) : (
            <div className="divide-y divide-zinc-200">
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
                  pending={c.pending}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
