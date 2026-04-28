'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  FileText,
  LogOut,
  Shield,
} from 'lucide-react'

const navItems = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/clientes', label: 'Clientes', icon: Users },
  { href: '/admin/facturas', label: 'Facturas', icon: FileText },
  { href: '/admin/tickets', label: 'Soporte', icon: MessageSquare },
]

interface AdminSidebarProps {
  userName?: string | null
  email?: string | null
}

export function AdminSidebar({ userName, email }: AdminSidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <aside className="w-64 h-screen bg-zinc-50 border-r border-zinc-200 flex flex-col sticky top-0 shrink-0">
      {/* Logo + ADMIN badge */}
      <div className="px-6 py-7 border-b border-zinc-200">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-100 border border-gold/30 flex items-center justify-center shadow-gold">
            <span className="font-serif text-gold font-bold text-lg leading-none">A</span>
          </div>
          <div className="min-w-0">
            <p className="font-serif text-sm font-bold text-zinc-900 leading-tight">Atelier Digital</p>
            <p className="text-[10px] text-gold uppercase tracking-widest flex items-center gap-1">
              <Shield size={9} />
              Admin
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive =
            pathname === item.href ||
            (item.href !== '/admin' && pathname.startsWith(item.href + '/'))

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn('sidebar-link', isActive && 'sidebar-link-active')}
            >
              <Icon size={17} className={isActive ? 'text-gold' : ''} />
              <span>{item.label}</span>
              {isActive && <span className="ml-auto w-1 h-1 rounded-full bg-gold" />}
            </Link>
          )
        })}
      </nav>

      {/* User + logout */}
      <div className="px-3 pb-5 border-t border-zinc-200 pt-4 space-y-2">
        <div className="px-3 py-3 rounded-lg bg-zinc-100 border border-gold/30">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gold-subtle border border-gold/30 flex items-center justify-center shrink-0">
              <Shield size={12} className="text-gold" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-900 truncate">
                {userName || 'Administrador'}
              </p>
              {email && <p className="text-[10px] text-gold/60 truncate">{email}</p>}
            </div>
          </div>
        </div>

        <button
          onClick={handleSignOut}
          className="sidebar-link w-full text-left hover:text-red-600"
        >
          <LogOut size={16} />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
  )
}
