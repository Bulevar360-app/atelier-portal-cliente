import { Bell } from 'lucide-react'

interface HeaderProps {
  title: string
  subtitle?: string
  action?: React.ReactNode
}

export function Header({ title, subtitle, action }: HeaderProps) {
  return (
    <header className="border-b border-zinc-200 bg-white/80 backdrop-blur-sm px-8 py-5 sticky top-0 z-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-xl font-bold text-zinc-900">{title}</h1>
          {subtitle && (
            <p className="text-sm text-zinc-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {action}
        </div>
      </div>
    </header>
  )
}
