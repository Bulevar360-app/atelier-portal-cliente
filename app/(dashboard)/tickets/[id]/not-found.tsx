import Link from 'next/link'
import { MessageSquare } from 'lucide-react'

export default function TicketNotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-8">
      <div className="w-14 h-14 rounded-2xl bg-zinc-100 border border-zinc-200 flex items-center justify-center mb-5">
        <MessageSquare size={22} className="text-zinc-400" />
      </div>
      <h2 className="text-lg font-semibold text-zinc-600 mb-2">Ticket no encontrado</h2>
      <p className="text-sm text-zinc-400 mb-6 text-center">
        Este ticket no existe o no tienes permisos para verlo.
      </p>
      <Link href="/tickets" className="btn-ghost text-sm px-5 py-2.5 inline-flex">
        Volver a tickets
      </Link>
    </div>
  )
}
