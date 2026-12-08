import './index.css';
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { navigateTo } from '@devvit/web/client';
import type { Attempt, HintView, StateResponse, Stats } from '../shared/api';
import { BOARDS, HINT_MAX, type BoardId } from '../shared/const';
import { getState, reportHint, sendHint, sendOrder, sendShare, voteHint } from './api';
import { Chain, Mark, Tries, useCountdown } from './bits';

// Keep in sync with index.css: slot height 54px + 8px gap.
const ROW_H = 62;

function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 3400);
  }, []);
  return { msg, show };
}

function move(order: number[], from: number, to: number): number[] {
  if (from === to || from < 0 || from >= order.length || to < 0 || to >= order.length) return order;
  const next = order.slice();
  const [c] = next.splice(from, 1);
  if (c === undefined) return order;
  next.splice(to, 0, c);
  return next;
}

const clampY = (y: number, size: number) => Math.max(0, Math.min((size - 1) * ROW_H, y));

function Board({
  cards,
  order,
  size,
  marks,
  disabled,
  onMove,
}: {
  cards: string[];
  order: number[];
  size: number;
  marks: boolean[];
  disabled: boolean;
  onMove: (from: number, to: number) => void;
}) {
  const [dragCard, setDragCard] = useState<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [grabbed, setGrabbed] = useState<number | null>(null); // keyboard-grabbed card
  const [live, setLive] = useState('');
  const dragRef = useRef<{ startY: number; baseTop: number; card: number } | null>(null);

  // green stays reserved for 'In place' feedback, so no card uses it
  const palette = ['a', 'b', 'c'];

  const onPointerDown = (pos: number, e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.pointerType === 'touch' && !(e.target as HTMLElement).closest('.grab')) return;
    const card = order[pos];
    if (card === undefined) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, baseTop: pos * ROW_H, card };
    setDragCard(card);
    setDragY(pos * ROW_H);
    setGrabbed(null);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const y = clampY(d.baseTop + (e.clientY - d.startY), size);
    setDragY(y);
    const cur = order.indexOf(d.card);
    const target = Math.round(y / ROW_H);
    if (cur !== -1 && target !== cur) onMove(cur, target);
  };

  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragCard(null);
  };

  const onKeyDown = (card: number, pos: number, e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    // let the arrow buttons keep their native keyboard activation
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      const next = grabbed === card ? null : card;
      setGrabbed(next);
      setLive(next === null ? `${cards[card]} placed at position ${pos + 1}.` : `${cards[card]} picked up. Use the arrow keys, then space to place it.`);
    } else if (grabbed === card && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const to = pos + (e.key === 'ArrowUp' ? -1 : 1);
      if (to >= 0 && to < size) {
        onMove(pos, to);
        setLive(`${cards[card]} moved to position ${to + 1}.`);
      }
    } else if (e.key === 'Escape' && grabbed === card) {
      setGrabbed(null);
      setLive(`${cards[card]} placed at position ${pos + 1}.`);
    }
  };

  return (
    <div className="board" style={{ height: size * ROW_H - 8 }} role="list" aria-label="Card order, first place at the top">
      <span className="sr" aria-live="polite">
        {live}
      </span>
      {order.map((card, pos) => {
        const name = cards[card] ?? '';
        const isDrag = dragCard === card;
        const isGrab = grabbed === card;
        return (
          <div
            key={card}
            role="listitem"
            tabIndex={0}
            className={`slot${isDrag ? ' dragging' : ''}${isGrab ? ' grabbed' : ''}${marks[pos] ? ' marked' : ''}`}
            style={{
              top: isDrag ? dragY : pos * ROW_H,
              ['--k' as string]: `var(--${palette[card % palette.length]})`,
              ['--kt' as string]: palette[card % palette.length] === 'c' ? 'var(--ink)' : 'var(--paper)',
              zIndex: isDrag ? 3 : undefined,
            }}
            aria-label={`${name}, position ${pos + 1} of ${size}. Press space to pick it up.`}
            onPointerDown={(e) => onPointerDown(pos, e)}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={(e) => onKeyDown(card, pos, e)}
          >
            <span className="grab" aria-hidden="true">
              <span className="rank">{pos + 1}</span>
              <span className="grip">⠿</span>
            </span>
            <span className="cardname">{name}</span>
            {marks[pos] && <span className="keep">In place</span>}
            <span className="mvs">
              <button
                className="mv"
                aria-label={`Move ${name} up`}
                disabled={disabled || pos === 0}
                onClick={() => {
                  onMove(pos, pos - 1);
                  setLive(`${name} moved to position ${pos}.`);
                }}
              >
                ▲
              </button>
              <button
                className="mv"
                aria-label={`Move ${name} down`}
                disabled={disabled || pos === size - 1}
                onClick={() => {
                  onMove(pos, pos + 1);
                  setLive(`${name} moved to position ${pos + 2}.`);
                }}
              >
                ▼
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function AttemptLog({ attempts, cards, size }: { attempts: Attempt[]; cards: string[]; size: number }) {
  if (attempts.length === 0) return null;
  return (
    <section className="alog" aria-label="Your tries so far">
      <h3>Your tries</h3>
      <ol>
        {attempts.map((a, i) => {
          const n = a.correct.filter(Boolean).length;
          return (
            <li key={i}>
              <details>
                <summary>
                  <span className="an">Try {i + 1}</span>
                  <span className="asq" role="img" aria-label={`${n} of ${size} cards in the right place`}>
                    {a.correct.map((ok, j) => (
                      <i key={j} className={ok ? 'on' : ''} />
                    ))}
                  </span>
                  <span className="ac">
                    {n}/{size}
                  </span>
                </summary>
                <ol className="aord">
                  {a.order.map((card, pos) => (
                    <li key={pos} className={a.correct[pos] ? 'ok' : ''}>
                      <span className="ap">{pos + 1}</span>
                      {cards[card]}
                      {a.correct[pos] ? <span className="tick">✓</span> : null}
                    </li>
                  ))}
                </ol>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Hints({
  hints,
  canHint,
  busy,
  onAdd,
  onVote,
  onReport,
}: {
  hints: HintView[];
  canHint: boolean;
  busy: boolean;
  onAdd: (text: string) => Promise<void>;
  onVote: (id: string) => Promise<void>;
  onReport: (id: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const topId = hints.length > 0 && (hints[0]?.votes ?? 0) > 0 ? hints[0]?.id : null;
  return (
    <div className="hints">
      <h3>Community hints</h3>
      {hints.length === 0 && <p className="hint">Nobody has cracked it and left a hint yet. Maybe that is you.</p>}
      <ul className="reasons">
        {hints.map((h) => (
          <li key={h.id}>
            <span className="txt">
              {h.id === topId && <span className="badge">Top hint</span>}
              {h.text}
            </span>
            <span className="by">{h.mine ? 'you' : `u/${h.by}`}</span>
            <button
              className="up"
              aria-pressed={h.voted}
              aria-label={`Upvote hint: ${h.text}`}
              disabled={h.mine || h.voted || busy}
              onClick={() => void onVote(h.id)}
            >
              ▲ {h.votes}
            </button>
            {!h.mine && (
              <button className="flag" aria-label={`Report hint: ${h.text}`} onClick={() => void onReport(h.id)}>
                Report
              </button>
            )}
          </li>
        ))}
      </ul>
      {canHint && (
        <form
          className="add"
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (t.length < 4) return;
            void onAdd(t).then(() => setText(''));
          }}
        >
          <input
            value={text}
            maxLength={HINT_MAX}
            onChange={(e) => setText(e.target.value)}
            placeholder="Leave one hint for those still playing"
            aria-label="Your hint"
          />
          <button className="small" type="submit" disabled={busy || text.trim().length < 4}>
            Share
          </button>
        </form>
      )}
      {canHint && <p className="foot">One hint per player, no card names. The best ones float to the top.</p>}
    </div>
  );
}

function Histo({ stats, myTries, solved }: { stats: Stats; myTries: number; solved: boolean }) {
  const max = Math.max(1, ...stats.solved, stats.failed);
  const bars = [
    ...stats.solved.map((n, i) => ({ label: `${i + 1}`, n, mine: solved && myTries === i + 1 })),
    { label: 'X', n: stats.failed, mine: !solved },
  ];
  const desc = bars.map((b) => `${b.label === 'X' ? 'missed' : `in ${b.label}`}: ${b.n}`).join(', ');
  return (
    <div className="histo-wrap">
      <h3>How everyone did</h3>
      <div className="histo" role="img" aria-label={`${stats.players} players today, ${desc}`}>
        {bars.map((b) => (
          <div key={b.label} className={`bar${b.mine ? ' mine' : ''}`}>
            <span className="bn">{b.n}</span>
            <i style={{ height: `${Math.max(4, (b.n / max) * 100)}%` }} />
            <span className="bl">{b.label}</span>
          </div>
        ))}
      </div>
      <p className="foot">
        {stats.players} {stats.players === 1 ? 'player' : 'players'} so far. Tries along the bottom, players up the side. X means it got away.
      </p>
    </div>
  );
}

function Leaders({ s }: { s: StateResponse }) {
  if (s.leaders.length === 0) return null;
  return (
    <div className="leaders">
      <h3>First to crack it</h3>
      <ol>
        {s.leaders.map((l, i) => (
          <li key={`${l.by}-${l.ts}`}>
            <span className="lp">{i + 1}</span>
            <span className="ln">u/{l.by}</span>
            <span className="lt">
              in {l.tries} {l.tries === 1 ? 'try' : 'tries'}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Result({
  s,
  shared,
  copied,
  onCopy,
  onShare,
  hintActions,
  busy,
}: {
  s: StateResponse;
  shared: boolean;
  copied: boolean;
  onCopy: () => void;
  onShare: () => void;
  hintActions: { add: (t: string) => Promise<void>; vote: (id: string) => Promise<void>; report: (id: string) => Promise<void> };
  busy: boolean;
}) {
  const left = useCountdown(s.resetInMs);
  const solved = s.status === 'solved';
  const tries = s.attempts.length;
  const cfg = BOARDS[s.board];
  return (
    <div className="reveal">
      <p className="tag">
        Pecking Order {cfg.label} #{s.day} · {solved ? 'solved' : 'revealed'}
      </p>
      <h1 className="tier">{solved ? 'Cracked it' : 'So close'}</h1>
      <p className="hint">
        {solved ? `You found the hidden order in ${tries} ${tries === 1 ? 'try' : 'tries'}.` : 'The order got away today. Here is what it was.'}
      </p>
      {s.reveal && (
        <div className="rule">
          <p className="ruleline">
            The rule: <b>{s.reveal.rule}</b>
          </p>
          <ol className="ord">
            {s.reveal.order.map((card, pos) => (
              <li key={pos}>
                <span className="rk">{pos + 1}</span>
                <span className="cn">{s.cards[card]}</span>
                <span className="vl">{s.reveal?.vals[card] ?? ''}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="stats">
        <div className="stat">
          <b>{s.streak}</b>
          <span>Day streak</span>
        </div>
        <div className="stat">
          <b>
            {s.solvedTotal}/{s.played}
          </b>
          <span>Cracked</span>
        </div>
        <div className="stat">
          <b>{s.rank.name}</b>
          <span>{s.rank.nextName ? `${Math.max(0, (s.rank.nextAt ?? 0) - s.rank.solvedTotal)} to ${s.rank.nextName}` : 'Top rank'}</span>
        </div>
      </div>
      {s.share && (
        <div className="sharebox">
          <code className="shareline">{s.share}</code>
          <button className="small" onClick={onCopy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      <Histo stats={s.stats} myTries={tries} solved={solved} />
      <Leaders s={s} />
      {s.hints && <Hints hints={s.hints} canHint={s.canHint} busy={busy} onAdd={hintActions.add} onVote={hintActions.vote} onReport={hintActions.report} />}
      <div className="ctas">
        {s.postId && !shared && (
          <button className="cta" onClick={onShare}>
            Post my result as a comment
          </button>
        )}
        {shared && <p className="hint">Posted. See you in the comments.</p>}
        {s.postId && (
          <button className="cta alt" onClick={() => navigateTo(`https://www.reddit.com/comments/${s.postId?.replace('t3_', '')}`)}>
            Open the discussion
          </button>
        )}
      </div>
      {s.recap && (
        <p className="recap">
          Yesterday on {cfg.label}, #{s.recap.day}: {s.recap.solved ? `cracked in ${s.recap.tries}` : 'it got away from you'}.
        </p>
      )}
      <p className="next">New puzzle in {left}. Come back to keep your streak.</p>
    </div>
  );
}

function BoardTabs({ board, states, onPick }: { board: BoardId; states: Partial<Record<BoardId, StateResponse>>; onPick: (b: BoardId) => void }) {
  return (
    <div className="btabs" role="tablist" aria-label="Boards">
      {(Object.keys(BOARDS) as BoardId[]).map((b) => {
        const st = states[b];
        const done = st && st.status !== 'playing';
        return (
          <button key={b} role="tab" aria-selected={board === b} className={`btab${board === b ? ' on' : ''}`} onClick={() => onPick(b)}>
            {BOARDS[b].label}
            <span className="bsub">
              {BOARDS[b].size} cards · {BOARDS[b].tries} tries{done ? ' · done' : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Game() {
  const [board, setBoard] = useState<BoardId>('std');
  const [states, setStates] = useState<Partial<Record<BoardId, StateResponse>>>({});
  const [orders, setOrders] = useState<Partial<Record<BoardId, number[]>>>({});
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [shared, setShared] = useState<Partial<Record<BoardId, boolean>>>({});
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  const s = states[board] ?? null;
  const order = orders[board] ?? [];

  const load = useCallback((b: BoardId) => {
    getState(b)
      .then((st) => {
        setStates((prev) => ({ ...prev, [b]: st }));
        setOrders((prev) => ({ ...prev, [b]: Array.from({ length: st.size }, (_, i) => i) }));
      })
      .catch((e: unknown) => setErr(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  useEffect(() => {
    load('std');
  }, [load]);

  const pick = useCallback(
    (b: BoardId) => {
      setBoard(b);
      setCopied(false);
      if (!states[b]) load(b);
    },
    [states, load]
  );

  // Roll into the next puzzle when the clock runs out.
  useEffect(() => {
    if (!s) return;
    const t = window.setTimeout(() => window.location.reload(), s.resetInMs + 2000);
    return () => window.clearTimeout(t);
  }, [s]);

  const onMove = useCallback(
    (from: number, to: number) => {
      setOrders((prev) => ({ ...prev, [board]: move(prev[board] ?? [], from, to) }));
    },
    [board]
  );

  const marks = useMemo(() => {
    const m = new Array<boolean>(s?.size ?? 0).fill(false);
    if (!s) return m;
    for (const a of s.attempts) {
      a.correct.forEach((ok, pos) => {
        if (ok && a.order[pos] === order[pos]) m[pos] = true;
      });
    }
    return m;
  }, [s, order]);

  const submit = useCallback(async () => {
    if (!s || pending) return;
    setPending(true);
    try {
      const r = await sendOrder(board, s.day, order);
      setStates((prev) => ({ ...prev, [board]: r.state }));
      const last = r.state.attempts[r.state.attempts.length - 1];
      if (r.state.status === 'solved') toast.show('Cracked it.');
      else if (r.state.status === 'failed') toast.show('Out of tries. The rule is revealed below.');
      else if (last) toast.show(`${last.correct.filter(Boolean).length} of ${r.state.size} in the right place.`);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Could not save that try');
    } finally {
      setPending(false);
    }
  }, [s, board, order, pending, toast]);

  const wrap = useCallback(
    async (fn: () => Promise<{ state: StateResponse }>) => {
      const r = await fn();
      setStates((prev) => ({ ...prev, [board]: r.state }));
    },
    [board]
  );

  const hintActions = useMemo(
    () => ({
      add: async (t: string) => {
        if (!s) return;
        try {
          await wrap(() => sendHint(board, s.day, t));
          toast.show('Hint shared. Thanks.');
        } catch (e) {
          toast.show(e instanceof Error ? e.message : 'Could not share that hint');
          throw e;
        }
      },
      vote: async (id: string) => {
        if (!s) return;
        await wrap(() => voteHint(board, s.day, id)).catch(() => undefined);
      },
      report: async (id: string) => {
        if (!s) return;
        await wrap(() => reportHint(board, s.day, id))
          .then(() => toast.show('Thanks. Reports hide a hint after a few flags.'))
          .catch(() => undefined);
      },
    }),
    [wrap, toast, s, board]
  );

  if (err) {
    return (
      <div className="app">
        <div className="center">
          <Mark t="Pecking Order" size={40} />
          <p>{err}</p>
          <button
            className="cta"
            style={{ maxWidth: 240 }}
            onClick={() => {
              setErr(null);
              load(board);
            }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!s) {
    return (
      <div className="app" aria-busy="true">
        <div className="top">
          <Mark t="Pecking Order" size={26} />
        </div>
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
    );
  }

  const playing = s.status === 'playing';
  const size = s.size;
  return (
    <div className="app">
      <header className="top">
        <Mark t="Pecking Order" size={26} />
        <div className="meta">
          <span>
            #{s.day} · {s.dateLabel}
          </span>
          <span className="rankchip" title={`${s.rank.solvedTotal} days solved${s.rank.nextName ? `, ${Math.max(0, (s.rank.nextAt ?? 0) - s.rank.solvedTotal)} to ${s.rank.nextName}` : ''}`}>
            {s.rank.name}
          </span>
          {s.streak > 0 && <Chain n={s.streak} />}
        </div>
      </header>
      <BoardTabs board={board} states={states} onPick={pick} />
      <Tries used={s.attempts.length} max={s.maxAttempts} done={!playing} />
      <main className="stage">
        {playing ? (
          <>
            <div>
              <h1 className="q">One rule orders these {size === 6 ? 'six' : 'seven'}.</h1>
              <p className="hint">
                Drag the cards, or use the arrows. Green means that spot held the right card on a past try.
                {board === 'xpt' ? ' Expert: no nudge clue here.' : ''}
              </p>
            </div>
            <Board cards={s.cards} order={order} size={size} marks={marks} disabled={pending} onMove={onMove} />
            <button className="cta" disabled={pending} onClick={() => void submit()}>
              Lock it in · try {Math.min(s.attempts.length + 1, s.maxAttempts)} of {s.maxAttempts}
            </button>
            {(s.theme || s.nudge) && (
              <section className="clues" aria-label="Clues">
                {s.theme && (
                  <p className="clue">
                    <b>Theme</b>
                    {s.theme}
                  </p>
                )}
                {s.nudge && (
                  <p className="clue alt">
                    <b>Nudge</b>
                    {s.nudge}
                  </p>
                )}
              </section>
            )}
            <AttemptLog attempts={s.attempts} cards={s.cards} size={size} />
            {s.hints ? (
              <Hints hints={s.hints} canHint={s.canHint} busy={pending} onAdd={hintActions.add} onVote={hintActions.vote} onReport={hintActions.report} />
            ) : (
              <p className="hint-lock">Community hints unlock after your second try.</p>
            )}
          </>
        ) : (
          <Result
            s={s}
            shared={Boolean(shared[board])}
            copied={copied}
            busy={pending}
            hintActions={hintActions}
            onCopy={() => {
              if (!s.share) return;
              navigator.clipboard
                .writeText(s.share)
                .then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 2000);
                })
                .catch(() => toast.show('Copy did not work here. Long-press the line to select it.'));
            }}
            onShare={() => {
              setShared((prev) => ({ ...prev, [board]: true }));
              sendShare(board)
                .then(() => toast.show('Posted to the comments.'))
                .catch((e: unknown) => {
                  setShared((prev) => ({ ...prev, [board]: false }));
                  toast.show(e instanceof Error ? e.message : 'Could not post');
                });
            }}
          />
        )}
      </main>
      {toast.msg && (
        <div className="toast" role="status">
          {toast.msg}
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Game />
  </StrictMode>
);
