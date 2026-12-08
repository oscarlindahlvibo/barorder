import { useCallback, useState } from 'react';
import type { TicketRepository } from './repository';
import { orderStatus, time, useResource } from './model';
import { CameraInput } from './CameraInput';
import { PositionCard } from './controls';
function Lookup({ repo, id, code }: { repo: TicketRepository; id: string; code: string }) {
  const load = useCallback((signal: AbortSignal) => repo.lookup(id, code, signal), [repo, id, code]);
  const resource = useResource(load);
  return <section aria-label="Sökresultat">
    {resource.loading && <p role="status">Söker biljett…</p>}
    {resource.error && <p role="alert">{resource.error}</p>}
    <button onClick={resource.reload}>Uppdatera sökresultat</button>
    {resource.data && !resource.data.orders.length && <p>Ingen order hittades. Kontrollera nummer och valt Pretix-event.</p>}
    {resource.data?.orders.map(order => <article className="ticket-panel" key={order.id}><h3>Order {order.pretix_order_id}</h3>
      <p>{orderStatus[order.status_code]}{order.testmode ? ' · TESTORDER' : ''}{order.require_approval ? ' · Väntar på godkännande i Pretix' : ''}</p>
      <p>Senast ändrad i Pretix: {time(order.pretix_last_modified)}</p>
      {resource.data?.positions.filter(p => p.order_id === order.id).map(p => <PositionCard key={p.id} position={p} />)}
      {!resource.data?.positions.some(p => p.order_id === order.id) && <p>Inga synliga biljettpositioner.</p>}
    </article>)}
  </section>;
}
export function CheckinView({ repo, id }: { repo: TicketRepository; id: string }) {
  const [input, setInput] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const scanned = useCallback((value: string) => {
    if (!/^[A-Z0-9]{1,32}$/i.test(value.trim())) { setError('Koden kan inte slås upp här. Ange ordernummer eller numeriskt biljett-ID. Pretix QR-hemligheter hanteras i pretixSCAN.'); return; }
    setError(''); setInput(value.trim()); setCode(value.trim());
  }, []);
  return <section><h2>Incheckningsunderlag</h2>
    <p>Detta är en läsvy av senaste synk, inte ett giltighetsbeslut vid grinden. Registrera in- och utpassage i pretixSCAN. Inchecknings-API saknas i admin.</p>
    <form onSubmit={event => { event.preventDefault(); scanned(input); }} className="ticket-filters">
      <label>Biljett-ID eller ordernummer<input value={input} onChange={event => setInput(event.target.value)} autoComplete="off" autoCapitalize="characters" maxLength={100} required /></label><button>Sök biljett</button>
    </form>
    <p>Textskanner och kamera kan läsa ordernummer eller numeriskt biljett-ID. QR-biljettens hemlighet lagras inte i läsmodellen.</p>
    <CameraInput onCode={scanned} />{error && <p role="alert">{error}</p>}
    {code && <Lookup key={code} repo={repo} id={id} code={code} />}
  </section>;
}
