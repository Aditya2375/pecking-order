# Pecking Order

A daily hidden-rule ordering puzzle, built on Reddit's Devvit Web.

Every day there are two boards on the table. **Standard** deals six cards and gives you four tries; **Expert** deals seven, gives you three, and draws from a nastier rulebook. One hidden rule puts each board in exactly one order. After each try you learn which positions are right, but not why. The fun is the deduction: the cards are the same for everyone on Earth, the clock is the same, and the community is puzzling alongside you.

## How to play

1. Open today's Pecking Order post and tap **Play today's puzzle**.
2. Drag the cards into your order (or use the ▲▼ buttons, or the keyboard: space to pick a card up, arrow keys to move it, space to place it).
3. Tap **Lock it in**. Every position holding the right card turns green, on the board and in your try history.
4. Clues arrive in stages: the **theme** unlocks after your first try, the **nudge** after your second (Standard only), and **community hints** after your second try too.
5. Crack it before your tries run out. The rule is revealed either way, with the values that decided the order.
6. Once you finish you may leave **one hint** for players still working on it. Hints go through a filter: no card names, no links, 4 to 70 characters. The best hints get upvoted to the top; three reports hide one.
7. Optional: copy your result grid (`Pecking Order #1 3/4 ■□□□…`) or post it as a comment. It only posts when you press the button.

A new puzzle goes live at 00:00 UTC. Solve on consecutive days to build a streak; a miss breaks it. The two boards are independent: play either or both, and the first five solvers of each board make the day's leaderboard. Every solved day feeds your bird rank, from **Egg** through Hatchling, Fledgling, Starling, Hawk and Eagle to **Apex** at a hundred solves. The result screen shows how everyone did today and how you did yesterday.

## Why it fits Reddit

The puzzle is single-player deduction, but the game around it is communal: hints are written and ranked by players who finished, visible only after you have skin in the game (two tries down). The histogram tells you how the whole community did, and the share line is built for comment threads. It is not about Reddit. It works the way Reddit works.

## Daily content

Thirty-two hand-written puzzle rules cycle with the UTC date: twenty-two on Standard (word lengths, last letters, planets from the sun, vowel counts, Roman numerals, spelled-out numbers, binary, atomic numbers, weekdays, shapes by sides, months, continents, rainbow colours, and more) and ten on Expert (Morse code, Scrabble scores, QWERTY rows, NATO alphabet, syllables, zodiac order, river lengths, and friends). Every player gets the same puzzle on the same day. A scheduled job creates the daily post at 00:00 UTC, and moderators also get a "Post today's Pecking Order" menu item.

The day's starting shuffle is always a derangement: no card begins in its right place, so the first try is never a gift.

## One honest detail

The answer cannot be lifted from the app. The puzzle list (including each day's rule) and the shuffle seed exist only on the server: the seed is a random value created once per community install and kept in Redis, and the client bundle contains none of it. Grading happens on the server; the client only ever sees the card names, progressive clues, and per-position results of tries it already made. The one intentional hole: each pool eventually repeats, so a player with a perfect memory and weeks of notes knows what is coming. The pools are built to grow.

## Moderation and safety

- Hints are 4 to 70 characters, plain text only, no links, no @ mentions, a word filter, and no card names, so a hint cannot simply hand over the answer.
- One hint per player per day, only after finishing. Players cannot upvote their own hint. Three reports hide a hint from everyone except its author.
- Every action is checked on the server: tries are validated as real permutations, four per day maximum, a finished day cannot be replayed, votes and reports count once per player, and a stale screen left open past midnight is refused instead of scored on the wrong day.
- Players must be logged in. Nothing is sent to any outside service. The app does not use HTTP fetch.

## Tech

React 19 and plain CSS on the client, Hono on the Devvit Node server, Redis for tries, stats, streaks and hints, the Devvit scheduler for the daily post. Fonts (Fraunces, Inter Tight) are bundled, so nothing loads from outside the app.

```
src/client   splash.tsx (feed view), game.tsx (expanded view), bits.tsx, index.css
src/server   routes/ (api, menu, scheduler, triggers), core/service.ts (all game rules), core/puzzles.ts (server-only answers)
src/shared   const.ts (client-safe constants), game.ts (day math, grading, streaks, hint cleaning), api.ts
```

The client imports only `src/shared/const.ts` and the API types. That is what keeps the rules and the shuffle out of the shipped JavaScript.

## Run it

```
npm install
npm run test:unit    # 19 tests on the game rules against an in-memory Redis
npm run test:types
npm run lint
npm run build
npm run dev          # devvit playtest on your test subreddit
npx tsx scripts/preview.ts   # local preview after a build, no Reddit needed (port 5757)
```

## What is tested

- Game rules, with automated tests: every puzzle's correct order on both boards is recomputed independently from fixed facts, the daily shuffle is a valid derangement, grading marks exactly the right positions, streaks build and break correctly (a miss breaks the streak, the best survives), stats count each player once, concurrent submits cannot double-count, the tries cap holds and one extra try is refused, the two boards score independently, the leaderboard records first solvers once each, bird ranks accumulate across both boards, bad input is refused, a stale day after midnight is refused, hint rules (finish first, one each, no card names, no self-upvotes, reports hide), and hint ranking by votes.
- Type checks and lint: clean.
- The screens: checked in a real browser at phone and desktop sizes, in light and dark, including the drag-free button and keyboard paths.
- On Reddit itself: see the submission notes for what was playtested live (comment sharing and the daily scheduled post depend on Reddit's permissions and clock, so they get a specific check on the demo subreddit).

## License

MIT
