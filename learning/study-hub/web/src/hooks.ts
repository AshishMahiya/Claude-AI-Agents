import { useEffect, useState } from "react";

interface AsyncState<T> {
  data?: T;
  error?: string;
  loading: boolean;
}

/** Loads data when `deps` change. Ignores results from requests that were superseded. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<AsyncState<T>>({ loading: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ data: current.data, loading: true }));

    load().then(
      (data) => {
        if (!cancelled) setState({ data, loading: false });
      },
      (err: unknown) => {
        if (!cancelled) setState({ loading: false, error: err instanceof Error ? err.message : String(err) });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [...deps, version]);

  return { ...state, reload: () => setVersion((v) => v + 1) };
}
