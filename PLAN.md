# Plan: Threads play-test table

## Decisions so far
- Always remote, laptop/desktop browsers only.
- App hosted on **GitHub Pages**; **Supabase** (free tier) holds room state and syncs live.
- Losing a game after a long break is fine.
- Threads on characters attach to the **Arcana card** (Want and Fear tucked under it).
- Same-turn rule: warn (never block) when a Thread is closed on the **same turn it was opened**, whoever opened it.
- **No prompts** for "Draw an Item" notes; the text just shows on the card.
- Nothing hidden: every card in play is visible to all.
- Player Arcana starts upright, with a one-click reverse.
- **One shared undo history** (undoes the last action by anyone; the log shows whose).
- When the Scene pile runs out, the Finale moves in as Coming up, then Current. Pressing **Move on** while the Finale is Current completes the game and opens the score screen.

## How it works
- **Front end:** Vite + React + TypeScript, built and deployed to GitHub Pages by a GitHub Action on every push.
- **State + actions:** the whole table is one JSON object per room. Every change is a named action (`drawCard`, `moveCard`, `flipCard`, `rotateCard`, `tuckCard`, `returnToDeck`, `placeThread`, `closeThreads`, `moveOn`, `endTurn`, …) applied by one pure function. Helpers (setup wizard, Move on, Stuck, Draw an Item) are bundles of these actions, so they're all logged and undoable.
- **Sync:** Supabase table `rooms` (id, state, version). A client applies an action locally, then saves through a database function that only accepts the write if the version hasn't changed. On a clash it reloads and re-applies, so two simultaneous clicks don't overwrite each other. Every client gets changes pushed live via Supabase Realtime.
- **Undo:** each saved version's state is kept in a `room_history` table (last ~50). Undo restores the previous one as a new version.
- **Cards:** `cards.json` is served with the app and loaded at startup. The game state stores only card IDs, so text edits show up straight away, even mid-game. To edit cards: edit `public/cards.json` on GitHub, commit, and the site redeploys in about a minute.
- **Players:** create room → shareable link → type a name → pick a colour. The browser remembers your seat; on another computer you pick your name from the list.
- **Layout:** a fixed-size virtual table scaled to fit each window, so everyone sees the same arrangement.
- **Security note:** the Supabase key in the app is public and rooms are open to anyone with the link. Fine for friends; not for a public release.

## Build stages (each one playable/testable)
1. **Live table:** Supabase setup, rooms and joining, placeholder cards from `cards.json` (Arcana with upside-down reversed text, Items, backs, image slots), decks zone, drawing, moving, flipping, rotating, tucking, putting back, inspecting.
2. **Threads + turns:** place a Thread (with top/bottom edge on Arcana), question word and optional text, close one or several, collected piles with hover list, open/blocking counts, same-turn warning, turn tracker, End turn, reorder.
3. **Helpers:** setup wizard, Move on (with "Move on anyway" warning), Stuck (Use it / Bury it), Draw an Item (auto Thread), Thing auto Thread.
4. **Log, undo, end game:** action log, multi-step undo, score screen, favourite-bridge vote, final scores, new game.
5. **Deploy + README:** GitHub Action to Pages, short README (running it, editing cards, unpausing Supabase).

## Status
Built and tested (see README.md). Supabase project `threads-table` is live; the GitHub Pages deploy needs the one-time steps in the README.
