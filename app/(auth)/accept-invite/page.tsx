'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Eye, EyeOff, Loader2, CheckCircle2 } from 'lucide-react'

export default function AcceptInvitePage() {
  const router = useRouter()
  const supabase = createClient()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [tokenReady, setTokenReady] = useState(false)

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
        setTokenReady(true)
      }
    })

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setTokenReady(true)
    })

    return () => subscription.subscription.unsubscribe()
  }, [supabase])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setError('No se ha podido fijar la contraseña. El enlace puede haber expirado.')
        return
      }
      setDone(true)
      setTimeout(() => {
        router.push('/dashboard')
        router.refresh()
      }, 2000)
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
          Bienvenido a Atelier Digital
        </h1>
        <p className="text-zinc-500 text-sm">
          Define tu contraseña para activar el acceso al portal
        </p>
      </div>

      <div className="bg-white border border-zinc-200 rounded-2xl p-8 shadow-card">
        {done ? (
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 mb-4">
              <CheckCircle2 size={22} className="text-emerald-600" />
            </div>
            <h2 className="text-lg font-semibold text-zinc-900 mb-2">
              Cuenta activada
            </h2>
            <p className="text-zinc-500 text-sm">
              Te llevamos a tu portal…
            </p>
          </div>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-zinc-900 mb-1">
              Tu primera contraseña
            </h2>
            <p className="text-zinc-500 text-sm mb-7">
              Mínimo 8 caracteres. La usarás cada vez que entres al portal.
            </p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="password" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input-dark w-full pr-12"
                    disabled={loading || !tokenReady}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  Confirmar contraseña
                </label>
                <input
                  id="confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  className="input-dark w-full"
                  disabled={loading || !tokenReady}
                />
              </div>

              {!tokenReady && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-700">
                  Esperando enlace válido… Si no llegaste aquí desde un email de invitación, pide a tu admin que te reenvíe la invitación.
                </div>
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !password || !confirm || !tokenReady}
                className="btn-gold w-full flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Activando…
                  </>
                ) : (
                  'Activar mi cuenta'
                )}
              </button>
            </form>

            <Link
              href="/login"
              className="mt-6 inline-block text-sm text-zinc-500 hover:text-zinc-900 transition-colors"
            >
              Cancelar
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
