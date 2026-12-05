import type { Store } from './service';

/** In-memory stand-in for Redis, used by tests and the local preview. */
export function memStore(): Store & { dump(): Record<string, unknown>; clear(): void } {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const h = (key: string) => {
    let m = hashes.get(key);
    if (!m) {
      m = new Map();
      hashes.set(key, m);
    }
    return m;
  };
  return {
    get: async (key) => strings.get(key),
    incrBy: async (key, v) => {
      const n = Number(strings.get(key) ?? 0) + v;
      strings.set(key, String(n));
      return n;
    },
    expire: async () => undefined,
    hGet: async (key, f) => hashes.get(key)?.get(f),
    hGetAll: async (key) => Object.fromEntries(hashes.get(key) ?? []),
    hMGet: async (key, fs) => fs.map((f) => hashes.get(key)?.get(f) ?? null),
    hSet: async (key, fv) => {
      const m = h(key);
      let added = 0;
      for (const [f, v] of Object.entries(fv)) {
        if (!m.has(f)) added++;
        m.set(f, v);
      }
      return added;
    },
    hSetNX: async (key, f, v) => {
      const m = h(key);
      if (m.has(f)) return 0;
      m.set(f, v);
      return 1;
    },
    hIncrBy: async (key, f, v) => {
      const m = h(key);
      const n = Number(m.get(f) ?? 0) + v;
      m.set(f, String(n));
      return n;
    },
    clear: () => {
      strings.clear();
      hashes.clear();
    },
    dump: () => ({ strings: Object.fromEntries(strings), hashes: Object.fromEntries([...hashes].map(([k2, m]) => [k2, Object.fromEntries(m)])) }),
  };
}
