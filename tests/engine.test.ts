// Engine tests. Run with: npm test
//
// These tests use their own small story (the fixture below), not public/data,
// so rewriting the game's content never breaks them. They check the rules the
// content relies on: callbacks, variants, endings, headlines, growth, saving.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.ts';
import { checkCondition } from '../src/conditions.ts';
import * as storage from '../src/storage.ts';
import { fill } from '../src/text.ts';
import { validateContent } from '../src/validate.ts';
import type { Content, GameState } from '../src/types.ts';

/** A three-quarter story. Q3 has no event, so it shows the quiet card. */
function fixture(): Content {
  return {
    hash: 'fixture',
    config: {
      appName: 'TestApp',
      gameTitle: 'Test Tycoon',
      defaultFounderName: 'the founder',
      totalQuarters: 3,
      startingMeters: { money: 50, trust: 50, society: 50, morale: 50 },
      startingUsers: 1000,
      meters: {
        money: { label: 'Money' },
        trust: { label: 'User Trust' },
        society: { label: 'Society Impact' },
        morale: { label: 'Team Morale' },
      },
      usersLabel: 'Users',
      userGrowth: { basePercent: 8, percentPerTrustPoint: 0.4 },
      maxMeterEndsGame: true,
      meterVariance: 0,
      showConceptAfterEachChoice: true,
      units: [{ id: 'u1', name: 'Unit one' }],
      howToPlay: ['Pick a choice.'],
      intro: { title: 'Intro', text: 'Hello {founderName}.' },
      quietQuarter: { title: 'Quiet', situation: 'Nothing happens.' },
    },
    events: [
      {
        id: 'e1',
        quarter: 1,
        unit: 'u1',
        title: 'First',
        situation: 'Q1 at {appName}.',
        imageAlt: 'A test picture',
        variants: [{ when: { meters: { trust: { max: 40 } } }, title: 'First (low trust)' }],
        choices: [
          { id: 'a', strategy: 'greedy', label: 'A', consequence: 'Took A.', meterChanges: { money: 10, trust: -5, users: 500 }, setFlags: ['flag_a'], headlineTemplate: 'h_a' },
          { id: 'b', strategy: 'ethical', label: 'B', consequence: 'Took B.', meterChanges: { money: -10, trust: 10 }, setFlags: ['flag_b'], headlineTemplate: 'h_b' },
          { id: 'c', strategy: 'middle', label: 'C', consequence: 'Took C.', meterChanges: { morale: 2 } },
          { id: 'd', strategy: 'ethical', label: 'D', consequence: 'Took D.', requires: { all: ['secret'] } },
        ],
        conceptNote: { term: 'Term', text: 'Text.' },
      },
      {
        id: 'e2_flagged',
        quarter: 2,
        unit: 'u1',
        title: 'Second, after A',
        situation: 'Only after A.',
        imageAlt: 'A test picture',
        priority: 5,
        requires: { all: ['flag_a'] },
        choices: [
          { id: 'x', strategy: 'greedy', label: 'X', consequence: 'c' },
          { id: 'y', strategy: 'ethical', label: 'Y', consequence: 'c' },
          { id: 'z', strategy: 'middle', label: 'Z', consequence: 'c' },
        ],
        conceptNote: { term: 'Term', text: 'Text.' },
      },
      {
        id: 'e2',
        quarter: 2,
        unit: 'u1',
        title: 'Second',
        situation: 'Everyone else.',
        imageAlt: 'A test picture',
        choices: [
          { id: 'fix', strategy: 'ethical', label: 'Fix B', consequence: 'c', setFlags: ['fixed_b'] },
          { id: 'nothing', strategy: 'middle', label: 'Do nothing', consequence: 'c' },
          { id: 'drop', strategy: 'greedy', label: 'Drop trust', consequence: 'c', meterChanges: { trust: -30 } },
        ],
        conceptNote: { term: 'Term', text: 'Text.' },
      },
    ],
    callbacks: [
      {
        id: 'cb_notice',
        trigger: { all: ['flag_a'] },
        delay: 2,
        unit: 'u1',
        title: 'Notice',
        situation: 'A notice.',
        imageAlt: 'A test picture',
        continueLabel: 'OK',
        consequence: 'It cost you.',
        meterChanges: { money: -5 },
        setFlags: ['noticed'],
        headlineTemplate: 'h_notice',
        conceptNote: { term: 'Term', text: 'Text.' },
      },
      {
        id: 'cb_b',
        trigger: { all: ['flag_b'], none: ['fixed_b'] },
        delay: 2,
        unit: 'u1',
        title: 'B comes back',
        situation: 'B comes back.',
        imageAlt: 'A test picture',
        continueLabel: 'OK',
        consequence: 'c',
        conceptNote: { term: 'Term', text: 'Text.' },
      },
    ],
    headlines: {
      flagDescriptions: { flag_a: 'choosing A', flag_b: 'choosing B', fixed_b: 'fixing B', noticed: 'a notice', secret: 'a secret' },
      templates: {
        h_a: ['A one {users}', 'A two {users}'],
        h_b: '{appName} praised for {flag_description}',
        h_notice: 'Notice',
        h_alert: 'Trust is {meter:trust}',
        h_quiet: 'Quiet quarter',
      },
      quietQuarterTemplate: 'h_quiet',
      conditionalHeadlines: [{ id: 'trust_alert', when: { meters: { trust: { max: 30 } } }, template: 'h_alert' }],
    },
    endings: {
      magazine: 'TEST MAG',
      endings: [
        { id: 'early_default', type: 'early', isDefault: true, triggers: [{ meter: 'money', at: 0 }], tone: 'bad', coverHeadline: '{triggerMeter} hit {triggerValue}', body: ['b'] },
        { id: 'early_trust_100', type: 'early', priority: 1, triggers: [{ meter: 'trust', at: 100 }], tone: 'mixed', coverHeadline: 'Too trusted', body: ['b'] },
        { id: 'final_default', type: 'final', isDefault: true, tone: 'bad', coverHeadline: 'Default', body: ['b'] },
        {
          id: 'final_hero',
          type: 'final',
          priority: 5,
          conditions: { all: ['flag_b'] },
          tone: 'good',
          coverHeadline: 'Hero',
          body: ['b'],
          variants: [{ when: { all: ['fixed_b'] }, tone: 'mixed', coverHeadline: 'Hero, eventually' }],
        },
      ],
    },
    credits: { title: 'Credits', sections: [] },
  };
}

