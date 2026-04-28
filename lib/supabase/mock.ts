// Mock de Supabase para arrancar la app sin backend real.
// Activado por NEXT_PUBLIC_MOCK_MODE=true. Cuando se conecte un Supabase
// real, basta con desactivar la flag — este archivo no se ejecuta.

type Row = Record<string, unknown>

const MOCK_USER_ID = '00000000-0000-0000-0000-000000000001'

export const MOCK_USER = {
  id: MOCK_USER_ID,
  email: 'demo@atelierdigital.es',
  app_metadata: {},
  user_metadata: {},
  aud: 'authenticated',
  created_at: new Date().toISOString(),
}

const now = () => new Date().toISOString()
const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString()
}
const daysFromNow = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString()
}

const profiles: Row[] = [
  {
    id: MOCK_USER_ID,
    email: 'demo@atelierdigital.es',
    full_name: 'Lucía García',
    company_name: 'Estudio Norte',
    avatar_url: null,
    phone: '+34 600 123 456',
    created_at: daysAgo(120),
    updated_at: now(),
  },
]

const facturas: Row[] = [
  { id: 'f1', cliente_id: MOCK_USER_ID, numero: 'F-2026-0042', concepto: 'Mantenimiento web — Abril 2026', importe: 250, iva: 52.5, total: 302.5, estado: 'pendiente', fecha_emision: daysAgo(5), fecha_vencimiento: daysFromNow(25), pdf_url: null, notas: null, created_at: daysAgo(5) },
  { id: 'f2', cliente_id: MOCK_USER_ID, numero: 'F-2026-0028', concepto: 'Mantenimiento web — Marzo 2026', importe: 250, iva: 52.5, total: 302.5, estado: 'pagada', fecha_emision: daysAgo(35), fecha_vencimiento: daysAgo(5), pdf_url: '#', notas: null, created_at: daysAgo(35) },
  { id: 'f3', cliente_id: MOCK_USER_ID, numero: 'F-2026-0017', concepto: 'Diseño landing page promocional', importe: 1200, iva: 252, total: 1452, estado: 'pagada', fecha_emision: daysAgo(60), fecha_vencimiento: daysAgo(30), pdf_url: '#', notas: 'Incluye 3 rondas de revisiones.', created_at: daysAgo(60) },
  { id: 'f4', cliente_id: MOCK_USER_ID, numero: 'F-2026-0009', concepto: 'Mantenimiento web — Febrero 2026', importe: 250, iva: 52.5, total: 302.5, estado: 'pagada', fecha_emision: daysAgo(85), fecha_vencimiento: daysAgo(55), pdf_url: '#', notas: null, created_at: daysAgo(85) },
  { id: 'f5', cliente_id: MOCK_USER_ID, numero: 'F-2025-0312', concepto: 'Auditoría SEO técnico', importe: 800, iva: 168, total: 968, estado: 'vencida', fecha_emision: daysAgo(95), fecha_vencimiento: daysAgo(65), pdf_url: '#', notas: 'Pendiente de pago, contactar facturación.', created_at: daysAgo(95) },
]

const tickets: Row[] = [
  { id: 't1', cliente_id: MOCK_USER_ID, asunto: 'Error 500 al guardar producto en tienda', descripcion: 'Desde ayer, al intentar guardar un producto nuevo en la tienda online aparece un error 500. He probado en Chrome y Firefox y se reproduce en ambos.', estado: 'en_progreso', prioridad: 'alta', categoria: 'tecnico', created_at: daysAgo(2), updated_at: daysAgo(1) },
  { id: 't2', cliente_id: MOCK_USER_ID, asunto: 'Cambiar imagen del banner principal', descripcion: 'Os adjunto la nueva imagen del banner para la home. Es la versión vertical para móvil.', estado: 'abierto', prioridad: 'media', categoria: 'diseno', created_at: daysAgo(4), updated_at: daysAgo(4) },
  { id: 't3', cliente_id: MOCK_USER_ID, asunto: 'Duda sobre factura F-2026-0028', descripcion: '¿Está incluido el IVA en el total que aparece?', estado: 'resuelto', prioridad: 'baja', categoria: 'facturacion', created_at: daysAgo(20), updated_at: daysAgo(18) },
]

