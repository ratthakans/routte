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
      analytics_events: {
        Row: {
          created_at: string
          event: string
          id: string
          props: Json
          session_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event: string
          id?: string
          props?: Json
          session_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          props?: Json
          session_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      concierge_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          parts: Json | null
          role: string
          user_id: string
        }
        Insert: {
          content?: string
          created_at?: string
          id?: string
          parts?: Json | null
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          parts?: Json | null
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      discover_cache: {
        Row: {
          cache_key: string
          city: string | null
          created_at: string
          expires_at: string
          hit_count: number
          payload: Json
        }
        Insert: {
          cache_key: string
          city?: string | null
          created_at?: string
          expires_at?: string
          hit_count?: number
          payload: Json
        }
        Update: {
          cache_key?: string
          city?: string | null
          created_at?: string
          expires_at?: string
          hit_count?: number
          payload?: Json
        }
        Relationships: []
      }
      picks: {
        Row: {
          created_at: string
          id: string
          poi_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          poi_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          poi_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "picks_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "picks_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      poi_claims: {
        Row: {
          admin_note: string | null
          business_name: string
          contact_email: string
          contact_phone: string | null
          created_at: string
          id: string
          message: string | null
          poi_id: string
          proof_url: string | null
          requester_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          business_name: string
          contact_email: string
          contact_phone?: string | null
          created_at?: string
          id?: string
          message?: string | null
          poi_id: string
          proof_url?: string | null
          requester_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          business_name?: string
          contact_email?: string
          contact_phone?: string | null
          created_at?: string
          id?: string
          message?: string | null
          poi_id?: string
          proof_url?: string | null
          requester_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      poi_imports: {
        Row: {
          admin_id: string
          created_at: string
          errors: Json
          filename: string
          finished_at: string | null
          id: string
          inserted: number
          processed: number
          skipped: number
          status: string
          storage_path: string
          total: number
          updated: number
        }
        Insert: {
          admin_id: string
          created_at?: string
          errors?: Json
          filename: string
          finished_at?: string | null
          id?: string
          inserted?: number
          processed?: number
          skipped?: number
          status?: string
          storage_path: string
          total?: number
          updated?: number
        }
        Update: {
          admin_id?: string
          created_at?: string
          errors?: Json
          filename?: string
          finished_at?: string | null
          id?: string
          inserted?: number
          processed?: number
          skipped?: number
          status?: string
          storage_path?: string
          total?: number
          updated?: number
        }
        Relationships: []
      }
      poi_interactions: {
        Row: {
          action: string
          city: string | null
          created_at: string
          id: string
          poi_id: string
          user_id: string
        }
        Insert: {
          action: string
          city?: string | null
          created_at?: string
          id?: string
          poi_id: string
          user_id: string
        }
        Update: {
          action?: string
          city?: string | null
          created_at?: string
          id?: string
          poi_id?: string
          user_id?: string
        }
        Relationships: []
      }
      poi_photos: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          poi_id: string
          sort_order: number
          url: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          poi_id: string
          sort_order?: number
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          poi_id?: string
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "poi_photos_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "poi_photos_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      poi_reviews: {
        Row: {
          body: string | null
          city: string | null
          created_at: string
          id: string
          photo_urls: string[]
          poi_key: string
          poi_name: string
          rating: number
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string | null
          city?: string | null
          created_at?: string
          id?: string
          photo_urls?: string[]
          poi_key: string
          poi_name: string
          rating: number
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string | null
          city?: string | null
          created_at?: string
          id?: string
          photo_urls?: string[]
          poi_key?: string
          poi_name?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      poi_subscriptions: {
        Row: {
          auto_renew: boolean
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          payment_ref: string | null
          poi_id: string
          started_at: string
          tier: Database["public"]["Enums"]["subscription_tier"]
          updated_at: string
        }
        Insert: {
          auto_renew?: boolean
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          payment_ref?: string | null
          poi_id: string
          started_at?: string
          tier: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
        }
        Update: {
          auto_renew?: boolean
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          payment_ref?: string | null
          poi_id?: string
          started_at?: string
          tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "poi_subscriptions_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "poi_subscriptions_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      pois: {
        Row: {
          accessibility: boolean
          address: string | null
          affiliate_label: string | null
          affiliate_url: string | null
          best_time: string[]
          category: string
          city: string
          claimed_by: string | null
          country: string | null
          cover_photo_url: string | null
          created_at: string
          created_by: string | null
          crowd_level: string | null
          description: string | null
          district: string | null
          dwell_minutes: number | null
          explore_category: string | null
          google_maps_url: string | null
          highlights: string[]
          id: string
          is_active: boolean
          lat: number
          lng: number
          mood: string | null
          name: string
          opening_hours: string | null
          phone: string | null
          photo_url: string | null
          place_id: string | null
          postal_code: string | null
          price_range: string | null
          priority_score: number
          province: string | null
          rating: number | null
          reviews: number | null
          social_url: string | null
          suggested_for: string[]
          tags: string[]
          type: Database["public"]["Enums"]["poi_type"]
          updated_at: string
          verified: boolean
          website: string | null
        }
        Insert: {
          accessibility?: boolean
          address?: string | null
          affiliate_label?: string | null
          affiliate_url?: string | null
          best_time?: string[]
          category?: string
          city: string
          claimed_by?: string | null
          country?: string | null
          cover_photo_url?: string | null
          created_at?: string
          created_by?: string | null
          crowd_level?: string | null
          description?: string | null
          district?: string | null
          dwell_minutes?: number | null
          explore_category?: string | null
          google_maps_url?: string | null
          highlights?: string[]
          id?: string
          is_active?: boolean
          lat: number
          lng: number
          mood?: string | null
          name: string
          opening_hours?: string | null
          phone?: string | null
          photo_url?: string | null
          place_id?: string | null
          postal_code?: string | null
          price_range?: string | null
          priority_score?: number
          province?: string | null
          rating?: number | null
          reviews?: number | null
          social_url?: string | null
          suggested_for?: string[]
          tags?: string[]
          type: Database["public"]["Enums"]["poi_type"]
          updated_at?: string
          verified?: boolean
          website?: string | null
        }
        Update: {
          accessibility?: boolean
          address?: string | null
          affiliate_label?: string | null
          affiliate_url?: string | null
          best_time?: string[]
          category?: string
          city?: string
          claimed_by?: string | null
          country?: string | null
          cover_photo_url?: string | null
          created_at?: string
          created_by?: string | null
          crowd_level?: string | null
          description?: string | null
          district?: string | null
          dwell_minutes?: number | null
          explore_category?: string | null
          google_maps_url?: string | null
          highlights?: string[]
          id?: string
          is_active?: boolean
          lat?: number
          lng?: number
          mood?: string | null
          name?: string
          opening_hours?: string | null
          phone?: string | null
          photo_url?: string | null
          place_id?: string | null
          postal_code?: string | null
          price_range?: string | null
          priority_score?: number
          province?: string | null
          rating?: number | null
          reviews?: number | null
          social_url?: string | null
          suggested_for?: string[]
          tags?: string[]
          type?: Database["public"]["Enums"]["poi_type"]
          updated_at?: string
          verified?: boolean
          website?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          daypart: string
          discovery: string | null
          display_name: string | null
          food_role: string | null
          has_completed_onboarding: boolean
          id: string
          interests: string[]
          mood: string | null
          pace: string | null
          social_mode: string | null
          time_of_day: string | null
          transport: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          daypart?: string
          discovery?: string | null
          display_name?: string | null
          food_role?: string | null
          has_completed_onboarding?: boolean
          id?: string
          interests?: string[]
          mood?: string | null
          pace?: string | null
          social_mode?: string | null
          time_of_day?: string | null
          transport?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          daypart?: string
          discovery?: string | null
          display_name?: string | null
          food_role?: string | null
          has_completed_onboarding?: boolean
          id?: string
          interests?: string[]
          mood?: string | null
          pace?: string | null
          social_mode?: string | null
          time_of_day?: string | null
          transport?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          updated_at: string
          window_start: string
        }
        Insert: {
          count?: number
          key: string
          updated_at?: string
          window_start?: string
        }
        Update: {
          count?: number
          key?: string
          updated_at?: string
          window_start?: string
        }
        Relationships: []
      }
      route_cache: {
        Row: {
          cache_key: string
          city: string | null
          created_at: string
          expires_at: string
          hit_count: number
          payload: Json
        }
        Insert: {
          cache_key: string
          city?: string | null
          created_at?: string
          expires_at?: string
          hit_count?: number
          payload: Json
        }
        Update: {
          cache_key?: string
          city?: string | null
          created_at?: string
          expires_at?: string
          hit_count?: number
          payload?: Json
        }
        Relationships: []
      }
      saved_routes: {
        Row: {
          city: string | null
          completed_at: string | null
          daypart: string | null
          id: string
          is_exemplar: boolean
          is_public: boolean
          name: string
          payload: Json
          quality_score: number | null
          saved_at: string
          transport: string | null
          user_id: string
        }
        Insert: {
          city?: string | null
          completed_at?: string | null
          daypart?: string | null
          id?: string
          is_exemplar?: boolean
          is_public?: boolean
          name: string
          payload: Json
          quality_score?: number | null
          saved_at?: string
          transport?: string | null
          user_id: string
        }
        Update: {
          city?: string | null
          completed_at?: string | null
          daypart?: string | null
          id?: string
          is_exemplar?: boolean
          is_public?: boolean
          name?: string
          payload?: Json
          quality_score?: number | null
          saved_at?: string
          transport?: string | null
          user_id?: string
        }
        Relationships: []
      }
      stop_feedback: {
        Row: {
          actual_dwell_minutes: number | null
          created_at: string
          id: string
          poi_id: string | null
          poi_name: string | null
          rating: number | null
          route_id: string
          skipped_reason: string | null
          stop_id: string
          tags: string[]
          user_id: string
          visited: boolean
        }
        Insert: {
          actual_dwell_minutes?: number | null
          created_at?: string
          id?: string
          poi_id?: string | null
          poi_name?: string | null
          rating?: number | null
          route_id: string
          skipped_reason?: string | null
          stop_id: string
          tags?: string[]
          user_id: string
          visited?: boolean
        }
        Update: {
          actual_dwell_minutes?: number | null
          created_at?: string
          id?: string
          poi_id?: string | null
          poi_name?: string | null
          rating?: number | null
          route_id?: string
          skipped_reason?: string | null
          stop_id?: string
          tags?: string[]
          user_id?: string
          visited?: boolean
        }
        Relationships: []
      }
      trip_feedback: {
        Row: {
          city: string | null
          created_at: string
          free_text: string | null
          id: string
          overall_rating: number
          pace_feedback: string | null
          persona: string | null
          route_id: string
          sentiment: string | null
          surprised_stop_id: string | null
          user_id: string
        }
        Insert: {
          city?: string | null
          created_at?: string
          free_text?: string | null
          id?: string
          overall_rating: number
          pace_feedback?: string | null
          persona?: string | null
          route_id: string
          sentiment?: string | null
          surprised_stop_id?: string | null
          user_id: string
        }
        Update: {
          city?: string | null
          created_at?: string
          free_text?: string | null
          id?: string
          overall_rating?: number
          pace_feedback?: string | null
          persona?: string | null
          route_id?: string
          sentiment?: string | null
          surprised_stop_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          provider: string | null
          provider_subscription_id: string | null
          status: string
          tier: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          current_period_end?: string | null
          provider?: string | null
          provider_subscription_id?: string | null
          status?: string
          tier?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          provider?: string | null
          provider_subscription_id?: string | null
          status?: string
          tier?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_taste_profile: {
        Row: {
          avg_daypart: string | null
          avg_transport: string | null
          confidence: number
          disliked_categories: string[]
          pace: string | null
          peak_hours: string[]
          persona: string | null
          top_categories: string[]
          top_cities: string[]
          top_interests: string[]
          top_moods: string[]
          total_routes: number
          updated_at: string
          user_id: string
          verified_poi_ratio: number
        }
        Insert: {
          avg_daypart?: string | null
          avg_transport?: string | null
          confidence?: number
          disliked_categories?: string[]
          pace?: string | null
          peak_hours?: string[]
          persona?: string | null
          top_categories?: string[]
          top_cities?: string[]
          top_interests?: string[]
          top_moods?: string[]
          total_routes?: number
          updated_at?: string
          user_id: string
          verified_poi_ratio?: number
        }
        Update: {
          avg_daypart?: string | null
          avg_transport?: string | null
          confidence?: number
          disliked_categories?: string[]
          pace?: string | null
          peak_hours?: string[]
          persona?: string | null
          top_categories?: string[]
          top_cities?: string[]
          top_interests?: string[]
          top_moods?: string[]
          total_routes?: number
          updated_at?: string
          user_id?: string
          verified_poi_ratio?: number
        }
        Relationships: []
      }
      vibe_performance: {
        Row: {
          daypart: string
          id: string
          impressions: number
          persona: string
          taps: number
          updated_at: string
          vibe_type: string
        }
        Insert: {
          daypart: string
          id?: string
          impressions?: number
          persona?: string
          taps?: number
          updated_at?: string
          vibe_type: string
        }
        Update: {
          daypart?: string
          id?: string
          impressions?: number
          persona?: string
          taps?: number
          updated_at?: string
          vibe_type?: string
        }
        Relationships: []
      }
      web_vitals: {
        Row: {
          created_at: string
          id: string
          metric_id: string | null
          metric_name: string
          metric_value: number
          path: string | null
          rating: string | null
          session_id: string | null
          ua: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          metric_id?: string | null
          metric_name: string
          metric_value: number
          path?: string | null
          rating?: string | null
          session_id?: string | null
          ua?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          metric_id?: string | null
          metric_name?: string
          metric_value?: number
          path?: string | null
          rating?: string | null
          session_id?: string | null
          ua?: string | null
        }
        Relationships: []
      }
      wishlist: {
        Row: {
          created_at: string
          id: string
          poi_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          poi_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          poi_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "wishlist_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      city_poi_trends: {
        Row: {
          city: string | null
          last_interaction_at: string | null
          pick_count_30d: number | null
          poi_id: string | null
          view_count_30d: number | null
          visit_count_30d: number | null
          wishlist_count_30d: number | null
        }
        Relationships: []
      }
      poi_quality: {
        Row: {
          avg_review: number | null
          city: string | null
          claimed: boolean | null
          computed_at: string | null
          name: string | null
          poi_id: string | null
          quality_score: number | null
          review_count: number | null
          tier: string | null
          verified: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      approve_poi_claim: {
        Args: { _claim_id: string; _note?: string }
        Returns: Json
      }
      bump_vibe_perf: {
        Args: {
          _daypart: string
          _impressions?: number
          _persona: string
          _taps?: number
          _vibe_type: string
        }
        Returns: undefined
      }
      consume_rate_limit: {
        Args: { _key: string; _max: number; _window_seconds: number }
        Returns: {
          allowed: boolean
          remaining: number
          reset_at: string
        }[]
      }
      get_city_trends: {
        Args: { _city: string; _limit?: number }
        Returns: {
          pick_count_30d: number
          poi_id: string
          view_count_30d: number
          visit_count_30d: number
          wishlist_count_30d: number
        }[]
      }
      get_poi_partner_stats: { Args: { _poi_id: string }; Returns: Json }
      get_poi_quality: {
        Args: { _poi_ids: string[] }
        Returns: {
          claimed: boolean
          poi_id: string
          quality_score: number
          tier: string
          verified: boolean
        }[]
      }
      get_recent_public_routes: {
        Args: { _limit?: number }
        Returns: {
          avatar_url: string
          city: string
          display_name: string
          id: string
          name: string
          payload: Json
          saved_at: string
          user_id: string
        }[]
      }
      get_route_social_proof: {
        Args: { _city: string; _name: string }
        Returns: {
          avg_rating: number
          ratings: number
          saves: number
        }[]
      }
      get_routes_today_count: { Args: never; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_route_cache_hit: {
        Args: { _cache_key: string }
        Returns: undefined
      }
      refresh_city_poi_trends: { Args: never; Returns: undefined }
      refresh_poi_quality: { Args: never; Returns: undefined }
      reject_poi_claim: {
        Args: { _claim_id: string; _note?: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user"
      poi_type: "public" | "commercial"
      subscription_tier: "standard" | "pro" | "premium"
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
    Enums: {
      app_role: ["admin", "user"],
      poi_type: ["public", "commercial"],
      subscription_tier: ["standard", "pro", "premium"],
    },
  },
} as const
