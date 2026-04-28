import { cn } from '@/lib/utils'

interface CardProps {
  children: React.ReactNode
  className?: string
  hover?: boolean
  gold?: boolean
}

export function Card({ children, className, hover = false, gold = false }: CardProps) {
  return (
    <div
      className={cn(
        'bg-white border rounded-xl',
        gold ? 'border-gold/30 shadow-gold' : 'border-zinc-200',
        hover && 'card-hover cursor-pointer',
        className
      )}
    >
      {children}
    </div>
  )
}

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  icon?: React.ReactNode
  trend?: 'up' | 'down' | 'neutral'
  trendValue?: string
}

export function StatCard({ label, value, sub, icon, trend, trendValue }: StatCardProps) {
  return (
    <Card className="p-6">
      <div className="flex items-start justify-between mb-3">
        <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{label}</span>
        {icon && (
          <div className="w-8 h-8 rounded-lg bg-gold-subtle flex items-center justify-center text-gold">
            {icon}
          </div>
        )}
      </div>
      <div className="text-2xl font-bold text-zinc-900 mb-1">{value}</div>
      <div className="flex items-center gap-2">
        {sub && <span className="text-xs text-zinc-500">{sub}</span>}
        {trend && trendValue && (
          <span
            className={cn(
              'text-xs font-medium',
              trend === 'up' && 'text-emerald-600',
              trend === 'down' && 'text-red-600',
              trend === 'neutral' && 'text-zinc-400'
            )}
          >
            {trend === 'up' ? '↑' : trend === 'down' ? '↓' : '→'} {trendValue}
          </span>
        )}
      </div>
    </Card>
  )
}
