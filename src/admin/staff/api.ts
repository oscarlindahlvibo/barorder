import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminClient } from '../data/client';
import type { Assignment, StaffDatabase, Tables, Validation } from './types';
import { ruleText } from './errors';

// Avgränsad typning för modulmigrationen; samma autentiserade klient och session som skalet.
export function staffApi(client: AdminClient, eventId: string) {
  const db = (client as unknown as SupabaseClient<StaffDatabase>).schema('staff');
  async function list<K extends keyof Tables>(table: K): Promise<Tables[K][]> {
    // PostgRESTs standardgräns får aldrig ge tyst ofullständig bemanningsinformation.
    const rows: Tables[K][] = [];
    for (let from = 0; ; from += 500) {
      let query = db.from(table).select('*').eq('event_id', eventId as never).order(table === 'schedule_publications' ? 'version' : table === 'schedule_settings' || table === 'ledger_archives' ? 'event_id' : table === 'staff_skills' ? 'staff_id' : table === 'shift_skill_requirements' ? 'shift_id' : 'id');
      if (table === 'staff_skills' || table === 'shift_skill_requirements') query = query.order('skill_id');
      const { data, error } = await query.range(from, from + 499);
      if (error) throw error;
      const page = data as unknown as Tables[K][];
      rows.push(...page);
      if (page.length < 500) return rows;
    }
  }
  async function save<K extends keyof Tables>(table: K, values: Partial<Tables[K]>, id?: string) {
    const payload = { ...values, event_id: eventId };
    // Supabase's generic mutation overload cannot correlate mapped table keys here.
    const query = db.from(table);
    const { error } = id ? await query.update(payload as never).eq('event_id', eventId as never).eq('id', id as never).select('event_id').single() : await query.insert(payload as never).select('event_id').single();
    if (error) throw error;
  }
  async function remove(table: 'shift_assignments' | 'availability_windows', id: string) {
    const { error } = await db.from(table).delete().eq('event_id', eventId as never).eq('id', id as never).select('id').single();
    if (error) throw error;
  }
  async function validate(staffId: string, shiftId: string, role: string): Promise<Validation> {
    const { data, error } = await db.rpc('validate_assignment', { p_staff_id: staffId, p_shift_id: shiftId, p_role: role });
    if (error) throw error;
    if (!data || !Array.isArray(data.hard) || !Array.isArray(data.soft) || ![...data.hard, ...data.soft].every(v => typeof v === 'string')) throw new Error('Valideringen gav ett ogiltigt svar. Ingen tilldelning sparades.');
    return data;
  }
  return {
    list, save, remove, validate,
    async assign(values: Pick<Assignment, 'staff_id' | 'shift_id' | 'role' | 'override_reason'>, acceptSoft: boolean) {
      const result = await validate(values.staff_id, values.shift_id, values.role);
      if (result.hard.some(c => c === 'H_OVERLAP' || c === 'H_TEAMREQ') || (result.hard.length && !values.override_reason?.trim())) throw new Error(result.hard.map(ruleText).join(' '));
      if (result.soft.length && !acceptSoft) throw new Error(`${result.soft.map(ruleText).join(' ')} Bekräfta varningarna innan du sparar.`);
      await save('shift_assignments', { ...values, override_reason: values.override_reason?.trim() || null });
    },
    async publish() { const { data, error } = await db.rpc('publish_schedule', { p_event_id: eventId }); if (error) throw error; return data; },
    async mySchedule() { const { data, error } = await db.from('my_schedule').select('*').eq('event_id', eventId as never).order('starts_at'); if (error) throw error; if ((data?.length ?? 0) >= 1000) throw new Error('Schemat är för stort för denna vy. Kontakta systemansvarig.'); return data ?? []; },
    async confirm(version: number, assignmentId: string) { const { error } = await db.rpc('confirm_assignment', { p_event_id: eventId, p_version: version, p_assignment_id: assignmentId }); if (error) throw error; },
    async owns(staffId: string) { const { data, error } = await db.rpc('owns_staff', { p_event_id: eventId, p_staff_id: staffId }); if (error) throw error; return data === true; },
    async availability(staffId: string, blockId: string, level: Tables['availability_windows']['level']) {
      const { error } = await db.from('availability_windows').upsert({ event_id: eventId, staff_id: staffId, block_id: blockId, starts_at: null, ends_at: null, level }, { onConflict: 'staff_id,block_id' }).select('event_id').single(); if (error) throw error;
    },
    async memberSkill(values: Omit<Tables['staff_skills'], 'event_id'>) { const { error } = await db.from('staff_skills').upsert({ ...values, event_id: eventId }).select('event_id').single(); if (error) throw error; },
    async requirement(values: Omit<Tables['shift_skill_requirements'], 'event_id'>) { const { error } = await db.from('shift_skill_requirements').upsert({ ...values, event_id: eventId }).select('event_id').single(); if (error) throw error; },
    async settings(values: Partial<Tables['schedule_settings']>) { const { error } = await db.from('schedule_settings').upsert({ ...values, event_id: eventId }).select('event_id').single(); if (error) throw error; },
    async attendance(id: string, staffId: string, siteId: string, kind: 'in' | 'out') { const { error } = await db.rpc('record_attendance', { p_id: id, p_event_id: eventId, p_staff_id: staffId, p_site_id: siteId, p_kind: kind }); if (error) throw error; },
  };
}
export type StaffApi = ReturnType<typeof staffApi>;