const ticket_mensajes: Row[] = [
  { id: 'm1', ticket_id: 't1', autor_id: MOCK_USER_ID, contenido: 'Acabo de probar de nuevo y sigue fallando. Adjunto captura del error.', es_staff: false, created_at: daysAgo(2) },
  { id: 'm2', ticket_id: 't1', autor_id: 'staff-1', contenido: 'Hola Lucía, lo estamos revisando. Parece relacionado con un plugin de stock que se actualizó esta semana. Te confirmamos en breve.', es_staff: true, created_at: daysAgo(1) },
  { id: 'm3', ticket_id: 't3', autor_id: MOCK_USER_ID, contenido: '¿Está incluido el IVA en el total?', es_staff: false, created_at: daysAgo(20) },
  { id: 'm4', ticket_id: 't3', autor_id: 'staff-1', contenido: 'Sí, el total ya incluye el IVA del 21%. El desglose lo verás en el PDF de la factura.', es_staff: true, created_at: daysAgo(18) },
]

const informes: Row[] = [
  { id: 'i1', cliente_id: MOCK_USER_ID, titulo: 'Informe Marzo 2026', mes: 3, anio: 2026, visitas: 18420, sesiones: 22150, usuarios_nuevos: 12340, tasa_rebote: 42, tiempo_medio_sesion: 165, conversiones: 87, resumen: 'El tráfico crece un 12% respecto al mes anterior, principalmente por la campaña de marca.\n\nLas conversiones suben un 18% y la tasa de rebote baja 3 puntos. Recomendamos reforzar los CTAs en la home y revisar la velocidad de carga en móvil.', pdf_url: '#', created_at: daysAgo(28) },
  { id: 'i2', cliente_id: MOCK_USER_ID, titulo: 'Informe Febrero 2026', mes: 2, anio: 2026, visitas: 16380, sesiones: 19850, usuarios_nuevos: 11020, tasa_rebote: 45, tiempo_medio_sesion: 152, conversiones: 74, resumen: 'Mes estable. Tráfico orgánico crece ligeramente.', pdf_url: '#', created_at: daysAgo(58) },
  { id: 'i3', cliente_id: MOCK_USER_ID, titulo: 'Informe Enero 2026', mes: 1, anio: 2026, visitas: 14250, sesiones: 17120, usuarios_nuevos: 9580, tasa_rebote: 47, tiempo_medio_sesion: 148, conversiones: 62, resumen: 'Inicio de año tranquilo. Recomendamos arrancar plan SEO.', pdf_url: '#', created_at: daysAgo(88) },
]

const planes: Row[] = [
  {
    id: 'p1',
    nombre: 'WebExpress Pro',
    descripcion: 'Mantenimiento, hosting e informes mensuales para webs profesionales.',
    precio_mensual: 250,
    max_webs: 3,
    caracteristicas: {
      mantenimiento: true,
      hosting: true,
      ssl: true,
      soporte_email: true,
      soporte_telefono: true,
      soporte_prioritario: false,
      actualizaciones: 'mensuales',
      copias_seguridad: 'diarias',
      informes_mensuales: true,
      seo_mensual: false,
      gestor_dedicado: true,
    },
    created_at: daysAgo(200),
  },
]

const cliente_planes: Row[] = [
  {
    id: 'cp1',
    cliente_id: MOCK_USER_ID,
    plan_id: 'p1',
    webs_activas: 2,
    fecha_inicio: daysAgo(120),
    fecha_renovacion: daysFromNow(22),
    estado: 'activo',
    notas: 'Plan facturado de forma trimestral.',
    created_at: daysAgo(120),
    updated_at: now(),
  },
]

