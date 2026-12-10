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
      analyses: {
        Row: {
          analysis_results: NonNullable<Json>
          charts: NonNullable<Json>
          created_at: string
          file_name: string
          file_size_bytes: number
          file_type: string | null
          findings: NonNullable<Json>
          id: string
          recommendations: NonNullable<Json>
          row_count: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis_results?: NonNullable<Json>
          charts?: NonNullable<Json>
          created_at?: string
          file_name: string
          file_size_bytes?: number
          file_type?: string | null
          findings?: NonNullable<Json>
          id?: string
          recommendations?: NonNullable<Json>
          row_count?: number | null
          user_id: string
        }
        Update: {
          analysis_results?: NonNullable<Json>
          charts?: NonNullable<Json>
          created_at?: string
          file_name?: string
          file_size_bytes?: number
          file_type?: string | null
          findings?: NonNullable<Json>
          id?: string
          recommendations?: NonNullable<Json>
          row_count?: number | null
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          id?: never
        }
        Relationships: []
      }
      business_metrics: {
        Row: {
          cash_balance: number
          company_name: string
          created_at: string
          customers_count: number
          employees_count: number
          id: string
          industry: string
          monthly_costs: number
          monthly_revenue: number
          notes: string
          orders_count: number
          period_month: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cash_balance?: number
          company_name: string
          created_at?: string
          customers_count?: number
          employees_count?: number
          id?: string
          industry?: string
          monthly_costs?: number
          monthly_revenue?: number
          notes?: string
          orders_count?: number
          period_month: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cash_balance?: number
          company_name?: string
          created_at?: string
          customers_count?: number
          employees_count?: number
          id?: string
          industry?: string
          monthly_costs?: number
          monthly_revenue?: number
          notes?: string
          orders_count?: number
          period_month?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_requests: {
        Row: {
          amount_egp: number
          created_at: string
          id: string
          idempotency_key: string
          plan_code: string
          receipt_path: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          transaction_reference: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_egp: number
          created_at?: string
          id?: string
          idempotency_key: string
          plan_code: string
          receipt_path?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          transaction_reference: string
          user_id: string
        }
        Update: {
          amount_egp?: number
          created_at?: string
          id?: string
          idempotency_key?: string
          plan_code?: string
          receipt_path?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          transaction_reference?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_requests_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
        ]
      }
      plans: {
        Row: {
          code: string
          is_active: boolean
          max_file_size_bytes: number
          monthly_analysis_limit: number
          name: string
          price_egp: number
          trial_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          max_file_size_bytes: number
          monthly_analysis_limit: number
          name: string
          price_egp?: number
          trial_days?: number
          updated_at?: string
        }
        Update: {
          code?: string
          is_active?: boolean
          max_file_size_bytes?: number
          monthly_analysis_limit?: number
          name?: string
          price_egp?: number
          trial_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          email?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      simulations: {
        Row: {
          created_at: string
          id: string
          inputs: NonNullable<Json>
          name: string
          results: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inputs?: NonNullable<Json>
          name: string
          results?: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          inputs?: NonNullable<Json>
          name?: string
          results?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          current_period_end: string
          current_period_start: string
          plan_code: string
          started_at: string
          status: string
          trial_ends_at: string | null
          trial_used_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          current_period_end?: string
          current_period_start?: string
          plan_code: string
          started_at?: string
          status?: string
          trial_ends_at?: string | null
          trial_used_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          current_period_end?: string
          current_period_start?: string
          plan_code?: string
          started_at?: string
          status?: string
          trial_ends_at?: string | null
          trial_used_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      workspace_members: {
        Row: {
          created_at: string
          role: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspaces_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_insert_analysis: {
        Args: { _file_size_bytes: number; _user_id: string }
        Returns: boolean
      }
      expire_due_trials: { Args: Record<PropertyKey, never>; Returns: number }
      get_my_plan_usage: {
        Args: Record<PropertyKey, never>
        Returns: {
          analyses_used: number
          max_file_size_bytes: number
          monthly_limit: number
          period_end: string
          period_start: string
          plan_code: string
          subscription_status: string
          trial_ends_at: string
        }[]
      }
      get_owner_console_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_payment_phone: { Args: Record<PropertyKey, never>; Returns: string }
      is_platform_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_workspace_member: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: boolean
      }
      is_workspace_owner: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: boolean
      }
      owner_create_plan: {
        Args: {
          _code: string
          _is_active?: boolean
          _max_file_size_bytes: number
          _monthly_limit: number
          _name: string
          _price_egp: number
          _trial_days: number
        }
        Returns: {
          code: string
          is_active: boolean
          max_file_size_bytes: number
          monthly_analysis_limit: number
          name: string
          price_egp: number
          trial_days: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owner_grant_pro_trial: {
        Args: { _trial_days: number; _user_id: string }
        Returns: {
          current_period_end: string
          current_period_start: string
          plan_code: string
          started_at: string
          status: string
          trial_ends_at: string | null
          trial_used_at: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owner_update_plan: {
        Args: {
          _is_active: boolean
          _max_file_size_bytes: number
          _monthly_limit: number
          _plan_code: string
          _price_egp: number
          _trial_days: number
        }
        Returns: {
          code: string
          is_active: boolean
          max_file_size_bytes: number
          monthly_analysis_limit: number
          name: string
          price_egp: number
          trial_days: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owner_update_subscription: {
        Args: { _plan_code: string; _status: string; _user_id: string }
        Returns: {
          current_period_end: string
          current_period_start: string
          plan_code: string
          started_at: string
          status: string
          trial_ends_at: string | null
          trial_used_at: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_payment_request: {
        Args: { _approve: boolean; _reason?: string; _request_id: string }
        Returns: {
          amount_egp: number
          created_at: string
          id: string
          idempotency_key: string
          plan_code: string
          receipt_path: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          transaction_reference: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payment_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_payment_phone: { Args: { _phone: string }; Returns: undefined }
      start_pro_trial: {
        Args: Record<PropertyKey, never>
        Returns: {
          current_period_end: string
          current_period_start: string
          plan_code: string
          started_at: string
          status: string
          trial_ends_at: string | null
          trial_used_at: string | null
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_payment_request: {
        Args: {
          _amount_egp: number
          _idempotency_key: string
          _plan_code: string
          _receipt_path?: string
          _transaction_reference: string
        }
        Returns: {
          amount_egp: number
          created_at: string
          id: string
          idempotency_key: string
          plan_code: string
          receipt_path: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          transaction_reference: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payment_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "platform_owner"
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
    Enums: {
      app_role: ["platform_owner"],
    },
  },
} as const
