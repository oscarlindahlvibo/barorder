import type { AdminClient } from '../data/client';
import { moduleClient } from '../tickets/types';
import { allRows, result } from '../tickets/repository';
import type { Truck } from './types';
const columns = 'id,event_id,owner_id,position_id,source,status,company,driver_name,reg_number,country,city,brand,model,year_model,engine_type,engine_power,body_type,category,competition_class,description,instagram,facebook,website,photographer,truck_number,area,public_registration,public_consent,consent_at,consent_withdrawn_at,consent_text_version,ticket_eligible,is_public,anonymized_at,moderation_note,updated_at';
export function truckRepository(client: AdminClient, eventId: string) {
  const db = moduleClient(client).schema('truck');
  return {
    list: (signal: AbortSignal) => allRows((from, to) => db.from('trucks').select(columns).eq('event_id', eventId).order('updated_at', { ascending: false }).order('id').range(from, to).abortSignal(signal), signal),
    detail: async (id: string, signal: AbortSignal) => {
      // Bekräfta eventscope innan underordnade rader hämtas.
      await result(db.from('trucks').select('id').eq('id', id).eq('event_id', eventId).abortSignal(signal).single());
      const [images, consents] = await Promise.all([
        allRows((from, to) => db.from('truck_images').select('id,public_url,is_main,created_at').eq('truck_id', id).order('is_main', { ascending: false }).order('created_at').order('id').range(from, to).abortSignal(signal), signal),
        allRows((from, to) => db.from('truck_consents').select('id,scope,granted,at,source,text_version').eq('truck_id', id).order('at', { ascending: false }).order('id').range(from, to).abortSignal(signal), signal),
      ]);
      return { images, consents };
    },
    moderate: async (truck: Truck, userId: string, status: 'approved' | 'rejected' | 'hidden', reason: string) => {
      if (truck.event_id !== eventId || truck.owner_id === userId || !userId) throw new Error('Profilen får inte modereras av detta konto.');
      if (status !== 'hidden' && truck.status !== 'pending_approval') throw new Error('Profilen väntar inte på granskning.');
      if (status !== 'approved' && !reason.trim()) throw new Error('Anledning krävs.');
      return result(db.rpc('moderate_truck', { p_id: truck.id, p_status: status, p_reason: reason.trim() || null }));
    },
  };
}
