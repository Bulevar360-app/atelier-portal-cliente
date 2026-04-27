import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-16 px-4 text-center', className)}>
      {icon && (
        <div className="w-14 h-14 rounded-2xl bg-dark-300 border border-dark-500 flex items-center justify-center text-white/20 mb-5">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-white/60 mb-2">{title}</h3>
      {description && (
        <p className="text-sm text-white/30 max-w-sm">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
