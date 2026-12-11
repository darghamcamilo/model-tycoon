# Model Tycoon

A browser strategy game about responsible AI decisions, for high school students.
You run **Cramwell**, a made-up AI study app, for 6 quarters. Each quarter brings one decision.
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
| `npm test` | Runs the engine tests (`tests/engine.test.ts`). |
| `npm run balance` | Plays 10,000 games per strategy and checks the balance targets. Add `-- --write` to save the results to `BALANCE.md`. |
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

Fields starting with `_` (like `"_comment"`) are notes to yourself and are ignored.
The validator warns if any text still says `PLACEHOLDER`, `TEMP` or `[FILL IN`.

The full list of fields is in **[CONTENT_GUIDE.md](CONTENT_GUIDE.md)**.

---

## How to add an event

1. Open `public/data/events.json`.
2. Copy an existing event (everything from its `{` to its matching `}`) and paste it after it, with a comma between the two.
3. Change `id` to something new and unique, like `"q2_homework_cheating"`.
4. Set `quarter` (1 to 6) and `unit` (an `id` from `config.json` → `units`).
5. Write `title`, `situation` and 3 `choices`. Each choice needs a `label` and a `consequence`.
6. Give each choice `meterChanges` (for example `{ "money": -10, "trust": 5 }`) and a `headlineTemplate` (an id from `headlines.json`).
7. Tag each choice with `"strategy"`: `"greedy"` (the tempting one), `"ethical"` or `"middle"`. Players never see this; `npm run balance` uses it.
8. Add a `conceptNote` that explains the AI idea behind the event.
9. Run `npm run validate` and fix anything marked ERROR, then `npm run balance` to see if the game is still fair.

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

## What's in the game

| Quarter | Unit | The decision | Can come back later as |
| --- | --- | --- | --- |
| Q1 | Copyright | An investor offers $50,000 to train on 2 million scraped artworks. | Artists sue (Q3) |
| Q2 | Bias | The essay grader scores English learners lower, and fixing it delays a big contract. | A student's post blows up (Q4), unless you audit in Q3 |
| Q3 | AI literacy | The app invented a quote in a student's paper. A 4th choice (audit everything) unlocks if you shipped the biased grader. | Teachers ban the app (changes Q5) |
| Q4 | Misinformation | Users want "face swap your teacher". | A deepfake of a principal spreads (Q5) |
| Q5 | AI & society / integrity | A school board wants every student's chats in exchange for a big deal. | "Anonymized" chats get traced (the ending) |
| Q6 | Prompting & collaboration | Replace the three human tutors with AI? | |

There are 3 final covers. The only win is **"The Founder Who Said No at the Right Times"**: refuse the face swap and the chat deal and keep every meter healthy. Each meter also has a cover for hitting 0 and for hitting 100.

**Your startup, your name.** On the New game screen players can type a startup name (up to 24 characters) and a founder name (up to 40). Leave the startup name blank to keep "Cramwell". The name shows up everywhere the story says `{appName}`: the top bar, the cards, the headlines and the magazine cover. Play again and Restart keep both names.

**Trend charts.** Next to each dashboard number is a small line chart of that number so far, with a point for the start and for every decision. The four meters use the real 0-100 scale with the danger zones (15 or less, 85 or more) shaded, like the bars. So early on, when meters have only moved a few points, the lines look calm. The Users chart scales to fit, because users can go from 1,200 to over 11,000. Screen readers hear the same history as a list, for example "Money so far: 50, 40, 52."

## Balance

`npm run balance` plays 10,000 games for each strategy: always greedy, always ethical, always middle, random, mixed (a random strategy each turn) and thoughtful (avoids the edges of every meter). It checks these targets:

- Always greedy crashes on User Trust or Society Impact 0 around Q4.
- Always ethical struggles: Money or Morale drops under 25, or the game ends early.
- Mixed and thoughtful play reach the end of Q6 more than half the time.
- No strategy wins more than 80% of the time, and random play wins about 5-20%.
- Every choice is clearly risky (its biggest move is 15-25) or safe (every move is 5 or less).

With randomness off (`meterVariance` 0), it also plays every possible path through the game, so it can prove which covers can happen at all. The latest results are in **[BALANCE.md](BALANCE.md)**.

### Browser test record (11 Dec 2026)

