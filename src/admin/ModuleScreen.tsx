import { useEffect, useState } from 'react';
import { useAdminAuth } from './auth-context';
import type { AdminModule } from './modules';
import { repository } from './data/repository';
import type { Permissions } from './usePermissions';
import { SponsorScreen } from './sponsors/SponsorScreen';
import { StaffModule } from './staff/StaffModule';
import { TicketScreen } from './tickets/TicketScreen';
import { TruckScreen } from './trucks/TruckScreen';

type Props = { module: AdminModule; eventId: string | null; permissions: Permissions };

export function ModuleScreen(props: Props) {
  if (props.module.id === 'sponsorer') {
    return props.eventId
      ? <SponsorScreen eventId={props.eventId} permissions={props.permissions} />
      : <section className="admin-card"><h1>Sponsorer</h1><p>Välj ett event för att arbeta med sponsorer.</p></section>;
  }
  if (props.module.id === 'funktionarer') {
    return props.eventId
      ? <StaffModule eventId={props.eventId} permissions={props.permissions} />
      : <section className="admin-card"><h1>Funktionärer</h1><p>Välj ett event för att arbeta med funktionärer.</p></section>;
  }
  if (props.module.id === 'biljetter' || props.module.id === 'truckar') {
    if (!props.eventId) return <section className="admin-card"><h1>{props.module.title}</h1><p>Välj ett event för att fortsätta.</p></section>;
    return props.module.id === 'biljetter'
      ? <TicketScreen eventId={props.eventId} permissions={props.permissions} />
      : <TruckScreen eventId={props.eventId} permissions={props.permissions} />;
  }
  return <ModulePlaceholder {...props} />;
}

function ModulePlaceholder({ module, eventId, permissions }: Props) {
  const { client } = useAdminAuth();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; count: number; error: boolean } | null>(null);
  const key = `${module.id}:${eventId}:${attempt}`;
  const source = module.id === 'innehall' ? 'cms' : module.id === 'bar' && permissions.can('bar.kitchen.read') ? 'bar' : null;
  useEffect(() => {
    if (!source || !eventId) return;
    const controller = new AbortController();
    const options = { eventId, signal: controller.signal, limit: 51 };
    const request = source === 'cms' ? repository(client, 'cms').list('news_articles', options)
      : repository(client, 'bar').list('kitchen_orders', options);
    void request.then(rows => {
      if (!controller.signal.aborted) setState({ key, count: rows.length, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ key, count: 0, error: true });
    });
    return () => controller.abort();
  }, [client, source, eventId, key]);
  const current = state?.key === key ? state : null;
  return <section className="admin-card"><span className="admin-badge">Under uppbyggnad</span><h1>{module.title}</h1><p>{module.description}</p>
    {!eventId ? <p role="status">Välj ett event för att arbeta med eventets uppgifter.</p>
      : !source ? <p>Modulens arbetsvy är inte ansluten ännu. Här finns inga redigeringsfunktioner.</p>
      : !current ? <p role="status">Hämtar översikt…</p>
      : current.error ? <div role="alert"><p>Översikten kunde inte hämtas. Kontrollera anslutning och behörighet.</p><button onClick={() => setAttempt(v => v + 1)}>Försök igen</button></div>
      : current.count === 0 ? <p>Inga synliga poster för det valda eventet ännu.</p>
      : <p>{current.count > 50 ? 'Fler än 50' : current.count} synliga poster finns. Den fullständiga arbetsvyn kommer senare.</p>}
  </section>;
}
