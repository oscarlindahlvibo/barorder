import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { DealStage } from '../data/database.types';
import type { Deal, Overview } from '../data/sponsorRepository';
import { formatMoney, formatTime } from './model';

type Props = {
  data: Overview; busy: boolean; writable: boolean;
  open: (companyId: string, dealId: string) => void;
  move: (deal: Deal, stage: DealStage) => void;
};
type Drag = { deal: Deal; pointer: number; x: number; y: number; active: boolean };

export function Pipeline({ data, busy, writable, open, move }: Props) {
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number; stage?: DealStage; name: string } | null>(null);
  const companies = new Map(data.companies.map(company => [company.id, company]));
  const packages = new Map(data.packages.map(item => [item.id, item]));
  const [destinations, setDestinations] = useState<Partial<Record<string, DealStage>>>({});
  const enabled = writable && !busy;

  const stageAt = useCallback((x: number, y: number) => {
    const column = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-sponsor-stage]');
    if (!column || !board.current?.contains(column)) return undefined;
    return data.stages.find(stage => stage.stage === column.dataset.sponsorStage)?.stage;
  }, [data.stages]);

  useEffect(() => {
    if (!enabled) {
      drag.current = null;
      setPosition(null);
    }
  }, [enabled]);

  const dragging = position !== null;
  useEffect(() => {
    if (!dragging) return;
    let frame: number;
    function scroll() {
      const current = drag.current;
      const element = board.current;
      if (current?.active && element) {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        const dx = current.x < left + 36 ? -12 : current.x > right - 36 ? 12 : 0;
        if (dx && current.y >= top && current.y <= bottom) element.scrollLeft += dx;
        const dy = current.y < 48 ? -10 : current.y > window.innerHeight - 48 ? 10 : 0;
        if (dy) window.scrollBy(0, dy);
        if (dx || dy) {
          const stage = stageAt(current.x, current.y);
          setPosition(previous => previous && previous.stage !== stage ? { ...previous, stage } : previous);
        }
      }
      frame = requestAnimationFrame(scroll);
    }
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [dragging, stageAt]);

  function start(event: PointerEvent<HTMLSpanElement>, deal: Deal) {
    if (!enabled || !event.isPrimary || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { deal, pointer: event.pointerId, x: event.clientX, y: event.clientY, active: false };
  }

  function track(event: PointerEvent<HTMLSpanElement>) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (!current.active && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return;
    current.active = true;
    current.x = event.clientX;
    current.y = event.clientY;
    setPosition({ x: current.x, y: current.y, stage: stageAt(current.x, current.y),
      name: companies.get(current.deal.company_id)?.name ?? 'Affär' });
  }

  function stop(event: PointerEvent<HTMLSpanElement>, drop: boolean) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    setPosition(null);
    if (!drop || !current.active || !enabled) return;
    const destination = stageAt(event.clientX, event.clientY);
    if (destination && destination !== current.deal.stage) move(current.deal, destination);
  }

  return <>
    {writable && <p className="sponsor-muted">Dra i kortets handtag eller välj ett stadium och tryck på Flytta.</p>}
    {data.deals.length === 0 && <p>Inga affärer ännu. Lägg till ett företag under Företag och skapa en affär där.</p>}
    <div className="sponsor-board" ref={board} aria-label="Pipeline per stadium" tabIndex={0}>
      {data.stages.map(stage => {
        const deals = data.deals.filter(deal => deal.stage === stage.stage);
        return <section key={stage.stage} className={position?.stage === stage.stage ? 'sponsor-column is-target' : 'sponsor-column'}
          data-sponsor-stage={stage.stage} aria-label={stage.label}>
          <h2>{stage.label} <span>{deals.length}</span></h2>
          {deals.length === 0 && <p className="sponsor-muted">Inga affärer</p>}
          {deals.map(deal => {
            const company = companies.get(deal.company_id);
            const destination = destinations[deal.id];
            return <article className="sponsor-deal" key={deal.id}>
              <div className="sponsor-row">
                <button type="button" className="sponsor-link" onClick={() => open(deal.company_id, deal.id)}>{company?.name ?? 'Företag'}</button>
                {writable && <span className="sponsor-grip" title="Dra affären" aria-hidden="true"
                  onPointerDown={event => start(event, deal)} onPointerMove={track}
                  onPointerUp={event => stop(event, true)} onPointerCancel={event => stop(event, false)}
                  onLostPointerCapture={event => stop(event, false)}>⠿</span>}
              </div>
              {deal.package_id && <span>{packages.get(deal.package_id)?.name}</span>}
              {deal.cash_ore > 0 && <span>{formatMoney(deal.cash_ore)}</span>}
              {deal.next_step && <p>{deal.next_step}{deal.next_step_due && <small>{formatTime(deal.next_step_due)}</small>}</p>}
              {writable && <div className="sponsor-move">
                <label><span className="sr-only">Nytt stadium för {company?.name ?? 'affären'}</span>
                  <select value={destination === deal.stage ? '' : destination ?? ''} disabled={busy}
                    onChange={event => setDestinations(current => ({ ...current, [deal.id]: event.target.value as DealStage }))}>
                    <option value="">Välj stadium</option>
                    {data.stages.filter(target => target.stage !== deal.stage).map(target => <option key={target.stage} value={target.stage}>{target.label}</option>)}
                  </select>
                </label>
                <button type="button" disabled={busy || !destination || destination === deal.stage}
                  onClick={() => destination && move(deal, destination)}>Flytta</button>
              </div>}
            </article>;
          })}
        </section>;
      })}
    </div>
    {position && <div className="sponsor-drag-preview" aria-hidden="true" style={{ left: position.x + 14, top: position.y + 14 }}>{position.name}</div>}
  </>;
}
