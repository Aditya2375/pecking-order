import type { ErrorResponse, OkResponse, StateResponse } from '../shared/api';
import type { BoardId } from '../shared/const';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error('No connection. Check your network and try again.');
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON body
  }
  if (!res.ok) {
    const staleDay = res.status === 409 && typeof data === 'object' && data !== null && String((data as ErrorResponse).message).includes('Reloading');
    if (staleDay) window.setTimeout(() => window.location.reload(), 1200);
    const msg = typeof data === 'object' && data !== null && 'message' in data ? String((data as ErrorResponse).message) : 'Something went wrong. Try again.';
    throw new Error(msg);
  }
  return data as T;
}

const post = <T,>(path: string, body: unknown) =>
  call<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const getState = (board: BoardId) => call<StateResponse>(`/api/state?board=${board}`);
export const sendOrder = (board: BoardId, day: number, order: number[]) => post<OkResponse>('/api/submit', { board, day, order });
export const sendHint = (board: BoardId, day: number, text: string) => post<OkResponse>('/api/hint', { board, day, text });
export const voteHint = (board: BoardId, day: number, id: string) => post<OkResponse>('/api/vote', { board, day, id });
export const reportHint = (board: BoardId, day: number, id: string) => post<OkResponse>('/api/report', { board, day, id });
export const sendShare = (board: BoardId) => post<OkResponse>('/api/share', { board });
