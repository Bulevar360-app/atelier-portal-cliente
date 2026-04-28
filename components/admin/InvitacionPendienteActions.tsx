'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { reenviarInvitacion, cancelarInvitacion } from '@/app/actions/admin-clientes'
import { Loader2, RotateCw, X } from 'lucide-react'

interface Props {
  userId: string
  email: string
}

export function InvitacionPendienteActions({ userId, email }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [resent, setResent] = useState(false)

  function handleReenviar(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setError(null)
    setResent(false)
    startTransition(async () => {
      const result = await reenviarInvitacion(userId)
      if ('error' in result) {
        setError(result.error)
        return
      }
      setResent(true)
      setTimeout(() => setResent(false), 3000)
      router.refresh()
    })
  }

  function handleCancelar(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setError(null)
    if (!confirm(`¿Cancelar la invitación de ${email}? Se borrará la cuenta y el email quedará libre para invitarlo de nuevo.`)) {
      return
    }
    startTransition(async () => {
      const result = await cancelarInvitacion(userId)
      if ('error' in result) {
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="flex items-center gap-2">
      {resent && <span className="text-xs text-emerald-600 font-medium">Reenviado ✓</span>}
      {error && <span className="text-xs text-red-700 truncate max-w-[200px]" title={error}>{error}</span>}
      <button
        type="button"
        onClick={handleReenviar}
        disabled={isPending}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-zinc-200 text-zinc-700 hover:border-gold/40 hover:text-zinc-900 disabled:opacity-50 transition-colors"
        title="Reenviar email de invitación"
      >
        {isPending ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />}
        Reenviar
      </button>
      <button
        type="button"
        onClick={handleCancelar}
        disabled={isPending}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors"
        title="Cancelar invitación (elimina la cuenta)"
      >
        <X size={12} />
        Cancelar
      </button>
    </div>
  )
}
