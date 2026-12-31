export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      partneri_predaja: {
        Row: {
          id: string;
          kod: string;
          nazov: string;
          email: string | null;
          kontakt: string | null;
          provizia_pct: number;
          aktivny: boolean;
          poznamka: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          kod: string;
          nazov: string;
          email?: string | null;
          kontakt?: string | null;
          provizia_pct?: number;
          aktivny?: boolean;
          poznamka?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          kod?: string;
          nazov?: string;
          email?: string | null;
          kontakt?: string | null;
          provizia_pct?: number;
          aktivny?: boolean;
          poznamka?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      whitelabel_ziadosti: {
        Row: {
          id: string;
          created_at: string;
          updated_at: string;
          firma: string;
          ico: string | null;
          kontakt_meno: string;
          email: string;
          telefon: string | null;
          web: string | null;
          pozadovana_domena: string | null;
          typ_organizacie: string | null;
          podujatia_rocne: number | null;
          vstupenky_rocne: number | null;
          poznamka: string | null;
          suhlas_text: string;
          stav: string;
          admin_poznamka: string | null;
          vybavil: string | null;
        };
        Insert: {
          id?: string;
          created_at?: string;
          updated_at?: string;
          firma: string;
          ico?: string | null;
          kontakt_meno: string;
          email: string;
          telefon?: string | null;
          web?: string | null;
          pozadovana_domena?: string | null;
          typ_organizacie?: string | null;
          podujatia_rocne?: number | null;
          vstupenky_rocne?: number | null;
          poznamka?: string | null;
          suhlas_text: string;
          stav?: string;
          admin_poznamka?: string | null;
          vybavil?: string | null;
        };
        Update: {
          id?: string;
          created_at?: string;
          updated_at?: string;
          firma?: string;
          ico?: string | null;
          kontakt_meno?: string;
          email?: string;
          telefon?: string | null;
          web?: string | null;
          pozadovana_domena?: string | null;
          typ_organizacie?: string | null;
          podujatia_rocne?: number | null;
          vstupenky_rocne?: number | null;
          poznamka?: string | null;
          suhlas_text?: string;
          stav?: string;
          admin_poznamka?: string | null;
          vybavil?: string | null;
        };
        Relationships: [];
      };
      sledovania_odoslane: {
        Row: {
          sledovanie_id: string;
          event_id: string;
          odoslane_at: string;
        };
        Insert: {
          sledovanie_id: string;
          event_id: string;
          odoslane_at?: string;
        };
        Update: {
          sledovanie_id?: string;
          event_id?: string;
          odoslane_at?: string;
        };
        Relationships: [];
      };
      sledovania_organizatorov: {
        Row: {
          id: string;
          organizer_id: string;
          email: string;
          suhlas_text: string;
          confirm_sent_at: string | null;
          potvrdene_at: string | null;
          odhlasene_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organizer_id: string;
          email: string;
          suhlas_text: string;
          confirm_sent_at?: string | null;
          potvrdene_at?: string | null;
          odhlasene_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organizer_id?: string;
          email?: string;
          suhlas_text?: string;
          confirm_sent_at?: string | null;
          potvrdene_at?: string | null;
          odhlasene_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      api_kluce: {
        Row: {
          id: string;
          organizer_id: string;
          nazov: string;
          prefix: string;
          hash: string;
          created_at: string;
          last_used_at: string | null;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          organizer_id: string;
          nazov: string;
          prefix: string;
          hash: string;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          organizer_id?: string;
          nazov?: string;
          prefix?: string;
          hash?: string;
          created_at?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      burza_ponuky: {
        Row: {
          id: string;
          ticket_id: string;
          order_id: string;
          event_id: string;
          event_date_id: string;
          ticket_type_id: string | null;
          seat_id: string | null;
          label: string;
          cena: number;
          mena: string;
          stav: string;
          rezervovane_do: string | null;
          kupujuca_objednavka: string | null;
          predavajuci_id: string | null;
          created_at: string;
          sold_at: string | null;
          refund_chyba: string | null;
          poplatok: number | null;
          poplatok_naklad_id: string | null;
          vyplata: number | null;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          order_id: string;
          event_id: string;
          event_date_id: string;
          ticket_type_id?: string | null;
          seat_id?: string | null;
          label: string;
          cena: number;
          mena?: string;
          stav?: string;
          rezervovane_do?: string | null;
          kupujuca_objednavka?: string | null;
          predavajuci_id?: string | null;
          created_at?: string;
          sold_at?: string | null;
          refund_chyba?: string | null;
          poplatok?: number | null;
          poplatok_naklad_id?: string | null;
          vyplata?: number | null;
        };
        Update: {
          id?: string;
          ticket_id?: string;
          order_id?: string;
          event_id?: string;
          event_date_id?: string;
          ticket_type_id?: string | null;
          seat_id?: string | null;
          label?: string;
          cena?: number;
          mena?: string;
          stav?: string;
          rezervovane_do?: string | null;
          kupujuca_objednavka?: string | null;
          predavajuci_id?: string | null;
          created_at?: string;
          sold_at?: string | null;
          refund_chyba?: string | null;
          poplatok?: number | null;
          poplatok_naklad_id?: string | null;
          vyplata?: number | null;
        };
        Relationships: [];
      };
      webhooky: {
        Row: {
          id: string;
          organizer_id: string;
          url: string;
          tajomstvo: string;
          aktivny: boolean;
          created_at: string;
          posledne_odoslanie: string | null;
          posledny_stav: number | null;
          posledna_chyba: string | null;
        };
        Insert: {
          id?: string;
          organizer_id: string;
          url: string;
          tajomstvo: string;
          aktivny?: boolean;
          created_at?: string;
          posledne_odoslanie?: string | null;
          posledny_stav?: number | null;
          posledna_chyba?: string | null;
        };
        Update: {
          id?: string;
          organizer_id?: string;
          url?: string;
          tajomstvo?: string;
          aktivny?: boolean;
          created_at?: string;
          posledne_odoslanie?: string | null;
          posledny_stav?: number | null;
          posledna_chyba?: string | null;
        };
        Relationships: [];
      };
      dochadzka: {
        Row: {
          fotky: Json;
          created_at: string;
          den: string;
          id: string;
          odchod_at: string | null;
          poznamka: string | null;
          prichod_at: string | null;
          suhrn: string | null;
          updated_at: string;
          upravil: string | null;
          user_id: string;
        };
        Insert: {
          fotky?: Json;
          created_at?: string;
          den: string;
          id?: string;
          odchod_at?: string | null;
          poznamka?: string | null;
          prichod_at?: string | null;
          suhrn?: string | null;
          updated_at?: string;
          upravil?: string | null;
          user_id: string;
        };
        Update: {
          fotky?: Json;
          created_at?: string;
          den?: string;
          id?: string;
          odchod_at?: string | null;
          poznamka?: string | null;
          prichod_at?: string | null;
          suhrn?: string | null;
          updated_at?: string;
          upravil?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      zamestnanci: {
        Row: {
          veduci: boolean;
          aktivny: boolean;
          created_at: string;
          pozicia: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          veduci?: boolean;
          aktivny?: boolean;
          created_at?: string;
          pozicia?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          veduci?: boolean;
          aktivny?: boolean;
          created_at?: string;
          pozicia?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      zmluvy: {
        Row: {
          google_drive_id: string | null;
          google_drive_url: string | null;
          cislo: string | null;
          created_at: string;
          id: string;
          nazov: string;
          organizer_id: string | null;
          platna_do: string | null;
          platna_od: string | null;
          podpisana_dna: string | null;
          poznamka: string | null;
          protistrana: string | null;
          stav: string;
          subor_cesta: string | null;
          subor_nazov: string | null;
          subor_typ: string | null;
          subor_velkost: number | null;
          typ: string;
          updated_at: string;
          vytvoril: string | null;
        };
        Insert: {
          google_drive_id?: string | null;
          google_drive_url?: string | null;
          cislo?: string | null;
          created_at?: string;
          id?: string;
          nazov: string;
          organizer_id?: string | null;
          platna_do?: string | null;
          platna_od?: string | null;
          podpisana_dna?: string | null;
          poznamka?: string | null;
          protistrana?: string | null;
          stav?: string;
          subor_cesta?: string | null;
          subor_nazov?: string | null;
          subor_typ?: string | null;
          subor_velkost?: number | null;
          typ?: string;
          updated_at?: string;
          vytvoril?: string | null;
        };
        Update: {
          google_drive_id?: string | null;
          google_drive_url?: string | null;
          cislo?: string | null;
          created_at?: string;
          id?: string;
          nazov?: string;
          organizer_id?: string | null;
          platna_do?: string | null;
          platna_od?: string | null;
          podpisana_dna?: string | null;
          poznamka?: string | null;
          protistrana?: string | null;
          stav?: string;
          subor_cesta?: string | null;
          subor_nazov?: string | null;
          subor_typ?: string | null;
          subor_velkost?: number | null;
          typ?: string;
          updated_at?: string;
          vytvoril?: string | null;
        };
        Relationships: [];
      };
      newsletter_kampane: {
        Row: {
          chyb: number;
          created_at: string;
          dokoncene_at: string | null;
          id: string;
          nahlad: string | null;
          nazov: string;
          obsah: string;
          odoslanych: number;
          podujatia: string[];
          predmet: string;
          prijemcov: number;
          spustene_at: string | null;
          stav: string;
          tlacidlo_text: string | null;
          tlacidlo_url: string | null;
          updated_at: string;
          vytvoril: string | null;
        };
        Insert: {
          chyb?: number;
          created_at?: string;
          dokoncene_at?: string | null;
          id?: string;
          nahlad?: string | null;
          nazov: string;
          obsah?: string;
          odoslanych?: number;
          podujatia?: string[];
          predmet: string;
          prijemcov?: number;
          spustene_at?: string | null;
          stav?: string;
          tlacidlo_text?: string | null;
          tlacidlo_url?: string | null;
          updated_at?: string;
          vytvoril?: string | null;
        };
        Update: {
          chyb?: number;
          created_at?: string;
          dokoncene_at?: string | null;
          id?: string;
          nahlad?: string | null;
          nazov?: string;
          obsah?: string;
          odoslanych?: number;
          podujatia?: string[];
          predmet?: string;
          prijemcov?: number;
          spustene_at?: string | null;
          stav?: string;
          tlacidlo_text?: string | null;
          tlacidlo_url?: string | null;
          updated_at?: string;
          vytvoril?: string | null;
        };
        Relationships: [];
      };
      newsletter_odoslane: {
        Row: {
          chyba: string | null;
          created_at: string;
          email: string;
          id: string;
          kampan_id: string;
          meno: string | null;
          odoslane_at: string | null;
          stav: string;
        };
        Insert: {
          chyba?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          kampan_id: string;
          meno?: string | null;
          odoslane_at?: string | null;
          stav?: string;
        };
        Update: {
          chyba?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          kampan_id?: string;
          meno?: string | null;
          odoslane_at?: string | null;
          stav?: string;
        };
        Relationships: [];
      };
      admin_sekcie: {
        Row: {
          sekcie: string[];
          upravene_at: string;
          upravil: string | null;
          user_id: string;
        };
        Insert: {
          sekcie?: string[];
          upravene_at?: string;
          upravil?: string | null;
          user_id: string;
        };
        Update: {
          sekcie?: string[];
          upravene_at?: string;
          upravil?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      affiliate_clicks: {
        Row: {
          click_id: string | null;
          created_at: string;
          event_id: string | null;
          external_event_id: string | null;
          external_experience_id: string | null;
          id: string;
          provider: string;
          referrer: string | null;
          user_agent_hash: string | null;
        };
        Insert: {
          click_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          external_event_id?: string | null;
          external_experience_id?: string | null;
          id?: string;
          provider: string;
          referrer?: string | null;
          user_agent_hash?: string | null;
        };
        Update: {
          click_id?: string | null;
          created_at?: string;
          event_id?: string | null;
          external_event_id?: string | null;
          external_experience_id?: string | null;
          id?: string;
          provider?: string;
          referrer?: string | null;
          user_agent_hash?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "affiliate_clicks_external_event_id_fkey";
            columns: ["external_event_id"];
            isOneToOne: false;
            referencedRelation: "external_events";
            referencedColumns: ["id"];
          },
        ];
      };
      external_experiences: {
        Row: {
          city: string;
          country_code: string | null;
          created_at: string;
          currency: string | null;
          description: string | null;
          external_id: string;
          id: string;
          image_url: string | null;
          price_from: number | null;
          provider: string;
          rating: number | null;
          raw: Json;
          synced_at: string;
          title: string;
          updated_at: string;
          url: string;
        };
        Insert: {
          city: string;
          country_code?: string | null;
          created_at?: string;
          currency?: string | null;
          description?: string | null;
          external_id: string;
          id?: string;
          image_url?: string | null;
          price_from?: number | null;
          provider: string;
          rating?: number | null;
          raw?: Json;
          synced_at?: string;
          title: string;
          updated_at?: string;
          url: string;
        };
        Update: {
          city?: string;
          country_code?: string | null;
          created_at?: string;
          currency?: string | null;
          description?: string | null;
          external_id?: string;
          id?: string;
          image_url?: string | null;
          price_from?: number | null;
          provider?: string;
          rating?: number | null;
          raw?: Json;
          synced_at?: string;
          title?: string;
          updated_at?: string;
          url?: string;
        };
        Relationships: [];
      };
      external_events: {
        Row: {
          category: string | null;
          city: string | null;
          country_code: string | null;
          created_at: string;
          currency: string | null;
          dedup_key: string | null;
          description: string | null;
          end_at: string | null;
          external_id: string;
          id: string;
          image_url: string | null;
          lat: number | null;
          lng: number | null;
          price_max: number | null;
          price_min: number | null;
          provider: string;
          raw: Json;
          sold_out: boolean;
          start_at: string;
          synced_at: string;
          timezone: string | null;
          title: string;
          updated_at: string;
          url: string;
          venue_name: string | null;
        };
        Insert: {
          category?: string | null;
          city?: string | null;
          country_code?: string | null;
          created_at?: string;
          currency?: string | null;
          dedup_key?: string | null;
          description?: string | null;
          end_at?: string | null;
          external_id: string;
          id?: string;
          image_url?: string | null;
          lat?: number | null;
          lng?: number | null;
          price_max?: number | null;
          price_min?: number | null;
          provider: string;
          raw?: Json;
          sold_out?: boolean;
          start_at: string;
          synced_at?: string;
          timezone?: string | null;
          title: string;
          updated_at?: string;
          url: string;
          venue_name?: string | null;
        };
        Update: {
          category?: string | null;
          city?: string | null;
          country_code?: string | null;
          created_at?: string;
          currency?: string | null;
          dedup_key?: string | null;
          description?: string | null;
          end_at?: string | null;
          external_id?: string;
          id?: string;
          image_url?: string | null;
          lat?: number | null;
          lng?: number | null;
          price_max?: number | null;
          price_min?: number | null;
          provider?: string;
          raw?: Json;
          sold_out?: boolean;
          start_at?: string;
          synced_at?: string;
          timezone?: string | null;
          title?: string;
          updated_at?: string;
          url?: string;
          venue_name?: string | null;
        };
        Relationships: [];
      };
      email_logs: {
        Row: {
          created_at: string;
          error_message: string | null;
          id: string;
          order_id: string | null;
          provider: string;
          provider_message_id: string | null;
          recipient: string;
          status: Database["public"]["Enums"]["sf_log_status"];
          subject: string;
        };
        Insert: {
          created_at?: string;
          error_message?: string | null;
          id?: string;
          order_id?: string | null;
          provider?: string;
          provider_message_id?: string | null;
          recipient: string;
          status: Database["public"]["Enums"]["sf_log_status"];
          subject: string;
        };
        Update: {
          created_at?: string;
          error_message?: string | null;
          id?: string;
          order_id?: string | null;
          provider?: string;
          provider_message_id?: string | null;
          recipient?: string;
          status?: Database["public"]["Enums"]["sf_log_status"];
          subject?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_logs_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          genre: string | null;
          sledujucim_oznamene_at: string | null;
          menne_vstupenky: boolean;
          facebook_event_url: string | null;
          address: string | null;
          base_price: number | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          category: string;
          v_exporte: boolean;
          city: string;
          created_at: string;
          description: string | null;
          event_date: string;
          event_time: string;
          id: string;
          gallery: Json;
          group_id: string | null;
          image_url: string | null;
          max_tickets_per_person: number | null;
          media_links: Json;
          organizer_id: string;
          sale_type: Database["public"]["Enums"]["sale_type"];
          scanner_token: string;
          slug: string | null;
          status: Database["public"]["Enums"]["event_status"];
          title: string;
          ticket_loga: string[];
          ticket_text_hore: string | null;
          total_tickets: number | null;
          updated_at: string;
          venue: string;
          venue_id: string | null;
          vat_rate: number | null;
          currency: string;
          permanentka: boolean;
          venue_layout_id: string | null;
          vip_price: number | null;
        };
        Insert: {
          genre?: string | null;
          sledujucim_oznamene_at?: string | null;
          menne_vstupenky?: boolean;
          facebook_event_url?: string | null;
          address?: string | null;
          base_price?: number | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          category: string;
          v_exporte?: boolean;
          city: string;
          created_at?: string;
          description?: string | null;
          event_date: string;
          event_time: string;
          id?: string;
          gallery?: Json;
          group_id?: string | null;
          image_url?: string | null;
          max_tickets_per_person?: number | null;
          media_links?: Json;
          organizer_id: string;
          sale_type?: Database["public"]["Enums"]["sale_type"];
          scanner_token?: string;
          slug?: string | null;
          status?: Database["public"]["Enums"]["event_status"];
          title: string;
          ticket_loga?: string[];
          ticket_text_hore?: string | null;
          total_tickets?: number | null;
          updated_at?: string;
          venue: string;
          venue_id?: string | null;
          vat_rate?: number | null;
          currency?: string;
          permanentka?: boolean;
          venue_layout_id?: string | null;
          vip_price?: number | null;
        };
        Update: {
          genre?: string | null;
          sledujucim_oznamene_at?: string | null;
          menne_vstupenky?: boolean;
          facebook_event_url?: string | null;
          address?: string | null;
          base_price?: number | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          category?: string;
          v_exporte?: boolean;
          city?: string;
          created_at?: string;
          description?: string | null;
          event_date?: string;
          event_time?: string;
          id?: string;
          gallery?: Json;
          group_id?: string | null;
          image_url?: string | null;
          max_tickets_per_person?: number | null;
          media_links?: Json;
          organizer_id?: string;
          sale_type?: Database["public"]["Enums"]["sale_type"];
          scanner_token?: string;
          slug?: string | null;
          status?: Database["public"]["Enums"]["event_status"];
          title?: string;
          ticket_loga?: string[];
          ticket_text_hore?: string | null;
          total_tickets?: number | null;
          updated_at?: string;
          venue?: string;
          venue_id?: string | null;
          vat_rate?: number | null;
          currency?: string;
          permanentka?: boolean;
          venue_layout_id?: string | null;
          vip_price?: number | null;
        };
        Relationships: [];
      };
      order_items: {
        Row: {
          mena_drzitelov: string[] | null;
          created_at: string;
          id: string;
          label: string;
          pos_kategoria_id: string | null;
          order_id: string;
          quantity: number;
          seat_id: string | null;
          ticket_type_id: string | null;
          unit_price: number;
        };
        Insert: {
          mena_drzitelov?: string[] | null;
          created_at?: string;
          id?: string;
          label: string;
          pos_kategoria_id?: string | null;
          order_id: string;
          quantity?: number;
          seat_id?: string | null;
          ticket_type_id?: string | null;
          unit_price?: number;
        };
        Update: {
          mena_drzitelov?: string[] | null;
          created_at?: string;
          id?: string;
          label?: string;
          pos_kategoria_id?: string | null;
          order_id?: string;
          quantity?: number;
          seat_id?: string | null;
          ticket_type_id?: string | null;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_ticket_type_id_fkey";
            columns: ["ticket_type_id"];
            isOneToOne: false;
            referencedRelation: "ticket_types";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          previous_vs: number[];
          delivery_method: string;
          source_channel: string | null;
          source_paid: boolean | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_term: string | null;
          referrer_host: string | null;
          click_id_type: string | null;
          click_id: string | null;
          marketing_consent: boolean | null;
          newsletter_consent: boolean | null;
          conversion_context: Json | null;
          conversions_sent_at: string | null;
          delivery_fee: number;
          delivery_name: string | null;
          delivery_street: string | null;
          delivery_city: string | null;
          delivery_zip: string | null;
          delivery_country: string | null;
          eph_sheet_id: string | null;
          eph_code: string | null;
          posted_at: string | null;
          transfer_due_at: string | null;
          transfer_reminder_sent_at: string | null;
          created_at: string;
          currency: string;
          customer_company: string | null;
          customer_ico: string | null;
          customer_dic: string | null;
          customer_ic_dph: string | null;
          customer_street: string | null;
          customer_city: string | null;
          customer_zip: string | null;
          customer_country: string | null;
          customer_email: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          cashier_id: string | null;
          channel: string;
          coupon_id: string | null;
          discount_amount: number;
          fiscal_receipt_id: string | null;
          payment_method: string | null;
          pos_session_id: string | null;
          promo_code: string | null;
          receipt_number: string | null;
          void_reason: string | null;
          reminder_sent_at: string | null;
          refunded_at: string | null;
          refunded_amount: number;
          refund_lock_at: string | null;
          capacity_confirmed_at: string | null;
          refund_reason: string | null;
          refunded_by: string | null;
          event_id: string;
          event_date_id: string;
          expires_at: string | null;
          gopay_payment_id: string | null;
          gopay_payment_url: string | null;
          invoice_provider: string | null;
          payment_provider: Database["public"]["Enums"]["payment_provider"] | null;
          payment_ref: string | null;
          payment_url: string | null;
          payment_vs: number | null;
          application_fee_cents: number | null;
          transfer_destination: string | null;
          id: string;
          paid_at: string | null;
          status: Database["public"]["Enums"]["order_status"];
          superfaktura_invoice_id: string | null;
          superfaktura_invoice_number: string | null;
          superfaktura_invoice_pdf_url: string | null;
          tickets_emailed_at: string | null;
          total_amount: number;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          previous_vs?: number[];
          delivery_method?: string;
          source_channel?: string | null;
          source_paid?: boolean | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_term?: string | null;
          referrer_host?: string | null;
          click_id_type?: string | null;
          click_id?: string | null;
          marketing_consent?: boolean | null;
          newsletter_consent?: boolean | null;
          conversion_context?: Json | null;
          conversions_sent_at?: string | null;
          delivery_fee?: number;
          delivery_name?: string | null;
          delivery_street?: string | null;
          delivery_city?: string | null;
          delivery_zip?: string | null;
          delivery_country?: string | null;
          eph_sheet_id?: string | null;
          eph_code?: string | null;
          posted_at?: string | null;
          transfer_due_at?: string | null;
          transfer_reminder_sent_at?: string | null;
          created_at?: string;
          currency?: string;
          customer_company?: string | null;
          customer_ico?: string | null;
          customer_dic?: string | null;
          customer_ic_dph?: string | null;
          customer_street?: string | null;
          customer_city?: string | null;
          customer_zip?: string | null;
          customer_country?: string | null;
          customer_email?: string | null;
          customer_name?: string | null;
          customer_phone?: string | null;
          cashier_id?: string | null;
          channel?: string;
          coupon_id?: string | null;
          discount_amount?: number;
          fiscal_receipt_id?: string | null;
          payment_method?: string | null;
          pos_session_id?: string | null;
          promo_code?: string | null;
          receipt_number?: string | null;
          void_reason?: string | null;
          reminder_sent_at?: string | null;
          refunded_at?: string | null;
          refunded_amount?: number;
          refund_lock_at?: string | null;
          capacity_confirmed_at?: string | null;
          refund_reason?: string | null;
          refunded_by?: string | null;
          event_id: string;
          event_date_id: string;
          expires_at?: string | null;
          gopay_payment_id?: string | null;
          gopay_payment_url?: string | null;
          invoice_provider?: string | null;
          payment_provider?: Database["public"]["Enums"]["payment_provider"] | null;
          payment_ref?: string | null;
          payment_url?: string | null;
          payment_vs?: number | null;
          application_fee_cents?: number | null;
          transfer_destination?: string | null;
          id?: string;
          paid_at?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          superfaktura_invoice_id?: string | null;
          superfaktura_invoice_number?: string | null;
          superfaktura_invoice_pdf_url?: string | null;
          tickets_emailed_at?: string | null;
          total_amount?: number;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          previous_vs?: number[];
          delivery_method?: string;
          source_channel?: string | null;
          source_paid?: boolean | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_term?: string | null;
          referrer_host?: string | null;
          click_id_type?: string | null;
          click_id?: string | null;
          marketing_consent?: boolean | null;
          newsletter_consent?: boolean | null;
          conversion_context?: Json | null;
          conversions_sent_at?: string | null;
          delivery_fee?: number;
          delivery_name?: string | null;
          delivery_street?: string | null;
          delivery_city?: string | null;
          delivery_zip?: string | null;
          delivery_country?: string | null;
          eph_sheet_id?: string | null;
          eph_code?: string | null;
          posted_at?: string | null;
          transfer_due_at?: string | null;
          transfer_reminder_sent_at?: string | null;
          created_at?: string;
          currency?: string;
          customer_company?: string | null;
          customer_ico?: string | null;
          customer_dic?: string | null;
          customer_ic_dph?: string | null;
          customer_street?: string | null;
          customer_city?: string | null;
          customer_zip?: string | null;
          customer_country?: string | null;
          customer_email?: string | null;
          customer_name?: string | null;
          customer_phone?: string | null;
          cashier_id?: string | null;
          channel?: string;
          coupon_id?: string | null;
          discount_amount?: number;
          fiscal_receipt_id?: string | null;
          payment_method?: string | null;
          pos_session_id?: string | null;
          promo_code?: string | null;
          receipt_number?: string | null;
          void_reason?: string | null;
          reminder_sent_at?: string | null;
          refunded_at?: string | null;
          refunded_amount?: number;
          refund_lock_at?: string | null;
          capacity_confirmed_at?: string | null;
          refund_reason?: string | null;
          refunded_by?: string | null;
          event_id?: string;
          event_date_id?: string;
          expires_at?: string | null;
          gopay_payment_id?: string | null;
          gopay_payment_url?: string | null;
          invoice_provider?: string | null;
          payment_provider?: Database["public"]["Enums"]["payment_provider"] | null;
          payment_ref?: string | null;
          payment_url?: string | null;
          payment_vs?: number | null;
          application_fee_cents?: number | null;
          transfer_destination?: string | null;
          id?: string;
          paid_at?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          superfaktura_invoice_id?: string | null;
          superfaktura_invoice_number?: string | null;
          superfaktura_invoice_pdf_url?: string | null;
          tickets_emailed_at?: string | null;
          total_amount?: number;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "orders_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_logs: {
        Row: {
          created_at: string;
          endpoint: string | null;
          error_message: string | null;
          id: string;
          order_id: string | null;
          provider: Database["public"]["Enums"]["payment_provider"];
          request_payload: Json | null;
          response_payload: Json | null;
          status: string | null;
        };
        Insert: {
          created_at?: string;
          endpoint?: string | null;
          error_message?: string | null;
          id?: string;
          order_id?: string | null;
          provider?: Database["public"]["Enums"]["payment_provider"];
          request_payload?: Json | null;
          response_payload?: Json | null;
          status?: string | null;
        };
        Update: {
          created_at?: string;
          endpoint?: string | null;
          error_message?: string | null;
          id?: string;
          order_id?: string | null;
          provider?: Database["public"]["Enums"]["payment_provider"];
          request_payload?: Json | null;
          response_payload?: Json | null;
          status?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_logs_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          id: string;
          order_id: string;
          provider: Database["public"]["Enums"]["payment_provider"];
          provider_payment_id: string | null;
          zamer_kluc: string | null;
          raw_response: Json | null;
          status: Database["public"]["Enums"]["payment_status"];
          updated_at: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          currency?: string;
          id?: string;
          order_id: string;
          provider?: Database["public"]["Enums"]["payment_provider"];
          provider_payment_id?: string | null;
          zamer_kluc?: never;
          raw_response?: Json | null;
          status?: Database["public"]["Enums"]["payment_status"];
          updated_at?: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          order_id?: string;
          provider?: Database["public"]["Enums"]["payment_provider"];
          provider_payment_id?: string | null;
          zamer_kluc?: never;
          raw_response?: Json | null;
          status?: Database["public"]["Enums"]["payment_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_settings: {
        Row: {
          admin_2fa_required: boolean;
          odporucane_podujatia: string[];
          verejne_statistiky: boolean;
          social_links: Json;
          transfer_bank_name: string | null;
          transfer_days_to_cancel: number;
          transfer_days_to_reminder: number;
          transfer_enabled: boolean;
          transfer_holder: string | null;
          transfer_iban: string | null;
          transfer_seated_allowed: boolean;
          default_commission_rate: number;
          default_vat_rate: number;
          burza_poplatok_min: number;
          burza_poplatok_pct: number;
          id: boolean;
          updated_at: string;
        };
        Insert: {
          admin_2fa_required?: boolean;
          odporucane_podujatia?: string[];
          verejne_statistiky?: boolean;
          social_links?: Json;
          transfer_bank_name?: string | null;
          transfer_days_to_cancel?: number;
          transfer_days_to_reminder?: number;
          transfer_enabled?: boolean;
          transfer_holder?: string | null;
          transfer_iban?: string | null;
          transfer_seated_allowed?: boolean;
          default_commission_rate?: number;
          default_vat_rate?: number;
          burza_poplatok_min?: number;
          burza_poplatok_pct?: number;
          id?: boolean;
          updated_at?: string;
        };
        Update: {
          admin_2fa_required?: boolean;
          odporucane_podujatia?: string[];
          verejne_statistiky?: boolean;
          social_links?: Json;
          transfer_bank_name?: string | null;
          transfer_days_to_cancel?: number;
          transfer_days_to_reminder?: number;
          transfer_enabled?: boolean;
          transfer_holder?: string | null;
          transfer_iban?: string | null;
          transfer_seated_allowed?: boolean;
          default_commission_rate?: number;
          default_vat_rate?: number;
          burza_poplatok_min?: number;
          burza_poplatok_pct?: number;
          id?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          billing_address: string | null;
          commission_rate: number | null;
          stripe_account_id: string | null;
          stripe_charges_enabled: boolean;
          stripe_payouts_enabled: boolean;
          stripe_details_submitted: boolean;
          stripe_requirements: Json | null;
          stripe_account_updated_at: string | null;
          company_name: string | null;
          created_at: string;
          dic: string | null;
          full_name: string | null;
          ic_dph: string | null;
          ico: string | null;
          id: string;
          payout_iban: string | null;
          phone: string | null;
          subdomain: string | null;
          display_name: string | null;
          bio: string | null;
          accent_color: string | null;
          commission_rate_pos: number | null;
          ticket_info: string | null;
          ticket_show_organizer: boolean;
          ticket_loga: string[];
          ticket_text_hore: string | null;
          seo_title: string | null;
          seo_description: string | null;
          google_site_verification: string | null;
          logo_url: string | null;
          cover_url: string | null;
          website: string | null;
          city: string | null;
          vat_payer: boolean;
          listed_in_catalog: boolean;
          cancellation_policy: string | null;
          complaint_contact: string | null;
          payout_frequency: string | null;
          onboarding_step: number;
          onboarding_completed_at: string | null;
          organizer_status: Database["public"]["Enums"]["organizer_status"];
          organizer_requested_at: string | null;
          organizer_approved_at: string | null;
          organizer_approved_by: string | null;
          organizer_review_note: string | null;
          terms_accepted_at: string | null;
          terms_version: string | null;
          updated_at: string;
        };
        Insert: {
          billing_address?: string | null;
          commission_rate?: number | null;
          stripe_account_id?: string | null;
          stripe_charges_enabled?: boolean;
          stripe_payouts_enabled?: boolean;
          stripe_details_submitted?: boolean;
          stripe_requirements?: Json | null;
          stripe_account_updated_at?: string | null;
          company_name?: string | null;
          created_at?: string;
          dic?: string | null;
          full_name?: string | null;
          ic_dph?: string | null;
          ico?: string | null;
          id: string;
          payout_iban?: string | null;
          phone?: string | null;
          subdomain?: string | null;
          display_name?: string | null;
          bio?: string | null;
          accent_color?: string | null;
          commission_rate_pos?: number | null;
          ticket_info?: string | null;
          ticket_show_organizer?: boolean;
          ticket_loga?: string[];
          ticket_text_hore?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          google_site_verification?: string | null;
          logo_url?: string | null;
          cover_url?: string | null;
          website?: string | null;
          city?: string | null;
          vat_payer?: boolean;
          listed_in_catalog?: boolean;
          cancellation_policy?: string | null;
          complaint_contact?: string | null;
          payout_frequency?: string | null;
          onboarding_step?: number;
          onboarding_completed_at?: string | null;
          organizer_status?: Database["public"]["Enums"]["organizer_status"];
          organizer_requested_at?: string | null;
          organizer_approved_at?: string | null;
          organizer_approved_by?: string | null;
          organizer_review_note?: string | null;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          updated_at?: string;
        };
        Update: {
          billing_address?: string | null;
          commission_rate?: number | null;
          stripe_account_id?: string | null;
          stripe_charges_enabled?: boolean;
          stripe_payouts_enabled?: boolean;
          stripe_details_submitted?: boolean;
          stripe_requirements?: Json | null;
          stripe_account_updated_at?: string | null;
          company_name?: string | null;
          created_at?: string;
          dic?: string | null;
          full_name?: string | null;
          ic_dph?: string | null;
          ico?: string | null;
          id?: string;
          payout_iban?: string | null;
          phone?: string | null;
          subdomain?: string | null;
          display_name?: string | null;
          bio?: string | null;
          accent_color?: string | null;
          commission_rate_pos?: number | null;
          ticket_info?: string | null;
          ticket_show_organizer?: boolean;
          ticket_loga?: string[];
          ticket_text_hore?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          google_site_verification?: string | null;
          logo_url?: string | null;
          cover_url?: string | null;
          website?: string | null;
          city?: string | null;
          vat_payer?: boolean;
          listed_in_catalog?: boolean;
          cancellation_policy?: string | null;
          complaint_contact?: string | null;
          payout_frequency?: string | null;
          onboarding_step?: number;
          onboarding_completed_at?: string | null;
          organizer_status?: Database["public"]["Enums"]["organizer_status"];
          organizer_requested_at?: string | null;
          organizer_approved_at?: string | null;
          organizer_approved_by?: string | null;
          organizer_review_note?: string | null;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      skener_stav: {
        Row: {
          ticket_key: string;
          event_id: string | null;
          event_date_id: string | null;
          vnutri: boolean;
          prvy_vstup_at: string | null;
          posledny_sken_at: string | null;
          vstupov: number;
          vystupov: number;
        };
        Insert: {
          ticket_key: string;
          event_id?: string | null;
          event_date_id?: string | null;
          vnutri?: boolean;
          prvy_vstup_at?: string | null;
          posledny_sken_at?: string | null;
          vstupov?: number;
          vystupov?: number;
        };
        Update: {
          ticket_key?: string;
          event_id?: string | null;
          event_date_id?: string | null;
          vnutri?: boolean;
          prvy_vstup_at?: string | null;
          posledny_sken_at?: string | null;
          vstupov?: number;
          vystupov?: number;
        };
        Relationships: [];
      };
      settlements: {
        Row: {
          commission_amount: number;
          costs_amount: number;
          cash_amount: number;
          commission_rate_pos: number | null;
          pos_base_amount: number | null;
          commission_rate: number;
          created_at: string;
          created_by: string | null;
          event_id: string | null;
          gross_amount: number;
          invoice_id: string | null;
          invoice_number: string | null;
          invoice_pdf_url: string | null;
          invoice_source: string | null;
          invoiced_at: string | null;
          id: string;
          net_amount: number;
          note: string | null;
          organizer_id: string;
          paid_at: string | null;
          payout_reference: string | null;
          period_from: string;
          period_to: string;
          refunded_amount: number;
          status: "draft" | "approved" | "paid";
          tickets_sold: number;
          updated_at: string;
        };
        Insert: {
          commission_amount?: number;
          costs_amount?: number;
          cash_amount?: number;
          commission_rate_pos?: number | null;
          pos_base_amount?: number | null;
          commission_rate?: number;
          created_at?: string;
          created_by?: string | null;
          event_id?: string | null;
          gross_amount?: number;
          invoice_id?: string | null;
          invoice_number?: string | null;
          invoice_pdf_url?: string | null;
          invoice_source?: string | null;
          invoiced_at?: string | null;
          id?: string;
          net_amount?: number;
          note?: string | null;
          organizer_id: string;
          paid_at?: string | null;
          payout_reference?: string | null;
          period_from: string;
          period_to: string;
          refunded_amount?: number;
          status?: "draft" | "approved" | "paid";
          tickets_sold?: number;
          updated_at?: string;
        };
        Update: {
          commission_amount?: number;
          costs_amount?: number;
          cash_amount?: number;
          commission_rate_pos?: number | null;
          pos_base_amount?: number | null;
          commission_rate?: number;
          created_at?: string;
          created_by?: string | null;
          event_id?: string | null;
          gross_amount?: number;
          invoice_id?: string | null;
          invoice_number?: string | null;
          invoice_pdf_url?: string | null;
          invoice_source?: string | null;
          invoiced_at?: string | null;
          id?: string;
          net_amount?: number;
          note?: string | null;
          organizer_id?: string;
          paid_at?: string | null;
          payout_reference?: string | null;
          period_from?: string;
          period_to?: string;
          refunded_amount?: number;
          status?: "draft" | "approved" | "paid";
          tickets_sold?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "settlements_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      seat_inventory: {
        Row: {
          created_at: string;
          event_id: string;
          hold_session: string | null;
          event_date_id: string;
          id: string;
          is_vip: boolean;
          label: string | null;
          order_id: string | null;
          price: number;
          reserved_until: string | null;
          seat_id: string;
          status: Database["public"]["Enums"]["seat_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          event_id: string;
          hold_session?: string | null;
          event_date_id: string;
          id?: string;
          is_vip?: boolean;
          label?: string | null;
          order_id?: string | null;
          price?: number;
          reserved_until?: string | null;
          seat_id: string;
          status?: Database["public"]["Enums"]["seat_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          hold_session?: string | null;
          event_date_id?: string;
          id?: string;
          is_vip?: boolean;
          label?: string | null;
          order_id?: string | null;
          price?: number;
          reserved_until?: string | null;
          seat_id?: string;
          status?: Database["public"]["Enums"]["seat_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "seat_inventory_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "seat_inventory_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      superfaktura_logs: {
        Row: {
          created_at: string;
          endpoint: string | null;
          error_message: string | null;
          id: string;
          invoice_id: string | null;
          order_id: string | null;
          request_payload: Json | null;
          response_payload: Json | null;
          status: Database["public"]["Enums"]["sf_log_status"];
        };
        Insert: {
          created_at?: string;
          endpoint?: string | null;
          error_message?: string | null;
          id?: string;
          invoice_id?: string | null;
          order_id?: string | null;
          request_payload?: Json | null;
          response_payload?: Json | null;
          status?: Database["public"]["Enums"]["sf_log_status"];
        };
        Update: {
          created_at?: string;
          endpoint?: string | null;
          error_message?: string | null;
          id?: string;
          invoice_id?: string | null;
          order_id?: string | null;
          request_payload?: Json | null;
          response_payload?: Json | null;
          status?: Database["public"]["Enums"]["sf_log_status"];
        };
        Relationships: [
          {
            foreignKeyName: "superfaktura_logs_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      ticket_scans: {
        Row: {
          created_at: string;
          event_id: string | null;
          id: string;
          qr_token: string | null;
          result: Database["public"]["Enums"]["ticket_scan_result"];
          scanned_by: string | null;
          scanner_name: string | null;
          ticket_id: string | null;
          user_agent: string | null;
          direction: string | null;
          event_date_id: string | null;
          device_id: string | null;
          client_scan_id: string | null;
          scanned_at_client: string | null;
          offline: boolean;
          source: string;
          ticket_key: string | null;
          seat_label: string | null;
          message: string | null;
        };
        Insert: {
          created_at?: string;
          event_id?: string | null;
          id?: string;
          qr_token?: string | null;
          result: Database["public"]["Enums"]["ticket_scan_result"];
          scanned_by?: string | null;
          scanner_name?: string | null;
          ticket_id?: string | null;
          user_agent?: string | null;
          direction?: string | null;
          event_date_id?: string | null;
          device_id?: string | null;
          client_scan_id?: string | null;
          scanned_at_client?: string | null;
          offline?: boolean;
          source?: string;
          ticket_key?: string | null;
          seat_label?: string | null;
          message?: string | null;
        };
        Update: {
          created_at?: string;
          event_id?: string | null;
          id?: string;
          qr_token?: string | null;
          result?: Database["public"]["Enums"]["ticket_scan_result"];
          scanned_by?: string | null;
          scanner_name?: string | null;
          ticket_id?: string | null;
          user_agent?: string | null;
          direction?: string | null;
          event_date_id?: string | null;
          device_id?: string | null;
          client_scan_id?: string | null;
          scanned_at_client?: string | null;
          offline?: boolean;
          source?: string;
          ticket_key?: string | null;
          seat_label?: string | null;
          message?: string | null;
        };
        Relationships: [];
      };
      ticket_types: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          discount_pct: number | null;
          discount_amount: number | null;
          for_seats: boolean;
          poradie_vlny: number | null;
          name: string;
          price: number;
          quantity: number;
          sale_from: string | null;
          sale_to: string | null;
        };
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          discount_pct?: number | null;
          discount_amount?: number | null;
          for_seats?: boolean;
          poradie_vlny?: number | null;
          name: string;
          price?: number;
          quantity?: number;
          sale_from?: string | null;
          sale_to?: string | null;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          discount_pct?: number | null;
          discount_amount?: number | null;
          for_seats?: boolean;
          poradie_vlny?: number | null;
          name?: string;
          price?: number;
          quantity?: number;
          sale_from?: string | null;
          sale_to?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ticket_types_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      tickets: {
        Row: {
          holder_name: string | null;
          allow_reentry: boolean;
          event_id: string;
          event_date_id: string;
          id: string;
          issued_at: string;
          last_scan_at: string | null;
          order_id: string;
          qr_code: string;
          qr_token: string | null;
          scan_count: number;
          scanned_by: string | null;
          seat_id: string | null;
          seat_label: string;
          refunded_at: string | null;
          used_at: string | null;
        };
        Insert: {
          holder_name?: string | null;
          allow_reentry?: boolean;
          event_id: string;
          event_date_id: string;
          id?: string;
          issued_at?: string;
          last_scan_at?: string | null;
          order_id: string;
          qr_code: string;
          qr_token?: string | null;
          scan_count?: number;
          scanned_by?: string | null;
          seat_id?: string | null;
          seat_label: string;
          reminder_sent_at?: string | null;
          refunded_at?: string | null;
          used_at?: string | null;
        };
        Update: {
          holder_name?: string | null;
          allow_reentry?: boolean;
          event_id?: string;
          event_date_id?: string;
          id?: string;
          issued_at?: string;
          last_scan_at?: string | null;
          order_id?: string;
          qr_code?: string;
          qr_token?: string | null;
          scan_count?: number;
          scanned_by?: string | null;
          seat_id?: string | null;
          seat_label?: string;
          reminder_sent_at?: string | null;
          refunded_at?: string | null;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tickets_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_event_date_id_fkey";
            columns: ["event_date_id"];
            isOneToOne: false;
            referencedRelation: "event_dates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tickets_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      venue_layouts: {
        Row: {
          address: string | null;
          capacity: number | null;
          city: string | null;
          created_at: string;
          curve_groups: Json;
          id: string;
          name: string;
          note: string | null;
          owner_id: string | null;
          shapes: Json;
          type: string;
          updated_at: string;
          status: string;
          review_note: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          submitted_at: string | null;
          source_layout_id: string | null;
        };
        Insert: {
          address?: string | null;
          capacity?: number | null;
          city?: string | null;
          created_at?: string;
          curve_groups?: Json;
          id?: string;
          name: string;
          note?: string | null;
          owner_id?: string | null;
          shapes?: Json;
          type?: string;
          updated_at?: string;
          status?: string;
          review_note?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          submitted_at?: string | null;
          source_layout_id?: string | null;
        };
        Update: {
          address?: string | null;
          capacity?: number | null;
          city?: string | null;
          created_at?: string;
          curve_groups?: Json;
          id?: string;
          name?: string;
          note?: string | null;
          owner_id?: string | null;
          shapes?: Json;
          type?: string;
          updated_at?: string;
          status?: string;
          review_note?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          submitted_at?: string | null;
          source_layout_id?: string | null;
        };
        Relationships: [];
      };
      pos_cenove_kategorie: {
        Row: {
          aktivna: boolean;
          created_at: string;
          id: string;
          nazov: string;
          organizer_id: string;
          poradie: number;
          updated_at: string;
          zlava_pct: number;
        };
        Insert: {
          aktivna?: boolean;
          created_at?: string;
          id?: string;
          nazov: string;
          organizer_id: string;
          poradie?: number;
          updated_at?: string;
          zlava_pct: number;
        };
        Update: {
          aktivna?: boolean;
          created_at?: string;
          id?: string;
          nazov?: string;
          organizer_id?: string;
          poradie?: number;
          updated_at?: string;
          zlava_pct?: number;
        };
        Relationships: [];
      };
      pos_cashiers: {
        Row: {
          created_at: string;
          display_name: string;
          first_name: string;
          id: string;
          last_name: string;
          organizer_id: string;
          permissions: string[];
          pin_hash: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          display_name: string;
          first_name: string;
          id?: string;
          last_name: string;
          organizer_id: string;
          permissions?: string[];
          pin_hash: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          first_name?: string;
          id?: string;
          last_name?: string;
          organizer_id?: string;
          permissions?: string[];
          pin_hash?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      pos_sessions: {
        Row: {
          cashier_id: string;
          closed_at: string | null;
          closing_cash: number | null;
          id: string;
          note: string | null;
          opened_at: string;
          opening_cash: number;
          organizer_id: string;
          status: string;
        };
        Insert: {
          cashier_id: string;
          closed_at?: string | null;
          closing_cash?: number | null;
          id?: string;
          note?: string | null;
          opened_at?: string;
          opening_cash?: number;
          organizer_id: string;
          status?: string;
        };
        Update: {
          cashier_id?: string;
          closed_at?: string | null;
          closing_cash?: number | null;
          id?: string;
          note?: string | null;
          opened_at?: string;
          opening_cash?: number;
          organizer_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pos_sessions_cashier_id_fkey";
            columns: ["cashier_id"];
            isOneToOne: false;
            referencedRelation: "pos_cashiers";
            referencedColumns: ["id"];
          },
        ];
      };
      pos_documents: {
        Row: {
          closing_id: string | null;
          content_base64: string;
          content_type: string;
          created_at: string;
          created_by: string | null;
          filename: string;
          id: string;
          kind: string;
          order_id: string | null;
          organizer_id: string;
          size_bytes: number;
          title: string;
        };
        Insert: {
          closing_id?: string | null;
          content_base64: string;
          content_type?: string;
          created_at?: string;
          created_by?: string | null;
          filename: string;
          id?: string;
          kind: string;
          order_id?: string | null;
          organizer_id: string;
          size_bytes: number;
          title: string;
        };
        Update: {
          closing_id?: string | null;
          content_base64?: string;
          content_type?: string;
          created_at?: string;
          created_by?: string | null;
          filename?: string;
          id?: string;
          kind?: string;
          order_id?: string | null;
          organizer_id?: string;
          size_bytes?: number;
          title?: string;
        };
        Relationships: [];
      };
      pos_closings: {
        Row: {
          card_total: number;
          cash_difference: number | null;
          cash_total: number;
          cashier_id: string | null;
          counted_cash: number | null;
          created_at: string;
          created_by: string | null;
          free_total: number;
          gross_total: number;
          id: string;
          note: string | null;
          opening_cash: number;
          orders_count: number;
          organizer_id: string;
          period_from: string;
          period_to: string;
          session_id: string | null;
          tickets_count: number;
          transfer_total: number;
          voided_count: number;
          voided_total: number;
        };
        Insert: {
          card_total?: number;
          cash_difference?: number | null;
          cash_total?: number;
          cashier_id?: string | null;
          counted_cash?: number | null;
          created_at?: string;
          created_by?: string | null;
          free_total?: number;
          gross_total?: number;
          id?: string;
          note?: string | null;
          opening_cash?: number;
          orders_count?: number;
          organizer_id: string;
          period_from: string;
          period_to: string;
          session_id?: string | null;
          tickets_count?: number;
          transfer_total?: number;
          voided_count?: number;
          voided_total?: number;
        };
        Update: {
          card_total?: number;
          cash_difference?: number | null;
          cash_total?: number;
          cashier_id?: string | null;
          counted_cash?: number | null;
          created_at?: string;
          created_by?: string | null;
          free_total?: number;
          gross_total?: number;
          id?: string;
          note?: string | null;
          opening_cash?: number;
          orders_count?: number;
          organizer_id?: string;
          period_from?: string;
          period_to?: string;
          session_id?: string | null;
          tickets_count?: number;
          transfer_total?: number;
          voided_count?: number;
          voided_total?: number;
        };
        Relationships: [];
      };
      pos_receipt_counters: {
        Row: { last_number: number; organizer_id: string; year: number };
        Insert: { last_number?: number; organizer_id: string; year: number };
        Update: { last_number?: number; organizer_id?: string; year?: number };
        Relationships: [];
      };
      coupons: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          discount_type: string;
          bundle_size: number | null;
          bundle_free: number | null;
          discount_value: number;
          event_id: string | null;
          id: string;
          max_uses: number | null;
          max_uses_per_email: number | null;
          min_order_amount: number;
          note: string | null;
          organizer_id: string | null;
          remaining_amount: number | null;
          status: string;
          updated_at: string;
          used_count: number;
          valid_from: string | null;
          valid_until: string | null;
        };
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          discount_type?: string;
          bundle_size?: number | null;
          bundle_free?: number | null;
          discount_value: number;
          event_id?: string | null;
          id?: string;
          max_uses?: number | null;
          max_uses_per_email?: number | null;
          min_order_amount?: number;
          note?: string | null;
          organizer_id?: string | null;
          remaining_amount?: number | null;
          status?: string;
          updated_at?: string;
          used_count?: number;
          valid_from?: string | null;
          valid_until?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          discount_type?: string;
          bundle_size?: number | null;
          bundle_free?: number | null;
          discount_value?: number;
          event_id?: string | null;
          id?: string;
          max_uses?: number | null;
          max_uses_per_email?: number | null;
          min_order_amount?: number;
          note?: string | null;
          organizer_id?: string | null;
          remaining_amount?: number | null;
          status?: string;
          updated_at?: string;
          used_count?: number;
          valid_from?: string | null;
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "coupons_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      coupon_redemptions: {
        Row: {
          coupon_id: string;
          created_at: string;
          discount_amount: number;
          email: string | null;
          id: string;
          order_id: string | null;
        };
        Insert: {
          coupon_id: string;
          created_at?: string;
          discount_amount?: number;
          email?: string | null;
          id?: string;
          order_id?: string | null;
        };
        Update: {
          coupon_id?: string;
          created_at?: string;
          discount_amount?: number;
          email?: string | null;
          id?: string;
          order_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey";
            columns: ["coupon_id"];
            isOneToOne: false;
            referencedRelation: "coupons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      email_templates: {
        Row: {
          created_at: string;
          enabled: boolean;
          html: string;
          key: string;
          name: string;
          subject: string;
          text_body: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          created_at?: string;
          enabled?: boolean;
          html: string;
          key: string;
          name: string;
          subject: string;
          text_body?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          enabled?: boolean;
          html?: string;
          key?: string;
          name?: string;
          subject?: string;
          text_body?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      scanner_devices: {
        Row: {
          created_at: string;
          device_type: string;
          event_id: string | null;
          id: string;
          last_seen_at: string | null;
          location: string | null;
          name: string;
          note: string | null;
          organizer_id: string;
          serial_number: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          device_type?: string;
          event_id?: string | null;
          id?: string;
          last_seen_at?: string | null;
          location?: string | null;
          name: string;
          note?: string | null;
          organizer_id: string;
          serial_number?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          device_type?: string;
          event_id?: string | null;
          id?: string;
          last_seen_at?: string | null;
          location?: string | null;
          name?: string;
          note?: string | null;
          organizer_id?: string;
          serial_number?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scanner_devices_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      refund_reasons: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          organizer_fault: boolean;
          requires_note: boolean;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          organizer_fault?: boolean;
          requires_note?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          organizer_fault?: boolean;
          requires_note?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      price_categories: {
        Row: {
          active: boolean;
          color: string | null;
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          color?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          color?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_price_categories: {
        Row: {
          created_at: string;
          event_id: string;
          price: number;
          price_category_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          event_id: string;
          price: number;
          price_category_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          price?: number;
          price_category_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_price_categories_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_price_categories_price_category_id_fkey";
            columns: ["price_category_id"];
            isOneToOne: false;
            referencedRelation: "price_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      socialne_prispevky: {
        Row: {
          id: string;
          text: string;
          odkaz: string | null;
          obrazok_url: string | null;
          video_cesta: string | null;
          video_nazov: string | null;
          platformy: string[];
          stav: string;
          naplanovane_na: string | null;
          schvalil: string | null;
          schvalene_at: string | null;
          schvalil_user_id: string | null;
          vysledky: Json;
          chyba: string | null;
          zdroj: string;
          telegram_chat_id: number | null;
          telegram_message_id: number | null;
          event_id: string | null;
          vytvoril_user_id: string | null;
          vytvoril: string | null;
          zverejnene_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          text?: string;
          odkaz?: string | null;
          obrazok_url?: string | null;
          video_cesta?: string | null;
          video_nazov?: string | null;
          platformy?: string[];
          stav?: string;
          naplanovane_na?: string | null;
          schvalil?: string | null;
          schvalene_at?: string | null;
          schvalil_user_id?: string | null;
          vysledky?: Json;
          chyba?: string | null;
          zdroj?: string;
          telegram_chat_id?: number | null;
          telegram_message_id?: number | null;
          event_id?: string | null;
          vytvoril_user_id?: string | null;
          vytvoril?: string | null;
          zverejnene_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          text?: string;
          odkaz?: string | null;
          obrazok_url?: string | null;
          video_cesta?: string | null;
          video_nazov?: string | null;
          platformy?: string[];
          stav?: string;
          naplanovane_na?: string | null;
          schvalil?: string | null;
          schvalene_at?: string | null;
          schvalil_user_id?: string | null;
          vysledky?: Json;
          chyba?: string | null;
          zdroj?: string;
          telegram_chat_id?: number | null;
          telegram_message_id?: number | null;
          event_id?: string | null;
          vytvoril_user_id?: string | null;
          vytvoril?: string | null;
          zverejnene_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      telegram_skupiny: {
        Row: {
          aktivna: boolean;
          chat_id: number;
          nazov: string | null;
          sparoval_meno: string | null;
          sparoval_tg_id: number | null;
          sparovana_at: string;
        };
        Insert: {
          aktivna?: boolean;
          chat_id: number;
          nazov?: string | null;
          sparoval_meno?: string | null;
          sparoval_tg_id?: number | null;
          sparovana_at?: string;
        };
        Update: {
          aktivna?: boolean;
          chat_id?: number;
          nazov?: string | null;
          sparoval_meno?: string | null;
          sparoval_tg_id?: number | null;
          sparovana_at?: string;
        };
        Relationships: [];
      };
      telegram_parovacie_kody: {
        Row: {
          created_at: string;
          kod_hash: string;
          plati_do: string;
          pouzity_at: string | null;
          pouzity_chat_id: number | null;
        };
        Insert: {
          created_at?: string;
          kod_hash: string;
          plati_do: string;
          pouzity_at?: string | null;
          pouzity_chat_id?: number | null;
        };
        Update: {
          created_at?: string;
          kod_hash?: string;
          plati_do?: string;
          pouzity_at?: string | null;
          pouzity_chat_id?: number | null;
        };
        Relationships: [];
      };
      telegram_skupiny_spravy: {
        Row: {
          autor_meno: string | null;
          autor_tg_id: number | null;
          autor_username: string | null;
          chat_id: number;
          created_at: string;
          id: string;
          je_bot: boolean;
          message_id: number;
          odoslana_at: string;
          odpoved_na_message_id: number | null;
          prilohy: Json;
          text: string | null;
          updated_at: string;
          upravena_at: string | null;
        };
        Insert: {
          autor_meno?: string | null;
          autor_tg_id?: number | null;
          autor_username?: string | null;
          chat_id: number;
          created_at?: string;
          id?: string;
          je_bot?: boolean;
          message_id: number;
          odoslana_at: string;
          odpoved_na_message_id?: number | null;
          prilohy?: Json;
          text?: string | null;
          updated_at?: string;
          upravena_at?: string | null;
        };
        Update: {
          autor_meno?: string | null;
          autor_tg_id?: number | null;
          autor_username?: string | null;
          chat_id?: number;
          created_at?: string;
          id?: string;
          je_bot?: boolean;
          message_id?: number;
          odoslana_at?: string;
          odpoved_na_message_id?: number | null;
          prilohy?: Json;
          text?: string | null;
          updated_at?: string;
          upravena_at?: string | null;
        };
        Relationships: [];
      };
      marketing_automacie: {
        Row: {
          pravidlo: string;
          updated_at: string;
          updated_by: string | null;
          zapnute: boolean;
        };
        Insert: {
          pravidlo: string;
          updated_at?: string;
          updated_by?: string | null;
          zapnute?: boolean;
        };
        Update: {
          pravidlo?: string;
          updated_at?: string;
          updated_by?: string | null;
          zapnute?: boolean;
        };
        Relationships: [];
      };
      marketing_odoslane: {
        Row: {
          chyba: string | null;
          email: string;
          event_id: string | null;
          id: string;
          kliknute_at: string | null;
          kluc: string;
          odoslane_at: string;
          order_id: string | null;
          pravidlo: string;
          stav: string;
          token: string;
        };
        Insert: {
          chyba?: string | null;
          email: string;
          event_id?: string | null;
          id?: string;
          kliknute_at?: string | null;
          kluc: string;
          odoslane_at?: string;
          order_id?: string | null;
          pravidlo: string;
          stav?: string;
          token: string;
        };
        Update: {
          chyba?: string | null;
          email?: string;
          event_id?: string | null;
          id?: string;
          kliknute_at?: string | null;
          kluc?: string;
          odoslane_at?: string;
          order_id?: string | null;
          pravidlo?: string;
          stav?: string;
          token?: string;
        };
        Relationships: [];
      };
      marketing_suhrn: {
        Row: {
          event_id: string;
          tyzden: string;
          zaradene_at: string;
        };
        Insert: {
          event_id: string;
          tyzden: string;
          zaradene_at?: string;
        };
        Update: {
          event_id?: string;
          tyzden?: string;
          zaradene_at?: string;
        };
        Relationships: [];
      };
      system_heartbeats: {
        Row: {
          detail: Json | null;
          last_at: string;
          name: string;
        };
        Insert: {
          detail?: Json | null;
          last_at?: string;
          name: string;
        };
        Update: {
          detail?: Json | null;
          last_at?: string;
          name?: string;
        };
        Relationships: [];
      };
      integration_credentials: {
        Row: {
          hodnota_sifrovana: string;
          kluc: string;
          provider: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          hodnota_sifrovana: string;
          kluc: string;
          provider: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          hodnota_sifrovana?: string;
          kluc?: string;
          provider?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      payment_settings: {
        Row: {
          default_provider: Database["public"]["Enums"]["payment_provider"] | null;
          gopay_enabled: boolean;
          invoice_provider: string | null;
          gpwebpay_enabled: boolean;
          id: boolean;
          tatrapayplus_enabled: boolean;
          stripe_enabled: boolean;
          comgate_enabled: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          default_provider?: Database["public"]["Enums"]["payment_provider"] | null;
          gopay_enabled?: boolean;
          invoice_provider?: string | null;
          gpwebpay_enabled?: boolean;
          id?: boolean;
          tatrapayplus_enabled?: boolean;
          stripe_enabled?: boolean;
          comgate_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          default_provider?: Database["public"]["Enums"]["payment_provider"] | null;
          gopay_enabled?: boolean;
          invoice_provider?: string | null;
          gpwebpay_enabled?: boolean;
          id?: boolean;
          tatrapayplus_enabled?: boolean;
          stripe_enabled?: boolean;
          comgate_enabled?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      waitlist: {
        Row: {
          created_at: string;
          email: string;
          event_date_id: string | null;
          event_id: string;
          id: string;
          notified_at: string | null;
          wanted: number;
        };
        Insert: {
          created_at?: string;
          email: string;
          event_date_id?: string | null;
          event_id: string;
          id?: string;
          notified_at?: string | null;
          wanted?: number;
        };
        Update: {
          created_at?: string;
          email?: string;
          event_date_id?: string | null;
          event_id?: string;
          id?: string;
          notified_at?: string | null;
          wanted?: number;
        };
        Relationships: [];
      };
      wallet_settings: {
        Row: {
          apple_enabled: boolean;
          apple_organization_name: string;
          apple_pass_type_identifier: string | null;
          apple_team_identifier: string | null;
          google_enabled: boolean;
          google_issuer_id: string | null;
          google_issuer_name: string;
          id: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          apple_enabled?: boolean;
          apple_organization_name?: string;
          apple_pass_type_identifier?: string | null;
          apple_team_identifier?: string | null;
          google_enabled?: boolean;
          google_issuer_id?: string | null;
          google_issuer_name?: string;
          id?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          apple_enabled?: boolean;
          apple_organization_name?: string;
          apple_pass_type_identifier?: string | null;
          apple_team_identifier?: string | null;
          google_enabled?: boolean;
          google_issuer_id?: string | null;
          google_issuer_name?: string;
          id?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          actor: string | null;
          after: Json | null;
          at: string;
          before: Json | null;
          entity: string;
          entity_id: string;
          id: string;
          reason: string | null;
        };
        Insert: {
          action: string;
          actor?: string | null;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          entity: string;
          entity_id: string;
          id?: string;
          reason?: string | null;
        };
        Update: {
          action?: string;
          actor?: string | null;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          entity?: string;
          entity_id?: string;
          id?: string;
          reason?: string | null;
        };
        Relationships: [];
      };
      bank_accounts: {
        Row: {
          account_name: string;
          active: boolean;
          balance: number;
          bank_name: string;
          connected: boolean;
          created_at: string;
          currency: string;
          iban: string | null;
          id: string;
          kind: string;
          last_sync_at: string | null;
          owner_name: string | null;
          provider: string | null;
          psp_key: string | null;
          updated_at: string;
        };
        Insert: {
          account_name: string;
          active?: boolean;
          balance?: number;
          bank_name: string;
          connected?: boolean;
          created_at?: string;
          currency?: string;
          iban?: string | null;
          id?: string;
          kind?: string;
          last_sync_at?: string | null;
          owner_name?: string | null;
          provider?: string | null;
          psp_key?: string | null;
          updated_at?: string;
        };
        Update: {
          account_name?: string;
          active?: boolean;
          balance?: number;
          bank_name?: string;
          connected?: boolean;
          created_at?: string;
          currency?: string;
          iban?: string | null;
          id?: string;
          kind?: string;
          last_sync_at?: string | null;
          owner_name?: string | null;
          provider?: string | null;
          psp_key?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      bank_statement_sources: {
        Row: {
          account_id: string;
          config: Json;
          created_at: string;
          enabled: boolean;
          id: string;
          kind: string;
          last_error: string | null;
          last_error_at: string | null;
          last_success_at: string | null;
          name: string;
          provider: string;
          secret_enc: string | null;
          updated_at: string;
          window_days: number;
        };
        Insert: {
          account_id: string;
          config?: Json;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          kind: string;
          last_error?: string | null;
          last_error_at?: string | null;
          last_success_at?: string | null;
          name: string;
          provider: string;
          secret_enc?: string | null;
          updated_at?: string;
          window_days?: number;
        };
        Update: {
          account_id?: string;
          config?: Json;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          kind?: string;
          last_error?: string | null;
          last_error_at?: string | null;
          last_success_at?: string | null;
          name?: string;
          provider?: string;
          secret_enc?: string | null;
          updated_at?: string;
          window_days?: number;
        };
        Relationships: [];
      };
      bank_statements: {
        Row: {
          account_id: string;
          charges_sum: number;
          closing_balance: number | null;
          credit_count: number;
          credit_sum: number;
          currency: string;
          debit_count: number;
          debit_sum: number;
          file_name: string | null;
          id: string;
          imported_at: string;
          imported_by: string | null;
          opening_balance: number | null;
          period_from: string;
          period_to: string;
          source_id: string | null;
          updated_at: string;
        };
        Insert: {
          account_id: string;
          charges_sum?: number;
          closing_balance?: number | null;
          credit_count?: number;
          credit_sum?: number;
          currency?: string;
          debit_count?: number;
          debit_sum?: number;
          file_name?: string | null;
          id?: string;
          imported_at?: string;
          imported_by?: string | null;
          opening_balance?: number | null;
          period_from: string;
          period_to: string;
          source_id?: string | null;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          charges_sum?: number;
          closing_balance?: number | null;
          credit_count?: number;
          credit_sum?: number;
          currency?: string;
          debit_count?: number;
          debit_sum?: number;
          file_name?: string | null;
          id?: string;
          imported_at?: string;
          imported_by?: string | null;
          opening_balance?: number | null;
          period_from?: string;
          period_to?: string;
          source_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      bank_transactions: {
        Row: {
          account_id: string;
          amount: number;
          booked_at: string;
          constant_symbol: string | null;
          counterparty_iban: string | null;
          counterparty_name: string | null;
          created_at: string;
          currency: string;
          duplicate_of: string | null;
          external_id: string | null;
          id: string;
          manual_change: boolean;
          matched_order_id: string | null;
          message: string | null;
          note: string | null;
          provider_tx_id: string | null;
          raw_payload_enc: string | null;
          received_at: string;
          review_reason: string | null;
          source_id: string | null;
          specific_symbol: string | null;
          statement_id: string | null;
          status: string;
          updated_at: string;
          value_date: string | null;
          variable_symbol: string | null;
          vs_normalized: string | null;
        };
        Insert: {
          account_id: string;
          amount: number;
          booked_at: string;
          constant_symbol?: string | null;
          counterparty_iban?: string | null;
          counterparty_name?: string | null;
          created_at?: string;
          currency?: string;
          duplicate_of?: string | null;
          external_id?: string | null;
          id?: string;
          manual_change?: boolean;
          matched_order_id?: string | null;
          message?: string | null;
          note?: string | null;
          provider_tx_id?: string | null;
          raw_payload_enc?: string | null;
          received_at?: string;
          review_reason?: string | null;
          source_id?: string | null;
          specific_symbol?: string | null;
          statement_id?: string | null;
          status?: string;
          updated_at?: string;
          value_date?: string | null;
          variable_symbol?: string | null;
          vs_normalized?: string | null;
        };
        Update: {
          account_id?: string;
          amount?: number;
          booked_at?: string;
          constant_symbol?: string | null;
          counterparty_iban?: string | null;
          counterparty_name?: string | null;
          created_at?: string;
          currency?: string;
          duplicate_of?: string | null;
          external_id?: string | null;
          id?: string;
          manual_change?: boolean;
          matched_order_id?: string | null;
          message?: string | null;
          note?: string | null;
          provider_tx_id?: string | null;
          raw_payload_enc?: string | null;
          received_at?: string;
          review_reason?: string | null;
          source_id?: string | null;
          specific_symbol?: string | null;
          statement_id?: string | null;
          status?: string;
          updated_at?: string;
          value_date?: string | null;
          variable_symbol?: string | null;
          vs_normalized?: string | null;
        };
        Relationships: [];
      };
      /**
       * Zrkadlo objednávok starého systému. Dopĺňané ručne — generátor typov
       * mieri na iný projekt, takže `om_*` tabuľky v ňom nie sú. Uvedené sú
       * len stĺpce, ktoré aplikácia naozaj číta.
       */
      om_orders: {
        Row: {
          id_basket: string | null;
          id_seat_note: string | null;
          ordered_at: string | null;
          paid_at: string | null;
          total: number | null;
          vs: string | null;
        };
        Insert: {
          id_basket?: string | null;
          id_seat_note?: string | null;
          ordered_at?: string | null;
          paid_at?: string | null;
          total?: number | null;
          vs?: string | null;
        };
        Update: {
          id_basket?: string | null;
          id_seat_note?: string | null;
          ordered_at?: string | null;
          paid_at?: string | null;
          total?: number | null;
          vs?: string | null;
        };
        Relationships: [];
      };
      job_runs: {
        Row: {
          error: string | null;
          finished_at: string | null;
          id: string;
          job: string;
          started_at: string;
          stats: Json | null;
          status: string;
        };
        Insert: {
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          job: string;
          started_at?: string;
          stats?: Json | null;
          status?: string;
        };
        Update: {
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          job?: string;
          started_at?: string;
          stats?: Json | null;
          status?: string;
        };
        Relationships: [];
      };
      matching_rules: {
        Row: {
          created_at: string;
          enabled: boolean;
          id: string;
          note: string | null;
          params: Json;
          priority: number;
          rule_code: string;
          scope: string;
          tolerance: number;
          updated_at: string;
          valid_from: string | null;
          valid_to: string | null;
        };
        Insert: {
          created_at?: string;
          enabled?: boolean;
          id?: string;
          note?: string | null;
          params?: Json;
          priority: number;
          rule_code: string;
          scope: string;
          tolerance?: number;
          updated_at?: string;
          valid_from?: string | null;
          valid_to?: string | null;
        };
        Update: {
          created_at?: string;
          enabled?: boolean;
          id?: string;
          note?: string | null;
          params?: Json;
          priority?: number;
          rule_code?: string;
          scope?: string;
          tolerance?: number;
          updated_at?: string;
          valid_from?: string | null;
          valid_to?: string | null;
        };
        Relationships: [];
      };
      sk_holidays: {
        Row: {
          day: string;
          name: string;
        };
        Insert: {
          day: string;
          name: string;
        };
        Update: {
          day?: string;
          name?: string;
        };
        Relationships: [];
      };
      refund_tasks: {
        Row: {
          amount: number;
          approved_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          export_batch_id: string | null;
          holder_name: string | null;
          iban: string | null;
          id: string;
          note: string | null;
          order_id: string | null;
          outgoing_transaction_id: string | null;
          reason: string;
          reject_reason: string | null;
          status: string;
          transaction_id: string | null;
          updated_at: string;
        };
        Insert: {
          amount: number;
          approved_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          export_batch_id?: string | null;
          holder_name?: string | null;
          iban?: string | null;
          id?: string;
          note?: string | null;
          order_id?: string | null;
          outgoing_transaction_id?: string | null;
          reason: string;
          reject_reason?: string | null;
          status?: string;
          transaction_id?: string | null;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          approved_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          export_batch_id?: string | null;
          holder_name?: string | null;
          iban?: string | null;
          id?: string;
          note?: string | null;
          order_id?: string | null;
          outgoing_transaction_id?: string | null;
          reason?: string;
          reject_reason?: string | null;
          status?: string;
          transaction_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      transaction_matches: {
        Row: {
          refund_task_id: string | null;
          confidence: number;
          decided_at: string;
          decided_by: string;
          decided_by_user: string | null;
          decision: string;
          difference: number | null;
          expected_amount: number | null;
          id: string;
          note: string | null;
          order_id: string | null;
          paid_amount: number | null;
          rule_code: string;
          settlement_id: string | null;
          transaction_id: string;
        };
        Insert: {
          refund_task_id?: string | null;
          confidence?: number;
          decided_at?: string;
          decided_by?: string;
          decided_by_user?: string | null;
          decision: string;
          difference?: number | null;
          expected_amount?: number | null;
          id?: string;
          note?: string | null;
          order_id?: string | null;
          paid_amount?: number | null;
          rule_code: string;
          settlement_id?: string | null;
          transaction_id: string;
        };
        Update: {
          refund_task_id?: string | null;
          confidence?: number;
          decided_at?: string;
          decided_by?: string;
          decided_by_user?: string | null;
          decision?: string;
          difference?: number | null;
          expected_amount?: number | null;
          id?: string;
          note?: string | null;
          order_id?: string | null;
          paid_amount?: number | null;
          rule_code?: string;
          settlement_id?: string | null;
          transaction_id?: string;
        };
        Relationships: [];
      };
      fiscal_settings: {
        Row: {
          api_key: string | null;
          cash_register_code: string | null;
          client_id: string | null;
          client_secret: string | null;
          connection_status: string;
          dic: string | null;
          enabled: boolean;
          endpoint_url: string | null;
          fiscal_type: string;
          ic_dph: string | null;
          ico: string | null;
          last_check_at: string | null;
          mode: string;
          note: string | null;
          organizer_id: string;
          premises_address: string | null;
          premises_code: string | null;
          premises_name: string | null;
          provider: string | null;
          updated_at: string;
        };
        Insert: {
          api_key?: string | null;
          cash_register_code?: string | null;
          client_id?: string | null;
          client_secret?: string | null;
          connection_status?: string;
          dic?: string | null;
          enabled?: boolean;
          endpoint_url?: string | null;
          fiscal_type?: string;
          ic_dph?: string | null;
          ico?: string | null;
          last_check_at?: string | null;
          mode?: string;
          note?: string | null;
          organizer_id: string;
          premises_address?: string | null;
          premises_code?: string | null;
          premises_name?: string | null;
          provider?: string | null;
          updated_at?: string;
        };
        Update: {
          api_key?: string | null;
          cash_register_code?: string | null;
          client_id?: string | null;
          client_secret?: string | null;
          connection_status?: string;
          dic?: string | null;
          enabled?: boolean;
          endpoint_url?: string | null;
          fiscal_type?: string;
          ic_dph?: string | null;
          ico?: string | null;
          last_check_at?: string | null;
          mode?: string;
          note?: string | null;
          organizer_id?: string;
          premises_address?: string | null;
          premises_code?: string | null;
          premises_name?: string | null;
          provider?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      fiscal_receipts: {
        Row: {
          cancelled_at: string | null;
          error_message: string | null;
          fiscal_code: string | null;
          id: string;
          issued_at: string;
          order_id: string | null;
          organizer_id: string;
          payment_method: string | null;
          receipt_number: string;
          status: string;
          total_amount: number;
        };
        Insert: {
          cancelled_at?: string | null;
          error_message?: string | null;
          fiscal_code?: string | null;
          id?: string;
          issued_at?: string;
          order_id?: string | null;
          organizer_id: string;
          payment_method?: string | null;
          receipt_number: string;
          status?: string;
          total_amount?: number;
        };
        Update: {
          cancelled_at?: string | null;
          error_message?: string | null;
          fiscal_code?: string | null;
          id?: string;
          issued_at?: string;
          order_id?: string | null;
          organizer_id?: string;
          payment_method?: string | null;
          receipt_number?: string;
          status?: string;
          total_amount?: number;
        };
        Relationships: [
          {
            foreignKeyName: "fiscal_receipts_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_accounts: {
        Row: {
          account_id: string;
          account_name: string | null;
          business_account_id: string | null;
          connected_at: string;
          credit_eur: number;
          id: string;
          last_sync_at: string | null;
          organizer_id: string;
          page_name: string | null;
          pixel_id: string | null;
          platform: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          account_id: string;
          account_name?: string | null;
          business_account_id?: string | null;
          connected_at?: string;
          credit_eur?: number;
          id?: string;
          last_sync_at?: string | null;
          organizer_id: string;
          page_name?: string | null;
          pixel_id?: string | null;
          platform: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          account_name?: string | null;
          business_account_id?: string | null;
          connected_at?: string;
          credit_eur?: number;
          id?: string;
          last_sync_at?: string | null;
          organizer_id?: string;
          page_name?: string | null;
          pixel_id?: string | null;
          platform?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      pixel_settings: {
        Row: {
          auto_promote: boolean;
          ga4_measurement_id: string | null;
          google_ads_conversion_id: string | null;
          google_ads_conversion_label: string | null;
          gtm_id: string | null;
          meta_pixel_id: string | null;
          organizer_id: string;
          updated_at: string;
        };
        Insert: {
          auto_promote?: boolean;
          ga4_measurement_id?: string | null;
          google_ads_conversion_id?: string | null;
          google_ads_conversion_label?: string | null;
          gtm_id?: string | null;
          meta_pixel_id?: string | null;
          organizer_id: string;
          updated_at?: string;
        };
        Update: {
          auto_promote?: boolean;
          ga4_measurement_id?: string | null;
          google_ads_conversion_id?: string | null;
          google_ads_conversion_label?: string | null;
          gtm_id?: string | null;
          meta_pixel_id?: string | null;
          organizer_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_marketing_items: {
        Row: {
          id: string;
          event_id: string;
          typ: string;
          kanal: string | null;
          nazov: string;
          url: string | null;
          datum: string | null;
          stav: string;
          poznamka: string | null;
          author_id: string | null;
          subor_cesta: string | null;
          subor_nazov: string | null;
          subor_typ: string | null;
          subor_velkost: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          typ: string;
          kanal?: string | null;
          nazov: string;
          url?: string | null;
          datum?: string | null;
          stav?: string;
          poznamka?: string | null;
          author_id?: string | null;
          subor_cesta?: string | null;
          subor_nazov?: string | null;
          subor_typ?: string | null;
          subor_velkost?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          event_id?: string;
          typ?: string;
          kanal?: string | null;
          nazov?: string;
          url?: string | null;
          datum?: string | null;
          stav?: string;
          poznamka?: string | null;
          author_id?: string | null;
          subor_cesta?: string | null;
          subor_nazov?: string | null;
          subor_typ?: string | null;
          subor_velkost?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      newsletter_subscribers: {
        Row: {
          id: string;
          email: string;
          first_name: string | null;
          last_name: string | null;
          consent_at: string;
          consent_text: string;
          source: string;
          source_order_id: string | null;
          unsubscribed_at: string | null;
          brevo_dirty: boolean;
          confirmed_at: string | null;
          confirm_sent_at: string | null;
          brevo_synced_at: string | null;
          brevo_error: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          first_name?: string | null;
          last_name?: string | null;
          consent_at?: string;
          consent_text: string;
          source?: string;
          source_order_id?: string | null;
          unsubscribed_at?: string | null;
          brevo_dirty?: boolean;
          confirmed_at?: string | null;
          confirm_sent_at?: string | null;
          brevo_synced_at?: string | null;
          brevo_error?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          first_name?: string | null;
          last_name?: string | null;
          consent_at?: string;
          consent_text?: string;
          source?: string;
          source_order_id?: string | null;
          unsubscribed_at?: string | null;
          brevo_dirty?: boolean;
          confirmed_at?: string | null;
          confirm_sent_at?: string | null;
          brevo_synced_at?: string | null;
          brevo_error?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversion_logs: {
        Row: {
          id: string;
          order_id: string | null;
          platform: string;
          status: string;
          detail: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id?: string | null;
          platform: string;
          status: string;
          detail?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string | null;
          platform?: string;
          status?: string;
          detail?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      ad_campaigns: {
        Row: {
          starts_on: string | null;
          ends_on: string | null;
          budget_type: string;
          ads_manager_url: string | null;
          post_url: string | null;
          audience_note: string | null;
          audience: Json;
          utm_campaign: string | null;
          auto_generated: boolean;
          budget_eur: number;
          clicks: number;
          conversions: number;
          created_at: string;
          creative: Json;
          event_id: string | null;
          goal: string;
          id: string;
          impressions: number;
          name: string;
          organizer_id: string;
          platform: string;
          revenue_eur: number;
          spend_eur: number;
          status: string;
          updated_at: string;
        };
        Insert: {
          starts_on?: string | null;
          ends_on?: string | null;
          budget_type?: string;
          ads_manager_url?: string | null;
          post_url?: string | null;
          audience_note?: string | null;
          audience?: Json;
          utm_campaign?: string | null;
          auto_generated?: boolean;
          budget_eur?: number;
          clicks?: number;
          conversions?: number;
          created_at?: string;
          creative?: Json;
          event_id?: string | null;
          goal?: string;
          id?: string;
          impressions?: number;
          name: string;
          organizer_id: string;
          platform: string;
          revenue_eur?: number;
          spend_eur?: number;
          status?: string;
          updated_at?: string;
        };
        Update: {
          starts_on?: string | null;
          ends_on?: string | null;
          budget_type?: string;
          ads_manager_url?: string | null;
          post_url?: string | null;
          audience_note?: string | null;
          audience?: Json;
          utm_campaign?: string | null;
          auto_generated?: boolean;
          budget_eur?: number;
          clicks?: number;
          conversions?: number;
          created_at?: string;
          creative?: Json;
          event_id?: string | null;
          goal?: string;
          id?: string;
          impressions?: number;
          name?: string;
          organizer_id?: string;
          platform?: string;
          revenue_eur?: number;
          spend_eur?: number;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ad_campaigns_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_categories: {
        Row: {
          active: boolean;
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      performers: {
        Row: {
          active: boolean;
          bio: string | null;
          city: string | null;
          created_at: string;
          genre: string | null;
          id: string;
          image_url: string | null;
          name: string;
          slug: string;
          updated_at: string;
          website: string | null;
        };
        Insert: {
          active?: boolean;
          bio?: string | null;
          city?: string | null;
          created_at?: string;
          genre?: string | null;
          id?: string;
          image_url?: string | null;
          name: string;
          slug: string;
          updated_at?: string;
          website?: string | null;
        };
        Update: {
          active?: boolean;
          bio?: string | null;
          city?: string | null;
          created_at?: string;
          genre?: string | null;
          id?: string;
          image_url?: string | null;
          name?: string;
          slug?: string;
          updated_at?: string;
          website?: string | null;
        };
        Relationships: [];
      };
      organizer_costs: {
        Row: {
          category: string | null;
          amount: number;
          cost_date: string;
          created_at: string;
          created_by: string | null;
          event_id: string | null;
          id: string;
          note: string | null;
          organizer_id: string;
          settlement_id: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          category?: string | null;
          amount: number;
          cost_date?: string;
          created_at?: string;
          created_by?: string | null;
          event_id?: string | null;
          id?: string;
          note?: string | null;
          organizer_id: string;
          settlement_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          amount?: number;
          cost_date?: string;
          created_at?: string;
          created_by?: string | null;
          event_id?: string | null;
          id?: string;
          note?: string | null;
          organizer_id?: string;
          settlement_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_pages: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          meta_description: string | null;
          published: boolean;
          show_in_footer: boolean;
          slug: string;
          sort_order: number;
          title: string;
          updated_at: string;
        };
        Insert: {
          body?: string;
          created_at?: string;
          id?: string;
          meta_description?: string | null;
          published?: boolean;
          show_in_footer?: boolean;
          slug: string;
          sort_order?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          meta_description?: string | null;
          published?: boolean;
          show_in_footer?: boolean;
          slug?: string;
          sort_order?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      order_notes: {
        Row: {
          author_id: string | null;
          body: string;
          created_at: string;
          id: string;
          order_id: string;
          pinned: boolean;
          updated_at: string;
        };
        Insert: {
          author_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          order_id: string;
          pinned?: boolean;
          updated_at?: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          order_id?: string;
          pinned?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_groups: {
        Row: {
          active: boolean;
          created_at: string;
          description: string | null;
          id: string;
          image_url: string | null;
          name: string;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          name: string;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          name?: string;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      event_slug_redirects: {
        Row: {
          created_at: string;
          event_id: string;
          slug: string;
        };
        Insert: {
          created_at?: string;
          event_id: string;
          slug: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          slug?: string;
        };
        Relationships: [];
      };
      event_performers: {
        Row: {
          created_at: string;
          event_id: string;
          performer_id: string;
          sort_order: number;
        };
        Insert: {
          created_at?: string;
          event_id: string;
          performer_id: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          performer_id?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      event_dates: {
        Row: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          event_date: string;
          event_id: string;
          event_time: string;
          id: string;
          note: string | null;
          status: string;
          total_tickets: number | null;
          updated_at: string;
        };
        Insert: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          event_date: string;
          event_id: string;
          event_time: string;
          id?: string;
          note?: string | null;
          status?: string;
          total_tickets?: number | null;
          updated_at?: string;
        };
        Update: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          event_date?: string;
          event_id?: string;
          event_time?: string;
          id?: string;
          note?: string | null;
          status?: string;
          total_tickets?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_dates_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      venues: {
        Row: {
          country: string | null;
          region: string | null;
          geo_at: string | null;
          geo_zdroj: string | null;
          lat: number | null;
          lng: number | null;
          address: string | null;
          city: string;
          created_at: string;
          default_layout_id: string | null;
          id: string;
          name: string;
          note: string | null;
          updated_at: string;
        };
        Insert: {
          country?: string | null;
          region?: string | null;
          geo_at?: string | null;
          geo_zdroj?: string | null;
          lat?: number | null;
          lng?: number | null;
          address?: string | null;
          city: string;
          created_at?: string;
          default_layout_id?: string | null;
          id?: string;
          name: string;
          note?: string | null;
          updated_at?: string;
        };
        Update: {
          country?: string | null;
          region?: string | null;
          geo_at?: string | null;
          geo_zdroj?: string | null;
          lat?: number | null;
          lng?: number | null;
          address?: string | null;
          city?: string;
          created_at?: string;
          default_layout_id?: string | null;
          id?: string;
          name?: string;
          note?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "venues_default_layout_id_fkey";
            columns: ["default_layout_id"];
            isOneToOne: false;
            referencedRelation: "venue_layouts";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      om_event_map: {
        Row: {
          confidence: number | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          event_date_id: string | null;
          event_id: string | null;
          id_plan: number;
          matched_by: string;
          note: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          confidence?: number | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          event_date_id?: string | null;
          event_id?: string | null;
          id_plan: number;
          matched_by: string;
          note?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          confidence?: number | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          event_date_id?: string | null;
          event_id?: string | null;
          id_plan?: number;
          matched_by?: string;
          note?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      om_reconcile_log: {
        Row: {
          id: number;
          id_plan: number;
          checked_at: string;
          status: string | null;
          source_counts: Json | null;
          target_counts: Json | null;
          diff: Json | null;
          rows_refetched: number | null;
          repaired_at: string | null;
          error: string | null;
        };
        Insert: {
          id?: number;
          id_plan: number;
          checked_at?: string;
          status?: string | null;
          source_counts?: Json | null;
          target_counts?: Json | null;
          diff?: Json | null;
          rows_refetched?: number | null;
          repaired_at?: string | null;
          error?: string | null;
        };
        Update: {
          id?: number;
          id_plan?: number;
          checked_at?: string;
          status?: string | null;
          source_counts?: Json | null;
          target_counts?: Json | null;
          diff?: Json | null;
          rows_refetched?: number | null;
          repaired_at?: string | null;
          error?: string | null;
        };
        Relationships: [];
      };
      om_ticket_scans: {
        Row: {
          barcode: number | null;
          event_date_id: string | null;
          event_id: string | null;
          id: string;
          id_plan: number;
          id_seat: number;
          result: string;
          scanned_at: string;
          scanned_by: string | null;
          scanner_name: string | null;
          user_agent: string | null;
        };
        Insert: {
          barcode?: number | null;
          event_date_id?: string | null;
          event_id?: string | null;
          id?: string;
          id_plan: number;
          id_seat: number;
          result: string;
          scanned_at?: string;
          scanned_by?: string | null;
          scanner_name?: string | null;
          user_agent?: string | null;
        };
        Update: {
          barcode?: number | null;
          event_date_id?: string | null;
          event_id?: string | null;
          id?: string;
          id_plan?: number;
          id_seat?: number;
          result?: string;
          scanned_at?: string;
          scanned_by?: string | null;
          scanner_name?: string | null;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      organizer_links: {
        Row: {
          id: string;
          organizer_id: string;
          platform: string;
          url: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          organizer_id: string;
          platform: string;
          url: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          organizer_id?: string;
          platform?: string;
          url?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      public_organizers: {
        Row: {
          id: string | null;
          subdomain: string | null;
          display_name: string | null;
          company_name: string | null;
          ico: string | null;
          bio: string | null;
          logo_url: string | null;
          cover_url: string | null;
          website: string | null;
          city: string | null;
          cancellation_policy: string | null;
          complaint_contact: string | null;
        };
        Relationships: [];
      };
      om_predaj_prehlad: {
        Row: {
          datum: string | null;
          drama_name: string | null;
          event_date_id: string | null;
          event_id: string | null;
          hall_name: string | null;
          ico: string | null;
          id_plan: number | null;
          id_promoter: number | null;
          mapovanie: string | null;
          naskenovanych: number | null;
          permanentiek: number | null;
          podozrivych: number | null;
          predanych: number | null;
          promoter: string | null;
          rezervovanych: number | null;
          start_time: string | null;
          trzba_s_dph: number | null;
          vat_rate: number | null;
          nase_podujatie: string | null;
          nas_datum: string | null;
          nas_cas: string | null;
          confidence: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      external_events_zoznam: {
        Args: {
          p_od: string;
          p_do: string | null;
          p_krajina: string | null;
          p_mesto: string | null;
          p_kategoria: string | null;
          p_provider: string | null;
          p_priorita: string[];
          p_limit: number;
          p_offset: number;
        };
        Returns: {
          id: string;
          provider: string;
          title: string;
          start_at: string;
          timezone: string | null;
          venue_name: string | null;
          city: string | null;
          country_code: string | null;
          image_url: string | null;
          category: string | null;
          sold_out: boolean;
          total: number;
        }[];
      };
      newsletter_segmenty: {
        Args: { p_emails: string[] };
        Returns: {
          email: string;
          nakupy: number;
          posledny_nakup: string | null;
          kategorie: string | null;
          mesta: string | null;
        }[];
      };
      zapocitaj_zobrazenie: {
        Args: { p_event_id: string };
        Returns: undefined;
      };
      navstevy_podujati: {
        Args: { p_event_ids: string[]; p_od: string; p_do: string };
        Returns: { event_id: string; spolu: number; obdobie: number; dni: Json }[];
      };
      predaj_podujati: {
        Args: { p_event_ids: string[]; p_od: string; p_do: string };
        Returns: {
          event_id: string;
          vstupenky_spolu: number;
          objednavky_spolu: number;
          trzba_spolu: number;
          vstupenky_obdobie: number;
          objednavky_obdobie: number;
          trzba_obdobie: number;
          dni: Json;
        }[];
      };
      om_navrhni_mapovanie: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      om_najdi_vstupenku: {
        Args: { p_barcode: number; p_event_id: string };
        Returns: {
          id_seat: number;
          id_plan: number;
          event_date_id: string | null;
          category: string;
          suspicious: boolean;
          vanished_at: string | null;
          seat_label: string | null;
          price: number | null;
          uz_skenovana_v_om: boolean;
          skenovana_u_nas_at: string | null;
          refundovana: boolean;
        }[];
      };
      add_business_days: {
        Args: { p_days: number; p_from: string };
        Returns: string;
      };
      is_business_day: {
        Args: { p_day: string };
        Returns: boolean;
      };
      start_job_run: {
        Args: { p_job: string; p_ttl_minutes?: number };
        Returns: string | null;
      };
      finish_job_run: {
        Args: { p_error?: string | null; p_id: string; p_stats?: Json | null; p_status: string };
        Returns: undefined;
      };
      slugify: {
        Args: { txt: string };
        Returns: string;
      };
      admin_2fa_vyzadovane: { Args: never; Returns: boolean };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      skener_zapis: {
        Args: {
          p_ticket_key: string;
          p_event_id: string;
          p_event_date_id: string;
          p_smer: string;
          p_uz_pouzita: boolean;
          p_cas: string;
        };
        Returns: string;
      };
      skener_suhrn: {
        Args: { p_event_date_id: string };
        Returns: {
          predane: number;
          vnutri: number;
          vstupov: number;
          vystupov: number;
          odmietnute: number;
        }[];
      };
      om_vstupenky_terminu: {
        Args: { p_event_date_id: string };
        Returns: {
          id_seat: number;
          barcode: number;
          platna: boolean;
          refundovana: boolean;
          uz_pouzita: boolean;
        }[];
      };
      zablokuj_miesta: {
        Args: { p_event_date_id: string; p_seats: string[]; p_blokovat: boolean };
        Returns: { seat_id: string }[];
      };
      reserve_seats: {
        Args: {
          p_event_id: string;
          p_event_date_id: string;
          p_order_id: string;
          p_reserved_until: string;
          p_seats: Json;
          p_session?: string | null;
        };
        Returns: undefined;
      };
      hold_seats: {
        Args: {
          p_event_id: string;
          p_event_date_id: string;
          p_session: string;
          p_seats: Json;
          p_until: string;
        };
        Returns: { seat_id: string }[];
      };
      release_holds: {
        Args: {
          p_event_date_id: string;
          p_session: string;
          p_seat_id?: string | null;
        };
        Returns: number;
      };
      extend_holds: {
        Args: {
          p_event_date_id: string;
          p_session: string;
          p_until: string;
        };
        Returns: number;
      };
      next_receipt_number: {
        Args: {
          p_organizer_id: string;
        };
        Returns: string;
      };
      check_coupon: {
        Args: {
          p_code: string;
          p_event_id: string | null;
          p_amount: number;
          p_email?: string | null;
          p_claim?: boolean;
          p_unit_prices?: number[] | null;
        };
        Returns: { coupon_id: string | null; discount: number; error_code: string | null }[];
      };
      release_coupon: {
        Args: {
          p_coupon_id: string;
          p_amount?: number | null;
        };
        Returns: undefined;
      };
      claim_order_paid: {
        Args: {
          p_order_id: string;
        };
        Returns: boolean;
      };
      issue_tickets: {
        Args: {
          p_order_id: string;
          p_tickets: Json;
        };
        Returns: number;
      };
      stamp_heartbeat: {
        Args: {
          p_name: string;
          p_detail?: Json;
        };
        Returns: undefined;
      };
      next_payment_ref: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      release_order_coupon: {
        Args: {
          p_order_id: string;
        };
        Returns: number;
      };
      assert_order_capacity: {
        Args: {
          p_order_id: string;
        };
        Returns: undefined;
      };
      touch_scanner_device: {
        Args: {
          p_device_id: string;
        };
        Returns: undefined;
      };
      expire_stale_orders: {
        Args: Record<string, never>;
        Returns: number;
      };
      hit_rate_limit: {
        Args: {
          p_bucket: string;
          p_limit: number;
          p_window_seconds: number;
          /** Koľko sa zaráta; pri držaní sedadiel počet sedadiel. Predvolene 1. */
          p_weight?: number;
        };
        Returns: boolean;
      };
    };
    Enums: {
      settlement_status: "draft" | "approved" | "paid";
      app_role: "user" | "organizer" | "admin";
      organizer_status: "none" | "onboarding" | "pending" | "approved" | "rejected" | "suspended";
      event_status: "draft" | "published" | "cancelled";
      order_status:
        "pending" | "awaiting_payment" | "paid" | "failed" | "cancelled" | "refunded" | "expired";
      payment_provider:
        "gopay" | "gpwebpay" | "tatrapayplus" | "prevod" | "stripe" | "comgate" | "pos";
      payment_status: "pending" | "authorized" | "paid" | "failed" | "cancelled" | "refunded";
      sale_type: "standing" | "seating" | "seating_map";
      seat_status: "available" | "reserved" | "sold" | "blocked";
      sf_log_status: "ok" | "error";
      ticket_scan_result:
        "valid" | "duplicate" | "invalid" | "reentry" | "refunded" | "exit" | "not_inside";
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["user", "organizer", "admin"],
      organizer_status: ["none", "onboarding", "pending", "approved", "rejected", "suspended"],
      event_status: ["draft", "published", "cancelled"],
      order_status: [
        "pending",
        "awaiting_payment",
        "paid",
        "failed",
        "cancelled",
        "refunded",
        "expired",
      ],
      payment_provider: ["gopay", "gpwebpay", "tatrapayplus", "prevod", "stripe", "comgate", "pos"],
      payment_status: ["pending", "authorized", "paid", "failed", "cancelled", "refunded"],
      sale_type: ["standing", "seating", "seating_map"],
      seat_status: ["available", "reserved", "sold", "blocked"],
      sf_log_status: ["ok", "error"],
      ticket_scan_result: [
        "valid",
        "duplicate",
        "invalid",
        "reentry",
        "refunded",
        "exit",
        "not_inside",
      ],
    },
  },
} as const;
