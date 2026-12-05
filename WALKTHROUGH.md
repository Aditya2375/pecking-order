# Pecking Order: plain walkthrough (for explaining it)

## The idea in one breath
Six cards a day. One hidden rule decides their order. Four tries. Each try tells you which spots are right. Clues unlock as you play, and players who finish leave hints for the rest.

## Why this idea
- Daily and bite-sized: one to three minutes.
- Deduction, not trivia: the answer is always derivable from the cards in front of you, so anyone can win, but nobody starts knowing.
- Communal by construction: the hint system only makes sense on a community site. Finishing early earns you the right to help; being stuck earns you the help.
- Fresh daily content for free: a new rule every day from a hand-written pool, and the pool is just data, so it grows cheaply.
- Not a clone: it is a Mastermind-flavoured ordering game with staged community hints, not another quiz, platformer or Wordle skin.

## How it works, step by step
1. A scheduled job at 00:00 UTC creates today's post. The day number comes from the UTC date, so everyone worldwide gets the same six cards and the same rule.
2. The post shows a small feed card with today's cards scattered on it. Tapping opens the game.
3. The server sends only the six card names, your past tries, and whatever clues you have unlocked. The rule and the shuffle seed never leave the server.
4. You arrange the cards (drag, buttons or keyboard) and lock in. The server checks the order is a real permutation, stores it, and grades it position by position against the day's shuffle, which comes from a per-install random seed kept in Redis.
5. Green marks appear under every position that is right. Try 1 unlocks the theme, try 2 unlocks the nudge and community hints.
6. Finish (solve or four misses) and the rule is revealed with each card's deciding value. Stats update: players, solves by try count, failures, your streak (consecutive solved days; a miss breaks it, best survives).
7. Finished players may leave one hint. Hints are filtered (length, no links, no mentions, no card names, word filter), ranked by upvotes, hidden after three reports.
8. The share line (`Pecking Order #1 3/4 ■□□□□□ / …`) can be copied or posted as a comment, only when the player presses the button.

## Where things live
- `src/server/core/puzzles.ts`: the 15 puzzles (rule, theme, nudge, items, values). Server-only.
- `src/server/core/service.ts`: every rule that touches stored data, plus the seed handling.
- `src/shared/game.ts`: day math, shuffle, grading, streaks, hint cleaning, share line. Imported by server and tests, never by the client.
- `src/shared/const.ts`: the only game module the client imports (sizes, limits).
- `src/server/routes/*`: thin web routes, menu action, scheduler, install trigger.
- `src/client/*`: the screens and the look (paper-and-ink riso print style, two bundled fonts, light and dark).

## Viva style questions and answers
**Could someone read the answer out of the JavaScript?** No. The puzzle rules and the shuffle seed are server-only. The seed is a random 32-bit value created once per install and stored in Redis; the client gets card names and grades, nothing else. We verified the built client bundle contains none of the rule text or the shuffle code.

**Why a derangement for the starting order?** So no card starts in its right place and the first try is never a gift. The shuffle retries until no position matches.

**What stops a fifth try?** The server counts tries in Redis and refuses once you hit four, or once you have finished. A test fires eight submits at once and checks no more than four land and the finish is counted once.

**What if midnight passes while the game is open?** The client sends which day it is showing. If the server's day differs, the request is refused with a 409 and the page reloads, so nobody is scored on the wrong puzzle. There is a test for it.

**How do hints avoid spoiling the answer?** The filter rejects any hint containing a card name, links, or mentions, and keeps them 4 to 70 characters. One hint per finisher per day. Bad ones get reported; three reports hide a hint.

**Why do hints unlock only after two tries?** So you must engage with the puzzle yourself first. Players who finish see them immediately, because they cannot be spoiled.

**How does the streak work?** Consecutive solved days. A miss sets the streak to zero but keeps your best. A gap day also shows zero, because the streak only lives if you played yesterday or today. Tested across day boundaries.

**Why Redis hashes?** Per-user try counts, per-day stat counters and per-hint vote counters are hash fields; hash increments are atomic, so a busy post does not lose updates.

**What does the scheduler do if it fires twice?** The daily post claims the day with a "set if not exists" first, so the second run does nothing.

**What is the weakest part?** The puzzle pool is 15 rules, so the cycle repeats; a bigger pool is the first thing to add. The hint filter is a word list, not real moderation. And a crash between storing a try and incrementing the stats could lose one counter increment, which would only skew the histogram by one.

**What would you build next?** A bigger puzzle pool with themed weeks, a per-subreddit leaderboard, a weekly "hardest rule" recap post, and letting moderators feature the best community hint in the next day's post.