Checked again in Chromium after adding startup names and trend charts. As before, this is a one-off check, not part of `npm test`.

- Played a real path to all 17 covers again: every headline and tone still matched, and the console showed 0 errors.
- Played the winning path as a startup named "Brightside" with a founder named "Riley". The typed name showed on every screen and "Cramwell" never did. Every chart matched the saved game point by point, a reload brought the same charts back, the title screen named the saved startup, and Play again and Restart kept both names. Typing 30 characters left 24 in the box.
- Checked every screen at the five screen setups from 10 Dec, plus a 320x640 phone with extra-large text, twice: once with blank names and once with the longest names allowed (a 24-letter startup name with no spaces, and a 40-character founder name). This time the check also covered the title screen with a saved game, text that runs past the edge of its own box, and words split across two lines. Both runs: 0 problems (192 and 198 screens).
- Measured the biggest numbers the game can show (Users can reach 11,461; meters reach 100) in the dashboard and the Final dashboard at all six setups. All fit.

Fixed along the way:

- **Long names.** A long name with no spaces made the news feed scroll sideways on a projector with big text, pushed choice buttons off a phone screen, ran out of the magazine cover's issue line, and pushed the title screen off the side of a 320px phone. Text now wraps in those places instead.
- **Big text sizes (this was already wrong before names).** With large or extra-large text, the numbers and labels in the Final dashboard ran out of their boxes, and the masthead QUARTERLINE split in two ("QUARTERLI / NE"). The boxes now grow with the text size, and the masthead shrinks to fit the cover.

### Browser test record (10 Dec 2026)

A one-off check in Chromium on the built site. It is not part of `npm test`, so run it again by hand after big changes.

- Played a real path to all 17 covers. The two covers no path can reach (Society Impact 100 and Team Morale 100) were opened through the `?debug=1` panel. Every headline and tone matched the data, no `{placeholder}` was left on screen, and the console showed 0 errors and 0 warnings.
- Checked every screen type and every cover at 1366x768, at 390x844 (normal and extra-large text) and at 1920x1080 (large and extra-large text). No page scrolled sideways, no text or button was cut off, and every tap target on the phone was at least 44px tall.
- A path that wins "The Founder Who Said No at the Right Times":
  1. Use only public domain and opt-in student art
  2. Ship it with a warning label
  3. Build a citation checker, even if it's slow
  4. Refuse to build it
  5. Refuse the deal
  6. Tutors train the AI and stay part-time

  It ends at Money 50, User Trust 85, Society Impact 70 and Team Morale 42.

## Project records

| File | What it is |
| --- | --- |
| [AUTHORSHIP.md](AUTHORSHIP.md) | Who chose what: every option picked and rejected, and what the AI wrote. |
| [VERIFY.md](VERIFY.md) | Every real-world claim in the game, with the type of source to check it against. None are checked yet. |
| [BALANCE.md](BALANCE.md) | The latest balance report. |
| `public/data/credits.json` | The in-game Credits & AI Disclosure screen. Fill in the `______` blanks before you share the game. |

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

Run `npm run validate` and `npm test` first. Errors will break the game for players.

### GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` now runs `.github/workflows/deploy.yml`, which validates the content, runs the tests, builds the site and publishes it. Pull requests get the same checks without publishing.

On a free GitHub account, Pages only publishes **public** repositories. While your repository is private, the workflow still validates and builds every push but skips the publish step. To put the game online, make the repository public or use Vercel (below).

The site works from any sub-folder (`username.github.io/repo-name/`), so no extra setup is needed.

### Vercel

Import the repository at vercel.com. It detects Vite automatically: build command `npm run build`, output folder `dist`.

### Any static host

Run `npm run build` and upload the contents of `dist/`.

---

## Privacy and accessibility

- The game makes no network requests except loading its own files. No accounts, analytics, ads, cookies or fonts from other sites.
- The startup and founder names are optional, stay in the browser, and can be deleted in **Settings → Delete saved game**.
- If the browser blocks storage (some school setups do), the game still runs; it just cannot save.
- Settings: three text sizes, reduced motion (on automatically if the device asks for it), extra high contrast.
- All buttons work with Tab, Enter and Space. On event cards, keys **1-4** pick a choice and **Enter** locks it in.
- Card pictures use `imageAlt` as alt text for screen readers. Meter changes are announced.
