export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      alerts: {
        Row: {
          criado_em: string
          id: string
          mensagem: string
          notificado: boolean
          piece_id: string | null
          referencia: string
          resolvido_em: string | null
          tipo: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: string
          mensagem: string
          notificado?: boolean
          piece_id?: string | null
          referencia: string
          resolvido_em?: string | null
          tipo: string
          workspace_id: string
        }
        Update: {
          criado_em?: string
          id?: string
          mensagem?: string
          notificado?: boolean
          piece_id?: string | null
          referencia?: string
          resolvido_em?: string | null
          tipo?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      allowed_emails: {
        Row: {
          email: string
        }
        ComputedFields: never
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      api_tokens: {
        Row: {
          created_at: string
          id: string
          last_used_at: string | null
          name: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name: string
          token_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name?: string
          token_hash?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          anexos: string[]
          autor: string
          created_at: string
          id: string
          lida_pelo_erick: boolean
          lida_pelo_hermes: boolean
          piece_id: string | null
          request_id: string | null
          texto: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          anexos?: string[]
          autor: string
          created_at?: string
          id?: string
          lida_pelo_erick?: boolean
          lida_pelo_hermes?: boolean
          piece_id?: string | null
          request_id?: string | null
          texto: string
          workspace_id: string
        }
        Update: {
          anexos?: string[]
          autor?: string
          created_at?: string
          id?: string
          lida_pelo_erick?: boolean
          lida_pelo_hermes?: boolean
          piece_id?: string | null
          request_id?: string | null
          texto?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_events: {
        Row: {
          acao: string
          ator: string
          created_at: string
          detalhe: string | null
          id: string
          ok: boolean
          provider: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          ator: string
          created_at?: string
          detalhe?: string | null
          id?: string
          ok?: boolean
          provider: string
          space_id: string
        }
        Update: {
          acao?: string
          ator?: string
          created_at?: string
          detalhe?: string | null
          id?: string
          ok?: boolean
          provider?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_events_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      material_counters: {
        Row: {
          prefixo: string
          ultimo: number
        }
        ComputedFields: never
        Insert: {
          prefixo: string
          ultimo?: number
        }
        Update: {
          prefixo?: string
          ultimo?: number
        }
        Relationships: []
      }
      piece_events: {
        Row: {
          actor: string
          created_at: string
          data: NonNullable<Json>
          id: string
          kind: string
          message: string | null
          piece_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind: string
          message?: string | null
          piece_id: string
        }
        Update: {
          actor?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind?: string
          message?: string | null
          piece_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_events_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_metrics: {
        Row: {
          avg_watch_seconds: number | null
          comments: number | null
          completion_rate: number | null
          engagement_rate: number | null
          fetched_at: string
          leitura: string
          lido_em: string
          likes: number | null
          piece_id: string
          platform: string
          raw: Json | null
          reach: number | null
          saves: number | null
          shares: number | null
          source: string
          views: number | null
        }
        ComputedFields: never
        Insert: {
          avg_watch_seconds?: number | null
          comments?: number | null
          completion_rate?: number | null
          engagement_rate?: number | null
          fetched_at?: string
          leitura?: string
          lido_em?: string
          likes?: number | null
          piece_id: string
          platform: string
          raw?: Json | null
          reach?: number | null
          saves?: number | null
          shares?: number | null
          source?: string
          views?: number | null
        }
        Update: {
          avg_watch_seconds?: number | null
          comments?: number | null
          completion_rate?: number | null
          engagement_rate?: number | null
          fetched_at?: string
          leitura?: string
          lido_em?: string
          likes?: number | null
          piece_id?: string
          platform?: string
          raw?: Json | null
          reach?: number | null
          saves?: number | null
          shares?: number | null
          source?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "piece_metrics_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_reviews: {
        Row: {
          aprovado: boolean | null
          created_at: string
          criteria: string | null
          duration_ms: number | null
          erro: string | null
          id: string
          medidas: NonNullable<Json>
          min_score: number | null
          model: string
          nota: number | null
          piece_id: string
          problemas: NonNullable<Json>
          provider: string
          provider_files: NonNullable<Json>
          resumo: string | null
          revisor: string | null
          status: string
          sugestoes: NonNullable<Json>
          usage: NonNullable<Json>
          versao: string | null
        }
        ComputedFields: never
        Insert: {
          aprovado?: boolean | null
          created_at?: string
          criteria?: string | null
          duration_ms?: number | null
          erro?: string | null
          id?: string
          medidas?: NonNullable<Json>
          min_score?: number | null
          model?: string
          nota?: number | null
          piece_id: string
          problemas?: NonNullable<Json>
          provider?: string
          provider_files?: NonNullable<Json>
          resumo?: string | null
          revisor?: string | null
          status?: string
          sugestoes?: NonNullable<Json>
          usage?: NonNullable<Json>
          versao?: string | null
        }
        Update: {
          aprovado?: boolean | null
          created_at?: string
          criteria?: string | null
          duration_ms?: number | null
          erro?: string | null
          id?: string
          medidas?: NonNullable<Json>
          min_score?: number | null
          model?: string
          nota?: number | null
          piece_id?: string
          problemas?: NonNullable<Json>
          provider?: string
          provider_files?: NonNullable<Json>
          resumo?: string | null
          revisor?: string | null
          status?: string
          sugestoes?: NonNullable<Json>
          usage?: NonNullable<Json>
          versao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "piece_reviews_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      piece_versions: {
        Row: {
          caption: string
          cover_url: string | null
          created_at: string
          id: string
          media: NonNullable<Json>
          message: string | null
          n: number
          piece_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          cover_url?: string | null
          created_at?: string
          id?: string
          media?: NonNullable<Json>
          message?: string | null
          n: number
          piece_id: string
        }
        Update: {
          caption?: string
          cover_url?: string | null
          created_at?: string
          id?: string
          media?: NonNullable<Json>
          message?: string | null
          n?: number
          piece_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "piece_versions_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      pieces: {
        Row: {
          adjustment_note: string | null
          adjustment_requested_at: string | null
          adjustment_source: string | null
          approved_at: string | null
          capa_rede: string | null
          caption: string
          codigo: string
          cover_url: string | null
          created_at: string
          external_id: string | null
          format: string
          id: string
          material: string | null
          media: NonNullable<Json>
          mode: string
          notes: string | null
          origem: string
          plano: Json | null
          platform_urls: NonNullable<Json>
          platforms: string[]
          published_at: string | null
          review_round: number
          roteiro_aprovado_em: string | null
          scheduled_at: string | null
          space_id: string
          stage: string
          title: string
          updated_at: string
          youtube_title: string | null
          zernio_post_ids: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          adjustment_note?: string | null
          adjustment_requested_at?: string | null
          adjustment_source?: string | null
          approved_at?: string | null
          capa_rede?: string | null
          caption?: string
          codigo?: string
          cover_url?: string | null
          created_at?: string
          external_id?: string | null
          format?: string
          id?: string
          material?: string | null
          media?: NonNullable<Json>
          mode?: string
          notes?: string | null
          origem?: string
          plano?: Json | null
          platform_urls?: NonNullable<Json>
          platforms?: string[]
          published_at?: string | null
          review_round?: number
          roteiro_aprovado_em?: string | null
          scheduled_at?: string | null
          space_id: string
          stage?: string
          title: string
          updated_at?: string
          youtube_title?: string | null
          zernio_post_ids?: NonNullable<Json>
        }
        Update: {
          adjustment_note?: string | null
          adjustment_requested_at?: string | null
          adjustment_source?: string | null
          approved_at?: string | null
          capa_rede?: string | null
          caption?: string
          codigo?: string
          cover_url?: string | null
          created_at?: string
          external_id?: string | null
          format?: string
          id?: string
          material?: string | null
          media?: NonNullable<Json>
          mode?: string
          notes?: string | null
          origem?: string
          plano?: Json | null
          platform_urls?: NonNullable<Json>
          platforms?: string[]
          published_at?: string | null
          review_round?: number
          roteiro_aprovado_em?: string | null
          scheduled_at?: string | null
          space_id?: string
          stage?: string
          title?: string
          updated_at?: string
          youtube_title?: string | null
          zernio_post_ids?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "pieces_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_ideas: {
        Row: {
          cena: string
          created_at: string
          falta_definir: string
          formato: string
          id: string
          motivo_descarte: string | null
          origem_url: string | null
          ponto_fraco: string
          recomendada: boolean
          report_id: string
          request_id: string | null
          status: string
          titulo: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          cena?: string
          created_at?: string
          falta_definir?: string
          formato?: string
          id?: string
          motivo_descarte?: string | null
          origem_url?: string | null
          ponto_fraco?: string
          recomendada?: boolean
          report_id: string
          request_id?: string | null
          status?: string
          titulo: string
          workspace_id: string
        }
        Update: {
          cena?: string
          created_at?: string
          falta_definir?: string
          formato?: string
          id?: string
          motivo_descarte?: string | null
          origem_url?: string | null
          ponto_fraco?: string
          recomendada?: boolean
          report_id?: string
          request_id?: string | null
          status?: string
          titulo?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_ideas_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "radar_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "radar_ideas_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "radar_ideas_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_reports: {
        Row: {
          created_at: string
          destaques: NonNullable<Json>
          id: string
          periodo_fim: string
          periodo_inicio: string
          resumo_md: string
          tipo: string
          titulo: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destaques?: NonNullable<Json>
          id?: string
          periodo_fim: string
          periodo_inicio: string
          resumo_md?: string
          tipo: string
          titulo: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          destaques?: NonNullable<Json>
          id?: string
          periodo_fim?: string
          periodo_inicio?: string
          resumo_md?: string
          tipo?: string
          titulo?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_reports_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      request_messages: {
        Row: {
          autor: string
          created_at: string
          id: string
          request_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          autor: string
          created_at?: string
          id?: string
          request_id: string
          texto: string
        }
        Update: {
          autor?: string
          created_at?: string
          id?: string
          request_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          anexos: string[]
          briefing: string
          created_at: string
          horario_desejado: string | null
          id: string
          links: string[]
          piece_ids: string[]
          prioridade: string
          status: string
          tipo: string
          titulo: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          anexos?: string[]
          briefing?: string
          created_at?: string
          horario_desejado?: string | null
          id?: string
          links?: string[]
          piece_ids?: string[]
          prioridade?: string
          status?: string
          tipo: string
          titulo: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          anexos?: string[]
          briefing?: string
          created_at?: string
          horario_desejado?: string | null
          id?: string
          links?: string[]
          piece_ids?: string[]
          prioridade?: string
          status?: string
          tipo?: string
          titulo?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_integrations: {
        Row: {
          created_at: string
          id: string
          last_error: string | null
          last_tested_at: string | null
          meta: NonNullable<Json>
          provider: string
          secret_id: string
          space_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_error?: string | null
          last_tested_at?: string | null
          meta?: NonNullable<Json>
          provider: string
          secret_id: string
          space_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_error?: string | null
          last_tested_at?: string | null
          meta?: NonNullable<Json>
          provider?: string
          secret_id?: string
          space_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_integrations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      spaces: {
        Row: {
          created_at: string
          id: string
          logo_url: string | null
          marca: NonNullable<Json>
          name: string
          position: number
          require_script_approval: boolean
          review_criteria: string | null
          review_enabled: boolean
          review_max_rounds: number
          review_min_score: number
          slug: string
          stages: string[]
          timezone: string
          usa_chave_env: boolean
          zernio_instagram_account_id: string | null
          zernio_youtube_account_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          logo_url?: string | null
          marca?: NonNullable<Json>
          name: string
          position?: number
          require_script_approval?: boolean
          review_criteria?: string | null
          review_enabled?: boolean
          review_max_rounds?: number
          review_min_score?: number
          slug: string
          stages?: string[]
          timezone?: string
          usa_chave_env?: boolean
          zernio_instagram_account_id?: string | null
          zernio_youtube_account_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          logo_url?: string | null
          marca?: NonNullable<Json>
          name?: string
          position?: number
          require_script_approval?: boolean
          review_criteria?: string | null
          review_enabled?: boolean
          review_max_rounds?: number
          review_min_score?: number
          slug?: string
          stages?: string[]
          timezone?: string
          usa_chave_env?: boolean
          zernio_instagram_account_id?: string | null
          zernio_youtube_account_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      integracao_remover: {
        Args: { p_provider: string; p_space: string }
        Returns: undefined
      }
      integracao_salvar: {
        Args: {
          p_meta: Json
          p_provider: string
          p_secret: string
          p_space: string
        }
        Returns: undefined
      }
      integracao_segredo: {
        Args: { p_provider: string; p_space: string }
        Returns: string
      }
      is_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      material_prefixo: { Args: { fmt: string; mat: string }; Returns: string }
      proximo_codigo: { Args: { prefixo: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
