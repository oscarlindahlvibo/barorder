// Handgenererade från grundmigrationen och 202612080100_sponsor_crm.sql.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type PublishStatus = 'draft' | 'published' | 'archived';
export type EventStage = 'draft' | 'announced' | 'tickets_coming' | 'tickets_on_sale' | 'event_week' | 'live' | 'finished';
export type ProfileKind = 'admin' | 'staff' | 'device' | 'visitor';
type Table<Row, Required extends keyof Row = never> = { Row: Row; Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>; Update: Partial<Row>; Relationships: [] };
export type DealStage = 'lead' | 'contacted' | 'dialogue' | 'offer_sent' | 'negotiation' | 'avtal_klart' | 'lost' | 'on_hold';
export type ReviewState = 'draft' | 'in_review' | 'approved' | 'rejected' | 'withdrawn';
type EventRow = { id: string; event_id: string };
type DealRow = EventRow & { deal_id: string };
type Timestamped = { created_at: string; updated_at: string };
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
    sponsor_versions: Table<EventRow & Timestamped & {
      sponsorship_id: string; version_no: number; status: PublishStatus; review_state: ReviewState;
      display_name: string; tagline: string | null; description: string; website: string | null;
      logo_version_id: string | null; dark_logo_version_id: string | null; package_id: string | null;
      tier_slug: string | null; tier_name: string | null; tier_rank: number | null;
      go_live_at: string | null; published_at: string | null; created_by: string | null;
      submitted_by: string | null; submitted_at: string | null; reviewed_by: string | null;
      reviewed_at: string | null; review_comment: string | null;
    }, 'event_id' | 'sponsorship_id' | 'version_no' | 'display_name'>;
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
      organization_id: string | null;
      deal_id: string | null;
      slug: string | null;
      hidden_at: string | null;
      hidden_reason: string | null;
      unpublish_at: string | null;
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
    }, 'event_id'>;
    stage_config: Table<{
      stage: DealStage; is_renewal: boolean; label: string; probability: number;
      stale_after_days: number | null; sort_order: number;
    }, 'stage' | 'is_renewal' | 'label' | 'probability' | 'sort_order'>;
    sponsor_companies: Table<EventRow & Timestamped & {
      organization_id: string | null; name: string; slug: string; org_number: string | null;
      kind: string; website: string | null; relationship_owner_id: string | null;
      internal_note: string | null; active: boolean;
    }, 'event_id' | 'name' | 'slug'>;
    sponsor_contacts: Table<EventRow & Timestamped & {
      company_id: string; name: string; email: string | null; phone: string | null; contact_role: string;
      legal_basis: 'legitimate_interest' | 'consent' | 'contract'; do_not_contact: boolean;
      retention_until: string | null; anonymized_at: string | null;
    }, 'event_id' | 'company_id' | 'name' | 'legal_basis'>;
    sponsor_deals: Table<EventRow & Timestamped & {
      company_id: string; package_id: string | null; contact_id: string | null; lead_source_id: string | null;
      owner_id: string | null; stage: DealStage; kind: string; is_renewal: boolean;
      qualification: string | null; next_step: string | null; next_step_due: string | null;
      last_activity_at: string | null; lost_reason: string | null; resume_on: string | null;
      expected_close_on: string | null; needs_attention: string | null; manual_evidence_path: string | null;
      cash_ore: number; in_kind_ore: number; fulfilment_status: string;
    }, 'event_id' | 'company_id'>;
    packages: Table<EventRow & {
      code: string; name: string; tier_id: string | null; description: string; price_ore: number | null;
      max_count: number | null; rank: number; is_public_listing: boolean; account_hint: string | null;
      vat_code: string | null;
    }, 'event_id' | 'code' | 'name'>;
    sponsor_activities: Table<DealRow & {
      kind: string; outcome: string | null; summary: string; occurred_at: string; actor_id: string | null;
    }, 'event_id' | 'deal_id' | 'kind' | 'summary'>;
    sponsor_tasks: Table<DealRow & {
      kind: string; title: string; owner_id: string | null; due_at: string;
      snoozed_until: string | null; done_at: string | null; rule_key: string | null;
    }, 'event_id' | 'deal_id' | 'kind' | 'title' | 'due_at'>;
    agreements: Table<DealRow & {
      offer_id: string | null; status: 'draft' | 'sent' | 'signed' | 'void'; signed_at: string | null;
      signed_file_path: string | null; notes: string | null;
    }, 'event_id' | 'deal_id'>;
    offers: Table<DealRow & {
      version: number; status: string; snapshot: Json; total_ex_vat_ore: number; vat_ore: number;
      terms_version_id: string | null; valid_until: string | null; sent_at: string | null;
      accepted_at: string | null; accepted_by: string | null; evidence_path: string | null;
    }, 'event_id' | 'deal_id' | 'version' | 'snapshot' | 'total_ex_vat_ore' | 'vat_ore'>;
    deal_deliverables: Table<DealRow & {
      type_key: string; status: string; required_for_publish: boolean;
      due_on: string | null; asset_path: string | null; text_value: string | null; reject_reason: string | null;
      requested_at: string | null; last_reminded_at: string | null; received_at: string | null;
      approved_at: string | null; approved_by: string | null;
    }, 'event_id' | 'deal_id' | 'type_key'>;
    deliverable_types: Table<{
      key: string; name: string; spec: Json; default_due_days_before_event: number;
    }, 'key' | 'name'>;
    package_placements: Table<EventRow & {
      package_id: string; surface: string; logo_size: string; show_name: boolean;
      show_description: boolean; show_link: boolean; max_items: number | null; sort_weight: number;
    }, 'event_id' | 'package_id' | 'surface' | 'logo_size'>;
    sponsor_settings: Table<EventRow & { require_four_eyes: boolean }, 'event_id'>;
    sponsor_logo_versions: Table<EventRow & {
      sponsorship_id: string; original_path: string; original_mime: string; original_bytes: number;
      original_sha256: string | null; public_path: string | null; public_mime: string | null;
      public_bytes: number | null; width: number | null; height: number | null; alt_text: string | null;
      status: PublishStatus; created_at: string; published_at: string | null;
    }, 'event_id' | 'sponsorship_id' | 'original_path' | 'original_mime' | 'original_bytes'>;
  }; Views: Record<string, never>; Functions: {
    on_deal_won: { Args: { deal_id: string }; Returns: string | null };
    approve_version: { Args: { p_version: string; p_go_live: string }; Returns: undefined };
    sponsorship_readiness: { Args: { p_version: string }; Returns: { code: string; message: string }[] };
    rollback_to_version: { Args: { p_sponsorship: string; p_version_no: number }; Returns: string };
  }; Enums: { deal_stage: DealStage }; CompositeTypes: Record<string, never> };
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
