export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      accounts: {
        Row: {
          archived_at: string | null;
          bank_name: string | null;
          created_at: string;
          id: string;
          initial_balance_cents: number;
          initial_balance_date: string;
          name: string;
          type: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          bank_name?: string | null;
          created_at?: string;
          id?: string;
          initial_balance_cents?: number;
          initial_balance_date: string;
          name: string;
          type: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          bank_name?: string | null;
          created_at?: string;
          id?: string;
          initial_balance_cents?: number;
          initial_balance_date?: string;
          name?: string;
          type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      card_invoices: {
        Row: {
          card_id: string;
          closing_date: string;
          created_at: string;
          due_date: string;
          id: string;
          reference_month: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          closing_date: string;
          created_at?: string;
          due_date: string;
          id?: string;
          reference_month: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          card_id?: string;
          closing_date?: string;
          created_at?: string;
          due_date?: string;
          id?: string;
          reference_month?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "card_invoices_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_limits";
            referencedColumns: ["card_id", "user_id"];
          },
          {
            foreignKeyName: "card_invoices_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "cards";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      card_purchases: {
        Row: {
          cancelled_at: string | null;
          card_id: string;
          category_id: string;
          created_at: string;
          description: string;
          id: string;
          import_batch_id: string | null;
          installment_count: number;
          notes: string | null;
          purchase_date: string;
          status: string;
          total_cents: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          card_id: string;
          category_id: string;
          created_at?: string;
          description: string;
          id?: string;
          import_batch_id?: string | null;
          installment_count: number;
          notes?: string | null;
          purchase_date: string;
          status?: string;
          total_cents: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          cancelled_at?: string | null;
          card_id?: string;
          category_id?: string;
          created_at?: string;
          description?: string;
          id?: string;
          import_batch_id?: string | null;
          installment_count?: number;
          notes?: string | null;
          purchase_date?: string;
          status?: string;
          total_cents?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "card_purchases_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_limits";
            referencedColumns: ["card_id", "user_id"];
          },
          {
            foreignKeyName: "card_purchases_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "cards";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "card_purchases_category_id_user_id_fkey";
            columns: ["category_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "card_purchases_import_batch_id_user_id_fkey";
            columns: ["import_batch_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      card_transactions: {
        Row: {
          amount_cents: number;
          card_id: string;
          category_id: string | null;
          created_at: string;
          dedupe_hash: string | null;
          description: string;
          direction: string | null;
          external_id: string | null;
          id: string;
          import_batch_id: string | null;
          installment_number: number | null;
          invoice_id: string;
          kind: string;
          matched_batch_id: string | null;
          notes: string | null;
          posted_on: string;
          purchase_id: string | null;
          updated_at: string;
          user_id: string;
          user_modified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          card_id: string;
          category_id?: string | null;
          created_at?: string;
          dedupe_hash?: string | null;
          description: string;
          direction?: string | null;
          external_id?: string | null;
          id?: string;
          import_batch_id?: string | null;
          installment_number?: number | null;
          invoice_id: string;
          kind: string;
          matched_batch_id?: string | null;
          notes?: string | null;
          posted_on: string;
          purchase_id?: string | null;
          updated_at?: string;
          user_id?: string;
          user_modified_at?: string | null;
        };
        Update: {
          amount_cents?: number;
          card_id?: string;
          category_id?: string | null;
          created_at?: string;
          dedupe_hash?: string | null;
          description?: string;
          direction?: string | null;
          external_id?: string | null;
          id?: string;
          import_batch_id?: string | null;
          installment_number?: number | null;
          invoice_id?: string;
          kind?: string;
          matched_batch_id?: string | null;
          notes?: string | null;
          posted_on?: string;
          purchase_id?: string | null;
          updated_at?: string;
          user_id?: string;
          user_modified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "card_transactions_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_limits";
            referencedColumns: ["card_id", "user_id"];
          },
          {
            foreignKeyName: "card_transactions_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "cards";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "card_transactions_category_id_user_id_fkey";
            columns: ["category_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "card_transactions_import_batch_id_user_id_fkey";
            columns: ["import_batch_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "card_transactions_invoice_id_user_id_fkey";
            columns: ["invoice_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_invoices";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "card_transactions_invoice_id_user_id_fkey";
            columns: ["invoice_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "invoice_totals";
            referencedColumns: ["invoice_id", "user_id"];
          },
          {
            foreignKeyName: "card_transactions_matched_batch_id_user_id_fkey";
            columns: ["matched_batch_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "card_transactions_purchase_id_user_id_fkey";
            columns: ["purchase_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_purchases";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      cards: {
        Row: {
          archived_at: string | null;
          brand: string | null;
          closing_day: number;
          created_at: string;
          due_day: number;
          id: string;
          limit_cents: number;
          name: string;
          payment_account_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          brand?: string | null;
          closing_day: number;
          created_at?: string;
          due_day: number;
          id?: string;
          limit_cents: number;
          name: string;
          payment_account_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          brand?: string | null;
          closing_day?: number;
          created_at?: string;
          due_day?: number;
          id?: string;
          limit_cents?: number;
          name?: string;
          payment_account_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cards_payment_account_id_user_id_fkey";
            columns: ["payment_account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "account_balances";
            referencedColumns: ["account_id", "user_id"];
          },
          {
            foreignKeyName: "cards_payment_account_id_user_id_fkey";
            columns: ["payment_account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      categories: {
        Row: {
          archived_at: string | null;
          color: string;
          created_at: string;
          icon: string;
          id: string;
          is_default: boolean;
          kind: string;
          name: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          color?: string;
          created_at?: string;
          icon?: string;
          id?: string;
          is_default?: boolean;
          kind: string;
          name: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          color?: string;
          created_at?: string;
          icon?: string;
          id?: string;
          is_default?: boolean;
          kind?: string;
          name?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      financial_goals: {
        Row: {
          archived_at: string | null;
          archived_reason: string | null;
          created_at: string;
          deadline: string | null;
          id: string;
          name: string;
          target_cents: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          archived_reason?: string | null;
          created_at?: string;
          deadline?: string | null;
          id?: string;
          name: string;
          target_cents: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          archived_at?: string | null;
          archived_reason?: string | null;
          created_at?: string;
          deadline?: string | null;
          id?: string;
          name?: string;
          target_cents?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      goal_contributions: {
        Row: {
          amount_cents: number;
          created_at: string;
          goal_id: string;
          id: string;
          kind: string;
          notes: string | null;
          occurred_on: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          goal_id: string;
          id?: string;
          kind: string;
          notes?: string | null;
          occurred_on: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          goal_id?: string;
          id?: string;
          kind?: string;
          notes?: string | null;
          occurred_on?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "goal_contributions_goal_id_user_id_fkey";
            columns: ["goal_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "financial_goals";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "goal_contributions_goal_id_user_id_fkey";
            columns: ["goal_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "goal_progress";
            referencedColumns: ["goal_id", "user_id"];
          },
        ];
      };
      import_batches: {
        Row: {
          account_id: string | null;
          card_id: string | null;
          created_at: string;
          file_name: string;
          file_sha256: string;
          file_type: string;
          id: string;
          period_end: string | null;
          period_start: string | null;
          rows_imported: number;
          rows_kept_on_undo: number | null;
          rows_removed_on_undo: number | null;
          rows_skipped: number;
          rows_total: number;
          undone_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          card_id?: string | null;
          created_at?: string;
          file_name: string;
          file_sha256: string;
          file_type: string;
          id?: string;
          period_end?: string | null;
          period_start?: string | null;
          rows_imported?: number;
          rows_kept_on_undo?: number | null;
          rows_removed_on_undo?: number | null;
          rows_skipped?: number;
          rows_total?: number;
          undone_at?: string | null;
          user_id?: string;
        };
        Update: {
          account_id?: string | null;
          card_id?: string | null;
          created_at?: string;
          file_name?: string;
          file_sha256?: string;
          file_type?: string;
          id?: string;
          period_end?: string | null;
          period_start?: string | null;
          rows_imported?: number;
          rows_kept_on_undo?: number | null;
          rows_removed_on_undo?: number | null;
          rows_skipped?: number;
          rows_total?: number;
          undone_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "import_batches_account_id_user_id_fkey";
            columns: ["account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "account_balances";
            referencedColumns: ["account_id", "user_id"];
          },
          {
            foreignKeyName: "import_batches_account_id_user_id_fkey";
            columns: ["account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "import_batches_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_limits";
            referencedColumns: ["card_id", "user_id"];
          },
          {
            foreignKeyName: "import_batches_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "cards";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string | null;
          id: string;
          preferences: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string | null;
          id: string;
          preferences?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string | null;
          id?: string;
          preferences?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          account_id: string;
          amount_cents: number;
          card_invoice_id: string | null;
          category_id: string | null;
          created_at: string;
          dedupe_hash: string | null;
          description: string;
          destination_account_id: string | null;
          due_on: string | null;
          external_id: string | null;
          id: string;
          import_batch_id: string | null;
          notes: string | null;
          occurred_on: string;
          paid_on: string | null;
          status: string;
          type: string;
          updated_at: string;
          user_id: string;
          user_modified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount_cents: number;
          card_invoice_id?: string | null;
          category_id?: string | null;
          created_at?: string;
          dedupe_hash?: string | null;
          description: string;
          destination_account_id?: string | null;
          due_on?: string | null;
          external_id?: string | null;
          id?: string;
          import_batch_id?: string | null;
          notes?: string | null;
          occurred_on: string;
          paid_on?: string | null;
          status: string;
          type: string;
          updated_at?: string;
          user_id?: string;
          user_modified_at?: string | null;
        };
        Update: {
          account_id?: string;
          amount_cents?: number;
          card_invoice_id?: string | null;
          category_id?: string | null;
          created_at?: string;
          dedupe_hash?: string | null;
          description?: string;
          destination_account_id?: string | null;
          due_on?: string | null;
          external_id?: string | null;
          id?: string;
          import_batch_id?: string | null;
          notes?: string | null;
          occurred_on?: string;
          paid_on?: string | null;
          status?: string;
          type?: string;
          updated_at?: string;
          user_id?: string;
          user_modified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_user_id_fkey";
            columns: ["account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "account_balances";
            referencedColumns: ["account_id", "user_id"];
          },
          {
            foreignKeyName: "transactions_account_id_user_id_fkey";
            columns: ["account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "transactions_card_invoice_id_user_id_fkey";
            columns: ["card_invoice_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_invoices";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "transactions_card_invoice_id_user_id_fkey";
            columns: ["card_invoice_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "invoice_totals";
            referencedColumns: ["invoice_id", "user_id"];
          },
          {
            foreignKeyName: "transactions_category_id_user_id_fkey";
            columns: ["category_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "transactions_destination_account_id_user_id_fkey";
            columns: ["destination_account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "account_balances";
            referencedColumns: ["account_id", "user_id"];
          },
          {
            foreignKeyName: "transactions_destination_account_id_user_id_fkey";
            columns: ["destination_account_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "transactions_import_batch_id_user_id_fkey";
            columns: ["import_batch_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "import_batches";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
    };
    Views: {
      account_balances: {
        Row: {
          account_id: string;
          archived_at: string | null;
          balance_cents: number | null;
          bank_name: string | null;
          initial_balance_cents: number;
          initial_balance_date: string;
          name: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      card_limits: {
        Row: {
          available_cents: number | null;
          card_id: string;
          limit_cents: number;
          used_cents: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      goal_progress: {
        Row: {
          archived_at: string | null;
          archived_reason: string | null;
          created_at: string;
          deadline: string | null;
          deposits_cents: number | null;
          goal_id: string;
          last_movement_on: string | null;
          movements: number | null;
          name: string;
          progress_percent: number | null;
          saved_cents: number | null;
          target_cents: number;
          user_id: string;
          withdrawals_cents: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      invoice_totals: {
        Row: {
          card_id: string;
          charges_cents: number | null;
          closing_date: string;
          due_date: string;
          invoice_id: string;
          open_cents: number | null;
          payments_cents: number | null;
          previous_balance_cents: number | null;
          reference_month: string;
          status: string | null;
          total_due_cents: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "card_invoices_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "card_limits";
            referencedColumns: ["card_id", "user_id"];
          },
          {
            foreignKeyName: "card_invoices_card_id_user_id_fkey";
            columns: ["card_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "cards";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      monthly_account_summary: {
        Row: {
          account_id: string | null;
          card_id: string | null;
          category_id: string | null;
          month: string | null;
          status: string | null;
          total_cents: number | null;
          transaction_count: number | null;
          type: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      monthly_summary: {
        Row: {
          category_id: string | null;
          month: string | null;
          status: string | null;
          total_cents: number | null;
          transaction_count: number | null;
          type: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      app_today: { Args: Record<PropertyKey, never>; Returns: string };
      balance_history: {
        Args: { p_account_id?: string; p_first_month: string; p_last_month: string };
        Returns: {
          balance_cents: number;
          month: string;
        }[];
      };
      cancel_card_purchase: {
        Args: { p_purchase_id: string };
        Returns: {
          kept: number;
          removed: number;
        }[];
      };
      card_reference_month_for: { Args: { p_card_id: string; p_date: string }; Returns: string };
      confirm_card_import: {
        Args: {
          p_card_id: string;
          p_file_name: string;
          p_file_sha256: string;
          p_file_type: string;
          p_invoice_month: string;
          p_rows: Json;
          p_rows_total: number;
        };
        Returns: {
          batch_id: string;
          created: number;
          linked: number;
          skipped: number;
        }[];
      };
      confirm_import: {
        Args: {
          p_account_id: string;
          p_file_name: string;
          p_file_sha256: string;
          p_file_type: string;
          p_rows: Json;
          p_rows_total: number;
        };
        Returns: string;
      };
      create_card_purchase: {
        Args: {
          p_card_id: string;
          p_category_id: string;
          p_description: string;
          p_installment_count: number;
          p_notes?: string;
          p_purchase_date: string;
          p_total_cents: number;
        };
        Returns: string;
      };
      create_purchase_installments: { Args: { p_purchase_id: string }; Returns: undefined };
      delete_card_purchase: { Args: { p_purchase_id: string }; Returns: undefined };
      ensure_card_invoice: {
        Args: { p_card_id: string; p_reference_month: string };
        Returns: string;
      };
      invoice_default_dates: {
        Args: { p_closing_day: number; p_due_day: number; p_reference_month: string };
        Returns: {
          closing_date: string;
          due_date: string;
        }[];
      };
      invoice_is_closed: { Args: { p_invoice_id: string }; Returns: boolean };
      remove_kept_import_rows: { Args: { p_batch_id: string }; Returns: number };
      undo_import: {
        Args: { p_batch_id: string };
        Returns: {
          kept: number;
          removed: number;
        }[];
      };
      update_card_purchase: {
        Args: {
          p_card_id: string;
          p_category_id: string;
          p_description: string;
          p_installment_count: number;
          p_notes?: string;
          p_purchase_date: string;
          p_purchase_id: string;
          p_total_cents: number;
        };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
