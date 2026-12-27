# Threads: online play-test table

A shared online table for play-testing the Threads storytelling card game with 2–6 friends on different computers. Everyone sees the same table and anyone can move anything, just like a real table. The app helps with setup and the fiddly steps but never blocks you.

- **The app** is a static website (hosted free on GitHub Pages).
- **The shared table** lives in a free Supabase project called `threads-table`, which keeps every room in sync live.

## Playing

1. Open the site and click **New game**.
2. Open the **☰** menu, choose **Copy room link** and send it to the others. They open it, type a name and pick a colour.
3. **Setup is guided.** Full-screen steps walk everyone through it together: characters (draw an archetype, a Want and a Fear, click the archetype to turn it upright or inverted, then choose a name or roll the dice for one), then the Villain and the Stakes. The Scenes are laid out for you, with one Middle per player (at least 3, at most 5). **Click the Opening to turn it over** and the story begins.
4. **Every Scene has the same steps,** shown beside the Current Scene with a button to the next one:
   - **Set the scene:** one player describes it, with help from anyone and the Sparks deck.
   - **Add Threads:** everyone attaches open questions to any card. Click a card to add one.
   - **Close Threads:** describe what happens. When it answers a Thread, click the Thread to close it.
   - **Next Scene:** the next player's turn. The app never stops you moving on; the players decide.

The table:

- **The story** runs along the top, with a column of spaces under each Scene. Middles and the Ending stay face down until you reach them.
- **Players' characters** are on the left. **The Villain and other NPCs** are on the right, under the Stakes. Hover over a character to spread out their cards; click a name to change it.
- **The deck drawer** at the bottom of the screen holds every deck. Click a deck to draw: everyone sees the card, then you place it or discard it to the bottom of its deck.
- **New NPCs** come from the Archetypes deck: draw one and choose **Make a new NPC**. Draw a Want or a Fear and place it on them to add more.

Controls:

- **Drag** cards between Scenes, characters and the Stakes, or straight off a deck. Drop a card on the drawer to discard it.
- **Click** a card for everything you can do with it (right-click during Add Threads). **Hover** for a moment to see it enlarged.
- **Shortcuts** while hovering over a card: `F` face down · `R` upright or inverted · `T` add a Thread · `Space` view large · `⌘/Ctrl+Z` undo.
- The top bar shows the last thing that happened. Click it for the full **History** and **Undo**.

Refreshing the page or coming back later puts you straight back at the table. If you're on a different computer, pick your name from the list on the join screen.

## Editing the cards

All card text lives in **`public/cards.json`**, matching the Figma card designs. Edit it on GitHub (open the file, click the pencil, then **Commit changes**). The site rebuilds in about a minute. Reload the page to see the new text.

- Text changes show up immediately, even in a game that's already running.
- **Added or removed cards** only appear after **☰ → New game** (a running game keeps the cards it started with).
- Keep each card's `id` unique and unchanged. The table tracks cards by `id`.
- `\n` in a name or text is a line break, kept exactly as designed.
- Each deck has `colors` (`light`, `mid` for the brush band and card back, `dark` for text), a `label` (its name in the app), `cardLabel` (the small word above the name), `backLabel` / `backSubLabel` (the card back), and `nameSize` (`small` for longer names).
- **Objects** are grouped by suit under `items`. Each suit's `theme` is printed on its card backs.
- **Sparks** cards have `name`, `noun`, `quirk`, `adjective` and `place`.
- **Threads:** `thread.sides` holds the Thread card's two sides, four questions each (top, left, right, bottom). These are the questions players pick from when placing a Thread.
- If the site shows "Couldn't load the cards", the JSON is broken. Usually it's a missing comma or quote. Paste the file into https://jsonlint.com to find the problem.
- To check designs, open the card gallery at **`#/cards`** (for example `https://craggles.github.io/threads-table/#/cards`).

### Adding artwork later

Every card has an `"image": null` field. To add art:

1. Put the image files in `public/images/` (for example `public/images/the-fool.jpg`).
2. Set the card's field to `"image": "images/the-fool.jpg"`. A full `https://…` URL also works.

Card backs can take an image per deck. Add `"backImage": "images/back-arcana.jpg"` next to a deck's `"label"`. For Items, add it to the `items` object (all suits), or to an individual suit.

The card layout already has space for art, so nothing else needs to change.

## Running it on your own computer (optional)

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev      # opens on http://localhost:5173
npm test         # checks the game rules engine
```

It connects to the same Supabase project, so a local copy and the live site share rooms.

## Putting it on GitHub Pages (one-time)

1. On github.com, create a **new empty public repository** called `threads-table`. Don't add a README.
2. In a terminal, in this folder, run:
   ```bash
   git init -b main
   git add .
   git commit -m "Threads table"
   git remote add origin git@github.com:Craggles/threads-table.git
   git push -u origin main
   ```
3. On GitHub, go to the repository's **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Open the **Actions** tab and wait for the green tick (about a minute; if the first run failed because Pages wasn't switched on yet, click **Re-run all jobs**). The site will be at `https://craggles.github.io/threads-table/`.

After that, every push (including editing `cards.json` on the website) redeploys automatically.

## If something goes wrong

- **"Couldn't reach the server"**: free Supabase projects pause after about a week of no use. Log in at https://supabase.com/dashboard, open **threads-table** and click **Restore project**. It takes a minute or two. Free accounts can only have 2 active projects, so you may need to pause another one first.
- **A change didn't appear for someone**: they can refresh. The table also re-checks itself every 15 seconds.
- **Someone misclicked**: **↶ Undo** steps back through recent actions, whoever made them. The log shows who did what.

## Notes for developers

- `src/game/reducer.ts`: the whole game as state + actions. The helpers (setup, Move on, Stuck) are bundles of basic actions, so everything is logged and undoable. Tests are in `reducer.test.ts`.
- `src/game/layout.ts`: the fixed virtual table geometry.
- `src/sync.ts`: Supabase sync. Actions apply locally right away, then save with a version check (`save_room`). If someone else saved first, the client reloads and re-applies. Undo restores the previous saved state from `room_history` (`undo_room`).
- The Supabase URL and publishable key are in `src/sync.ts`. They can be overridden with `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`. The key is meant to be public. Anyone with a room link can change that room, which is fine for a private play-test.
