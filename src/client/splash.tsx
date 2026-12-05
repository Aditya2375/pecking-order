import './index.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import type { StateResponse } from '../shared/api';
import { getState } from './api';
import { Chain } from './bits';

function Splash() {
  const [s, setS] = useState<StateResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    getState('std')
      .then(setS)
      .catch((e: unknown) => setErr(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  const finished = s ? s.status !== 'playing' : false;
  const label = !s ? "Play today's puzzle" : finished ? 'See my result' : s.attempts.length > 0 ? 'Keep going' : "Play today's puzzle";
  return (
    <div className="app splash">
      <div className="hero">
        <div className="wordmark">
          <span className="mark xl" data-t="Pecking">
            Pecking
          </span>
          <span className="mark xl two" data-t="Order">
            Order
          </span>
        </div>
        <p className="sub">One hidden rule, two boards every day. Six cards on Standard, seven on Expert.</p>
        <div className="scatter" aria-hidden="true">
          {s
            ? s.cards.map((c, i) => (
                <span key={i} className="chip2" style={{ ['--r' as string]: `${((i * 137) % 13) - 6}deg` }}>
                  {c}
                </span>
              ))
            : Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="chip2 sk">
                  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                </span>
              ))}
        </div>
      </div>
      <div className="hero">
        {s && (
          <p className="tag">
            Pecking Order #{s.day} · {s.dateLabel} ·{' '}
            <span style={{ whiteSpace: 'nowrap' }}>
              {s.stats.players} {s.stats.players === 1 ? 'player' : 'players'}
            </span>
          </p>
        )}
        {err ? (
          <p className="hint">{err}</p>
        ) : (
          <p className="hint">
            Every card belongs in one spot. Each try tells you which spots you nailed, but not why they belong there.
            Crack the rule, leave a hint for the flock, and climb from Egg to Apex.
          </p>
        )}
      </div>
      <div className="ctas">
        <button className="cta" onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}>
          {label}
        </button>
        <p className="next">
          {s && s.streak > 0 ? (
            <>
              <Chain n={s.streak} /> {s.streak} day streak.{' '}
            </>
          ) : null}
          {s ? <span className="rankchip">{s.rank.name}</span> : null} New puzzle every day.
        </p>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
