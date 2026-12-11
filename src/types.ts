// Shared types for content files (public/data/*.json) and game state.
// No story text lives in this folder: all of it is in public/data.

export type MeterKey = 'money' | 'trust' | 'society' | 'morale';
export const METER_KEYS: MeterKey[] = ['money', 'trust', 'society', 'morale'];
export type Meters = Record<MeterKey, number>;

/** A Condition is used everywhere something depends on flags or meters. */
export interface Condition {
  all?: string[];
  any?: string[];
  none?: string[];
  meters?: Partial<Record<MeterKey, { min?: number; max?: number }>>;
}

export interface ConceptNote {
  term: string;
  text: string;
}

export type MeterChanges = Partial<Record<MeterKey | 'users', number>>;

/** Which play style a choice represents. Only the balance simulator reads it. */
export type StrategyTag = 'greedy' | 'ethical' | 'middle';
export const STRATEGY_TAGS: StrategyTag[] = ['greedy', 'ethical', 'middle'];

export interface Choice {
  id?: string;
  label: string;
  requires?: Condition;
  consequence: string;
  meterChanges?: MeterChanges;
  setFlags?: string[];
  clearFlags?: string[];
  headlineTemplate?: string;
  conceptNote?: ConceptNote | string;
  strategy?: StrategyTag;
}

export interface Variant {
  when: Condition;
  title?: string;
  situation?: string;
  icon?: string;
  imageAlt?: string;
  conceptNote?: ConceptNote | string;
}

export interface GameEvent {
  id: string;
  quarter: number;
  unit: string;
  title: string;
  situation: string;
  icon?: string;
  image?: string;
  imageAlt?: string;
  priority?: number;
  requires?: Condition;
  variants?: Variant[];
  choices: Choice[];
  conceptNote?: ConceptNote | string;
}

export interface Callback {
  id: string;
  trigger: Condition;
  delay: number;
  unit?: string;
  title: string;
  situation: string;
  icon?: string;
  image?: string;
  imageAlt?: string;
  variants?: Variant[];
  conceptNote?: ConceptNote | string;
  /** Decision mode */
  choices?: Choice[];
  /** Notice mode (used when there are no choices) */
  continueLabel?: string;
  consequence?: string;
  meterChanges?: MeterChanges;
  setFlags?: string[];
  clearFlags?: string[];
  headlineTemplate?: string;
}

export interface MeterConfig {
  label: string;
  description?: string;
  icon?: string;
}

export interface Unit {
  id: string;
  name: string;
  color?: string;
}

export interface Config {
  appName: string;
  gameTitle: string;
  tagline?: string;
  defaultFounderName: string;
  totalQuarters: number;
  startingMeters: Meters;
  startingUsers: number;
  meters: Record<MeterKey, MeterConfig>;
  usersLabel: string;
  userGrowth?: { basePercent?: number; percentPerTrustPoint?: number };
  maxMeterEndsGame: boolean;
  /** Random wobble added to each meter change (0 = off). 2 means up to 2 points either way. */
  meterVariance?: number;
  showConceptAfterEachChoice?: boolean;
  units: Unit[];
  howToPlay: string[];
  intro: { title: string; text: string };
  quietQuarter: { title: string; situation: string; icon?: string; imageAlt?: string };
}

export type TemplateValue = string | string[];

export interface ConditionalHeadline {
  id: string;
  when: Condition;
  template: string;
  once?: boolean;
}

export interface Headlines {
  flagDescriptions: Record<string, string>;
  templates: Record<string, TemplateValue>;
  conditionalHeadlines?: ConditionalHeadline[];
  quietQuarterTemplate?: string;
}

export interface EndingTrigger {
  meter: MeterKey;
  at: 0 | 100;
}

export interface EndingVariant {
  when: Condition;
  /** Overrides the ending's tone, e.g. a softer "mixed" version of a "bad" ending. */
  tone?: 'good' | 'mixed' | 'bad';
  coverHeadline?: string;
  coverSubhead?: string;
  coverLines?: string[];
  storyTitle?: string;
  body?: string[];
  pullQuote?: string;
}

export interface Ending {
  id: string;
  type: 'early' | 'final';
  isDefault?: boolean;
  priority?: number;
  triggers?: EndingTrigger[];
  conditions?: Condition;
  tone?: 'good' | 'mixed' | 'bad';
  magazine?: string;
  issue?: string;
  coverHeadline: string;
  coverSubhead?: string;
  coverLines?: string[];
  storyTitle?: string;
  body: string[];
  pullQuote?: string;
  variants?: EndingVariant[];
}

export interface EndingsFile {
  magazine: string;
  endings: Ending[];
}

export interface Credits {
  title: string;
  sections: { heading: string; body: string[] }[];
}

export interface Content {
  config: Config;
  events: GameEvent[];
  callbacks: Callback[];
  headlines: Headlines;
  endings: EndingsFile;
  credits: Credits;
  hash: string;
}

// ---------- Game state ----------

export type CardRef =
  | { kind: 'event'; id: string }
  | { kind: 'callback'; id: string }
  | { kind: 'quiet' };

export interface Headline {
  quarter: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral' | 'alert';
}

export interface Deltas {
  meters: Partial<Record<MeterKey, number>>;
  users: number;
}

export interface RecapEntry {
  quarter: number;
  kind: 'event' | 'callback' | 'quiet';
  sourceId?: string;
  unit?: string;
  title: string;
  choiceLabel?: string;
  consequence?: string;
  deltas?: Deltas;
  conceptNote?: ConceptNote;
  headline?: string;
}

export interface QuarterReport {
  usersBefore: number;
  usersAfter: number;
}

export type Phase = 'quarterStart' | 'card' | 'consequence' | 'ended';

/** The meters and users at one moment, for the dashboard trend lines. */
export interface Snapshot {
  /** start: a new game. choice: after any choice. growth: users grew at the start of a quarter. */
  kind: 'start' | 'choice' | 'growth';
  quarter: number;
  meters: Meters;
  users: number;
}

export interface GameState {
  version: 1;
  contentHash: string;
  founderName: string;
  /** The startup name the player typed. Empty means config.json's appName. */
  startupName: string;
  quarter: number;
  phase: Phase;
  meters: Meters;
  users: number;
  /** flag name -> quarter it was set in */
  flags: Record<string, number>;
  /** flag names in the order they were set (for {flag_description}) */
  flagOrder: string[];
  /** callback id -> quarter it will fire */
  scheduled: Record<string, number>;
  fired: string[];
  cancelled: string[];
  queue: string[];
  mainDone: boolean;
  card: CardRef | null;
  report: QuarterReport | null;
  lastResult: RecapEntry | null;
  feed: Headline[];
  recap: RecapEntry[];
  headlinesShown: string[];
  ending: { id: string; triggerMeter?: MeterKey; triggerValue?: number } | null;
  /** Oldest first: the start, then every choice and every quarter's user growth. */
  history: Snapshot[];
}
