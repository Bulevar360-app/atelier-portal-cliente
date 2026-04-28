import Link from 'next/link'
import { Building2, ChevronRight, Crown, Clock } from 'lucide-react'
import { InvitacionPendienteActions } from './InvitacionPendienteActions'

interface ClienteCardProps {
  id: string
  fullName: string | null
  companyName: string | null
  email: string
  planNombre?: string | null
  ticketsAbiertos: number
  facturasPendientes: number
  pending?: boolean
}

export function ClienteCard({
  id,
  fullName,
  companyName,
  email,
  planNombre,
  ticketsAbiertos,
  facturasPendientes,
  pending = false,
}: ClienteCardProps) {
  if (pending) {
    return (
      <div className="flex items-center gap-4 px-6 py-5 bg-amber-50/40">
        <div className="w-10 h-10 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
          <Clock size={16} className="text-amber-700" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-zinc-900 truncate">
              {fullName ?? email}
            </p>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border bg-amber-50 text-amber-700 border-amber-200 uppercase tracking-wider">
              Invitación pendiente
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
            <span>{email}</span>
            {companyName && (
              <span className="flex items-center gap-1">
                <Building2 size={11} />
                {companyName}
              </span>
            )}
          </div>
        </div>

        <InvitacionPendienteActions userId={id} email={email} />
      </div>
    )
  }

  return (
    <Link
      href={`/admin/clientes/${id}`}
      className="flex items-center gap-4 px-6 py-5 hover:bg-zinc-100 transition-colors group"
    >
      <div className="w-10 h-10 rounded-full bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0">
        <span className="text-gold text-sm font-semibold uppercase">
          {fullName?.charAt(0) ?? email.charAt(0)}
        </span>
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-zinc-900 group-hover:text-gold transition-colors truncate">
          {fullName ?? email}
        </p>
        <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
          {companyName && (
            <span className="flex items-center gap-1">
              <Building2 size={11} />
              {companyName}
            </span>
          )}
          {planNombre && (
            <span className="flex items-center gap-1">
              <Crown size={11} className="text-gold/60" />
              {planNombre}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {ticketsAbiertos > 0 && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border bg-blue-50 text-blue-700 border-blue-200">
            {ticketsAbiertos} ticket{ticketsAbiertos > 1 ? 's' : ''}
          </span>
        )}
        {facturasPendientes > 0 && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border bg-amber-50 text-amber-700 border-amber-200">
            {facturasPendientes} factura{facturasPendientes > 1 ? 's' : ''}
          </span>
        )}
        <ChevronRight size={14} className="text-zinc-400 group-hover:text-gold/40 transition-colors" />
      </div>
    </Link>
  )
}