const raw = (c: Content) => ({ config: c.config, events: c.events, callbacks: c.callbacks, headlines: c.headlines, endings: c.endings, credits: c.credits });

/** Plays forward to the next card that needs a decision, or to the end. Quiet cards are read automatically. */
function advance(s: GameState, c: Content): void {
  for (let i = 0; i < 50 && s.phase !== 'ended'; i++) {
    if (s.phase === 'quarterStart') E.nextCard(s, c);
    else if (s.phase === 'consequence') E.continueGame(s, c);
    else if (s.phase === 'card' && s.card?.kind === 'quiet') E.acknowledgeQuiet(s, c);
    else return;
  }
}

/** Picks the choice with this id on the next decision card. */
function pick(s: GameState, c: Content, id: string): void {
  advance(s, c);
  assert.ok(s.card, 'expected a card');
  const choices = E.cardChoices(s.card, c);
  const i = choices.findIndex((ch) => ch.id === id);
  assert.ok(i >= 0, `no choice "${id}" on ${JSON.stringify(s.card)}`);
  E.choose(s, c, i);
}

/** Reads every remaining notice card until the game ends. */
function finish(s: GameState, c: Content): void {
  for (let i = 0; i < 50 && s.phase !== 'ended'; i++) {
    advance(s, c);
    if (s.phase === 'card') E.choose(s, c, 0);
  }
  assert.equal(s.phase, 'ended');
}

function start(c: Content = fixture()): { c: Content; s: GameState } {
  const s = E.newGame(c, '');
  advance(s, c);
  return { c, s };
}

// ---------- content checks ----------

test('the fixture passes the validator', () => {
  const errors = validateContent(raw(fixture())).filter((i) => i.level === 'error');
  assert.deepEqual(errors, []);
});

test('the validator reports a missing default ending as an error', () => {
  const c = fixture();
  c.endings.endings = c.endings.endings.filter((e) => e.id !== 'final_default');
  const errors = validateContent(raw(c)).filter((i) => i.level === 'error');
  assert.ok(errors.some((e) => e.message.includes('isDefault')), JSON.stringify(errors));
});

