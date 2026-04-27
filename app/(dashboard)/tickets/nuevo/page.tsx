import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { crearTicket } from '@/app/actions/tickets'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Nuevo ticket' }

export default async function NuevoTicketPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <div className="animate-fade-in">
      <Header
        title="Nuevo ticket"
        subtitle="Describe tu consulta y te responderemos a la mayor brevedad"
      />

      <div className="px-8 py-8 max-w-2xl">
        <Link
          href="/tickets"
          className="inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors mb-7"
        >
          <ArrowLeft size={14} />
          Volver a tickets
        </Link>

        <div className="bg-dark-200 border border-dark-400 rounded-2xl p-8">
          <form action={crearTicket} className="space-y-6">
            {/* Asunto */}
            <div>
              <label htmlFor="asunto" className="block text-xs font-medium text-white/50 uppercase tracking-wider mb-2">
                Asunto <span className="text-gold">*</span>
              </label>
              <input
                id="asunto"
                name="asunto"
                type="text"
                required
                maxLength={200}
                placeholder="Ej: Error al acceder al panel de WordPress"
                className="input-dark w-full"
              />
            </div>

            {/* Categoría + Prioridad */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="categoria" className="block text-xs font-medium text-white/50 uppercase tracking-wider mb-2">
                  Categoría
                </label>
                <select
                  id="categoria"
                  name="categoria"
                  className="input-dark w-full"
                >
                  <option value="">Seleccionar…</option>
                  <option value="web">Web</option>
                  <option value="tecnico">Técnico</option>
                  <option value="diseno">Diseño</option>
                  <option value="facturacion">Facturación</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
              <div>
                <label htmlFor="prioridad" className="block text-xs font-medium text-white/50 uppercase tracking-wider mb-2">
                  Prioridad
                </label>
                <select
                  id="prioridad"
                  name="prioridad"
                  className="input-dark w-full"
                  defaultValue="media"
                >
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                  <option value="urgente">Urgente</option>
                </select>
              </div>
            </div>

            {/* Descripción */}
            <div>
              <label htmlFor="descripcion" className="block text-xs font-medium text-white/50 uppercase tracking-wider mb-2">
                Descripción <span className="text-gold">*</span>
              </label>
              <textarea
                id="descripcion"
                name="descripcion"
                required
                rows={7}
                placeholder="Describe el problema con el mayor detalle posible: qué ocurre, desde cuándo, pasos para reproducirlo…"
                className="input-dark w-full resize-none"
              />
            </div>

            {/* Botones */}
            <div className="flex items-center gap-3 pt-2">
              <button type="submit" className="btn-gold px-7 py-3 text-sm">
                Enviar ticket
              </button>
              <Link href="/tickets" className="btn-ghost px-5 py-3 text-sm inline-flex">
                Cancelar
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
