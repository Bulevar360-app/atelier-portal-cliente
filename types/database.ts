export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          full_name: string | null
          company_name: string | null
          avatar_url: string | null
          phone: string | null
          nota_admin: string | null
          role: 'cliente' | 'admin'
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
      }
      facturas: {
        Row: {
          id: string
          cliente_id: string
          numero: string
          concepto: string
          importe: number
          iva: number
          total: number
          estado: 'pagada' | 'pendiente' | 'vencida'
          fecha_emision: string
          fecha_vencimiento: string | null
          pdf_url: string | null
          notas: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['facturas']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['facturas']['Insert']>
      }
      tickets: {
        Row: {
          id: string
          cliente_id: string
          asunto: string
          descripcion: string
          estado: 'abierto' | 'en_progreso' | 'resuelto' | 'cerrado'
          prioridad: 'baja' | 'media' | 'alta' | 'urgente'
          categoria: 'web' | 'facturacion' | 'tecnico' | 'diseno' | 'otro' | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['tickets']['Row'], 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['tickets']['Insert']>
      }
      ticket_mensajes: {
        Row: {
          id: string
          ticket_id: string
          autor_id: string
          contenido: string
          es_staff: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['ticket_mensajes']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['ticket_mensajes']['Insert']>
      }
      informes: {
        Row: {
          id: string
          cliente_id: string
          titulo: string
          mes: number
          anio: number
          visitas: number
          sesiones: number
          usuarios_nuevos: number
          tasa_rebote: number | null
          tiempo_medio_sesion: number | null
          conversiones: number
          resumen: string | null
          pdf_url: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['informes']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['informes']['Insert']>
      }
      planes: {
        Row: {
          id: string
          nombre: string
          descripcion: string | null
          precio_mensual: number
          max_webs: number
          caracteristicas: Json
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['planes']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['planes']['Insert']>
      }
      cliente_planes: {
        Row: {
          id: string
          cliente_id: string
          plan_id: string
          webs_activas: number
          fecha_inicio: string
          fecha_renovacion: string
          estado: 'activo' | 'suspendido' | 'cancelado'
          notas: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['cliente_planes']['Row'], 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['cliente_planes']['Insert']>
      }
    }
  }
}

// Tipos derivados para uso en la app
export type Profile = Database['public']['Tables']['profiles']['Row']
export type Factura = Database['public']['Tables']['facturas']['Row']
export type Ticket = Database['public']['Tables']['tickets']['Row']
export type TicketMensaje = Database['public']['Tables']['ticket_mensajes']['Row']
export type Informe = Database['public']['Tables']['informes']['Row']
export type Plan = Database['public']['Tables']['planes']['Row']
export type ClientePlan = Database['public']['Tables']['cliente_planes']['Row']

// Tipos compuestos
export type TicketConMensajes = Ticket & {
  ticket_mensajes: (TicketMensaje & { profiles: Pick<Profile, 'full_name' | 'avatar_url'> })[]
}

export type ClientePlanConPlan = ClientePlan & {
  planes: Plan
}
