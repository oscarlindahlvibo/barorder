// Handgenererade från 202612080000_core_foundation.sql. Uppdateras med grundschemat.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type PublishStatus = 'draft' | 'published' | 'archived';
export type EventStage = 'draft' | 'announced' | 'tickets_coming' | 'tickets_on_sale' | 'event_week' | 'live' | 'finished';
export type ProfileKind = 'admin' | 'staff' | 'device' | 'visitor';
type Table<Row, Required extends keyof Row = never> = { Row: Row; Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>; Update: Partial<Row>; Relationships: [] };
export type Database = {
  core: { Tables: {
    events: Table<{
      id: string;
      slug: string;
      year: number;
      name: string;
      stage: EventStage;
      starts_at: string;
      ends_at: string;
      tickets_release_at: string | null;
      is_current: boolean;
      settings: Json;
      created_at: string;
      updated_at: string;
    }, 'slug' | 'year' | 'name' | 'starts_at' | 'ends_at'>;
    profiles: Table<{
      id: string;
      kind: ProfileKind;
      display_name: string;
      locale: string;
      active: boolean;
      last_seen_at: string | null;
      created_at: string;
      updated_at: string;
    }, 'id'>;
    persons: Table<{
      id: string;
      profile_id: string | null;
      organization_id: string | null;
      first_name: string;
      last_name: string;
      email: string | null;
      phone: string | null;
      note: string | null;
      active: boolean;
      created_at: string;
      updated_at: string;
    }, 'first_name'>;
    organizations: Table<{
      id: string;
      slug: string;
      name: string;
      org_number: string | null;
      kinds: string[];
      website: string | null;
      email: string | null;
      phone: string | null;
      note: string | null;
      active: boolean;
      created_at: string;
      updated_at: string;
    }, 'slug' | 'name'>;
    locations: Table<{
      id: string;
      event_id: string | null;
      parent_id: string | null;
      slug: string;
      name: string;
      kind: string;
      sort_order: number;
      active: boolean;
      created_at: string;
      updated_at: string;
    }, 'slug' | 'name'>;
    files: Table<{
      id: string;
      event_id: string | null;
      bucket: string;
      path: string;
      mime_type: string;
      size_bytes: number;
      width: number | null;
      height: number | null;
      alt: string | null;
      credit: string | null;
      created_by: string | null;
      created_at: string;
    }, 'bucket' | 'path' | 'mime_type' | 'size_bytes'>;
    permissions: Table<{
      key: string;
      description: string;
    }, 'key'>;
    roles: Table<{
      id: string;
      key: string;
      name: string;
      description: string;
      requires_mfa: boolean;
      is_system: boolean;
      created_at: string;
    }, 'key' | 'name'>;
    role_permissions: Table<{
      role_id: string;
      permission_key: string;
    }, 'role_id' | 'permission_key'>;
    role_assignments: Table<{
      id: string;
      profile_id: string;
      role_id: string;
      event_id: string | null;
      valid_from: string;
      valid_to: string | null;
      granted_by: string | null;
      revoked_at: string | null;
      created_at: string;
    }, 'profile_id' | 'role_id'>;
    devices: Table<{
      id: string;
      profile_id: string | null;
      name: string;
      kind: string;
      event_id: string | null;
      location_id: string | null;
      secret_hash: string | null;
      enrollment_code_hash: string | null;
      enrollment_expires_at: string | null;
      enrolled_at: string | null;
      last_seen_at: string | null;
      revoked_at: string | null;
      created_by: string | null;
      created_at: string;
    }, 'name' | 'kind'>;
  }; Views: Record<string, never>; Functions: { my_permissions: { Args: { p_event_id?: string }; Returns: string[] }; current_event_id: { Args: Record<string, never>; Returns: string | null }; has_permission: { Args: { p_permission: string; p_event_id?: string }; Returns: boolean } }; Enums: Record<string, never>; CompositeTypes: Record<string, never> };
  audit: { Tables: {
    log: Table<{
      id: number;
      logged_at: string;
      actor_id: string | null;
      actor_kind: string;
      action: string;
      schema_name: string;
      table_name: string;
      row_id: string | null;
      event_id: string | null;
      changed_keys: string[] | null;
      old_data: Json | null;
      new_data: Json | null;
      client_ip: string | null;
    }, 'action' | 'schema_name' | 'table_name'>;
    revisions: Table<{
      id: number;
      schema_name: string;
      table_name: string;
      row_id: string;
      version: number;
      data: Json;
      author_id: string | null;
      created_at: string;
    }, 'schema_name' | 'table_name' | 'row_id' | 'version' | 'data'>;
  }; Views: Record<string, never>; Functions: Record<string, never>; Enums: Record<string, never>; CompositeTypes: Record<string, never> };
  cms: { Tables: {
    news_articles: Table<{
      id: string;
      event_id: string | null;
      slug: string;
      title: string;
      excerpt: string;
      body: Json;
      image_id: string | null;
      status: PublishStatus;
      publish_at: string | null;
      published_at: string | null;
      created_by: string | null;
      created_at: string;
      updated_at: string;
    }, 'slug' | 'title'>;
  }; Views: Record<string, never>; Functions: Record<string, never>; Enums: Record<string, never>; CompositeTypes: Record<string, never> };
  sponsor: { Tables: {
    tiers: Table<{
      id: string;
      event_id: string;
      slug: string;
      name: string;
      rank: number;
      is_public: boolean;
    }, 'event_id' | 'slug' | 'name' | 'rank'>;
    sponsorships: Table<{
      id: string;
      event_id: string;
      organization_id: string;
      tier_id: string | null;
      description: string;
      logo_id: string | null;
      sort_order: number;
      status: PublishStatus;
      published_at: string | null;
      internal_note: string | null;
      contact_person_id: string | null;
      created_at: string;
      updated_at: string;
    }, 'event_id' | 'organization_id'>;
  }; Views: Record<string, never>; Functions: Record<string, never>; Enums: Record<string, never>; CompositeTypes: Record<string, never> };
  staff: { Tables: {
    ledger_entries: Table<{
      id: string;
      event_id: string;
      person_id: string;
      location_id: string | null;
      position_name: string | null;
      check_in_at: string;
      check_out_at: string | null;
      source: string;
      device_id: string | null;
      recorded_by: string | null;
      note: string | null;
      created_at: string;
      updated_at: string;
    }, 'person_id'>;
  }; Views: Record<string, never>; Functions: Record<string, never>; Enums: Record<string, never>; CompositeTypes: Record<string, never> };
  bar: { Tables: {
    requests: Table<{
      id: string;
      event_id: string;
      location_id: string;
      request_type: string;
      priority: string;
      status: string;
      note: string | null;
      created_by: string;
      handled_by: string | null;
      created_at: string;
      updated_at: string;
    }, 'location_id'>;
    request_items: Table<{
      id: string;
      request_id: string;
      product_id: string | null;
      quantity: number;
      created_at: string;
    }, 'request_id'>;
    kitchen_orders: Table<{
      id: string;
      event_id: string;
      order_number: string;
      status: string;
      created_by: string | null;
      dismissed_at: string | null;
      created_at: string;
      updated_at: string;
    }, 'order_number'>;
  }; Views: Record<string, never>; Functions: Record<string, never>; Enums: Record<string, never>; CompositeTypes: Record<string, never> };
};
export type Schema = keyof Database;
export type TableName<S extends Schema> = keyof Database[S]["Tables"] & string;
export type Row<S extends Schema, T extends TableName<S>> = Database[S]["Tables"][T] extends { Row: infer R } ? R : never;