test('the validator warns when text types the startup\'s default name instead of {appName}', () => {
  const c = fixture();
  c.events[0].situation = 'Q1 at TestApp.';
  c.events[1].situation = 'TestApplication is a different word, so it is fine.';
  const warnings = validateContent(raw(c)).filter((i) => i.message.includes('Write {appName} instead'));
  assert.equal(warnings.length, 1, JSON.stringify(warnings));
  assert.match(warnings[0].where, /"e1"/);
});

test('the validator warns when the default founder name uses a placeholder other than {appName}', () => {
  const c = fixture();
  c.config.defaultFounderName = "{appName}'s founder";
  assert.deepEqual(validateContent(raw(c)).filter((i) => i.where === 'config.json'), []);
  c.config.defaultFounderName = '{founderName} of {appName}';
  const issues = validateContent(raw(c)).filter((i) => i.where === 'config.json');
  assert.equal(issues.length, 1, JSON.stringify(issues));
  assert.match(issues[0].message, /Take out \{founderName\}/);
});

test('conditions: all, any, none and meter ranges', () => {
  const m = { money: 50, trust: 20, society: 50, morale: 50 };
  const f = { a: 1, b: 2 };
  assert.ok(checkCondition(undefined, f, m));
  assert.ok(checkCondition({ all: ['a', 'b'] }, f, m));
  assert.ok(!checkCondition({ all: ['a', 'c'] }, f, m));
  assert.ok(checkCondition({ any: ['c', 'b'] }, f, m));
  assert.ok(!checkCondition({ any: ['c', 'd'] }, f, m));
  assert.ok(!checkCondition({ none: ['a'] }, f, m));
  assert.ok(checkCondition({ meters: { trust: { max: 20 } } }, f, m));
  assert.ok(!checkCondition({ meters: { trust: { min: 21 } } }, f, m));
});

// ---------- playing a quarter ----------

test('a new game starts in Q1 at the starting meters and shows the Q1 event', () => {
  const { s } = start();
  assert.equal(s.quarter, 1);
  assert.deepEqual(s.meters, { money: 50, trust: 50, society: 50, morale: 50 });
  assert.deepEqual(s.card, { kind: 'event', id: 'e1' });
});

test('a locked choice stays hidden until its flag is set', () => {
  const { c, s } = start();
  const choices = E.cardChoices(s.card!, c);
  assert.deepEqual(E.visibleChoiceIndices(choices, s), [0, 1, 2]);
  s.flags.secret = 1;
  assert.deepEqual(E.visibleChoiceIndices(choices, s), [0, 1, 2, 3]);
});

test('choosing applies meter changes and flags, and records the choice', () => {
  const { c, s } = start();
  pick(s, c, 'b');
  assert.deepEqual(s.meters, { money: 40, trust: 60, society: 50, morale: 50 });
  assert.ok('flag_b' in s.flags);
  assert.equal(s.phase, 'consequence');
  assert.equal(s.recap.length, 1);
  assert.deepEqual(s.recap[0].deltas?.meters, { money: -10, trust: 10 });
  assert.equal(s.recap[0].conceptNote?.term, 'Term');
});

test('headlines fill in placeholders, and a list of wordings picks one', () => {
  const { c, s } = start();
  pick(s, c, 'b');
  assert.equal(s.feed.at(-1)?.text, 'TestApp praised for choosing B');
  assert.equal(s.feed.at(-1)?.tone, 'neutral', 'money -10 and trust +10 add up to 0');
  const again = start();
  pick(again.s, again.c, 'a');
  assert.match(again.s.feed.at(-1)!.text, /^A (one|two) 1,500$/);
  assert.equal(again.s.feed.at(-1)?.tone, 'good', 'money +10 and trust -5 add up to more than 0');
});

test('the highest-priority event whose requirement passes is the one shown', () => {
  const afterA = start();
  pick(afterA.s, afterA.c, 'a');
  advance(afterA.s, afterA.c);
  assert.equal(afterA.s.card?.id, 'e2_flagged');
  const afterC = start();
  pick(afterC.s, afterC.c, 'c');
  advance(afterC.s, afterC.c);
  assert.equal(afterC.s.card?.id, 'e2');
});

test('an event variant replaces the text when its condition holds', () => {
  const c = fixture();
  const s = E.newGame(c, '');
  assert.equal(E.applyVariant(c.events[0], s).title, 'First');
  s.meters.trust = 40;
  assert.equal(E.applyVariant(c.events[0], s).title, 'First (low trust)');
});

