import { useEffect, useState } from 'react';
import { errorText } from './errors';
export function useLoad<T>(loader: () => Promise<T>, version: number): { data?: T; error?: string; loading: boolean } {
  const [state, setState] = useState<{ data?: T; error?: string; version: number }>({ version: -1 });
  useEffect(() => {
    let live = true;
    void loader().then(data => { if (live) setState({ data, version }); }).catch(error => { if (live) setState({ error: errorText(error), version }); });
    return () => { live = false; };
  }, [loader, version]);
  return { ...state, loading: state.version !== version };
}
