'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import type { Metadata } from 'next'

// Nota: metadata no funciona en Client Components.
// Para SEO, se define en layout del grupo (auth).

export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          setError('Email o contraseña incorrectos.')
        } else if (error.message.includes('Email not confirmed')) {
          setError('Debes confirmar tu email antes de acceder.')
        } else {
          setError('Ha ocurrido un error. Inténtalo de nuevo.')
        }
        return
      }

      // Look up role from profiles to redirect to the right entry point
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user!.id)
        .single()

      router.push(profile?.role === 'admin' ? '/admin' : '/dashboard')
      router.refresh()
    } catch {
      setError('Error de conexión. Comprueba tu red.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md px-6 animate-slide-up">
      {/* Logo / Marca */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white border border-gold/30 shadow-gold mb-5">
          <span className="font-serif text-gold text-xl font-bold">A</span>
        </div>
        <h1 className="font-serif text-3xl font-bold text-zinc-900 mb-2">
          Atelier Digital
        </h1>
        <p className="text-zinc-500 text-sm">
          Portal privado de clientes
        </p>
      </div>

      {/* Card del formulario */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-8 shadow-card">
        <h2 className="text-lg font-semibold text-zinc-900 mb-1">Acceder</h2>
        <p className="text-zinc-500 text-sm mb-7">
          Introduce tus credenciales para continuar
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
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

          {/* Contraseña */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="password" className="block text-xs font-medium text-zinc-500 uppercase tracking-wider">
                Contraseña
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-gold hover:text-gold-dark transition-colors"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-dark w-full pr-12"
                disabled={loading}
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

          {/* Error */}
          {error && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              <span className="text-red-700 text-sm">{error}</span>
            </div>
          )}

          {/* Botón */}
          <button
            type="submit"
            disabled={loading || !email || !password}
            className="btn-gold w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Entrando…
              </>
            ) : (
              'Acceder al portal'
            )}
          </button>
        </form>

        {/* Ayuda */}
        <p className="text-center text-zinc-400 text-xs mt-6">
          ¿Problemas para acceder?{' '}
          <a
            href="mailto:hola@atelierdigital.es"
            className="text-gold/60 hover:text-gold transition-colors"
          >
            Contacta con nosotros
          </a>
        </p>
      </div>

      {/* Footer */}
      <p className="text-center text-zinc-400 text-xs mt-8">
        © {new Date().getFullYear()} Atelier Digital · Todos los derechos reservados
      </p>
    </div>
  )
}
