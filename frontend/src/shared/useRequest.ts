import { useEffect, useRef, useState } from "react";

export interface RequestState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
}

/**
 * Запрос к API, который перезапускается при смене ключа.
 * Предыдущий ответ остаётся на экране, пока идёт новый запрос, чтобы сцена не мигала.
 */
export function useRequest<T>(
  key: string | null,
  run: (signal: AbortSignal) => Promise<T>,
  delay = 30,
): RequestState<T> {
  const runRef = useRef(run);
  runRef.current = run;
  const [state, setState] = useState<RequestState<T>>({ data: null, error: null, loading: false });

  useEffect(() => {
    if (key === null) {
      setState({ data: null, error: null, loading: false });
      return;
    }
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true }));
    const timer = window.setTimeout(() => {
      runRef
        .current(controller.signal)
        .then((data) => setState({ data, error: null, loading: false }))
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          setState((previous) => ({ data: previous.data, error, loading: false }));
        });
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, delay]);

  return state;
}
