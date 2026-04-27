import { cn } from '@/lib/utils'

type BadgeVariant =
  | 'pagada'
  | 'pendiente'
  | 'vencida'
  | 'abierto'
  | 'en_progreso'
  | 'resuelto'
  | 'cerrado'
  | 'activo'
  | 'suspendido'
  | 'cancelado'
  | 'baja'
  | 'media'
  | 'alta'
  | 'urgente'

const variantStyles: Record<BadgeVariant, string> = {
  // Facturas
  pagada:      'bg-emerald-950/60 text-emerald-400 border-emerald-800/50',
  pendiente:   'bg-amber-950/60 text-amber-400 border-amber-800/50',
  vencida:     'bg-red-950/60 text-red-400 border-red-800/50',
  // Tickets estado
  abierto:     'bg-blue-950/60 text-blue-400 border-blue-800/50',
  en_progreso: 'bg-purple-950/60 text-purple-400 border-purple-800/50',
  resuelto:    'bg-emerald-950/60 text-emerald-400 border-emerald-800/50',
  cerrado:     'bg-dark-500/60 text-white/40 border-dark-600',
  // Planes
  activo:      'bg-emerald-950/60 text-emerald-400 border-emerald-800/50',
  suspendido:  'bg-amber-950/60 text-amber-400 border-amber-800/50',
  cancelado:   'bg-red-950/60 text-red-400 border-red-800/50',
  // Prioridad
  baja:        'bg-slate-900/60 text-slate-400 border-slate-700/50',
  media:       'bg-blue-950/60 text-blue-400 border-blue-800/50',
  alta:        'bg-amber-950/60 text-amber-400 border-amber-800/50',
  urgente:     'bg-red-950/60 text-red-400 border-red-800/50',
}

const variantLabels: Record<BadgeVariant, string> = {
  pagada:      'Pagada',
  pendiente:   'Pendiente',
  vencida:     'Vencida',
  abierto:     'Abierto',
  en_progreso: 'En progreso',
  resuelto:    'Resuelto',
  cerrado:     'Cerrado',
  activo:      'Activo',
  suspendido:  'Suspendido',
  cancelado:   'Cancelado',
  baja:        'Baja',
  media:       'Media',
  alta:        'Alta',
  urgente:     'Urgente',
}

interface BadgeProps {
  variant: BadgeVariant
  className?: string
}

export function Badge({ variant, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border',
        variantStyles[variant],
        className
      )}
    >
      {variantLabels[variant]}
    </span>
  )
}