test('a quarter with no event shows the quiet card', () => {
  const { c, s } = start();
  pick(s, c, 'c');
  pick(s, c, 'nothing');
  E.continueGame(s, c);
  E.nextCard(s, c);
  assert.equal(s.quarter, 3);
  assert.deepEqual(s.card, { kind: 'quiet' });
  E.acknowledgeQuiet(s, c);
  assert.equal(s.feed.at(-1)?.text, 'Quiet quarter');
  assert.equal(s.phase, 'ended');
});

// ---------- callbacks ----------

test('a callback lands `delay` quarters later, before that quarter\'s event', () => {
  const { c, s } = start();
  pick(s, c, 'a');
  assert.equal(s.scheduled.cb_notice, 3);
  pick(s, c, 'x');
  advance(s, c);
  assert.equal(s.quarter, 3);
  assert.deepEqual(s.card, { kind: 'callback', id: 'cb_notice' });
});

test('a notice callback is one "continue" choice that applies its changes', () => {
  const { c, s } = start();
  pick(s, c, 'a');
  pick(s, c, 'x');
  advance(s, c);
  const choices = E.cardChoices(s.card!, c);
  assert.equal(choices.length, 1);
  assert.equal(choices[0].label, 'OK');
  const money = s.meters.money;
  E.choose(s, c, 0);
  assert.equal(s.meters.money, money - 5);
  assert.ok(s.fired.includes('cb_notice'));
  assert.ok('noticed' in s.flags);
});

test('a callback fires at most once, even if its trigger stays true', () => {
  const c = fixture();
  c.config.totalQuarters = 6;
  const { s } = start(c);
  pick(s, c, 'a');
  pick(s, c, 'x');
  finish(s, c);
  assert.equal(s.recap.filter((r) => r.sourceId === 'cb_notice').length, 1);
});

test('a callback is cancelled when its trigger is no longer true', () => {
  const { c, s } = start();
  pick(s, c, 'b');
  assert.equal(s.scheduled.cb_b, 3);
  pick(s, c, 'fix');
  finish(s, c);
  assert.ok(s.cancelled.includes('cb_b'));
  assert.ok(!s.recap.some((r) => r.sourceId === 'cb_b'));
});

test('clearing a flag can cancel a callback too', () => {
  const c = fixture();
  c.events[2].choices.push({ id: 'undo', label: 'Undo B', consequence: 'c', clearFlags: ['flag_b'] });
  const { s } = start(c);
  pick(s, c, 'b');
  pick(s, c, 'undo');
  assert.ok(!('flag_b' in s.flags));
  assert.ok(!s.flagOrder.includes('flag_b'));
  finish(s, c);
  assert.ok(s.cancelled.includes('cb_b'));
});

// ---------- meters and early endings ----------

test('meters stay between 0 and 100, users never go below 0, and 0 ends the game', () => {
  const c = fixture();
  c.events[0].choices[2].meterChanges = { morale: -500, users: -999999 };
  const { s } = start(c);
  pick(s, c, 'c');
  assert.equal(s.meters.morale, 0);
  assert.equal(s.users, 0);
  assert.deepEqual(s.ending, { id: 'early_default', triggerMeter: 'morale', triggerValue: 0 });
  E.continueGame(s, c);
  assert.equal(s.phase, 'ended');
});

test('a meter at 100 uses the early ending made for that meter', () => {
  const { c, s } = start();
  s.meters.trust = 95;
  pick(s, c, 'b');
  assert.deepEqual(s.ending, { id: 'early_trust_100', triggerMeter: 'trust', triggerValue: 100 });
});

test('with maxMeterEndsGame off, a meter at 100 does not end the game', () => {
  const c = fixture();
  c.config.maxMeterEndsGame = false;
  const { s } = start(c);
  s.meters.trust = 95;
  pick(s, c, 'b');
  assert.equal(s.ending, null);
  assert.equal(s.meters.trust, 100);
});

test('when a 0 and a 100 happen on the same choice, the 0 wins', () => {
  const c = fixture();
  c.events[0].choices[1].meterChanges = { money: -100, trust: 100 };
  const { s } = start(c);
  pick(s, c, 'b');
  assert.equal(s.ending?.triggerMeter, 'money');
  assert.equal(s.ending?.triggerValue, 0);
});

