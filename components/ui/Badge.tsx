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
  pagada:      'bg-emerald-50 text-emerald-700 border-emerald-200',
  pendiente:   'bg-amber-50 text-amber-700 border-amber-200',
  vencida:     'bg-red-50 text-red-700 border-red-200',
  // Tickets estado
  abierto:     'bg-blue-50 text-blue-700 border-blue-200',
  en_progreso: 'bg-purple-50 text-purple-700 border-purple-200',
  resuelto:    'bg-emerald-50 text-emerald-700 border-emerald-200',
  cerrado:     'bg-zinc-100 text-zinc-600 border-zinc-200',
  // Planes
  activo:      'bg-emerald-50 text-emerald-700 border-emerald-200',
  suspendido:  'bg-amber-50 text-amber-700 border-amber-200',
  cancelado:   'bg-red-50 text-red-700 border-red-200',
  // Prioridad
  baja:        'bg-slate-100 text-slate-700 border-slate-200',
  media:       'bg-blue-50 text-blue-700 border-blue-200',
  alta:        'bg-amber-50 text-amber-700 border-amber-200',
  urgente:     'bg-red-50 text-red-700 border-red-200',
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
