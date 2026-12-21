export interface Database {
  public: {
    Tables: {
      cai_establecimientos: {
        Row: {
          id: string
          nombre: string
          nivel: string | null
          direccion: string | null
          telefono: string | null
          lat: number | null
          lng: number | null
          google_maps_url: string | null
          imagen_url: string | null
          horario: string | null
          servicios: string | string[] | null
          mostrar_en_cai: boolean
          mostrar_en_publico: boolean
          created_at: string
        }
        Insert: {
          id?: string
          nombre: string
          nivel?: string | null
          direccion?: string | null
          telefono?: string | null
          lat?: number | null
          lng?: number | null
          google_maps_url?: string | null
          imagen_url?: string | null
          horario?: string | null
          servicios?: string | string[] | null
          mostrar_en_cai?: boolean
          mostrar_en_publico?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          nombre?: string
          nivel?: string | null
          direccion?: string | null
          telefono?: string | null
          lat?: number | null
          lng?: number | null
          google_maps_url?: string | null
          imagen_url?: string | null
          horario?: string | null
          servicios?: string | string[] | null
          mostrar_en_cai?: boolean
          mostrar_en_publico?: boolean
          created_at?: string
        }
        Relationships: []
      }
      cai_operadores: {
        Row: {
          id: string
          nombre_completo: string
          telefono: string | null
          establecimiento_id: string
          usuario: string
          contrasena_hash: string | null
          password_hash: string | null
          cedula: string | null
          estado: string
          created_at: string
        }
        Insert: {
          id?: string
          nombre_completo: string
          telefono?: string | null
          establecimiento_id: string
          usuario: string
          contrasena_hash?: string | null
          password_hash?: string | null
          cedula?: string | null
          estado?: string
          created_at?: string
        }
        Update: {
          id?: string
          nombre_completo?: string
          telefono?: string | null
          establecimiento_id?: string
          usuario?: string
          contrasena_hash?: string
          password_hash?: string | null
          cedula?: string | null
          estado?: string
          created_at?: string
        }
        Relationships: []
      }
      cai_grupos: {
        Row: {
          id: string
          nombre: string
          orden: number
        }
        Insert: {
          id?: string
          nombre: string
          orden: number
        }
        Update: {
          id?: string
          nombre?: string
          orden?: number
        }
        Relationships: []
      }
      cai_indicadores: {
        Row: {
          id: string
          grupo_id: string
          numero_indicador: string
          descripcion: string
          numerador_explicacion: string | null
          denominador_explicacion: string | null
          activo: boolean
        }
        Insert: {
          id?: string
          grupo_id: string
          numero_indicador: string
          descripcion: string
          numerador_explicacion?: string | null
          denominador_explicacion?: string | null
          activo?: boolean
        }
        Update: {
          id?: string
          grupo_id?: string
          numero_indicador?: string
          descripcion?: string
          numerador_explicacion?: string | null
          denominador_explicacion?: string | null
          activo?: boolean
        }
        Relationships: []
      }
      cai_config_establecimiento: {
        Row: {
          establecimiento_id: string
          indicador_id: string
          gestion: number
          compromiso_gestion: number
          poblacion_programada: number
        }
        Insert: {
          establecimiento_id: string
          indicador_id: string
          gestion: number
          compromiso_gestion: number
          poblacion_programada: number
        }
        Update: {
          establecimiento_id?: string
          indicador_id?: string
          gestion?: number
          compromiso_gestion?: number
          poblacion_programada?: number
        }
        Relationships: []
      }
      cai_registros_mensuales: {
        Row: {
          establecimiento_id: string
          indicador_id: string
          gestion: number
          mes: number
          valor_numerador: number
          valor_denominador: number | null
        }
        Insert: {
          establecimiento_id: string
          indicador_id: string
          gestion: number
          mes: number
          valor_numerador: number
          valor_denominador?: number | null
        }
        Update: {
          establecimiento_id?: string
          indicador_id?: string
          gestion?: number
          mes?: number
          valor_numerador?: number
          valor_denominador?: number | null
        }
        Relationships: []
      }
      cai_operador_sesiones: {
        Row: {
          token_hash: string
          operador_id: string
          created_at: string
          expires_at: string
          revoked_at: string | null
        }
        Insert: {
          token_hash: string
          operador_id: string
          created_at?: string
          expires_at: string
          revoked_at?: string | null
        }
        Update: {
          token_hash?: string
          operador_id?: string
          created_at?: string
          expires_at?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      cai_operador_login_intentos: {
        Row: {
          scope_hash: string
          attempts: number
          window_started_at: string
        }
        Insert: {
          scope_hash: string
          attempts?: number
          window_started_at?: string
        }
        Update: {
          scope_hash?: string
          attempts?: number
          window_started_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      cai_operador_login: {
        Args: {
          p_usuario: string
          p_contrasena: string
        }
        Returns: {
          id: string
          nombre_completo: string
          telefono: string | null
          establecimiento_id: string
          establecimiento_nombre: string
          usuario: string
          estado: string
        }[]
      }
      cai_operador_login_throttle: {
        Args: {
          p_scope_hash: string
          p_reset?: boolean
        }
        Returns: boolean
      }
      cai_operador_registrar: {
        Args: {
          p_nombre_completo: string
          p_cedula: string
          p_telefono: string
          p_establecimiento_id: string
          p_usuario: string
          p_contrasena: string
        }
        Returns: {
          id: string
          nombre_completo: string
          telefono: string | null
          establecimiento_id: string
          establecimiento_nombre: string
          usuario: string
          estado: string
        }[]
      }
      cai_admin_es_autorizado: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      cai_admin_solicitudes_pendientes: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          nombre_completo: string
          cedula: string | null
          usuario: string
          telefono: string | null
          establecimiento_nombre: string
          created_at: string
        }[]
      }
      cai_admin_resolver_solicitud: {
        Args: {
          p_operador_id: string
          p_aprobar: boolean
        }
        Returns: string
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
