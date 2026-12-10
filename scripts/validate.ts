// Run with: npm run validate
// Checks public/data/*.json for mistakes before you deploy.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent } from '../src/validate.ts';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const files = ['config', 'events', 'callbacks', 'headlines', 'endings', 'credits'];
const raw: Record<string, unknown> = {};
let parseFailed = false;

for (const name of files) {
  const path = join(dataDir, `${name}.json`);
  let text = '';
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    console.error(`✖ ${name}.json is missing (${path})`);
    parseFailed = true;
    continue;
  }
  try {
    raw[name] = JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const pos = /position (\d+)/.exec(msg);
    const line = pos ? text.slice(0, Number(pos[1])).split('\n').length : undefined;
    console.error(`✖ ${name}.json is not valid JSON${line ? ` (around line ${line})` : ''}: ${msg}`);
    console.error('  Common causes: a missing comma, a trailing comma before } or ], or "smart quotes" instead of straight quotes.');
    parseFailed = true;
  }
}
if (parseFailed) process.exit(1);

const events = raw.events as { events?: unknown };
const callbacks = raw.callbacks as { callbacks?: unknown };
const issues = validateContent({
  config: raw.config,
  events: events?.events ?? raw.events,
  callbacks: callbacks?.callbacks ?? [],
  headlines: raw.headlines,
  endings: raw.endings,
  credits: raw.credits,
});

const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
for (const i of errors) console.log(`✖ ERROR   ${i.where}\n          ${i.message}`);
for (const i of warnings) console.log(`⚠ warning ${i.where}\n          ${i.message}`);
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s).`);
if (errors.length === 0) console.log('Content is playable. Fix warnings when you can.');
process.exit(errors.length > 0 ? 1 : 0);
