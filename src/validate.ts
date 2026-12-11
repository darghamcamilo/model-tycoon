// Checks content files for mistakes and returns a list of friendly messages.
// Used by `npm run validate` (Node) and by the in-game debug panel (?debug=1).
// Must stay free of DOM and Vite-only code.
import { ICON_NAMES } from './icons.ts';
import { KNOWN_PLACEHOLDERS } from './text.ts';
import { METER_KEYS, STRATEGY_TAGS } from './types.ts';

export interface Issue {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

const KEYS = {
  config: ['appName', 'gameTitle', 'tagline', 'defaultFounderName', 'totalQuarters', 'startingMeters', 'startingUsers', 'meters', 'usersLabel', 'userGrowth', 'maxMeterEndsGame', 'meterVariance', 'showConceptAfterEachChoice', 'units', 'howToPlay', 'intro', 'quietQuarter'],
  event: ['id', 'quarter', 'unit', 'title', 'situation', 'icon', 'image', 'imageAlt', 'priority', 'requires', 'variants', 'choices', 'conceptNote'],
  choice: ['id', 'label', 'requires', 'consequence', 'meterChanges', 'setFlags', 'clearFlags', 'headlineTemplate', 'conceptNote', 'strategy'],
  variant: ['when', 'title', 'situation', 'icon', 'imageAlt', 'conceptNote'],
  condition: ['all', 'any', 'none', 'meters'],
  callback: ['id', 'trigger', 'delay', 'unit', 'title', 'situation', 'icon', 'image', 'imageAlt', 'variants', 'conceptNote', 'choices', 'continueLabel', 'consequence', 'meterChanges', 'setFlags', 'clearFlags', 'headlineTemplate'],
  ending: ['id', 'type', 'isDefault', 'priority', 'triggers', 'conditions', 'tone', 'magazine', 'issue', 'coverHeadline', 'coverSubhead', 'coverLines', 'storyTitle', 'body', 'pullQuote', 'variants'],
  endingVariant: ['when', 'tone', 'coverHeadline', 'coverSubhead', 'coverLines', 'storyTitle', 'body', 'pullQuote'],
  headlines: ['flagDescriptions', 'templates', 'conditionalHeadlines', 'quietQuarterTemplate'],
  conditionalHeadline: ['id', 'when', 'template', 'once'],
  conceptNote: ['term', 'text'],
};

export interface RawContent {
  config: unknown;
  events: unknown;
  callbacks: unknown;
  headlines: unknown;
  endings: unknown;
  credits: unknown;
}

export function validateContent(raw: RawContent): Issue[] {
  const issues: Issue[] = [];
  const err = (where: string, message: string) => issues.push({ level: 'error', where, message });
  const warn = (where: string, message: string) => issues.push({ level: 'warning', where, message });

  const unknownKeys = (o: Obj, allowed: string[], where: string) => {
    for (const k of Object.keys(o)) {
      if (k.startsWith('_') || allowed.includes(k)) continue;
      const close = allowed.find((a) => a.toLowerCase() === k.toLowerCase() || a.startsWith(k) || k.startsWith(a));
      warn(where, `Unknown field "${k}" (it will be ignored).${close ? ` Did you mean "${close}"?` : ''}`);
    }
  };

  // ---------- config ----------
  const config = isObj(raw.config) ? raw.config : {};
  if (!isObj(raw.config)) err('config.json', 'config.json must be an object { ... }.');
  unknownKeys(config, KEYS.config, 'config.json');
  for (const k of ['appName', 'gameTitle', 'defaultFounderName', 'usersLabel']) {
    if (!isStr(config[k])) err('config.json', `"${k}" must be text.`);
  }
  if (isStr(config.defaultFounderName)) {
    const others = [...config.defaultFounderName.matchAll(/\{([a-zA-Z_]+)[^}]*\}/g)].map((m) => m[1]).filter((k) => k !== 'appName');
    if (others.length) warn('config.json', `"defaultFounderName" can only use {appName}. Take out ${others.map((k) => `{${k}}`).join(' ')}.`);
  }
  // Players can rename the startup, so story text must say {appName}, never the default name itself.
  const appLiteral = isStr(config.appName) ? config.appName.trim() : '';
  const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const appLiteralRe = appLiteral.length >= 3 ? new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(appLiteral)}(?=$|[^\\p{L}\\p{N}])`, 'u') : null;
  const total = isNum(config.totalQuarters) ? config.totalQuarters : 6;
  if (!isNum(config.totalQuarters) || config.totalQuarters < 1) err('config.json', '"totalQuarters" must be a number (6).');
  const sm = isObj(config.startingMeters) ? config.startingMeters : {};
  for (const m of METER_KEYS) {
    const v = sm[m];
    if (!isNum(v) || v <= 0 || v >= 100) err('config.json → startingMeters', `"${m}" must be a number between 1 and 99.`);
  }
  if (!isNum(config.startingUsers)) err('config.json', '"startingUsers" must be a number.');
  if (config.meterVariance !== undefined && (!isNum(config.meterVariance) || config.meterVariance < 0 || config.meterVariance > 10))
    err('config.json', '"meterVariance" must be a number from 0 (off) to 10.');
  const meterCfg = isObj(config.meters) ? config.meters : {};
  for (const m of METER_KEYS) {
    const mc = meterCfg[m];
    if (!isObj(mc) || !isStr(mc.label)) err('config.json → meters', `"${m}" needs a "label".`);
    else if (mc.icon !== undefined && !ICON_NAMES.includes(String(mc.icon))) warn(`config.json → meters → ${m}`, `Unknown icon "${mc.icon}".`);
  }
  const unitIds = new Set<string>();
  if (!Array.isArray(config.units) || config.units.length === 0) err('config.json', '"units" must be a list of { "id", "name" }.');
  else
    config.units.forEach((u, i) => {
      if (!isObj(u) || !isStr(u.id) || !isStr(u.name)) err(`config.json → units[${i}]`, 'Each unit needs an "id" and a "name".');
      else {
        if (unitIds.has(u.id)) err(`config.json → units[${i}]`, `Duplicate unit id "${u.id}".`);
        unitIds.add(u.id);
      }
    });
  if (!isStrArr(config.howToPlay)) err('config.json', '"howToPlay" must be a list of text paragraphs.');
  else {
    const words = config.howToPlay.join(' ').split(/\s+/).filter(Boolean).length;
    if (words > 80) warn('config.json → howToPlay', `How to Play is ${words} words. The target is 80 or fewer.`);
  }
  if (!isObj(config.intro) || !isStr(config.intro.title) || !isStr(config.intro.text)) err('config.json', '"intro" needs "title" and "text".');
  if (!isObj(config.quietQuarter) || !isStr(config.quietQuarter.title) || !isStr(config.quietQuarter.situation))
    err('config.json', '"quietQuarter" needs "title" and "situation".');

  // ---------- headlines ----------
  const headlines = isObj(raw.headlines) ? raw.headlines : {};
  if (!isObj(raw.headlines)) err('headlines.json', 'headlines.json must be an object { ... }.');
  unknownKeys(headlines, KEYS.headlines, 'headlines.json');
  const templates = isObj(headlines.templates) ? headlines.templates : {};
  if (!isObj(headlines.templates)) err('headlines.json', '"templates" must be an object of { "templateId": "text" }.');
  const flagDescriptions = isObj(headlines.flagDescriptions) ? headlines.flagDescriptions : {};
  if (!isObj(headlines.flagDescriptions)) err('headlines.json', '"flagDescriptions" must be an object of { "flag_name": "description" }.');

  // Gather all flags that can be set anywhere.
  const settable = new Set<string>();
  const gatherFlags = (choices: unknown) => {
    if (!Array.isArray(choices)) return;
    for (const c of choices) if (isObj(c) && isStrArr(c.setFlags)) c.setFlags.forEach((f) => settable.add(f));
  };
  const events = Array.isArray(raw.events) ? raw.events : [];
  const callbacks = Array.isArray(raw.callbacks) ? raw.callbacks : [];
  events.forEach((e) => isObj(e) && gatherFlags(e.choices));
  callbacks.forEach((c) => {
    if (!isObj(c)) return;
    gatherFlags(c.choices);
    if (isStrArr(c.setFlags)) c.setFlags.forEach((f) => settable.add(f));
  });

  const checkText = (text: unknown, where: string, field: string, required = true) => {
    if (text === undefined && !required) return;
    if (!isStr(text)) {
      err(where, `"${field}" must be text.`);
      return;
    }
    if (appLiteralRe?.test(text))
      warn(where, `"${field}" types the startup's default name "${appLiteral}". Write {appName} instead, so the name the player picks shows up.`);
    const re = /\{([a-zA-Z_]+)(?::([a-zA-Z0-9_\-]+))?\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const [, key, arg] = m;
      if (key === 'flag') {
        if (!arg) warn(where, `"{flag}" needs a flag name, like {flag:my_flag}.`);
        else if (!settable.has(arg)) warn(where, `"${field}" mentions flag "${arg}", which no choice ever sets.`);
      } else if (key === 'meter') {
        if (!arg || !(METER_KEYS as string[]).includes(arg)) warn(where, `"{meter:${arg ?? ''}}" must name one of: ${METER_KEYS.join(', ')}.`);
      } else if (!KNOWN_PLACEHOLDERS.includes(key)) {
        warn(where, `Unknown placeholder "{${key}}" in "${field}". Known: ${KNOWN_PLACEHOLDERS.map((p) => `{${p}}`).join(' ')} {flag:name} {meter:name}`);
      }
    }
  };

  const checkCondition = (cond: unknown, where: string) => {
    if (cond === undefined) return;
    if (!isObj(cond)) return err(where, 'A condition must be an object like { "all": ["flag"] }.');
    unknownKeys(cond, KEYS.condition, where);
    for (const k of ['all', 'any', 'none'] as const) {
      if (cond[k] === undefined) continue;
      if (!isStrArr(cond[k])) err(where, `"${k}" must be a list of flag names.`);
      else
        (cond[k] as string[]).forEach((f) => {
          if (!settable.has(f)) warn(where, `Checks flag "${f}", but no choice ever sets it. Typo?`);
        });
    }
    if (cond.meters !== undefined) {
      if (!isObj(cond.meters)) err(where, '"meters" must be an object like { "trust": { "min": 40 } }.');
      else
        for (const [m, r] of Object.entries(cond.meters)) {
          if (!(METER_KEYS as string[]).includes(m)) err(where, `Unknown meter "${m}". Use: ${METER_KEYS.join(', ')}.`);
          if (!isObj(r) || (r.min !== undefined && !isNum(r.min)) || (r.max !== undefined && !isNum(r.max)))
            err(where, `Meter range for "${m}" must look like { "min": 20, "max": 80 }.`);
        }
    }
  };

  const checkConcept = (note: unknown, where: string) => {
    if (note === undefined || typeof note === 'string') return;
    if (!isObj(note) || !isStr(note.term) || !isStr(note.text)) err(where, '"conceptNote" must be { "term": "...", "text": "..." }.');
    else unknownKeys(note, KEYS.conceptNote, where + ' → conceptNote');
  };

  const checkIcon = (icon: unknown, where: string) => {
    if (icon !== undefined && !ICON_NAMES.includes(String(icon)))
      warn(where, `Unknown icon "${icon}". Available: ${ICON_NAMES.join(', ')}.`);
  };

  const checkMeterChanges = (mc: unknown, where: string) => {
    if (mc === undefined) return;
    if (!isObj(mc)) return err(where, '"meterChanges" must be an object like { "money": -10, "trust": 5 }.');
    for (const [k, v] of Object.entries(mc)) {
      if (k.startsWith('_')) continue;
      if (![...METER_KEYS, 'users'].includes(k)) err(where, `Unknown meter "${k}" in meterChanges. Use: ${METER_KEYS.join(', ')}, users.`);
      else if (!isNum(v)) err(where, `meterChanges.${k} must be a number (like 10 or -5), not ${JSON.stringify(v)}.`);
      else if (k !== 'users' && Math.abs(v) > 50) warn(where, `meterChanges.${k} is ${v}. Changes over 50 can end the game in one move.`);
    }
  };

  const checkHeadlineRef = (id: unknown, where: string) => {
    if (id === undefined) return;
    if (!isStr(id)) return err(where, '"headlineTemplate" must be the id of a template in headlines.json.');
    if (!(id in templates)) err(where, `headlineTemplate "${id}" does not exist in headlines.json → templates.`);
  };

  const checkChoice = (c: unknown, where: string) => {
    if (!isObj(c)) return err(where, 'Each choice must be an object { ... }.');
    unknownKeys(c, KEYS.choice, where);
    checkText(c.label, where, 'label');
    checkText(c.consequence, where, 'consequence');
    checkCondition(c.requires, where + ' → requires');
    checkMeterChanges(c.meterChanges, where);
    for (const k of ['setFlags', 'clearFlags']) if (c[k] !== undefined && !isStrArr(c[k])) err(where, `"${k}" must be a list of flag names.`);
    checkHeadlineRef(c.headlineTemplate, where);
    checkConcept(c.conceptNote, where);
    if (c.strategy !== undefined && !(STRATEGY_TAGS as string[]).includes(String(c.strategy)))
      err(where, `"strategy" must be one of: ${STRATEGY_TAGS.join(', ')}.`);
  };

  /** The balance simulator needs one greedy, one ethical and one middle choice that are always visible. */
  const checkStrategyTags = (choices: unknown[], where: string) => {
    const tags = choices.filter((c) => isObj(c) && c.requires === undefined).map((c) => (c as Obj).strategy);
    const missing = STRATEGY_TAGS.filter((t) => !tags.includes(t));
    if (missing.length) warn(where, `No always-visible choice is tagged "strategy": ${missing.map((m) => `"${m}"`).join(', ')}. npm run balance will guess.`);
    for (const t of STRATEGY_TAGS) if (tags.filter((x) => x === t).length > 1) warn(where, `More than one always-visible choice is tagged "${t}".`);
  };

  const checkVariants = (variants: unknown, where: string, allowed: string[]) => {
    if (variants === undefined) return;
    if (!Array.isArray(variants)) return err(where, '"variants" must be a list.');
    variants.forEach((v, i) => {
      const w = `${where} → variants[${i}]`;
      if (!isObj(v)) return err(w, 'Each variant must be an object.');
      unknownKeys(v, allowed, w);
      if (!isObj(v.when)) err(w, 'A variant needs a "when" condition.');
      checkCondition(v.when, w + ' → when');
      for (const k of ['title', 'situation', 'coverHeadline', 'coverSubhead', 'storyTitle', 'pullQuote']) if (v[k] !== undefined) checkText(v[k], w, k);
      checkIcon(v.icon, w);
      checkConcept(v.conceptNote, w);
      if (v.tone !== undefined && !['good', 'mixed', 'bad'].includes(String(v.tone))) warn(w, '"tone" should be "good", "mixed" or "bad".');
    });
  };

  // ---------- events ----------
  if (!isObj(raw.events) && !Array.isArray(raw.events)) err('events.json', 'events.json must contain { "events": [ ... ] }.');
  const ids = new Set<string>();
  const quartersWithEvents = new Set<number>();
  events.forEach((e, i) => {
    const where = `events.json → events[${i}]${isObj(e) && isStr(e.id) ? ` "${e.id}"` : ''}`;
    if (!isObj(e)) return err(where, 'Each event must be an object { ... }.');
    unknownKeys(e, KEYS.event, where);
    if (!isStr(e.id)) err(where, 'Missing "id".');
    else if (ids.has(e.id)) err(where, `Duplicate id "${e.id}".`);
    else ids.add(e.id);
    if (!isNum(e.quarter) || e.quarter < 1 || e.quarter > total || !Number.isInteger(e.quarter))
      err(where, `"quarter" must be a whole number from 1 to ${total}.`);
    else quartersWithEvents.add(e.quarter);
    if (!isStr(e.unit)) err(where, 'Missing "unit".');
    else if (!unitIds.has(e.unit)) err(where, `Unit "${e.unit}" is not listed in config.json → units.`);
    checkText(e.title, where, 'title');
    checkText(e.situation, where, 'situation');
    checkIcon(e.icon, where);
    if (e.image !== undefined && !isStr(e.imageAlt)) err(where, 'An event with an "image" needs "imageAlt" text.');
    if (!isStr(e.imageAlt)) warn(where, 'Add "imageAlt": a short description of the card picture for screen readers.');
    checkCondition(e.requires, where + ' → requires');
    checkVariants(e.variants, where, KEYS.variant);
    checkConcept(e.conceptNote, where);
    if (e.conceptNote === undefined) warn(where, 'No "conceptNote": the Decision Recap will have nothing to teach for this event.');
    if (!Array.isArray(e.choices) || e.choices.length === 0) err(where, '"choices" must be a list with at least one choice.');
    else {
      const always = e.choices.filter((c) => isObj(c) && c.requires === undefined).length;
      if (always < 3) warn(where, `Only ${always} choice(s) are always visible. Players should normally see 3.`);
      e.choices.forEach((c, j) => checkChoice(c, `${where} → choices[${j}]`));
      checkStrategyTags(e.choices, where);
    }
  });
  for (let q = 1; q <= total; q++) {
    if (!quartersWithEvents.has(q)) warn('events.json', `No event for Q${q}. Players will see the "quiet quarter" card.`);
  }

  // ---------- callbacks ----------
  callbacks.forEach((c, i) => {
    const where = `callbacks.json → callbacks[${i}]${isObj(c) && isStr(c.id) ? ` "${c.id}"` : ''}`;
    if (!isObj(c)) return err(where, 'Each callback must be an object { ... }.');
    unknownKeys(c, KEYS.callback, where);
    if (!isStr(c.id)) err(where, 'Missing "id".');
    else if (ids.has(c.id)) err(where, `Duplicate id "${c.id}" (ids must be unique across events and callbacks).`);
    else ids.add(c.id);
    if (!isObj(c.trigger)) err(where, 'A callback needs a "trigger" condition, e.g. { "all": ["my_flag"] }.');
    checkCondition(c.trigger, where + ' → trigger');
    if (!isNum(c.delay) || c.delay < 1 || !Number.isInteger(c.delay)) err(where, '"delay" must be a whole number of quarters (1, 2 or 3).');
    if (c.unit !== undefined && !unitIds.has(String(c.unit))) err(where, `Unit "${c.unit}" is not listed in config.json → units.`);
    checkText(c.title, where, 'title');
    checkText(c.situation, where, 'situation');
    checkIcon(c.icon, where);
    checkVariants(c.variants, where, KEYS.variant);
    checkConcept(c.conceptNote, where);
    if (Array.isArray(c.choices) && c.choices.length > 0) {
      c.choices.forEach((ch, j) => checkChoice(ch, `${where} → choices[${j}]`));
      if (c.choices.filter((ch) => isObj(ch) && ch.requires === undefined).length >= 3) checkStrategyTags(c.choices, where);
      for (const k of ['consequence', 'meterChanges', 'setFlags', 'clearFlags', 'headlineTemplate', 'continueLabel'])
        if (c[k] !== undefined) warn(where, `"${k}" is ignored because this callback has "choices".`);
    } else {
      checkText(c.consequence, where, 'consequence');
      checkMeterChanges(c.meterChanges, where);
      checkHeadlineRef(c.headlineTemplate, where);
      checkText(c.continueLabel, where, 'continueLabel', false);
    }
  });

  // ---------- headlines (contents) ----------
  for (const [id, t] of Object.entries(templates)) {
    const where = `headlines.json → templates → ${id}`;
    if (Array.isArray(t)) t.forEach((x) => checkText(x, where, 'template'));
    else checkText(t, where, 'template');
  }
  for (const f of settable) {
    if (!isStr(flagDescriptions[f])) warn('headlines.json → flagDescriptions', `Flag "${f}" has no description. {flag_description} will show "${f.replace(/_/g, ' ')}".`);
  }
  if (headlines.quietQuarterTemplate !== undefined) checkHeadlineRef(headlines.quietQuarterTemplate, 'headlines.json → quietQuarterTemplate');
  if (headlines.conditionalHeadlines !== undefined) {
    if (!Array.isArray(headlines.conditionalHeadlines)) err('headlines.json', '"conditionalHeadlines" must be a list.');
    else
      headlines.conditionalHeadlines.forEach((ch, i) => {
        const where = `headlines.json → conditionalHeadlines[${i}]`;
        if (!isObj(ch)) return err(where, 'Must be an object.');
        unknownKeys(ch, KEYS.conditionalHeadline, where);
        if (!isStr(ch.id)) err(where, 'Missing "id".');
        if (!isObj(ch.when)) err(where, 'Needs a "when" condition.');
        checkCondition(ch.when, where + ' → when');
        if (!isStr(ch.template)) err(where, 'Needs a "template" id.');
        else checkHeadlineRef(ch.template, where);
      });
  }

  // ---------- endings ----------
  const endingsFile = isObj(raw.endings) ? raw.endings : {};
  if (!isStr(endingsFile.magazine)) err('endings.json', '"magazine" (the magazine name on the cover) must be text.');
  const endings = Array.isArray(endingsFile.endings) ? endingsFile.endings : [];
  if (!Array.isArray(endingsFile.endings)) err('endings.json', 'endings.json must contain { "endings": [ ... ] }.');
  let defaultEarly = 0;
  let defaultFinal = 0;
  const coveredTriggers = new Set<string>();
  const endingIds = new Set<string>();
  endings.forEach((e, i) => {
    const where = `endings.json → endings[${i}]${isObj(e) && isStr(e.id) ? ` "${e.id}"` : ''}`;
    if (!isObj(e)) return err(where, 'Each ending must be an object.');
    unknownKeys(e, KEYS.ending, where);
    if (!isStr(e.id)) err(where, 'Missing "id".');
    else if (endingIds.has(e.id)) err(where, `Duplicate id "${e.id}".`);
    else endingIds.add(e.id);
    if (e.type !== 'early' && e.type !== 'final') err(where, '"type" must be "early" (a meter hit 0 or 100) or "final" (after the last quarter).');
    if (e.isDefault === true) e.type === 'early' ? defaultEarly++ : defaultFinal++;
    if (e.type === 'early') {
      if (e.triggers !== undefined && !Array.isArray(e.triggers)) err(where, '"triggers" must be a list like [ { "meter": "money", "at": 0 } ].');
      if (Array.isArray(e.triggers))
        e.triggers.forEach((t, j) => {
          if (!isObj(t) || !(METER_KEYS as string[]).includes(String(t.meter)) || (t.at !== 0 && t.at !== 100))
            err(`${where} → triggers[${j}]`, 'Each trigger must be { "meter": "money" | "trust" | "society" | "morale", "at": 0 or 100 }.');
          else coveredTriggers.add(`${t.meter}:${t.at}`);
        });
      if (!e.isDefault && (!Array.isArray(e.triggers) || e.triggers.length === 0)) warn(where, 'Early ending has no "triggers", so it can only be used as the default.');
    } else if (e.triggers !== undefined) warn(where, '"triggers" only matter for "early" endings.');
    checkCondition(e.conditions, where + ' → conditions');
    checkText(e.coverHeadline, where, 'coverHeadline');
    if (!isStrArr(e.body) || e.body.length === 0) err(where, '"body" must be a list of paragraphs.');
    else e.body.forEach((p) => checkText(p, where, 'body'));
    for (const k of ['coverSubhead', 'storyTitle', 'pullQuote', 'issue', 'magazine']) checkText(e[k], where, k, false);
    if (e.coverLines !== undefined && !isStrArr(e.coverLines)) err(where, '"coverLines" must be a list of short texts.');
    if (e.tone !== undefined && !['good', 'mixed', 'bad'].includes(String(e.tone))) warn(where, '"tone" should be "good", "mixed" or "bad".');
    checkVariants(e.variants, where, KEYS.endingVariant);
  });
  if (defaultEarly !== 1) err('endings.json', `There must be exactly one early ending with "isDefault": true (found ${defaultEarly}).`);
  if (defaultFinal !== 1) err('endings.json', `There must be exactly one final ending with "isDefault": true (found ${defaultFinal}).`);
  const missing: string[] = [];
  for (const m of METER_KEYS) {
    if (!coveredTriggers.has(`${m}:0`)) missing.push(`${m} at 0`);
    if (config.maxMeterEndsGame !== false && !coveredTriggers.has(`${m}:100`)) missing.push(`${m} at 100`);
  }
  if (missing.length) warn('endings.json', `No specific early ending for: ${missing.join(', ')}. The default early ending will be used.`);

  // ---------- credits ----------
  const credits = raw.credits;
  if (!isObj(credits) || !isStr(credits.title) || !Array.isArray(credits.sections))
    err('credits.json', 'credits.json needs "title" and a list of "sections".');
  else
    credits.sections.forEach((s, i) => {
      if (!isObj(s) || !isStr(s.heading) || !isStrArr(s.body)) err(`credits.json → sections[${i}]`, 'Each section needs "heading" and "body" (a list of paragraphs).');
    });

  // Anything still marked as unfinished
  const files: [string, unknown][] = [
    ['config.json', raw.config],
    ['events.json', raw.events],
    ['callbacks.json', raw.callbacks],
    ['headlines.json', raw.headlines],
    ['endings.json', raw.endings],
    ['credits.json', raw.credits],
  ];
  const markers: [string, RegExp][] = [
    ['PLACEHOLDER', /PLACEHOLDER/g],
    ['TEMP', /\bTEMP\b/g],
    ['[FILL IN', /\[FILL IN/g],
  ];
  for (const [file, data] of files) {
    const text = JSON.stringify(data ?? '');
    for (const [label, re] of markers) {
      const n = text.match(re)?.length ?? 0;
      if (n > 0) warn(file, `"${label}" still appears ${n} time(s). Replace it before you publish.`);
    }
  }

  return issues;
}
