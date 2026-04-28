'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard,
  FileText,
  MessageSquare,
  BarChart3,
  Crown,
  LogOut,
  Sparkles,
} from 'lucide-react'

const navItems = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    href: '/facturas',
    label: 'Facturas',
    icon: FileText,
  },
  {
    href: '/tickets',
    label: 'Soporte',
    icon: MessageSquare,
  },
  {
    href: '/informes',
    label: 'Informes',
    icon: BarChart3,
  },
  {
    href: '/plan',
    label: 'Mi Plan',
    icon: Crown,
  },
]

interface SidebarProps {
  userName?: string | null
  companyName?: string | null
}

export function Sidebar({ userName, companyName }: SidebarProps) {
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
      {/* Logo */}
      <div className="px-6 py-7 border-b border-zinc-200">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-100 border border-gold/30 flex items-center justify-center shadow-gold">
            <span className="font-serif text-gold font-bold text-lg leading-none">A</span>
          </div>
          <div>
            <p className="font-serif text-sm font-bold text-zinc-900 leading-tight">Atelier Digital</p>
            <p className="text-[10px] text-zinc-400 uppercase tracking-widest">Portal cliente</p>
          </div>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex-1 px-3 py-5 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'sidebar-link',
                isActive && 'sidebar-link-active'
              )}
            >
              <Icon size={17} className={isActive ? 'text-gold' : ''} />
              <span>{item.label}</span>
              {isActive && (
                <span className="ml-auto w-1 h-1 rounded-full bg-gold" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Usuario + logout */}
      <div className="px-3 pb-5 border-t border-zinc-200 pt-4 space-y-2">
        {/* Info usuario */}
        <div className="px-3 py-3 rounded-lg bg-zinc-100 border border-zinc-200">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gold-subtle border border-gold/20 flex items-center justify-center shrink-0">
              <span className="text-gold text-xs font-semibold uppercase">
                {userName ? userName.charAt(0) : '?'}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-900 truncate">
                {userName || 'Cliente'}
              </p>
              {companyName && (
                <p className="text-[10px] text-zinc-400 truncate">{companyName}</p>
              )}
            </div>
          </div>
        </div>

        {/* Logout */}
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
