# Content Guide

Every field you can use in the content files. All files are in `public/data/`.
Run `npm run validate` after editing: it catches typos, missing commas and unknown fields.

**JSON reminders:** straight quotes `"` only (not “smart quotes”), commas between items,
no comma after the last item. Start a new paragraph inside text with `\n\n`.
Any field whose name starts with `_` is a note to yourself and is ignored.

---

## events.json

```json
{ "events": [ { ...event... }, { ...event... } ] }
```

### Event fields

| Field | Required | Type | What it does |
| --- | --- | --- | --- |
| `id` | yes | text | Unique name for the event, e.g. `"q3_deepfake_ad"`. Never shown to players. Must be unique across events and callbacks. |
| `quarter` | yes | number 1-6 | The quarter this event appears in. |
| `unit` | yes | text | Which course unit it belongs to. Must match an `id` in `config.json` → `units`. Shown as a badge and counted in the recap. |
| `title` | yes | text | Card heading. Placeholders allowed (see below). |
| `situation` | yes | text | What is happening. Use `\n\n` between paragraphs. |
| `choices` | yes | list | The options. Write **3** that are always visible. More choices can be added with `requires` (see Choice fields). |
| `conceptNote` | recommended | `{ "term", "text" }` | The AI idea behind the event, shown in the Decision Recap. Example: `{ "term": "Hallucination", "text": "AI can state false things confidently..." }` |
| `icon` | no | text | Picture drawn on the card. One of: coin, heart, globe, team, users, robot, chat, shield, scale, palette, school, eye, chart, warning, lock, book, lightbulb, news, camera, megaphone, database, bug, rocket, clock, sparkle. |
| `imageAlt` | recommended | text | Description of the card picture for screen readers, e.g. `"A robot holding a pencil"`. |
| `image` | no | text | Your own picture instead of the icon, e.g. `"images/q3.png"` (file goes in `public/images/`). Needs `imageAlt`. |
| `requires` | no | Condition | The event only appears if this is true. Use it to write two versions of a quarter. |
| `priority` | no | number | If several events in the same quarter pass `requires`, the highest `priority` wins (default 0; ties go to the one listed first). |
| `variants` | no | list | Alternate text used when a condition is true. See Variants. |

### Choice fields

| Field | Required | Type | What it does |
| --- | --- | --- | --- |
| `label` | yes | text | The button text. Players see only this before choosing: never hint at the effects here. |
| `consequence` | yes | text | What happens, shown after the choice is locked in. |
| `meterChanges` | no | object | How meters change, e.g. `{ "money": -10, "trust": 5, "society": 0, "morale": -5, "users": 300 }`. Meters: `money`, `trust`, `society`, `morale` (0-100, clamped). `users` adds or removes users. |
| `setFlags` | no | list of text | Flags to turn on, e.g. `["scraped_art"]`. A flag is a memory of this choice that later content can check. |
| `clearFlags` | no | list of text | Flags to turn off. Clearing a flag can cancel a waiting callback. |
| `headlineTemplate` | no | text | Id of a template in `headlines.json` → `templates`. Becomes this choice's news headline. |
| `requires` | no | Condition | The choice only appears when this is true. Use it to unlock a new option, or to hide one (`{ "none": ["flag"] }`). |
| `conceptNote` | no | `{ "term", "text" }` | Replaces the event's concept note in the recap when this choice is picked. |
| `strategy` | recommended | `"greedy"`, `"ethical"` or `"middle"` | Which play style this choice stands for. Players never see it. Only `npm run balance` reads it, to play "always greedy" and so on. Tag the three always-visible choices with one of each. |
| `id` | no | text | Optional name for your own reference. |

**Swapping a choice:** give choice C `"requires": { "none": ["x"] }` and choice D `"requires": { "all": ["x"] }`. Players see exactly one of them.

### Variants

```json
"variants": [
  { "when": { "all": ["essay_writer"] }, "title": "Teachers are furious", "situation": "Since you added the essay writer..." }
]
```

The first variant whose `when` is true replaces the fields it lists. Fields allowed in an event variant:
`when` (required), `title`, `situation`, `icon`, `imageAlt`, `conceptNote`. Fields you leave out keep their normal value.

