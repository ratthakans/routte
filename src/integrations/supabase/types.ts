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
      achievements: {
        Row: {
          category: string
          code: string
          description: string | null
          icon: string
          name: string
          param: string | null
          sort: number
          threshold: number
          xp: number
        }
        Insert: {
          category: string
          code: string
          description?: string | null
          icon: string
          name: string
          param?: string | null
          sort?: number
          threshold?: number
          xp?: number
        }
        Update: {
          category?: string
          code?: string
          description?: string | null
          icon?: string
          name?: string
          param?: string | null
          sort?: number
          threshold?: number
          xp?: number
        }
        Relationships: []
      }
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
      badges: {
        Row: {
          community_id: string | null
          created_at: string
          design: Json | null
          icon: string
          id: string
          name: string
          source: string
          status: string
          tier: string | null
        }
        Insert: {
          community_id?: string | null
          created_at?: string
          design?: Json | null
          icon?: string
          id?: string
          name: string
          source: string
          status?: string
          tier?: string | null
        }
        Update: {
          community_id?: string | null
          created_at?: string
          design?: Json | null
          icon?: string
          id?: string
          name?: string
          source?: string
          status?: string
          tier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "badges_community_fk"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      base_stints: {
        Row: {
          city: string
          ended_at: string | null
          id: string
          started_at: string
          user_id: string
        }
        Insert: {
          city: string
          ended_at?: string | null
          id?: string
          started_at?: string
          user_id: string
        }
        Update: {
          city?: string
          ended_at?: string | null
          id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      billing_events: {
        Row: {
          created_at: string
          event_id: string
          id: string
          provider: string
          type: string | null
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          provider: string
          type?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          provider?: string
          type?: string | null
        }
        Relationships: []
      }
      city_intel: {
        Row: {
          best_months: string | null
          city: string
          country: string
          emoji: string
          id: string
          monthly_cost_usd: number | null
          nomad_score: number | null
          status: string
          updated_at: string
          vibe: string | null
          visa_note: string | null
          wifi_mbps: number | null
        }
        Insert: {
          best_months?: string | null
          city: string
          country: string
          emoji?: string
          id?: string
          monthly_cost_usd?: number | null
          nomad_score?: number | null
          status?: string
          updated_at?: string
          vibe?: string | null
          visa_note?: string | null
          wifi_mbps?: number | null
        }
        Update: {
          best_months?: string | null
          city?: string
          country?: string
          emoji?: string
          id?: string
          monthly_cost_usd?: number | null
          nomad_score?: number | null
          status?: string
          updated_at?: string
          vibe?: string | null
          visa_note?: string | null
          wifi_mbps?: number | null
        }
        Relationships: []
      }
      communities: {
        Row: {
          badge_days: number | null
          created_at: string
          description: string | null
          email_domain: string | null
          icon: string
          id: string
          join_code: string | null
          join_policy: string
          name: string
          slug: string
          status: string
          type: string
          verified: boolean
        }
        Insert: {
          badge_days?: number | null
          created_at?: string
          description?: string | null
          email_domain?: string | null
          icon?: string
          id?: string
          join_code?: string | null
          join_policy?: string
          name: string
          slug: string
          status?: string
          type: string
          verified?: boolean
        }
        Update: {
          badge_days?: number | null
          created_at?: string
          description?: string | null
          email_domain?: string | null
          icon?: string
          id?: string
          join_code?: string | null
          join_policy?: string
          name?: string
          slug?: string
          status?: string
          type?: string
          verified?: boolean
        }
        Relationships: []
      }
      community_admins: {
        Row: {
          community_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          community_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_admins_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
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
      corporate_accounts: {
        Row: {
          active: boolean
          community_id: string
          created_at: string
          seats_total: number
          tier_granted: string | null
        }
        Insert: {
          active?: boolean
          community_id: string
          created_at?: string
          seats_total?: number
          tier_granted?: string | null
        }
        Update: {
          active?: boolean
          community_id?: string
          created_at?: string
          seats_total?: number
          tier_granted?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "corporate_accounts_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: true
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_badge_overrides: {
        Row: {
          badge_id: string
          deal_id: string
          value: Json
        }
        Insert: {
          badge_id: string
          deal_id: string
          value: Json
        }
        Update: {
          badge_id?: string
          deal_id?: string
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "deal_badge_overrides_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_badge_overrides_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          admin_note: string | null
          base_value: Json
          created_at: string
          created_by: string
          id: string
          kind: string
          limit_per_day: number
          poi_id: string
          required_badges: string[]
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string | null
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          base_value: Json
          created_at?: string
          created_by: string
          id?: string
          kind: string
          limit_per_day?: number
          poi_id: string
          required_badges?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          base_value?: Json
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          limit_per_day?: number
          poi_id?: string
          required_badges?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deals_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "deals_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tokens: {
        Row: {
          platform: string | null
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          platform?: string | null
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          platform?: string | null
          token?: string
          updated_at?: string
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
      event_rsvps: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          capacity: number | null
          community_id: string | null
          cover_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          location_text: string | null
          poi_id: string | null
          price: number
          required_badges: string[]
          starts_at: string
          status: string
          title: string
        }
        Insert: {
          capacity?: number | null
          community_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          location_text?: string | null
          poi_id?: string | null
          price?: number
          required_badges?: string[]
          starts_at: string
          status?: string
          title: string
        }
        Update: {
          capacity?: number | null
          community_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          location_text?: string | null
          poi_id?: string | null
          price?: number
          required_badges?: string[]
          starts_at?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "events_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      nomad_presence: {
        Row: {
          base_until: string | null
          city: string
          updated_at: string
          user_id: string
          visible: boolean
        }
        Insert: {
          base_until?: string | null
          city: string
          updated_at?: string
          user_id: string
          visible?: boolean
        }
        Update: {
          base_until?: string | null
          city?: string
          updated_at?: string
          user_id?: string
          visible?: boolean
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
      redemption_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      redemptions: {
        Row: {
          amount: number | null
          badge_id: string | null
          client_key: string | null
          confirmed_at: string | null
          created_at: string
          deal_id: string | null
          id: string
          poi_id: string
          status: string
          user_id: string | null
          value_desc: string | null
        }
        Insert: {
          amount?: number | null
          badge_id?: string | null
          client_key?: string | null
          confirmed_at?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          poi_id: string
          status: string
          user_id?: string | null
          value_desc?: string | null
        }
        Update: {
          amount?: number | null
          badge_id?: string | null
          client_key?: string | null
          confirmed_at?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          poi_id?: string
          status?: string
          user_id?: string | null
          value_desc?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "redemptions_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "redemptions_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "redemptions_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "pois"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_id: string
          referrer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          referred_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_id?: string
          referrer_id?: string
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
      user_achievements: {
        Row: {
          code: string
          earned_at: string
          user_id: string
        }
        Insert: {
          code: string
          earned_at?: string
          user_id: string
        }
        Update: {
          code?: string
          earned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_code_fkey"
            columns: ["code"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["code"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: string
          created_at: string
          expires_at: string | null
          issued_via: string | null
          user_id: string
        }
        Insert: {
          badge_id: string
          created_at?: string
          expires_at?: string | null
          issued_via?: string | null
          user_id: string
        }
        Update: {
          badge_id?: string
          created_at?: string
          expires_at?: string | null
          issued_via?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
        ]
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
          expires_at: string | null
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
          expires_at?: string | null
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
          expires_at?: string | null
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
      waves: {
        Row: {
          city: string | null
          created_at: string
          from_user: string
          id: string
          to_user: string
        }
        Insert: {
          city?: string | null
          created_at?: string
          from_user: string
          id?: string
          to_user: string
        }
        Update: {
          city?: string | null
          created_at?: string
          from_user?: string
          id?: string
          to_user?: string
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
      work_spots: {
        Row: {
          area: string | null
          city: string
          close_hour: number | null
          created_at: string
          has_power: boolean
          id: string
          lat: number | null
          lng: number | null
          name: string
          noise: string | null
          open_hour: number | null
          poi_id: string | null
          price_band: string | null
          status: string
          verified: boolean
          vibe: string | null
          wifi_mbps: number | null
        }
        Insert: {
          area?: string | null
          city: string
          close_hour?: number | null
          created_at?: string
          has_power?: boolean
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          noise?: string | null
          open_hour?: number | null
          poi_id?: string | null
          price_band?: string | null
          status?: string
          verified?: boolean
          vibe?: string | null
          wifi_mbps?: number | null
        }
        Update: {
          area?: string | null
          city?: string
          close_hour?: number | null
          created_at?: string
          has_power?: boolean
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          noise?: string | null
          open_hour?: number | null
          poi_id?: string | null
          price_band?: string | null
          status?: string
          verified?: boolean
          vibe?: string | null
          wifi_mbps?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "work_spots_poi_id_fkey"
            columns: ["poi_id"]
            isOneToOne: false
            referencedRelation: "poi_quality"
            referencedColumns: ["poi_id"]
          },
          {
            foreignKeyName: "work_spots_poi_id_fkey"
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
      admin_event_counts: {
        Args: { _days?: number }
        Returns: {
          count: number
          event: string
        }[]
      }
      admin_funnel: { Args: { _days?: number }; Returns: Json }
      admin_overview: { Args: { _days?: number }; Returns: Json }
      admin_popular_pois: {
        Args: { _limit?: number }
        Returns: {
          appearances: number
          avg_rating: number
          category: string
          city: string
          name: string
          visits: number
        }[]
      }
      admin_redemption_anomalies: { Args: { _hours?: number }; Returns: Json }
      admin_redemption_overview: { Args: { _days?: number }; Returns: Json }
      admin_routes_daily: {
        Args: { _days?: number }
        Returns: {
          day: string
          routes: number
        }[]
      }
      admin_top_cities: {
        Args: { _days?: number; _limit?: number }
        Returns: {
          city: string
          routes: number
        }[]
      }
      admin_user_detail: { Args: { _user_id: string }; Returns: Json }
      admin_vibe_perf: {
        Args: never
        Returns: {
          ctr: number
          impressions: number
          taps: number
          vibe_type: string
        }[]
      }
      approve_poi_claim: {
        Args: { _claim_id: string; _note?: string }
        Returns: Json
      }
      award_achievements: { Args: never; Returns: Json }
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
      cancel_rsvp: { Args: { p_event_id: string }; Returns: Json }
      city_presence: { Args: { p_city: string }; Returns: Json }
      community_member_count: {
        Args: { _community_id: string }
        Returns: number
      }
      confirm_redemption: {
        Args: { p_amount?: number; p_redemption_id: string }
        Returns: Json
      }
      consume_rate_limit: {
        Args: { _key: string; _max: number; _window_seconds: number }
        Returns: {
          allowed: boolean
          remaining: number
          reset_at: string
        }[]
      }
      corporate_seats_used: { Args: { _community_id: string }; Returns: number }
      deal_value_desc: { Args: { v: Json }; Returns: string }
      deal_value_rank: { Args: { v: Json }; Returns: number }
      effective_badges: { Args: { _user_id: string }; Returns: string[] }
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
      is_community_admin: { Args: { _community_id: string }; Returns: boolean }
      issue_redemption_token: { Args: never; Returns: Json }
      join_community: {
        Args: { p_code?: string; p_community_id: string }
        Returns: Json
      }
      leave_community: { Args: { p_community_id: string }; Returns: Json }
      my_referral: { Args: never; Returns: Json }
      passport_progress: { Args: never; Returns: Json }
      record_manual_redemption: {
        Args: {
          p_amount?: number
          p_client_key: string
          p_deal_id: string
          p_poi_id: string
        }
        Returns: Json
      }
      record_referral: { Args: { p_code: string }; Returns: Json }
      redemption_saved: {
        Args: { amount: number; value_desc: string }
        Returns: number
      }
      refresh_city_poi_trends: { Args: never; Returns: undefined }
      refresh_poi_quality: { Args: never; Returns: undefined }
      register_push_token: {
        Args: { p_platform?: string; p_token: string }
        Returns: Json
      }
      reject_poi_claim: {
        Args: { _claim_id: string; _note?: string }
        Returns: Json
      }
      review_deal: {
        Args: { p_action: string; p_deal_id: string; p_reason?: string }
        Returns: Json
      }
      rsvp_event: { Args: { p_event_id: string }; Returns: Json }
      set_badge_design: {
        Args: {
          p_badge_id: string
          p_design: Json
          p_icon: string
          p_name: string
        }
        Returns: undefined
      }
      set_base: {
        Args: { p_city: string; p_until?: string; p_visible?: boolean }
        Returns: Json
      }
      verify_redemption: {
        Args: { p_poi_id: string; p_token: string }
        Returns: Json
      }
      void_stale_redemptions: { Args: never; Returns: number }
      wave: { Args: { p_to: string }; Returns: Json }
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

