'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { invitarCliente } from '@/app/actions/admin-clientes'
import { Loader2, Send } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'

interface PlanOption {
  id: string
  nombre: string
  precio_mensual: number
}

interface Props {
  planes: PlanOption[]
}

export function InvitarClienteForm({ planes }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(formData: FormData) {
    setError(null)
    startTransition(async () => {
      const result = await invitarCliente(formData)
      if ('error' in result) {
        setError(result.error)
        return
      }
      router.push(`/admin/clientes?invited=${encodeURIComponent(formData.get('email') as string)}`)
      router.refresh()
    })
  }

  return (
    <form action={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="email" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
          Email <span className="text-red-600">*</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="off"
          placeholder="cliente@empresa.com"
          className="input-dark w-full"
          disabled={isPending}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="full_name" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
            Nombre completo <span className="text-red-600">*</span>
          </label>
          <input
            id="full_name"
            name="full_name"
            type="text"
            required
            minLength={2}
            maxLength={100}
            placeholder="Carlos Martínez"
            className="input-dark w-full"
            disabled={isPending}
          />
        </div>
        <div>
          <label htmlFor="phone" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
            Teléfono
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            minLength={6}
            maxLength={20}
            placeholder="+34 912 345 678"
            className="input-dark w-full"
            disabled={isPending}
          />
        </div>
      </div>

      <div>
        <label htmlFor="company_name" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
          Empresa
        </label>
        <input
          id="company_name"
          name="company_name"
          type="text"
          minLength={2}
          maxLength={100}
          placeholder="Restaurante La Bodega"
          className="input-dark w-full"
          disabled={isPending}
        />
      </div>

      {planes.length > 0 && (
        <div>
          <label htmlFor="plan_id" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
            Plan asignado
          </label>
          <select
            id="plan_id"
            name="plan_id"
            className="input-dark w-full"
            disabled={isPending}
            defaultValue=""
          >
            <option value="">Sin plan (asignar después)</option>
            {planes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} — {formatCurrency(p.precio_mensual)}/mes
              </option>
            ))}
          </select>
          <p className="text-xs text-zinc-500 mt-1.5">
            Si asignas plan ahora, fecha de inicio = hoy y renovación = +30 días.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="nota_admin" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
          Nota interna (no la ve el cliente)
        </label>
        <textarea
          id="nota_admin"
          name="nota_admin"
          maxLength={500}
          rows={3}
          placeholder="Cliente referido por X. Plan especial acordado por email…"
          className="input-dark w-full resize-none"
          disabled={isPending}
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={() => history.back()}
          className="btn-ghost text-sm"
          disabled={isPending}
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="btn-gold flex items-center gap-2 text-sm disabled:opacity-50"
        >
          {isPending ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              Enviando…
            </>
          ) : (
            <>
              <Send size={15} />
              Enviar invitación
            </>
          )}
        </button>
      </div>
    </form>
  )
}
