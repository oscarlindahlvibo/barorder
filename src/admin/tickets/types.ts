import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminClient } from '../data/client';
import type { Truck, Consent, TruckImage } from '../trucks/types';
export type PretixEvent = { id: string; event_id: string; label: string; mode: 'live' | 'test'; testmode: boolean; sync_enabled: boolean; last_catalog_sync_at: string | null; last_quota_sync_at: string | null };
export type Product = { pretix_item_id: number; name: string; default_price: number; currency: string; active: boolean; role: string };
export type Quota = { pretix_quota_id: number; name: string; size: number | null; closed: boolean; item_ids: number[]; variation_ids: number[]; available_number: number | null; paid_orders: number | null; pending_orders: number | null; availability_synced_at: string | null };
export type Order = { id: string; pretix_event_id: string; pretix_order_id: string; status_code: 'n' | 'p' | 'e' | 'c'; testmode: boolean; total: number; currency: string; name: string | null; email: string | null; require_approval: boolean; pretix_last_modified: string; deleted_in_pretix_at: string | null; anonymized_at: string | null };
export type Position = { id: string; order_id: string; pretix_position_id: number; positionid: number; item_id: number; attendee_name: string | null; canceled: boolean; missing_in_pretix: boolean; blocked: boolean; checked_in: boolean; last_checkin_type: string | null; checkins_synced_at: string | null; valid_from: string | null; valid_until: string | null };
export type CheckinStat = { pretix_list_id: number; checkin_count: number; position_count: number; inside_count: number | null; captured_at: string };
export type Health = { sync_enabled: boolean; dead_jobs: number; oldest_pending_at: string | null; last_poll_at: string | null; last_webhook_at: string | null; last_quota_sync_at: string | null; last_checkin_refresh_at: string | null; last_auth_error_at: string | null; last_auth_success_at: string | null; last_reconcile_ok: boolean | null; last_reconcile_at: string | null };
type Table<R> = { Row: R; Insert: never; Update: never; Relationships: [] };
type Schema<T, F = Record<string, never>> = { Tables: T; Views: Record<string, never>; Functions: F; Enums: Record<string, never>; CompositeTypes: Record<string, never> };
// Modulens kontrakt från 202612080300_ticketing_pretix.sql. Inga nya klienter eller sessionsnycklar.
type ModuleDatabase = {
  ticketing: Schema<{
    pretix_events: Table<PretixEvent>; pretix_items: Table<Product>; pretix_quotas: Table<Quota>;
    pretix_orders: Table<Order>; pretix_order_positions: Table<Position>; checkin_stats_current: Table<CheckinStat>;
  }, {
    get_integration_health: { Args: { p_event: string }; Returns: Health[] };
    integration_request_sync: { Args: { p_event: string; p_kind: string; p_code?: string }; Returns: string };
    integration_requeue_dead: { Args: { p_id: string }; Returns: string };
  }>;
  truck: Schema<{ trucks: Table<Truck>; truck_images: Table<TruckImage>; truck_consents: Table<Consent> }, {
    moderate_truck: { Args: { p_id: string; p_status: string; p_reason: string | null }; Returns: Truck };
  }>;
};
export const moduleClient = (client: AdminClient) => client as unknown as SupabaseClient<ModuleDatabase>;
