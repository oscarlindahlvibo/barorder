import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

// Egen sessionsnyckel: den äldre appens PIN-/demoklient används aldrig här.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const adminClient = url && key ? createClient<Database>(url, key, {
  auth: { storageKey: 'truckmeet-admin-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
}) : null;
export type AdminClient = NonNullable<typeof adminClient>;
