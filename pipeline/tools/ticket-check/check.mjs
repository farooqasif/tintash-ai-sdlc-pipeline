// Checks that Sofia's local story files copy hGATE's scenarios word for word.
// Usage: node tools/ticket-check/check.mjs [bc-name] [--published]
// --published also requires every story to have been sent to Jira or Linear.
// It reads the local ticket files that get published, not Jira or Linear.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const args = process.argv.slice(2);
const published = args.includes('--published');
const only = args.find(a => !a.startsWith('--'));
const SPECS = '.github/skills', TICKETS = '_bmad-output';

function scenarios(file) {
  const out = [];
  for (const [, body] of readFileSync(file, 'utf8').replace(/\r/g, '').matchAll(/^[ \t]*```gherkin[^\n]*\n([\s\S]*?)^[ \t]*```/gm)) {
    let feature = '', cur = null, tags = [];
    for (const raw of body.split('\n')) {
      const line = raw.trim().replace(/\s+/g, ' ');
      if (!line) continue;
      if (line.startsWith('@')) { cur = null; tags.push(line); continue; }
      const f = line.match(/^Feature:\s*(.*)/);
      if (f) { feature = f[1]; cur = null; tags = []; continue; }
      if (/^(Background|Rule):/.test(line)) { cur = null; tags = []; continue; }
      if (/^Scenario( Outline)?:/.test(line)) {
        const id = tags.join(' ').match(/@scenario:([A-Za-z0-9-]+)/)?.[1];
        cur = { id, feature, text: [line] }; tags = [];
        if (id) out.push(cur);
        continue;
      }
      if (cur) cur.text.push(line);
    }
  }
  return out.map(s => ({ ...s, text: s.text.join('\n') }));
}
const trackerId = f => readFileSync(f, 'utf8').match(/^tracker_id:\s*"?([^"\s#]*)/m)?.[1] || '';
const walk = d => !existsSync(d) ? [] : readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

const specs = (existsSync(SPECS) ? readdirSync(SPECS) : [])
  .map(bc => [bc, join(SPECS, bc, 'bdd-scenarios.md')]).filter(([, f]) => existsSync(f));
const all = new Map(), problems = [];
for (const [bc, f] of specs) for (const s of scenarios(f)) all.set(s.id, { ...s, bc });
if (only && !specs.some(([bc]) => bc === only)) problems.push(`No scenario file for bounded context "${only}"`);
const want = [...all.values()].filter(s => !only || s.bc === only);

const seen = new Map(), unpublished = new Set();
for (const f of walk(TICKETS).filter(f => /^story-.*\.md$/.test(basename(f)) && !f.endsWith('-plan.md'))) {
  const features = new Set();
  let mine = false;
  for (const t of scenarios(f)) {
    const s = all.get(t.id);
    if (!s) { problems.push(`${t.id}: in ${f} but not in any bdd-scenarios.md`); continue; }
    if (!only || s.bc === only) mine = true;
    features.add(`${s.bc}: ${s.feature}`);
    if (seen.has(t.id)) problems.push(`${t.id}: copied in two stories, ${seen.get(t.id)} and ${f}`);
    seen.set(t.id, f);
    if (t.text !== s.text) problems.push(`${t.id}: wording differs in ${f}`);
  }
  if (features.size > 1) problems.push(`${f}: mixes Features (${[...features].join('; ')})`);
  if (published && mine && !trackerId(f)) unpublished.add(f);
}
for (const s of want) if (!seen.has(s.id)) problems.push(`${s.id}: no story has it`);
for (const f of unpublished) problems.push(`${f}: not published to the tracker yet`);
if (!want.length && !problems.length) { console.log('Nothing to check yet: no scenarios found.'); process.exit(0); }
for (const p of problems) console.log('FAIL ' + p);
console.log(problems.length ? `${problems.length} problem(s) found.` : `OK: ${want.length} scenario(s) match their stories${published ? ', all published' : ''}.`);
process.exit(problems.length ? 1 : 0);
