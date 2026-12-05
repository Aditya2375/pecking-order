Pecking Order is a Devvit Web application that runs on Reddit.com. Notes for anyone changing the code:

## Tech stack

- **Frontend**: React 19, plain CSS, Vite
- **Backend**: Node.js (Devvit serverless), Hono
- **Communication**: plain JSON over fetch to `/api/*` Hono routes
- **Storage**: Redis via `@devvit/web/server`

## Layout

- `/src/client`: runs in an iframe on reddit.com. `splash.html` (inline feed view, keep it light) and `game.html` (expanded view). Entrypoints are mapped in `devvit.json`.
- `/src/server`: runs server-side. `routes/` holds Hono routes; `core/service.ts` holds all game rules; `core/puzzles.ts` holds the puzzles and answers and must stay server-only.
- `/src/shared`: `const.ts` is the only game module the client may import (sizes and limits). `game.ts` (day math, grading, streaks) is server and tests only; `api.ts` holds the shared response types.

## Hard rules for changes

- Never let puzzle rules, item values, or the shuffle seed become reachable from a client import. The client bundle must not contain them.
- All game-rule enforcement lives in `core/service.ts`; the client is a view.
- Tests: `npm run test:unit` (node:test against an in-memory Redis), `npm run test:types`, `npm run lint`. All three must pass before an upload.
- Local preview without Reddit: `npm run build` then `npx tsx scripts/preview.ts` (port 5757).
