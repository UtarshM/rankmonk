'use client';

import { useEffect, useState } from 'react';

/** Rank Monk's Google service account email to add in Search Console, or null when not set up. */
export function useGscServiceEmail() {
  const [state, setState] = useState<{ loading: boolean; email: string | null }>({ loading: true, email: null });
  useEffect(() => {
    let alive = true;
    fetch('/api/gsc/config')
      .then((r) => r.json())
      .then((d) => alive && setState({ loading: false, email: d?.serviceEmail || null }))
      .catch(() => alive && setState({ loading: false, email: null }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