// ---------- final endings ----------

test('a final ending whose conditions match beats the default', () => {
  const { c, s } = start();
  pick(s, c, 'b');
  pick(s, c, 'nothing');
  finish(s, c);
  assert.equal(s.ending?.id, 'final_hero');
  assert.equal(E.resolveEnding(E.getEnding(s, c)!, s).tone, 'good');
});

test('an ending variant can change the text and the tone', () => {
  const { c, s } = start();
  pick(s, c, 'b');
  pick(s, c, 'fix');
  finish(s, c);
  const ending = E.resolveEnding(E.getEnding(s, c)!, s);
  assert.equal(ending.coverHeadline, 'Hero, eventually');
  assert.equal(ending.tone, 'mixed');
  assert.deepEqual(ending.body, ['b'], 'fields the variant leaves out stay the same');
});

test('the default final ending catches everyone else', () => {
  const { c, s } = start();
  pick(s, c, 'c');
  pick(s, c, 'nothing');
  finish(s, c);
  assert.equal(s.ending?.id, 'final_default');
});

// ---------- news feed and growth ----------

test('a conditional headline is added once, as an alert', () => {
  const { c, s } = start();
  pick(s, c, 'c');
  pick(s, c, 'drop');
  finish(s, c);
  const alerts = s.feed.filter((h) => h.tone === 'alert');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].text, 'Trust is 20');
});

test('users grow each quarter: basePercent, plus percentPerTrustPoint for every point of trust above 50', () => {
  const at50 = start();
  pick(at50.s, at50.c, 'c');
  E.continueGame(at50.s, at50.c);
  assert.equal(at50.s.quarter, 2);
  assert.equal(at50.s.users, 1080, '1,000 users grow 8%');
  const at60 = start();
  pick(at60.s, at60.c, 'b');
  E.continueGame(at60.s, at60.c);
  assert.equal(at60.s.users, 1120, 'trust 60 adds 0.4 x 10 = 4 more points');
});

test('placeholders fill in names, numbers, flags and meters', () => {
  const c = fixture();
  const s = E.newGame(c, '  Sam  ');
  s.users = 12345;
  s.flags.flag_a = 1;
  s.meters.trust = 42;
  const text = '{appName} {founderName} {users} {flag:flag_a} {meter:trust} Q{quarter} of {totalQuarters}';
  assert.equal(fill(text, { content: c, state: s }), 'TestApp Sam 12,345 choosing A 42 Q1 of 3');
  assert.equal(fill('{founderName}', { content: c, state: E.newGame(c, '') }), 'the founder');
});

// ---------- the names players type ----------

test('typed names are tidied: single spaces, no braces or control characters, a length limit', () => {
  assert.equal(E.cleanName('  Bright \t\n side  ', 24), 'Bright side');
  assert.equal(E.cleanName('{appName} Co\u0007', 24), 'appName Co', 'braces would look like a placeholder');
  assert.equal(E.cleanName('\u202eBackwards', 24), 'Backwards', 'no text-direction tricks');
  assert.equal(E.cleanName('abcdefghij', 4), 'abcd');
  assert.equal(E.cleanName('ab   cd', 3), 'ab', 'no space left over at the cut');
  assert.equal(E.cleanName('\u{1F680}\u{1F680}\u{1F680}', 2), '\u{1F680}\u{1F680}', 'an emoji counts as one character');
  assert.equal(E.cleanName(undefined as unknown as string, 5), '');
});

test('the startup name the player picks fills {appName}, and a blank one keeps the default', () => {
  const c = fixture();
  c.config.defaultFounderName = "{appName}'s founder";
  const text = '{appName} by {founderName}';
  assert.equal(fill(text, { content: c, state: E.newGame(c, '', '  Brightside ') }), "Brightside by Brightside's founder");
  assert.equal(fill(text, { content: c, state: E.newGame(c, '', '   ') }), "TestApp by TestApp's founder");
  assert.equal(fill(text, { content: c, state: E.newGame(c, 'Sam', 'Brightside') }), 'Brightside by Sam');
  assert.equal(fill(text, { content: c, state: E.newGame(c, '', 'Cash$&Co') }), "Cash$&Co by Cash$&Co's founder", 'a $ in a name is just a $');
  assert.equal(E.newGame(c, '', 'x'.repeat(40)).startupName.length, E.MAX_STARTUP_NAME);
});

