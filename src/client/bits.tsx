import { useEffect, useState } from 'react';

/** Riso wordmark: the ::after plate reads the text from data-t, so keep them identical. */
export function Mark({ t, size }: { t: string; size?: number }) {
  return (
    <span className="mark" data-t={t} style={size ? { fontSize: size } : undefined}>
      {t}
    </span>
  );
}

export function Chain({ n }: { n: number }) {
  const shown = Math.min(n, 7);
  return (
    <span className="chain" aria-label={`${n} day streak`}>
      {Array.from({ length: 7 }, (_, i) => (
        <i key={i} className={i < shown ? '' : 'off'} />
      ))}
    </span>
  );
}

/** One dot per try: used dots are inked, the next one glows. */
export function Tries({ used, max, done }: { used: number; max: number; done?: boolean }) {
  return (
    <div
      className="tries"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(used, max)}
      aria-label={`${Math.min(used, max)} of ${max} tries used`}
    >
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`try${i < used ? ' used' : ''}${i === used ? ' now' : ''}`} />
      ))}
      <span className="try-label">
        {done ? `${Math.min(used, max)} of ${max} tries` : used >= max ? 'No tries left' : `Try ${used + 1} of ${max}`}
      </span>
    </div>
  );
}

export function useCountdown(ms: number): string {
  const [left, setLeft] = useState(ms);
  useEffect(() => {
    const t0 = Date.now();
    const id = window.setInterval(() => setLeft(Math.max(0, ms - (Date.now() - t0))), 15_000);
    return () => window.clearInterval(id);
  }, [ms]);
  const mins = Math.max(0, Math.ceil(left / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