---

## Conditions

Used by `requires`, `variants[].when`, callback `trigger`, ending `conditions` and conditional headlines.
Every part you include must be true. Leave a part out to ignore it.

```json
{
  "all":  ["flag_a", "flag_b"],
  "any":  ["flag_c", "flag_d"],
  "none": ["flag_e"],
  "meters": { "trust": { "min": 40 }, "money": { "max": 20 } }
}
```

| Part | Meaning |
| --- | --- |
| `all` | Every listed flag is on. |
| `any` | At least one listed flag is on. |
| `none` | None of the listed flags are on. |
| `meters` | Each listed meter is within `min` / `max` (inclusive). |

---

## Placeholders

Can be used in any text: titles, situations, consequences, headlines, endings, How to Play.

| Placeholder | Becomes |
| --- | --- |
| `{appName}` | The startup's name: the one the player typed, or `appName` from `config.json` if they left it blank. |
| `{founderName}` | The founder name the player typed, or `defaultFounderName` if they left it blank. |
| `{users}` | Current user count, e.g. `2,450`. |
| `{quarter}` / `{totalQuarters}` | Current quarter number / 6. |
| `{meter:trust}` | Current value of a meter (`money`, `trust`, `society`, `morale`). |
| `{flag:scraped_art}` | The description of that flag from `headlines.json` → `flagDescriptions`. |
| `{flag_description}` | Description of the flags the current choice set. If it set none, the most recent flag. |
| `{triggerMeter}` / `{triggerValue}` | Early endings only: which meter ended the game and whether it hit 0 or 100. |

---

## callbacks.json

A callback is a delayed consequence: an extra card that appears at the start of a later quarter, before that quarter's event.

```json
{ "callbacks": [ { ...callback... } ] }
```

| Field | Required | What it does |
| --- | --- | --- |
| `id` | yes | Unique name. |
| `trigger` | yes | Condition. Checked after every choice. When it first becomes true, the callback is scheduled. |
| `delay` | yes | Quarters to wait (1, 2 or 3). Set in Q1 with delay 3 → appears in Q4. Anything scheduled after Q6 never happens. |
| `title`, `situation` | yes | Card text. |
| `unit`, `icon`, `imageAlt`, `image`, `variants`, `conceptNote` | no | Same as events. |
| `choices` | no | **Decision mode:** same choice fields as events. |
| `consequence`, `meterChanges`, `setFlags`, `clearFlags`, `headlineTemplate`, `continueLabel` | no | **Notice mode** (no `choices`): the player reads it, presses `continueLabel` (default "Continue") and the effects apply. |

When the quarter arrives, the trigger is checked again. If it is no longer true (a later choice cleared the flag), the callback is cancelled. Each callback happens at most once.

---

## headlines.json

| Field | What it does |
| --- | --- |
| `templates` | `{ "id": "text" }`. A value can also be a list of texts; one is picked at random. Choices point here with `headlineTemplate`. |
| `flagDescriptions` | `{ "flag_name": "short phrase" }`, used by `{flag_description}` and `{flag:name}`. Write them to fit a sentence: `"copying student art without permission"`. |
| `quietQuarterTemplate` | Template id used when a quarter has no event. |
| `conditionalHeadlines` | List of `{ "id", "when", "template", "once" }`. At the end of each quarter, any whose `when` is true adds a headline. `once` (default true) means it only appears one time. |

---

## endings.json

```json
{ "magazine": "Name on the cover", "endings": [ ...endings... ] }
```

