import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** Pure preference resolution: explicit user choice overrides OS setting; null/undefined follows OS. */
export function isMotionReduced(pref: boolean | null | undefined, osMatches: boolean): boolean {
  return pref ?? osMatches;
}

export function useOsReducedMotion(): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(QUERY).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(QUERY);
    const onChange = () => setMatches(mq.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return matches;
}

export function useReducedMotion(): boolean {
  const osMatches = useOsReducedMotion();
  const [domReduced, setDomReduced] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('reduce-motion'),
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setDomReduced(root.classList.contains('reduce-motion'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return domReduced || osMatches;
}
