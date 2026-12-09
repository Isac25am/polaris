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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      generated_questions: {
        Row: {
          alternativas: Json
          correta: string
          created_at: string
          dificuldade: string
          enunciado: string
          explicacao: string | null
          id: string
          materia: string
          plan_item_id: string | null
          topico: string
          user_id: string
          vestibular: string
        }
        Insert: {
          alternativas: Json
          correta: string
          created_at?: string
          dificuldade?: string
          enunciado: string
          explicacao?: string | null
          id?: string
          materia: string
          plan_item_id?: string | null
          topico: string
          user_id: string
          vestibular: string
        }
        Update: {
          alternativas?: Json
          correta?: string
          created_at?: string
          dificuldade?: string
          enunciado?: string
          explicacao?: string | null
          id?: string
          materia?: string
          plan_item_id?: string | null
          topico?: string
          user_id?: string
          vestibular?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          autoavaliacao: Json
          created_at: string
          dias_semana: number
          horas_dia: number
          id: string
          nome: string | null
          onboarding_concluido: boolean
          updated_at: string
          vestibulares: Json
        }
        Insert: {
          autoavaliacao?: Json
          created_at?: string
          dias_semana?: number
          horas_dia?: number
          id: string
          nome?: string | null
          onboarding_concluido?: boolean
          updated_at?: string
          vestibulares?: Json
        }
        Update: {
          autoavaliacao?: Json
          created_at?: string
          dias_semana?: number
          horas_dia?: number
          id?: string
          nome?: string | null
          onboarding_concluido?: boolean
          updated_at?: string
          vestibulares?: Json
        }
        Relationships: []
      }
      question_attempts: {
        Row: {
          acertou: boolean
          created_at: string
          escolhida: string
          id: string
          materia: string
          question_id: string
          topico: string
          user_id: string
          vestibular: string
        }
        Insert: {
          acertou: boolean
          created_at?: string
          escolhida: string
          id?: string
          materia: string
          question_id: string
          topico: string
          user_id: string
          vestibular: string
        }
        Update: {
          acertou?: boolean
          created_at?: string
          escolhida?: string
          id?: string
          materia?: string
          question_id?: string
          topico?: string
          user_id?: string
          vestibular?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_attempts_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "generated_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      study_blocks: {
        Row: {
          concluido: boolean
          concluido_em: string | null
          created_at: string
          descricao: string | null
          disponivel_em: string
          duracao_min: number
          id: string
          materia: string
          ordem: number
          origem_block_id: string | null
          passada: number
          tipo: string
          topico: string
          user_id: string
          vestibular: string
        }
        Insert: {
          concluido?: boolean
          concluido_em?: string | null
          created_at?: string
          descricao?: string | null
          disponivel_em?: string
          duracao_min?: number
          id?: string
          materia: string
          ordem?: number
          origem_block_id?: string | null
          passada?: number
          tipo?: string
          topico: string
          user_id: string
          vestibular: string
        }
        Update: {
          concluido?: boolean
          concluido_em?: string | null
          created_at?: string
          descricao?: string | null
          disponivel_em?: string
          duracao_min?: number
          id?: string
          materia?: string
          ordem?: number
          origem_block_id?: string | null
          passada?: number
          tipo?: string
          topico?: string
          user_id?: string
          vestibular?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_blocks_origem_block_id_fkey"
            columns: ["origem_block_id"]
            isOneToOne: false
            referencedRelation: "study_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      study_sessions: {
        Row: {
          apostila_markdown: string | null
          aula_markdown: string | null
          created_at: string
          id: string
          plan_item_id: string
          user_id: string
        }
        Insert: {
          apostila_markdown?: string | null
          aula_markdown?: string | null
          created_at?: string
          id?: string
          plan_item_id: string
          user_id: string
        }
        Update: {
          apostila_markdown?: string | null
          aula_markdown?: string | null
          created_at?: string
          id?: string
          plan_item_id?: string
          user_id?: string
        }
        Relationships: []
      }
      weakness_reports: {
        Row: {
          created_at: string
          id: string
          materia: string
          relatorio_markdown: string
          topico: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          materia: string
          relatorio_markdown: string
          topico: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          materia?: string
          relatorio_markdown?: string
          topico?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
