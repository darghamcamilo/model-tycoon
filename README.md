# Model Tycoon

A browser strategy game about responsible AI decisions, for high school students.
You run a student-built AI study app for 6 quarters. Each quarter brings one decision.
Your choices move four meters, make the news, and can come back to bite you later.

**The engine is code. The story is data.** Every piece of story text lives in
`public/data/*.json`. You never need to touch the code to write the game.

- No backend, no API calls, no analytics, no cookies. Progress is saved in `localStorage` only.
- Works with keyboard, mouse and touch. Readable on Chromebooks, phones and projectors.
- Static site: deploy to GitHub Pages or Vercel.

---

## Quick start

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints (usually http://localhost:5173). Edits to the JSON files show up when you reload the page.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game locally while you write. |
| `npm run validate` | Checks all content files for mistakes and typos. **Run this before every deploy.** |
| `npm run build` | Builds the finished site into `dist/`. |
| `npm run preview` | Serves the built `dist/` folder so you can test it. |

### Author tools: `?debug=1`

Add `?debug=1` (or `#debug`) to the address, for example `http://localhost:5173/?debug=1`. A yellow **Debug** button appears. It lets you:

- see every content problem the validator found,
- set meters and turn flags on or off,
- jump to any quarter, fire any callback right away, or skip to the ending,
- show each choice's meter effects (spoilers, for testing only).

Players never see this unless they add `?debug=1` themselves.

---

## Where things live

```
public/data/
  config.json     app name, starting values, meter names, course units, How to Play text
  events.json     one decision event per quarter            ← most of your writing
  callbacks.json  delayed consequences triggered by flags
  headlines.json  news feed templates and flag descriptions
  endings.json    magazine cover stories (early game overs + final endings)
  credits.json    Credits & AI Disclosure screen
public/images/    (optional) your own pictures for event cards
src/              the engine (you should not need to edit this)
```

Every file starts with placeholder content marked **PLACEHOLDER**. Replace it.
Fields starting with `_` (like `"_comment"`) are notes to yourself and are ignored.

The full list of fields is in **[CONTENT_GUIDE.md](CONTENT_GUIDE.md)**.

---

## How to add an event

1. Open `public/data/events.json`.
2. Copy the placeholder event (everything from its `{` to its matching `}`) and paste it after it, with a comma between the two.
3. Change `id` to something new and unique, like `"q2_homework_cheating"`.
4. Set `quarter` (1 to 6) and `unit` (an `id` from `config.json` → `units`).
5. Write `title`, `situation` and 3 `choices`. Each choice needs a `label` and a `consequence`.
6. Give each choice `meterChanges` (for example `{ "money": -10, "trust": 5 }`) and a `headlineTemplate` (an id from `headlines.json`).
7. Add a `conceptNote` that explains the AI idea behind the event.
8. Run `npm run validate` and fix anything marked ERROR.

A minimal event:

```json
{
  "id": "q2_essay_writer",
  "quarter": 2,
  "unit": "unit2",
  "icon": "robot",
  "imageAlt": "A robot holding a pencil",
  "title": "Students want an essay writer",
  "situation": "Users ask {appName} to write their essays for them.",
  "choices": [
    { "label": "Add it", "consequence": "Signups explode. Teachers do not.", "meterChanges": { "users": 800, "society": -15 }, "setFlags": ["essay_writer"], "headlineTemplate": "essay_launch" },
    { "label": "Coach, don't write", "consequence": "Slower growth, happier teachers.", "meterChanges": { "society": 10, "money": -5 }, "headlineTemplate": "essay_coach" },
    { "label": "Ask teachers first", "consequence": "The pilot takes a while.", "meterChanges": { "morale": -5, "trust": 5 }, "headlineTemplate": "essay_pilot" }
  ],
  "conceptNote": { "term": "Academic integrity", "text": "..." }
}
```

Then add `essay_launch`, `essay_coach` and `essay_pilot` to `headlines.json` → `templates`,
and a description of `essay_writer` to `headlines.json` → `flagDescriptions`.

### Making choices matter later

- **Flags.** A choice can `setFlags` (remember something) or `clearFlags` (undo it).
- **Events that change.** An event's `variants` swap its text when a condition is true. An event's `requires` decides whether it appears at all. If two events share a quarter, the one with the higher `priority` whose `requires` passes is used.
- **Choices that unlock.** A choice with `requires` only appears when its condition is true.
- **Callbacks.** In `callbacks.json`, a callback with `"trigger": { "all": ["scraped_art"] }` and `"delay": 2` appears 2 quarters after the flag is set. If a later choice clears the flag first, the callback is cancelled.
- **Endings.** Endings can depend on meters and flags too.

---

## Rules the engine follows

- Meters run 0 to 100 and start at the values in `config.json`. Users can be any number, never below 0.
- If a meter reaches **0**, the game ends right away with an early ending.
- If a meter reaches **100** and `maxMeterEndsGame` is `true`, the game also ends. Maxing one meter is not safe.
- Each new quarter, users grow by `basePercent + (trust - 50) × percentPerTrustPoint` percent.
- Order inside a quarter: quarterly report → any callbacks that are due → the quarter's event → next quarter.
- After the last quarter, the final ending is picked from `endings.json`.

---

## Deploy

Run `npm run validate` first. Errors will break the game for players.

### GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` now runs `.github/workflows/deploy.yml`, which validates the content, builds the site and publishes it. Pull requests get the same checks without publishing.

On a free GitHub account, Pages only publishes **public** repositories. While your repository is private, the workflow still validates and builds every push but skips the publish step. To put the game online, make the repository public or use Vercel (below).

The site works from any sub-folder (`username.github.io/repo-name/`), so no extra setup is needed.

### Vercel

Import the repository at vercel.com. It detects Vite automatically: build command `npm run build`, output folder `dist`.

### Any static host

Run `npm run build` and upload the contents of `dist/`.

---

## Privacy and accessibility

- The game makes no network requests except loading its own files. No accounts, analytics, ads, cookies or fonts from other sites.
- The founder name is optional, stays in the browser, and can be deleted in **Settings → Delete saved game**.
- If the browser blocks storage (some school setups do), the game still runs; it just cannot save.
- Settings: three text sizes, reduced motion (on automatically if the device asks for it), extra high contrast.
- All buttons work with Tab, Enter and Space. On event cards, keys **1-4** pick a choice and **Enter** locks it in.
- Card pictures use `imageAlt` as alt text for screen readers. Meter changes are announced.
