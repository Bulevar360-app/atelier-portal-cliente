'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react'

export default function ForgotPasswordPage() {
  const supabase = createClient()

  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        {
          redirectTo: `${window.location.origin}/reset-password`,
        }
      )

      if (error) {
        setError('No se ha podido enviar el email. Inténtalo de nuevo.')
        return
      }

      setSent(true)
    } catch {
      setError('Error de conexión. Comprueba tu red.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md px-6 animate-slide-up">
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white border border-gold/30 shadow-gold mb-5">
          <span className="font-serif text-gold text-xl font-bold">A</span>
        </div>
        <h1 className="font-serif text-3xl font-bold text-zinc-900 mb-2">
          Atelier Digital
        </h1>
        <p className="text-zinc-500 text-sm">
          Recuperar contraseña
        </p>
      </div>

      <div className="bg-white border border-zinc-200 rounded-2xl p-8 shadow-card">
        {sent ? (
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 mb-4">
              <MailCheck size={22} className="text-emerald-600" />
            </div>
            <h2 className="text-lg font-semibold text-zinc-900 mb-2">
              Revisa tu email
            </h2>
            <p className="text-zinc-500 text-sm mb-6">
              Si <span className="text-zinc-900 font-medium">{email}</span> está
              registrado, te hemos enviado un enlace para restablecer tu
              contraseña. Revisa también la carpeta de spam.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-sm text-gold hover:text-gold-dark transition-colors"
            >
              <ArrowLeft size={14} />
              Volver al login
            </Link>
          </div>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-zinc-900 mb-1">
              ¿Olvidaste tu contraseña?
            </h2>
            <p className="text-zinc-500 text-sm mb-7">
              Introduce tu email y te enviaremos un enlace para restablecerla.
            </p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@empresa.com"
                  className="input-dark w-full"
                  disabled={loading}
                />
              </div>

              {error && (
                <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                  <span className="text-red-700 text-sm">{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !email}
                className="btn-gold w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Enviando…
                  </>
                ) : (
                  'Enviar enlace de recuperación'
                )}
              </button>
            </form>

            <Link
              href="/login"
              className="mt-6 inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
            >
              <ArrowLeft size={14} />
              Volver al login
            </Link>
          </>
        )}
      </div>

      <p className="text-center text-zinc-400 text-xs mt-8">
        © {new Date().getFullYear()} Atelier Digital · Todos los derechos reservados
      </p>
    </div>
  )
}
