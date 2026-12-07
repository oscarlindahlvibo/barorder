import type { AdminClient } from './client';
import type { Row, Schema, TableName } from './database.types';

/** Läsgränssnitt för grundschemat. RLS avgör åtkomst; inga public-fallbacks. */
export function repository<S extends Schema>(client: AdminClient, schema: S) {
  return {
    async list<T extends TableName<S>>(table: T, options: {
      eventId?: string; signal?: AbortSignal; limit?: number;
    } = {}): Promise<Row<S, T>[]> {
      let query = client.schema(schema).from(table).select('*').limit(options.limit ?? 50);
      if (options.eventId) query = query.filter('event_id', 'eq', options.eventId);
      if (options.signal) query = query.abortSignal(options.signal);
      const { data, error } = await query;
      if (error) throw new Error('Data kunde inte hämtas. Kontrollera anslutning och behörighet.');
      // Supabase tappar sambandet mellan generiska schema-/tabellnycklar vid select('*').
      return (data ?? []) as unknown as Row<S, T>[];
    },
  };
}
