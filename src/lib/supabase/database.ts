// Generated from the migrated PostgreSQL catalog by scripts/generate-types.mjs.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type Database = {
  public: {
    Tables: {
      business_members: {
        Row: {
          id: string;
          business_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["member_role"];
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["member_role"];
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          created_at?: string;
        };
        Relationships: [{ foreignKeyName: "business_members_business_id_fkey"; columns: ["business_id"]; isOneToOne: false; referencedRelation: "businesses"; referencedColumns: ["id"] }, { foreignKeyName: "business_members_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }];
      };
      businesses: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          timezone: string;
          default_sterilizer_id: string | null;
          preferences: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          timezone?: string;
          default_sterilizer_id?: string | null;
          preferences?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          timezone?: string;
          default_sterilizer_id?: string | null;
          preferences?: Json;
          created_at?: string;
        };
        Relationships: [{ foreignKeyName: "businesses_id_default_sterilizer_id_fkey"; columns: ["id","default_sterilizer_id"]; isOneToOne: false; referencedRelation: "sterilizers"; referencedColumns: ["id","business_id"] }, { foreignKeyName: "businesses_owner_id_fkey"; columns: ["owner_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }];
      };
      cycle_audit_logs: {
        Row: {
          id: string;
          cycle_id: string;
          user_id: string;
          operator_name: string;
          action: string;
          previous_values: Json;
          new_values: Json;
          reason: string;
          request_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          cycle_id: string;
          user_id: string;
          operator_name: string;
          action: string;
          previous_values: Json;
          new_values: Json;
          reason: string;
          request_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          cycle_id?: string;
          user_id?: string;
          operator_name?: string;
          action?: string;
          previous_values?: Json;
          new_values?: Json;
          reason?: string;
          request_id?: string | null;
          created_at?: string;
        };
        Relationships: [{ foreignKeyName: "cycle_audit_logs_cycle_id_fkey"; columns: ["cycle_id"]; isOneToOne: false; referencedRelation: "sterilization_cycles"; referencedColumns: ["id"] }, { foreignKeyName: "cycle_audit_logs_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }];
      };
      cycle_instruments: {
        Row: {
          id: string;
          cycle_id: string;
          instrument_type_id: string;
          instrument_name_snapshot: string;
          quantity: number;
        };
        Insert: {
          id?: string;
          cycle_id: string;
          instrument_type_id: string;
          instrument_name_snapshot: string;
          quantity: number;
        };
        Update: {
          id?: string;
          cycle_id?: string;
          instrument_type_id?: string;
          instrument_name_snapshot?: string;
          quantity?: number;
        };
        Relationships: [{ foreignKeyName: "cycle_instruments_cycle_id_fkey"; columns: ["cycle_id"]; isOneToOne: false; referencedRelation: "sterilization_cycles"; referencedColumns: ["id"] }, { foreignKeyName: "cycle_instruments_instrument_type_id_fkey"; columns: ["instrument_type_id"]; isOneToOne: false; referencedRelation: "instrument_types"; referencedColumns: ["id"] }];
      };
      instrument_types: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          icon: string | null;
          is_active: boolean;
          sort_order: number;
          default_quantity: number;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          icon?: string | null;
          is_active?: boolean;
          sort_order?: number;
          default_quantity?: number;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          icon?: string | null;
          is_active?: boolean;
          sort_order?: number;
          default_quantity?: number;
        };
        Relationships: [{ foreignKeyName: "instrument_types_business_id_fkey"; columns: ["business_id"]; isOneToOne: false; referencedRelation: "businesses"; referencedColumns: ["id"] }];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          avatar_url: string | null;
          preferred_language: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          email?: string;
          avatar_url?: string | null;
          preferred_language?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string;
          avatar_url?: string | null;
          preferred_language?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      sterilization_cycles: {
        Row: {
          id: string;
          business_id: string;
          sterilizer_id: string;
          operator_id: string;
          cycle_number: number;
          device_cycle_number: string | null;
          operator_name_snapshot: string;
          sterilizer_name_snapshot: string;
          sterilizer_model_snapshot: string;
          serial_number_snapshot: string;
          program_id: string | null;
          program_snapshot: Json | null;
          sterilization_method: string;
          started_at: string;
          ended_at: string | null;
          elapsed_seconds: number | null;
          actual_duration_seconds: number | null;
          actual_temperature: number | null;
          actual_pressure: number | null;
          pressure_unit: string | null;
          control_result: Database["public"]["Enums"]["control_result"] | null;
          status: Database["public"]["Enums"]["cycle_status"];
          notes: string;
          result_notes: string;
          faults: string | null;
          issue_description: string;
          signature_path: string | null;
          signed_at: string | null;
          signed_by: string | null;
          cancellation_reason: string | null;
          created_at: string;
          updated_at: string;
          start_request_id: string;
          finish_request_id: string | null;
        };
        Insert: {
          id?: string;
          business_id: string;
          sterilizer_id: string;
          operator_id: string;
          cycle_number: number;
          device_cycle_number?: string | null;
          operator_name_snapshot: string;
          sterilizer_name_snapshot: string;
          sterilizer_model_snapshot: string;
          serial_number_snapshot: string;
          program_id?: string | null;
          program_snapshot?: Json | null;
          sterilization_method: string;
          started_at: string;
          ended_at?: string | null;
          elapsed_seconds?: number | null;
          actual_duration_seconds?: number | null;
          actual_temperature?: number | null;
          actual_pressure?: number | null;
          pressure_unit?: string | null;
          control_result?: Database["public"]["Enums"]["control_result"] | null;
          status?: Database["public"]["Enums"]["cycle_status"];
          notes?: string;
          result_notes?: string;
          faults?: string | null;
          issue_description?: string;
          signature_path?: string | null;
          signed_at?: string | null;
          signed_by?: string | null;
          cancellation_reason?: string | null;
          created_at?: string;
          updated_at?: string;
          start_request_id: string;
          finish_request_id?: string | null;
        };
        Update: {
          id?: string;
          business_id?: string;
          sterilizer_id?: string;
          operator_id?: string;
          cycle_number?: number;
          device_cycle_number?: string | null;
          operator_name_snapshot?: string;
          sterilizer_name_snapshot?: string;
          sterilizer_model_snapshot?: string;
          serial_number_snapshot?: string;
          program_id?: string | null;
          program_snapshot?: Json | null;
          sterilization_method?: string;
          started_at?: string;
          ended_at?: string | null;
          elapsed_seconds?: number | null;
          actual_duration_seconds?: number | null;
          actual_temperature?: number | null;
          actual_pressure?: number | null;
          pressure_unit?: string | null;
          control_result?: Database["public"]["Enums"]["control_result"] | null;
          status?: Database["public"]["Enums"]["cycle_status"];
          notes?: string;
          result_notes?: string;
          faults?: string | null;
          issue_description?: string;
          signature_path?: string | null;
          signed_at?: string | null;
          signed_by?: string | null;
          cancellation_reason?: string | null;
          created_at?: string;
          updated_at?: string;
          start_request_id?: string;
          finish_request_id?: string | null;
        };
        Relationships: [{ foreignKeyName: "sterilization_cycles_business_id_fkey"; columns: ["business_id"]; isOneToOne: false; referencedRelation: "businesses"; referencedColumns: ["id"] }, { foreignKeyName: "sterilization_cycles_business_id_sterilizer_id_fkey"; columns: ["business_id","sterilizer_id"]; isOneToOne: false; referencedRelation: "sterilizers"; referencedColumns: ["id","business_id"] }, { foreignKeyName: "sterilization_cycles_operator_id_fkey"; columns: ["operator_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }, { foreignKeyName: "sterilization_cycles_signed_by_fkey"; columns: ["signed_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }, { foreignKeyName: "sterilization_cycles_sterilizer_id_program_id_fkey"; columns: ["sterilizer_id","program_id"]; isOneToOne: false; referencedRelation: "sterilization_programs"; referencedColumns: ["id","sterilizer_id"] }];
      };
      sterilization_programs: {
        Row: {
          id: string;
          sterilizer_id: string;
          name: string;
          method: string;
          target_temperature: number | null;
          target_pressure: number | null;
          pressure_unit: string;
          expected_duration_seconds: number | null;
          is_default: boolean;
          is_active: boolean;
        };
        Insert: {
          id?: string;
          sterilizer_id: string;
          name: string;
          method: string;
          target_temperature?: number | null;
          target_pressure?: number | null;
          pressure_unit?: string;
          expected_duration_seconds?: number | null;
          is_default?: boolean;
          is_active?: boolean;
        };
        Update: {
          id?: string;
          sterilizer_id?: string;
          name?: string;
          method?: string;
          target_temperature?: number | null;
          target_pressure?: number | null;
          pressure_unit?: string;
          expected_duration_seconds?: number | null;
          is_default?: boolean;
          is_active?: boolean;
        };
        Relationships: [{ foreignKeyName: "sterilization_programs_sterilizer_id_fkey"; columns: ["sterilizer_id"]; isOneToOne: false; referencedRelation: "sterilizers"; referencedColumns: ["id"] }];
      };
      sterilizers: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          manufacturer: string;
          model: string;
          serial_number: string;
          default_method: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          manufacturer: string;
          model: string;
          serial_number: string;
          default_method: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          manufacturer?: string;
          model?: string;
          serial_number?: string;
          default_method?: string;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [{ foreignKeyName: "sterilizers_business_id_fkey"; columns: ["business_id"]; isOneToOne: false; referencedRelation: "businesses"; referencedColumns: ["id"] }];
      };
    };
    Views: Record<never, never>;
    Functions: {
      cycle_history: { Args: { b: string; from_time?: string; to_time?: string; s?: string; operator_name?: string; result?: Database["public"]["Enums"]["control_result"]; instrument?: string; wanted_status?: Database["public"]["Enums"]["cycle_status"]; search?: string; page_size?: number; page_offset?: number; instrument_aliases?: string[] }; Returns: Json };
      cycle_operators: { Args: { b: string }; Returns: string[] };
      dashboard_counts: { Args: { b: string; from_time: string; to_time: string }; Returns: Json };
      record_results: { Args: { i: string; p: Json; correction?: boolean }; Returns: string };
      save_program: { Args: { p: Json }; Returns: string };
      setup_workspace: { Args: { p: Json }; Returns: string };
      start_cycle: { Args: { p: Json }; Returns: string };
      stop_cycle: { Args: { i: string; observed_end?: string; cancellation?: string }; Returns: string };
    };
    Enums: {
      control_result: "pass" | "fail" | "not_checked";
      cycle_status: "in_progress" | "awaiting_results" | "completed" | "cancelled";
      member_role: "owner" | "operator" | "viewer";
    };
    CompositeTypes: Record<never, never>;
  };
};
