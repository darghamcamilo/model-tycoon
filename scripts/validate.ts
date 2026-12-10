// Run with: npm run validate
// Checks public/data/*.json for mistakes before you deploy.
import { validateContent } from '../src/validate.ts';
import { loadData } from './lib/load.ts';

const loaded = loadData();
if (loaded.problems.length) {
  for (const p of loaded.problems) console.error(`✖ ${p}`);
  process.exit(1);
}

const issues = validateContent(loaded.raw);
const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
for (const i of errors) console.log(`✖ ERROR   ${i.where}\n          ${i.message}`);
for (const i of warnings) console.log(`⚠ warning ${i.where}\n          ${i.message}`);
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s).`);
if (errors.length === 0) console.log('Content is playable. Fix warnings when you can.');
process.exit(errors.length > 0 ? 1 : 0);