| Field | Required | What it does |
| --- | --- | --- |
| `id` | yes | Unique name. |
| `type` | yes | `"early"`: a meter hit 0 (or 100). `"final"`: the player finished every quarter. |
| `triggers` | early only | List like `[{ "meter": "money", "at": 0 }, { "meter": "money", "at": 100 }]`. Which meter limits use this ending. |
| `conditions` | no | Condition that must also be true (meters and flags at the moment the game ends). |
| `priority` | no | Highest priority wins when several endings match (default 0). |
| `isDefault` | one of each type | Used when no other ending of its type matches. You need exactly one default early ending and one default final ending. |
| `coverHeadline` | yes | Big headline on the magazine cover. |
| `body` | yes | List of paragraphs: the cover story about the founder. |
| `magazine` | no | Overrides the magazine name for this ending. |
| `issue` | no | Small line under the masthead, e.g. `"Year-End Issue"`. |
| `coverSubhead` | no | Smaller text under the headline. |
| `coverLines` | no | List of short teasers on the cover. |
| `storyTitle` | no | Title of the article (defaults to `coverHeadline`). |
| `pullQuote` | no | A highlighted quote in the article. |
| `tone` | no | `"good"`, `"mixed"` or `"bad"`. Sets the cover color. |
| `variants` | no | Like event variants, with `when` plus any of `tone`, `coverHeadline`, `coverSubhead`, `coverLines`, `storyTitle`, `body`, `pullQuote`. A variant's `tone` replaces the ending's, so a "bad" ending can have a softer "mixed" version. Add `"_label": "short name"` to a variant to name it in the balance report (the game ignores it). |

Tip: write one early ending for each of the 8 limits (4 meters × 0 and 100), e.g. money 0 = bankrupt, trust 0 = users leave, society 0 = banned by schools, morale 0 = team quits.

---

## config.json

| Field | What it does |
| --- | --- |
| `appName` | The startup's default name. Players can type their own on the New game screen, so story text must say `{appName}`, never the name itself. |
| `gameTitle`, `tagline` | Title screen text. |
| `defaultFounderName` | Used when the player leaves the founder name blank. It may use `{appName}` and no other placeholder. Cramwell uses `"{appName}'s founder"`, so it follows the startup name. |
| `totalQuarters` | Number of quarters (6). |
| `startingMeters` | Start values, each between 1 and 99 (50 by default). |
| `startingUsers` | Users at launch. |
| `meters` | For each meter: `label`, `icon`, `description` (shown when hovering the meter). |
| `usersLabel` | Name for the users count. |
| `userGrowth` | `basePercent` and `percentPerTrustPoint`: how users grow each quarter. |
| `maxMeterEndsGame` | `true`: reaching 100 also ends the game. |
| `meterVariance` | Randomness. `0` (off): the same choice always moves the meters by exactly the same amount. `2`: each change moves up to 2 points more or less, but never flips from good to bad or drops to 0. Cramwell uses `0`. |
| `showConceptAfterEachChoice` | `true`: also show the concept note right after each choice, not only in the recap. |
| `units` | Course units: `{ "id", "name", "color" }`. Color is a hex code like `"#38e8ff"`. |
| `howToPlay` | List of short paragraphs for the How to Play screen (keep it under 80 words). |
| `intro` | `title` and `text` shown before Q1. |
| `quietQuarter` | `title`, `situation`, `icon`, `imageAlt` for quarters that have no event. |

## Writing rules Cramwell follows

Keep to these when you edit, so the game stays consistent:

- **Lengths:** situations 60-90 words, choice labels under 10 words, consequences 40-70 words, concept notes 1-2 sentences.
- **No hints before choosing.** A label never says what it does to the meters.
- **Everything is fictional.** No real people, schools, districts or companies. Prefer "a big art-sharing site" to a made-up name, and web-search any name you do invent.
- **Nobody is the joke.** No headline or ending mocks students, teachers, artists, English learners, tutors or any other group.
- **No em dashes.** Use a comma, a colon or a new sentence.
- **Never type the startup's name.** Write `{appName}`, so the name the player picked shows up. `npm run validate` warns if any text types the default name.
- **Numbers:** greedy and ethical choices are risky (their biggest move is 15-25); middle choices are safe (every move 5 or less). `npm run balance` checks this.
- **Facts get listed.** Add any real-world claim to [VERIFY.md](VERIFY.md) with the type of source that can check it.

## credits.json

`title` plus `sections`: a list of `{ "heading": "...", "body": ["paragraph", ...] }`.
Keep the AI disclosure honest and specific: what AI built, what you wrote, and how you checked it.