test('a picked startup name shows up in the headlines', () => {
  const c = fixture();
  const s = E.newGame(c, '', 'Brightside');
  pick(s, c, 'b');
  assert.equal(s.feed.at(-1)?.text, 'Brightside praised for choosing B');
});

// ---------- dashboard history (the trend charts) ----------

test('history records the start, every choice and each quarter\'s user growth', () => {
  const { c, s } = start();
  const startMeters = { money: 50, trust: 50, society: 50, morale: 50 };
  assert.deepEqual(s.history, [{ kind: 'start', quarter: 1, meters: startMeters, users: 1000 }]);
  pick(s, c, 'a');
  assert.deepEqual(s.history.map((h) => h.kind), ['start', 'choice']);
  assert.deepEqual(s.history[1], { kind: 'choice', quarter: 1, meters: { money: 60, trust: 45, society: 50, morale: 50 }, users: 1500 });
  assert.deepEqual(s.history[0].meters, startMeters, 'each point is a copy, not the live meters');
  E.continueGame(s, c);
  assert.equal(s.quarter, 2);
  assert.deepEqual(s.history.map((h) => h.kind), ['start', 'choice', 'growth']);
  assert.deepEqual(s.history[2], { kind: 'growth', quarter: 2, meters: s.history[1].meters, users: 1590 }, '1,500 users grow 8% - 0.4 x 5 = 6%');
});

test('an older save with no startup name or history is upgraded when it loads', () => {
  const { c, s } = start();
  const old = JSON.parse(JSON.stringify(s));
  delete old.startupName;
  delete old.history;
  assert.ok(E.isUsableSave(old, c));
  const up = E.upgradeSave(old);
  assert.equal(up.startupName, '');
  assert.deepEqual(up.history.map((h) => h.kind), ['start']);
  assert.equal(fill('{appName}', { content: c, state: up }), 'TestApp');
});

// ---------- randomness ----------

test('with meterVariance 0, the same choices always give the same game', () => {
  const play = () => {
    const { c, s } = start();
    pick(s, c, 'a');
    pick(s, c, 'y');
    finish(s, c);
    return { meters: s.meters, users: s.users, ending: s.ending, flags: Object.keys(s.flags) };
  };
  assert.deepEqual(play(), play());
});

test('meterVariance wobbles a change but never flips its sign or makes it 0', () => {
  for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
    for (const change of [1, 5, -1, -5, 20, -20]) {
      const out = E.wobble(change, 3, () => r);
      assert.ok(Math.sign(out) === Math.sign(change), `${change} became ${out}`);
      assert.ok(Math.abs(out - change) <= 3, `${change} moved too far: ${out}`);
    }
  }
  assert.equal(E.wobble(7, 0), 7);
  assert.equal(E.wobble(0, 3), 0);
});

// ---------- saving ----------

test('a save is only resumed when it was made with the same content', () => {
  const { c, s } = start();
  const copy = JSON.parse(JSON.stringify(s));
  assert.ok(E.isUsableSave(copy, c));
  assert.ok(!E.isUsableSave({ ...copy, contentHash: 'older content' }, c));
  assert.ok(!E.isUsableSave(null, c));
  assert.ok(!E.isUsableSave('junk', c));
});

test('blocked, broken or missing localStorage never throws', () => {
  const g = globalThis as { window?: unknown };
  const original = g.window;
  try {
    const blocked = () => {
      throw new Error('storage blocked');
    };
    g.window = { localStorage: { getItem: blocked, setItem: blocked, removeItem: blocked } };
    assert.equal(storage.load('x'), null);
    assert.equal(storage.save('x', { a: 1 }), false);
    assert.doesNotThrow(() => storage.remove('x'));

    const mem = new Map<string, string>();
    g.window = {
      localStorage: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, v),
        removeItem: (k: string) => void mem.delete(k),
      },
    };
    assert.equal(storage.save('x', { a: 1 }), true);
    assert.deepEqual(storage.load('x'), { a: 1 });
    mem.set('modelTycoon:x', '{not json');
    assert.equal(storage.load('x'), null, 'a corrupted save is ignored');

    delete g.window;
    assert.equal(storage.load('x'), null, 'no window at all');
    assert.equal(storage.save('x', 1), false);
  } finally {
    if (original === undefined) delete g.window;
    else g.window = original;
  }
});
