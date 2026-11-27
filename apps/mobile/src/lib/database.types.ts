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
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          id: boolean
          test_payments: boolean
        }
        Insert: {
          id?: boolean
          test_payments?: boolean
        }
        Update: {
          id?: boolean
          test_payments?: boolean
        }
        Relationships: []
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      boosts: {
        Row: {
          created_at: string
          ends_at: string
          free_with_plus: boolean
          id: string
          starts_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ends_at: string
          free_with_plus?: boolean
          id?: string
          starts_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          free_with_plus?: boolean
          id?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "boosts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_ledger: {
        Row: {
          created_at: string
          delta: number
          id: number
          note: string | null
          reason: string
          ref_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          delta: number
          id?: never
          note?: string | null
          reason: string
          ref_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: never
          note?: string | null
          reason?: string
          ref_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friend_requests: {
        Row: {
          boy_id: string
          created_at: string
          girl_id: string
          id: string
          paid_with_coins: boolean
          responded_at: string | null
          status: Database["public"]["Enums"]["request_status"]
        }
        Insert: {
          boy_id: string
          created_at?: string
          girl_id: string
          id?: string
          paid_with_coins?: boolean
          responded_at?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Update: {
          boy_id?: string
          created_at?: string
          girl_id?: string
          id?: string
          paid_with_coins?: boolean
          responded_at?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "friend_requests_boy_id_fkey"
            columns: ["boy_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friend_requests_girl_id_fkey"
            columns: ["girl_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friendship_days: {
        Row: {
          boy_sent: boolean
          day: string
          friendship_id: string
          girl_sent: boolean
        }
        Insert: {
          boy_sent?: boolean
          day: string
          friendship_id: string
          girl_sent?: boolean
        }
        Update: {
          boy_sent?: boolean
          day?: string
          friendship_id?: string
          girl_sent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "friendship_days_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          active_days: number
          boy_bf_confirm: boolean
          boy_id: string
          boy_last_read_at: string
          boy_level_seen: number
          boy_revealed: boolean
          created_at: string
          ended_at: string | null
          girl_bf_confirm: boolean
          girl_id: string
          girl_last_read_at: string
          girl_level_seen: number
          girl_revealed: boolean
          id: string
          last_message_at: string | null
          level: number
          level_changed_at: string
          status: Database["public"]["Enums"]["friendship_status"]
        }
        Insert: {
          active_days?: number
          boy_bf_confirm?: boolean
          boy_id: string
          boy_last_read_at?: string
          boy_level_seen?: number
          boy_revealed?: boolean
          created_at?: string
          ended_at?: string | null
          girl_bf_confirm?: boolean
          girl_id: string
          girl_last_read_at?: string
          girl_level_seen?: number
          girl_revealed?: boolean
          id?: string
          last_message_at?: string | null
          level?: number
          level_changed_at?: string
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Update: {
          active_days?: number
          boy_bf_confirm?: boolean
          boy_id?: string
          boy_last_read_at?: string
          boy_level_seen?: number
          boy_revealed?: boolean
          created_at?: string
          ended_at?: string | null
          girl_bf_confirm?: boolean
          girl_id?: string
          girl_last_read_at?: string
          girl_level_seen?: number
          girl_revealed?: boolean
          id?: string
          last_message_at?: string | null
          level?: number
          level_changed_at?: string
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Relationships: [
          {
            foreignKeyName: "friendships_boy_id_fkey"
            columns: ["boy_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_girl_id_fkey"
            columns: ["girl_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_unlocks: {
        Row: {
          coins: number
          created_at: string
          friendship_id: string | null
          id: string
          includes_video: boolean
          owner_id: string
          viewer_id: string
        }
        Insert: {
          coins?: number
          created_at?: string
          friendship_id?: string | null
          id?: string
          includes_video?: boolean
          owner_id: string
          viewer_id: string
        }
        Update: {
          coins?: number
          created_at?: string
          friendship_id?: string | null
          id?: string
          includes_video?: boolean
          owner_id?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_unlocks_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_unlocks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_unlocks_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          blocked: boolean
          body: string | null
          created_at: string
          duration_ms: number | null
          friendship_id: string
          id: string
          kind: Database["public"]["Enums"]["message_kind"]
          sender_id: string | null
          visible_to: string | null
          voice_path: string | null
        }
        Insert: {
          blocked?: boolean
          body?: string | null
          created_at?: string
          duration_ms?: number | null
          friendship_id: string
          id?: string
          kind: Database["public"]["Enums"]["message_kind"]
          sender_id?: string | null
          visible_to?: string | null
          voice_path?: string | null
        }
        Update: {
          blocked?: boolean
          body?: string | null
          created_at?: string
          duration_ms?: number | null
          friendship_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["message_kind"]
          sender_id?: string | null
          visible_to?: string | null
          voice_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_visible_to_fkey"
            columns: ["visible_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_requests: {
        Row: {
          created_at: string
          friendship_id: string
          id: string
          owner_id: string
          requester_id: string
          responded_at: string | null
          status: Database["public"]["Enums"]["photo_request_status"]
        }
        Insert: {
          created_at?: string
          friendship_id: string
          id?: string
          owner_id: string
          requester_id: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["photo_request_status"]
        }
        Update: {
          created_at?: string
          friendship_id?: string
          id?: string
          owner_id?: string
          requester_id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["photo_request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "photo_requests_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_requests_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_events: {
        Row: {
          boy_id: string
          day: string
          girl_id: string
          kind: string
        }
        Insert: {
          boy_id: string
          day: string
          girl_id: string
          kind: string
        }
        Update: {
          boy_id?: string
          day?: string
          girl_id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_events_boy_id_fkey"
            columns: ["boy_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_events_girl_id_fkey"
            columns: ["girl_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_media: {
        Row: {
          blur_path: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["media_kind"]
          position: number
          storage_path: string
          user_id: string
        }
        Insert: {
          blur_path?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["media_kind"]
          position?: number
          storage_path: string
          user_id: string
        }
        Update: {
          blur_path?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          position?: number
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_media_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_tags: {
        Row: {
          created_at: string
          giver_id: string
          receiver_id: string
          tag: string
        }
        Insert: {
          created_at?: string
          giver_id: string
          receiver_id: string
          tag: string
        }
        Update: {
          created_at?: string
          giver_id?: string
          receiver_id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_tags_giver_id_fkey"
            columns: ["giver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_tags_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        Insert: {
          admission_seen?: boolean
          admitted_at?: string | null
          allow_paid_unlock?: boolean
          area?: string | null
          birth_date?: string | null
          city?: string | null
          created_at?: string
          deleting_at?: string | null
          first_name?: string | null
          good_for?: string[]
          hidden_for_review?: boolean
          id: string
          invite_code?: string | null
          invited_by?: string | null
          is_admin?: boolean
          is_banned?: boolean
          languages?: string[]
          looking_for?: string[]
          notifications_prompted?: boolean
          onboarded_at?: string | null
          onboarding_step?: Database["public"]["Enums"]["onboarding_step"]
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          waitlist_status?: Database["public"]["Enums"]["waitlist_status"]
        }
        Update: {
          admission_seen?: boolean
          admitted_at?: string | null
          allow_paid_unlock?: boolean
          area?: string | null
          birth_date?: string | null
          city?: string | null
          created_at?: string
          deleting_at?: string | null
          first_name?: string | null
          good_for?: string[]
          hidden_for_review?: boolean
          id?: string
          invite_code?: string | null
          invited_by?: string | null
          is_admin?: boolean
          is_banned?: boolean
          languages?: string[]
          looking_for?: string[]
          notifications_prompted?: boolean
          onboarded_at?: string | null
          onboarding_step?: Database["public"]["Enums"]["onboarding_step"]
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          waitlist_status?: Database["public"]["Enums"]["waitlist_status"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      qotd_answers: {
        Row: {
          answer: string
          created_at: string
          day: string
          friendship_id: string
          user_id: string
        }
        Insert: {
          answer: string
          created_at?: string
          day: string
          friendship_id: string
          user_id: string
        }
        Update: {
          answer?: string
          created_at?: string
          day?: string
          friendship_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qotd_answers_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qotd_answers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          answer_duration_ms: number | null
          answer_path: string | null
          answered_at: string | null
          boy_id: string
          created_at: string
          girl_dismissed: boolean
          girl_id: string
          id: string
          status: Database["public"]["Enums"]["question_status"]
          text: string
        }
        Insert: {
          answer_duration_ms?: number | null
          answer_path?: string | null
          answered_at?: string | null
          boy_id: string
          created_at?: string
          girl_dismissed?: boolean
          girl_id: string
          id?: string
          status?: Database["public"]["Enums"]["question_status"]
          text: string
        }
        Update: {
          answer_duration_ms?: number | null
          answer_path?: string | null
          answered_at?: string | null
          boy_id?: string
          created_at?: string
          girl_dismissed?: boolean
          girl_id?: string
          id?: string
          status?: Database["public"]["Enums"]["question_status"]
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_boy_id_fkey"
            columns: ["boy_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_girl_id_fkey"
            columns: ["girl_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          also_block: boolean
          created_at: string
          details: string | null
          friendship_id: string | null
          id: string
          reason: Database["public"]["Enums"]["report_reason"]
          reported_id: string
          reporter_id: string
          reviewed_at: string | null
          reviewer_note: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: {
          also_block?: boolean
          created_at?: string
          details?: string | null
          friendship_id?: string | null
          id?: string
          reason: Database["public"]["Enums"]["report_reason"]
          reported_id: string
          reporter_id: string
          reviewed_at?: string | null
          reviewer_note?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          also_block?: boolean
          created_at?: string
          details?: string | null
          friendship_id?: string | null
          id?: string
          reason?: Database["public"]["Enums"]["report_reason"]
          reported_id?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewer_note?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "reports_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reported_id_fkey"
            columns: ["reported_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      restricted_identities: {
        Row: {
          created_at: string
          email_hash: string
          kind: string
        }
        Insert: {
          created_at?: string
          email_hash: string
          kind: string
        }
        Update: {
          created_at?: string
          email_hash?: string
          kind?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          plan: Database["public"]["Enums"]["plan"]
          starts_at: string
          test_mode: boolean
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          plan: Database["public"]["Enums"]["plan"]
          starts_at?: string
          test_mode?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          plan?: Database["public"]["Enums"]["plan"]
          starts_at?: string
          test_mode?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_submissions: {
        Row: {
          reject_reason: string | null
          reviewed_at: string | null
          selfie_path: string
          status: Database["public"]["Enums"]["review_status"]
          submitted_at: string
          user_id: string
          video_selfie_path: string | null
        }
        Insert: {
          reject_reason?: string | null
          reviewed_at?: string | null
          selfie_path: string
          status?: Database["public"]["Enums"]["review_status"]
          submitted_at?: string
          user_id: string
          video_selfie_path?: string | null
        }
        Update: {
          reject_reason?: string | null
          reviewed_at?: string | null
          selfie_path?: string
          status?: Database["public"]["Enums"]["review_status"]
          submitted_at?: string
          user_id?: string
          video_selfie_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "verification_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_intros: {
        Row: {
          created_at: string
          duration_ms: number
          id: string
          reject_reason: string | null
          reviewed_at: string | null
          status: Database["public"]["Enums"]["review_status"]
          storage_path: string
          user_id: string
        }
        Insert: {
          created_at?: string
          duration_ms: number
          id?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_ms?: number
          id?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_intros_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_intros: {
        Row: {
          created_at: string
          duration_ms: number
          id: string
          question: string
          reject_reason: string | null
          reviewed_at: string | null
          status: Database["public"]["Enums"]["review_status"]
          storage_path: string
          user_id: string
        }
        Insert: {
          created_at?: string
          duration_ms: number
          id?: string
          question: string
          reject_reason?: string | null
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_ms?: number
          id?: string
          question?: string
          reject_reason?: string | null
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_intros_user_id_fkey"
            columns: ["user_id"]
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
      admin_admit_city: { Args: { p_city: string }; Returns: number }
      admin_queue: { Args: never; Returns: Json }
      admin_reports: { Args: never; Returns: Json }
      admin_resolve_report: {
        Args: { p_action: string; p_note?: string; p_report: string }
        Returns: undefined
      }
      admin_review: {
        Args: { p_approve: boolean; p_reason?: string; p_user: string }
        Returns: undefined
      }
      admin_review_user: {
        Args: {
          p_admit?: boolean
          p_approve?: boolean
          p_email: string
          p_reason?: string
        }
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_waitlist: { Args: never; Returns: Json }
      admit_waitlisted: { Args: { p_city: string }; Returns: number }
      age_years: { Args: { p_dob: string }; Returns: number }
      answer_qotd: {
        Args: { p_answer: string; p_friendship: string }
        Returns: Json
      }
      answer_question: {
        Args: { p_duration_ms: number; p_path: string; p_question: string }
        Returns: undefined
      }
      apply_review: {
        Args: {
          p_admit: boolean
          p_approve: boolean
          p_reason: string
          p_user: string
        }
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      begin_account_deletion: { Args: never; Returns: undefined }
      block_user: { Args: { p_user: string }; Returns: undefined }
      boy_card: { Args: { p_boy: string }; Returns: Json }
      boy_inbox: { Args: never; Returns: Json }
      boy_is_live: { Args: { p_boy: string }; Returns: boolean }
      boy_open_slots_used: { Args: { p_boy: string }; Returns: number }
      buy_boost: { Args: never; Returns: Json }
      can_read_object: {
        Args: { p_bucket: string; p_name: string }
        Returns: boolean
      }
      chat_state: { Args: { p_friendship: string }; Returns: Json }
      choosy_today: { Args: never; Returns: string }
      coin_balance: { Args: { p_user: string }; Returns: number }
      confirm_best_friend: { Args: { p_friendship: string }; Returns: Json }
      decline_question: { Args: { p_question: string }; Returns: undefined }
      delete_my_account: { Args: never; Returns: undefined }
      deletion_window_open: { Args: never; Returns: boolean }
      discover_feed: {
        Args: {
          p_city?: string
          p_languages?: string[]
          p_limit?: number
          p_purpose?: string
          p_trusted_only?: boolean
        }
        Returns: Json
      }
      discover_status: { Args: never; Returns: Json }
      dismiss_answer: { Args: { p_question: string }; Returns: undefined }
      email_hash: { Args: { p_email: string }; Returns: string }
      girl_card: { Args: { p_girl: string }; Returns: Json }
      girl_limits: { Args: { p_girl: string }; Returns: Json }
      give_tags: {
        Args: { p_friendship: string; p_tags: string[] }
        Returns: undefined
      }
      grant_coins: {
        Args: {
          p_amount: number
          p_note?: string
          p_reason: string
          p_ref?: string
          p_user: string
        }
        Returns: undefined
      }
      has_contact_info: { Args: { p_text: string }; Returns: boolean }
      has_plan: {
        Args: { p_plan: Database["public"]["Enums"]["plan"]; p_user: string }
        Returns: boolean
      }
      is_blocked_between: {
        Args: { p_a: string; p_b: string }
        Returns: boolean
      }
      is_boosted: { Args: { p_user: string }; Returns: boolean }
      level_name: { Args: { p_level: number }; Returns: string }
      mark_admission_seen: {
        Args: never
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_chat_read: { Args: { p_friendship: string }; Returns: undefined }
      mark_level_seen: { Args: { p_friendship: string }; Returns: undefined }
      mark_notifications_prompted: {
        Args: never
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_blocks: { Args: never; Returns: Json }
      my_chats: { Args: never; Returns: Json }
      my_invite: { Args: never; Returns: Json }
      my_profile_stats: { Args: never; Returns: Json }
      my_review_details: { Args: never; Returns: Json }
      my_unread_count: { Args: never; Returns: number }
      my_waitlist_position: { Args: never; Returns: number }
      my_wallet: { Args: never; Returns: Json }
      note_level_change: {
        Args: { p_friendship: string; p_new: number; p_old: number }
        Returns: undefined
      }
      partner_media: { Args: { p_friendship: string }; Returns: Json }
      qotd_text: { Args: { p_day: string }; Returns: string }
      record_voice_play: { Args: { p_boy: string }; Returns: undefined }
      redeem_invite: { Args: { p_code: string }; Returns: Json }
      refresh_friendship: {
        Args: { p_friendship: string }
        Returns: {
          active_days: number
          boy_bf_confirm: boolean
          boy_id: string
          boy_last_read_at: string
          boy_level_seen: number
          boy_revealed: boolean
          created_at: string
          ended_at: string | null
          girl_bf_confirm: boolean
          girl_id: string
          girl_last_read_at: string
          girl_level_seen: number
          girl_revealed: boolean
          id: string
          last_message_at: string | null
          level: number
          level_changed_at: string
          status: Database["public"]["Enums"]["friendship_status"]
        }
        SetofOptions: {
          from: "*"
          to: "friendships"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      report_profile: {
        Args: {
          p_block?: boolean
          p_details?: string
          p_reason: Database["public"]["Enums"]["report_reason"]
          p_user: string
        }
        Returns: undefined
      }
      report_user: {
        Args: {
          p_block?: boolean
          p_details?: string
          p_friendship: string
          p_reason: Database["public"]["Enums"]["report_reason"]
        }
        Returns: undefined
      }
      request_photo: { Args: { p_friendship: string }; Returns: Json }
      require_admin: { Args: never; Returns: undefined }
      respond_friend_request: {
        Args: { p_accept: boolean; p_request: string }
        Returns: Json
      }
      respond_photo_request: {
        Args: {
          p_answer: Database["public"]["Enums"]["photo_request_status"]
          p_request: string
        }
        Returns: Json
      }
      reveal_photos: { Args: { p_friendship: string }; Returns: Json }
      save_profile: {
        Args: {
          p_allow_paid_unlock?: boolean
          p_area: string
          p_birth_date: string
          p_city: string
          p_first_name: string
          p_languages?: string[]
          p_tags: string[]
        }
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_friend_request: {
        Args: { p_boy: string; p_use_coins?: boolean }
        Returns: Json
      }
      send_message: {
        Args: {
          p_body?: string
          p_duration_ms?: number
          p_friendship: string
          p_voice_path?: string
        }
        Returns: {
          blocked: boolean
          body: string | null
          created_at: string
          duration_ms: number | null
          friendship_id: string
          id: string
          kind: Database["public"]["Enums"]["message_kind"]
          sender_id: string | null
          visible_to: string | null
          voice_path: string | null
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_question: { Args: { p_boy: string; p_text: string }; Returns: Json }
      set_allow_paid_unlock: { Args: { p_allow: boolean }; Returns: undefined }
      set_my_role: {
        Args: { p_role: Database["public"]["Enums"]["user_role"] }
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      spend_coins: {
        Args: {
          p_amount: number
          p_reason: string
          p_ref?: string
          p_user: string
        }
        Returns: number
      }
      storage_object_exists: {
        Args: { p_bucket: string; p_path: string }
        Returns: boolean
      }
      submit_verification: {
        Args: never
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_video_intro: {
        Args: { p_duration_ms: number; p_path: string }
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_voice_intro: {
        Args: { p_duration_ms: number; p_path: string; p_question: string }
        Returns: {
          admission_seen: boolean
          admitted_at: string | null
          allow_paid_unlock: boolean
          area: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleting_at: string | null
          first_name: string | null
          good_for: string[]
          hidden_for_review: boolean
          id: string
          invite_code: string | null
          invited_by: string | null
          is_admin: boolean
          is_banned: boolean
          languages: string[]
          looking_for: string[]
          notifications_prompted: boolean
          onboarded_at: string | null
          onboarding_step: Database["public"]["Enums"]["onboarding_step"]
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          waitlist_status: Database["public"]["Enums"]["waitlist_status"]
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      tag_label: { Args: { p_tag: string }; Returns: string }
      test_buy_coins: { Args: { p_pack: string }; Returns: Json }
      test_subscribe: {
        Args: { p_plan: Database["public"]["Enums"]["plan"] }
        Returns: Json
      }
      unblock_user: { Args: { p_user: string }; Returns: undefined }
      unlock_media: { Args: { p_friendship: string }; Returns: Json }
      unread_in: {
        Args: { p_friendship: string; p_user: string }
        Returns: number
      }
      view_boy: { Args: { p_boy: string }; Returns: Json }
    }
    Enums: {
      friendship_status: "active" | "frozen" | "ended"
      media_kind: "photo" | "video"
      message_kind: "text" | "voice" | "system"
      onboarding_step:
        | "role"
        | "verify"
        | "profile"
        | "voice"
        | "video"
        | "done"
      photo_request_status: "pending" | "photo" | "photo_video" | "declined"
      plan: "premium" | "plus"
      question_status: "pending" | "answered" | "declined"
      report_reason: "contact" | "abuse" | "fake" | "money" | "other"
      report_status: "open" | "actioned" | "dismissed"
      request_status: "pending" | "accepted" | "declined" | "cancelled"
      review_status: "pending" | "approved" | "rejected"
      user_role: "girl" | "boy"
      verification_status: "not_started" | "pending" | "approved" | "rejected"
      waitlist_status: "not_applicable" | "waiting" | "admitted"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      friendship_status: ["active", "frozen", "ended"],
      media_kind: ["photo", "video"],
      message_kind: ["text", "voice", "system"],
      onboarding_step: ["role", "verify", "profile", "voice", "video", "done"],
      photo_request_status: ["pending", "photo", "photo_video", "declined"],
      plan: ["premium", "plus"],
      question_status: ["pending", "answered", "declined"],
      report_reason: ["contact", "abuse", "fake", "money", "other"],
      report_status: ["open", "actioned", "dismissed"],
      request_status: ["pending", "accepted", "declined", "cancelled"],
      review_status: ["pending", "approved", "rejected"],
      user_role: ["girl", "boy"],
      verification_status: ["not_started", "pending", "approved", "rejected"],
      waitlist_status: ["not_applicable", "waiting", "admitted"],
    },
  },
} as const
