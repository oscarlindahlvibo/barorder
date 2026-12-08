import type { Position } from './types';
import { fresh, time } from './model';
export function PositionCard({ position: p }: { position: Position }) {
  return <article className="ticket-panel"><h4>Biljett {p.pretix_position_id} · position {p.positionid}</h4>
    <p>{p.attendee_name || 'Namn saknas'} · Produkt {p.item_id}</p>
    <p>{p.canceled ? 'Avbokad' : p.missing_in_pretix ? 'Saknas i Pretix' : p.blocked ? 'Spärrad' : 'Ingen lokal spärr registrerad'}</p>
    <p>{p.checked_in ? 'Incheckad enligt senaste synk' : 'Inte incheckad enligt senaste synk'}{p.last_checkin_type === 'exit' ? ' · Senaste händelse: utpassage' : ''}</p>
    <p>Incheckningssynk: {time(p.checkins_synced_at)}{!fresh(p.checkins_synced_at, 90) && ' · Inaktuellt eller saknat underlag'}</p>
    <p>Giltighet: {time(p.valid_from)} – {time(p.valid_until)}</p>
  </article>;
}
