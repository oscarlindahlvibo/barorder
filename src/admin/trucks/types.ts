export type Truck = {
  id: string; event_id: string; owner_id: string | null; position_id: string | null;
  source: 'manual' | 'pretix'; status: 'incomplete' | 'pending_approval' | 'approved' | 'rejected' | 'hidden';
  company: string | null; driver_name: string | null; reg_number: string | null; country: string | null; city: string | null;
  brand: string | null; model: string | null; year_model: number | null; engine_type: string | null; engine_power: string | null;
  body_type: string | null; category: string | null; competition_class: string | null; description: string | null;
  instagram: string | null; facebook: string | null; website: string | null; photographer: string | null;
  truck_number: string | null; area: string | null; public_registration: boolean; public_consent: boolean;
  consent_at: string | null; consent_withdrawn_at: string | null; consent_text_version: string | null;
  ticket_eligible: boolean; is_public: boolean; anonymized_at: string | null; moderation_note: string | null; updated_at: string;
};
export type Consent = { id: string; scope: 'public_profile' | 'public_registration' | 'photo_use'; granted: boolean; at: string; source: string; text_version: string | null };
export type TruckImage = { id: string; public_url: string; is_main: boolean; created_at: string };