const store: Record<string, Row[]> = {
  profiles,
  facturas,
  tickets,
  ticket_mensajes,
  informes,
  planes,
  cliente_planes,
}

function enrich(table: string, row: Row): Row {
  if (table === 'ticket_mensajes') {
    const autorId = row.autor_id as string
    const profile = profiles.find((p) => p.id === autorId)
    return {
      ...row,
      profiles: profile
        ? { full_name: profile.full_name, company_name: profile.company_name }
        : { full_name: 'Atelier Digital', company_name: null },
    }
  }
  if (table === 'cliente_planes') {
    const planId = row.plan_id as string
    const plan = planes.find((p) => p.id === planId)
    return { ...row, planes: plan ?? null }
  }
  return row
}

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

class QueryBuilder {
  private rows: Row[]
  constructor(private table: string, rows: Row[]) {
    this.rows = rows.map((r) => enrich(table, r))
  }
  select(_cols?: string) {
    return this
  }
  eq(col: string, val: unknown) {
    this.rows = this.rows.filter((r) => r[col] === val)
    return this
  }
  order(col: string, opts?: { ascending?: boolean }) {
    const asc = opts?.ascending !== false
    this.rows = [...this.rows].sort((a, b) => {
      const av = a[col] as string | number
      const bv = b[col] as string | number
      if (av < bv) return asc ? -1 : 1
      if (av > bv) return asc ? 1 : -1
      return 0
    })
    return this
  }
  limit(n: number) {
    this.rows = this.rows.slice(0, n)
    return this
  }
  single() {
    return Promise.resolve({ data: this.rows[0] ?? null, error: null })
  }
  insert(payload: Row | Row[]) {
    const items = Array.isArray(payload) ? payload : [payload]
    const inserted: Row[] = items.map((item) => {
      const newRow: Row = {
        id: uuid(),
        created_at: now(),
        updated_at: now(),
        ...item,
      }
      store[this.table]?.push(newRow)
      return newRow
    })
    return new QueryBuilder(this.table, inserted)
  }
  update(payload: Row) {
    this.rows.forEach((r) => Object.assign(r, payload, { updated_at: now() }))
    return new QueryBuilder(this.table, this.rows)
  }
  then<T1 = unknown, T2 = never>(
    onFulfilled?: (v: { data: Row[]; error: null }) => T1 | PromiseLike<T1>,
    onRejected?: (r: unknown) => T2 | PromiseLike<T2>
  ) {
    return Promise.resolve({ data: this.rows, error: null }).then(onFulfilled, onRejected)
  }
}

export function createMockClient() {
  return {
    auth: {
      async getUser() {
        return { data: { user: MOCK_USER }, error: null }
      },
      async signInWithPassword(_creds: { email: string; password: string }) {
        return { data: { user: MOCK_USER, session: {} }, error: null }
      },
      async signOut() {
        return { error: null }
      },
      async resetPasswordForEmail(_email: string, _opts?: { redirectTo?: string }) {
        return { data: {}, error: null }
      },
      async updateUser(_attrs: { password?: string }) {
        return { data: { user: MOCK_USER }, error: null }
      },
      async getSession() {
        return { data: { session: null }, error: null }
      },
      onAuthStateChange(_cb: (event: string, session: unknown) => void) {
        return { data: { subscription: { unsubscribe() {} } } }
      },
      admin: {
        async inviteUserByEmail(_email: string, _opts?: unknown) {
          return { data: { user: { id: 'mock-invited-user' } }, error: null }
        },
        async getUserById(_id: string) {
          return { data: { user: MOCK_USER }, error: null }
        },
        async deleteUser(_id: string) {
          return { data: {}, error: null }
        },
        async listUsers(_opts?: unknown) {
          return { data: { users: [] }, error: null }
        },
      },
    },
    from(table: string) {
      return new QueryBuilder(table, store[table] ? [...store[table]] : [])
    },
  }
}

export const isMockMode = () => process.env.NEXT_PUBLIC_MOCK_MODE === 'true'
