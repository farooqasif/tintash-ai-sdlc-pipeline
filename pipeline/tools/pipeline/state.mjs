// Works out where a Tintash pipeline project stands (BMad -> hGATE -> Sofia),
// following the 12 stages of the Tintash AI Delivery Pipeline doc.
// Usage: node tools/pipeline/state.mjs [--json]
//        node tools/pipeline/state.mjs --spec-hash <area>   (prints the fingerprint the PM approves)
// Reads files only. It never changes anything.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, basename, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ROOT = process.cwd();
const asJson = process.argv.includes('--json');
const read = p => (existsSync(p) ? readFileSync(p, 'utf8').replace(/\r/g, '') : '');
const walk = d => !existsSync(d) ? [] : readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? (e.name === 'node_modules' || e.name.startsWith('.') ? [] : walk(join(d, e.name))) : [join(d, e.name)]);
const front = s => { const m = s.match(/^---\n([\s\S]*?)\n---/); return m ? m[1] : ''; };
const field = (fm, k) => (fm.match(new RegExp(`^${k}:\\s*(.*)$`, 'm'))?.[1] ?? '').replace(/^["']|["']$/g, '').trim();
const rel = p => relative(ROOT, p);
function table(md, heading) {
  const i = md.search(new RegExp(`^##+\\s+${heading}`, 'mi'));
  if (i < 0) return [];
  const rest = md.slice(i).split('\n').slice(1);
  const end = rest.findIndex(l => /^##+\s/.test(l));
  const rows = (end < 0 ? rest : rest.slice(0, end)).filter(l => l.trim().startsWith('|'));
  if (rows.length < 2) return [];
  const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim().replace(/`/g, ''));
  const head = cells(rows[0]);
  return rows.slice(2).map(cells).filter(r => r.some(c => c && !/^\[.*\]$/.test(c))).map(r => Object.fromEntries(head.map((h, j) => [h, r[j] ?? ''])));
}
function scenarioIds(file) {
  const ids = [];
  for (const [, body] of read(file).matchAll(/^[ \t]*```gherkin[^\n]*\n([\s\S]*?)^[ \t]*```/gm))
    for (const m of body.matchAll(/@scenario:([A-Za-z0-9-]+)/g)) ids.push(m[1]);
  return ids;
}
// When a file last changed: its last commit, or its modified time if it has uncommitted changes
function changedAt(file) {
  if (!existsSync(file)) return 0;
  try {
    const dirty = execFileSync('git', ['status', '--porcelain', '--', file], { cwd: ROOT, stdio: 'pipe' }).toString().trim();
    if (!dirty) {
      const t = execFileSync('git', ['log', '-1', '--format=%ct', '--', file], { cwd: ROOT, stdio: 'pipe' }).toString().trim();
      if (t) return Number(t) * 1000;
    }
  } catch { /* not a git repository */ }
  return statSync(file).mtimeMs;
}
// The PM approves an area's business rules (SKILL.md) and scenarios (bdd-scenarios.md).
// This fingerprint of both files is recorded with the approval, so a later change to
// either one means the PM approves again. Whitespace-only edits (trailing spaces, blank
// lines, line endings) do not count as changes; any change to the words does.
const tidy = text => text.split('\n').map(l => l.replace(/[ \t]+$/, '')).join('\n').replace(/\n{2,}/g, '\n\n').trim();
function specHash(dir) {
  const h = createHash('sha256');
  for (const f of ['SKILL.md', 'bdd-scenarios.md']) h.update(`${f}\n${tidy(read(join(dir, f)))}\n`);
  return `spec-sha256:${h.digest('hex').slice(0, 16)}`;
}
// Fingerprints recorded under "## PM approval of the business rules" headings in decisions.md
function pmApprovals(dir) {
  const text = read(join(dir, 'decisions.md'));
  const sections = text.split(/^## /m).filter(sec => /^PM approval of the business rules\b/i.test(sec));
  return { recorded: sections.length > 0, hashes: sections.flatMap(sec => [...sec.matchAll(/spec-sha256:[0-9a-f]{16}/g)].map(m => m[0])) };
}
const specHashArg = process.argv.indexOf('--spec-hash');
if (specHashArg >= 0) {
  const area = process.argv[specHashArg + 1] ?? '';
  const dir = join('.github/skills', area);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(area) || !existsSync(join(dir, 'SKILL.md'))) {
    console.error(`No area "${area}" with a SKILL.md in .github/skills/`);
    process.exit(2);
  }
  console.log(specHash(dir));
  process.exit(0);
}
function runOk(cmd, args) {
  try { execFileSync(cmd, args, { cwd: ROOT, stdio: 'pipe' }); return true; } catch { return false; }
}

// ---------- BMad ----------
const bmadInstalled = existsSync('.claude/skills/bmad');
const bmadSetUp = existsSync('_bmad/config.toml');
// BMad renamed bmad-ingest to bmad-distill; use whichever this project has
const distillSkill = existsSync('.claude/skills/bmad-distill') ? 'bmad-distill' : 'bmad-ingest';
const hgateInstalled = existsSync('.claude/skills/hgate-guide') && existsSync('tools/verify-spec');
const configText = read('_bmad/custom/config.user.toml') + '\n' + read('_bmad/custom/config.toml') + '\n' + read('_bmad/config.toml');
const activeInitiative = (configText.match(/^active_initiative\s*=\s*"([^"]*)"/m)?.[1] ?? '').trim();
const OUT = '_bmad-output';

// ---------- team (who signs which gates; see tools/pipeline/team.mjs) ----------
let team = null;
try { team = existsSync('.tintash-team.json') ? JSON.parse(read('.tintash-team.json')) : null; } catch { team = { invalid: true }; }
const teamReady = !!(team?.pm?.email && team?.techLead?.email);
let originUrl = '';
try { originUrl = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, stdio: 'pipe' }).toString().trim(); } catch { /* no remote */ }
const initDir = activeInitiative ? join(OUT, activeInitiative) : '';
const notes = walk(join(OUT, 'notes')).filter(f => f.endsWith('.md'));
const prds = walk(OUT).filter(f => f.endsWith('.md') && /^template:\s*prd/m.test(front(read(f))));
const prdFile = prds.find(f => initDir && f.startsWith(initDir)) ?? prds[0] ?? '';
const prdFm = front(read(prdFile));
const prd = prdFile ? {
  file: rel(prdFile),
  status: field(prdFm, 'status') || 'draft',
  approved: field(prdFm, 'approved'),
  openQuestions: (read(prdFile).split(/^## Open questions/m)[1] ?? '').split(/^## /m)[0].split('\n').filter(l => /^\s*-\s+\*\*(E\d+-)?OQ-\d+/.test(l)).length,
} : null;

// ---------- hGATE ----------
const domainMap = read('docs/domain-map.md');
const bcRows = table(domainMap, 'Bounded Context Inventory');
const SKILLS = '.github/skills';
const bcs = bcRows.map(r => {
  const id = (r['BC ID'] || '').replace(/`/g, '');
  const dir = join(SKILLS, id);
  const status = read(join(dir, 'status.md'));
  const fm = front(status);
  const gates = table(status, 'Gate Evidence');
  const lastVer = gates.filter(g => g.Gate === 'GATE-VER-REPORT').pop();
  const lifecycle = field(fm, 'lifecycle') || 'MISSING';
  const transitions = table(status, 'Transition History');
  const lastTo = transitions.map(t => t.To).filter(Boolean).pop();
  return {
    id, name: r['Bounded context'], dir, lifecycle,
    currentTransitionIsLast: lastTo === lifecycle,
    fullReviewFailed: lifecycle === 'IMPLEMENTED' && lastVer?.Result === 'FAIL'
      && gates.indexOf(lastVer) > gates.map(g => g.Transition).lastIndexOf('CHANGING -> IMPLEMENTED'),
    scenarios: scenarioIds(join(dir, 'bdd-scenarios.md')),
    nextSkill: (status.match(/\*\*Recommended next skill:\*\*\s*`([^`]+)`/)?.[1] ?? ''),
    ...(() => {
      // only refinement waits on the PM's approval of the business rules
      if (lifecycle !== 'REFINING') return { pmRulesApproved: false, pmApprovalStale: false };
      const { recorded, hashes } = pmApprovals(dir);
      const approved = hashes.includes(specHash(dir));
      return { pmRulesApproved: approved, pmApprovalStale: recorded && !approved };
    })(),
  };
});
const journeys = table(read('docs/context-map.md'), 'Cross-BC Journeys').map(j => {
  const id = (j['Journey ID'] || '').replace(/`/g, '');
  const report = j['Validation artifact'] || `docs/features/${id}/validation.md`;
  const text = read(report);
  const hops = table(text, 'Hop status');
  const bad = hops.filter(h => /MISSING|INCOMPATIBLE|PARTIAL|BLOCKED|CANNOT_VERIFY/.test(h.Status || ''));
  const reportTime = changedAt(report);
  return {
    id, name: j.Journey, report,
    bcs: (j['Participating BC IDs'] || '').split(',').map(s => s.trim()).filter(Boolean),
    validated: !!text, reportTime,
    openFindings: bad.map(h => `hop ${h.Hop}: ${h.Status} (${h.Reason || ''})`),
    findings: table(text, 'Findings').map(f => ({ id: f.ID, bc: f['Owning BC'], text: f.Finding })),
  };
});

// ---------- Sofia's tickets ----------
const storyFiles = walk(OUT).filter(f => /^story-.*\.md$/.test(basename(f)) && !f.endsWith('-plan.md'));
let ticketStates = {};
if (bmadSetUp && existsSync('_bmad/method/scripts/tickets.py') && activeInitiative) {
  try {
    const out = execFileSync('uv', ['run', '--quiet', '--no-cache', '_bmad/method/scripts/tickets.py', '--project-root', ROOT, 'status'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    for (const t of JSON.parse(out).tickets ?? []) ticketStates[`${t.epic}/${t.file}`] = t.state;
  } catch { /* tickets.py unavailable: states stay unknown */ }
}
for (const bc of bcs) {
  const mine = storyFiles.filter(f => scenarioIds(f).some(id => bc.scenarios.includes(id)));
  bc.stories = mine.map(f => {
    const fm = front(read(f));
    const epic = basename(join(f, '..', '..'));
    return { file: rel(f), title: field(fm, 'title'), trackerId: field(fm, 'tracker_id'),
      state: ticketStates[`${epic}/${basename(f)}`] ?? (field(fm, 'tracker_status') || 'backlog') };
  });
  bc.ticketsMatch = bc.scenarios.length > 0 && existsSync('tools/ticket-check/check.mjs')
    ? runOk('node', ['tools/ticket-check/check.mjs', bc.id]) : false;
  const epicText = storyFiles.length ? read(walk(OUT).find(f => basename(f) === `epic-${bc.id}.md`) ?? '') : '';
  const decisions = read(join(bc.dir, 'decisions.md'));
  const tracker = epicText.match(/Decision:\s*\S+\s+tracker is ([^\n(]+)/i)?.[1]?.trim() ?? '';
  bc.tracker = tracker;
  bc.keptLocal = /tracker is (none|local)/i.test(epicText) || /Build before tickets are published/i.test(decisions);
  bc.published = bc.stories.length > 0 && bc.stories.every(s => s.trackerId);
  bc.allDone = bc.stories.length > 0 && bc.stories.every(s => s.state === 'done');
}

// ---------- decide the stage and the next step (doc stages 0-12) ----------
const IN_FLIGHT = ['REFINING', 'REFINED', 'SPEC_REVIEWED', 'IMPLEMENTING', 'CHANGING'];
const warnings = [];
function decide() {
  if (!bmadInstalled || !hgateInstalled) return { stage: 0, name: 'Setup', action: 'Run the Tintash pipeline install.sh for this folder, in Terminal', who: 'You, in Terminal' };
  if (!teamReady) return { stage: 0, name: 'Setup', action: team?.invalid ? '.tintash-team.json is not valid JSON; fix it or restore it with git' : 'Name the PM and the tech lead (name and email each; they may be the same person)', gate: 'Whoever runs this first names them; both are checked through GitHub at every gate', who: 'You' };
  if (!bmadSetUp) return { stage: 0, name: 'Setup', action: 'Finish BMad setup', skill: 'bmad', args: 'setup', who: 'Claude, then you confirm the settings' };
  if (!activeInitiative) return { stage: 0, name: 'Setup', action: 'Create the project initiative folder and make it active', skill: 'bmad', args: 'Create an initiative for this project and make it active', who: 'You name it' };
  if (!notes.length && !prd) return { stage: 1, name: 'Clean the notes', action: 'Turn the call notes into a cited note', skill: distillSkill, gate: 'Ask the PM where the notes are', who: 'PM' };
  if (!prd) return { stage: 2, name: 'Draft the PRD', action: `Draft the PRD from ${notes.map(rel).join(', ')}`, skill: 'bmad-agent-pm', who: 'PM answers John' };
  if (prd.status !== 'final' || !prd.approved) return { stage: 3, name: 'Validate and approve the PRD', action: 'Validate the PRD, settle every open question and record the client approval', skill: 'bmad-agent-pm', gate: 'H: PM and tech lead review, then the client approves the version', who: 'PM, tech lead, client' };
  if (!domainMap) return { stage: 4, name: 'Find the bounded contexts', action: `Run domain exploration on ${prd.file}`, skill: 'domain-exploration', gate: 'H: tech lead or technical PM confirms the boundaries', who: 'Tech lead' };

  // journey findings go back to their owning BC before anything else moves on
  for (const j of journeys) {
    const ready = j.bcs.length && j.bcs.every(id => bcs.find(b => b.id === id)?.lifecycle === 'VERIFIED');
    if (j.validated && j.openFindings.length && ready) {
      const f = j.findings.find(x => x.bc && bcs.some(b => b.id === x.bc)) ;
      const owner = f?.bc ?? j.bcs[0];
      // a finding is open until a later enhancement touched the owner after the report
      const ownerStatus = join(SKILLS, owner, 'status.md');
      if (changedAt(ownerStatus) <= j.reportTime)
        return { stage: 10, name: 'Iterate', bc: owner, action: `Fix journey finding ${f?.id ?? ''} in ${owner}: ${f?.text ?? j.openFindings[0]}`, skill: 'bc-enhancement', args: owner, gate: 'H: tech lead approves the plan and signs off the tests', who: 'Tech lead' };
      return { stage: 11, name: 'Validate the journey', action: `Re-run the ${j.id} journey check after the fix`, skill: 'cross-bc-validation', args: j.id, gate: 'H: tech lead confirms the journey', who: 'Tech lead' };
    }
  }

  const active = bcs.filter(b => IN_FLIGHT.includes(b.lifecycle));
  if (active.length > 1) warnings.push(`More than one area is in progress (${active.map(b => `${b.id} ${b.lifecycle}`).join(', ')}). verify:bdd checks the whole repository, so sign-off waits until all of them have tests.`);
  const order = [...active, ...bcs.filter(b => !IN_FLIGHT.includes(b.lifecycle))];
  for (const bc of order) {
    const a = { bc: bc.id };
    switch (bc.lifecycle) {
      case 'MISSING': return { ...a, stage: 4, name: 'Find the bounded contexts', action: `${bc.id} has no status.md`, skill: 'domain-exploration', who: 'Tech lead' };
      case 'BLOCKED': return { ...a, stage: 0, name: 'Blocked', action: `${bc.id} is blocked; read its status.md Blockers`, who: 'Owner named in status.md' };
      case 'DISCOVERED':
        if (active.length) continue; // refine only the area that is next to be built
        return { ...a, stage: 5, name: 'Write the scenarios', action: `Refine ${bc.id}`, skill: 'bc-refinement', args: bc.id, gate: 'H: PM approves the business rules, tech lead approves the spec', who: 'PM and tech lead' };
      case 'REFINING':
        if (bc.pmRulesApproved) return { ...a, stage: 5, name: 'Write the scenarios', action: `Tech lead approves the ${bc.id} spec`, skill: 'bc-refinement', args: bc.id, gate: 'H: tech lead approves the spec (GATE-REF-APPROVAL)', who: 'Tech lead' };
        if (bc.pmApprovalStale) warnings.push(`The PM's approval of the ${bc.id} business rules is for an earlier version of its SKILL.md or bdd-scenarios.md (or records no spec fingerprint), so the PM approves again.`);
        return { ...a, stage: 5, name: 'Write the scenarios', action: `Finish refining ${bc.id}`, skill: 'bc-refinement', args: bc.id, gate: 'H: PM approves the business rules, tech lead approves the spec', who: 'PM and tech lead' };
      case 'REFINED': return { ...a, stage: 5, name: 'Spec review', action: `Review the ${bc.id} spec`, skill: 'bc-review', args: `${bc.id} spec-only`, reviewer: true, gate: 'H: tech lead approves the review report', who: 'Tech lead' };
      case 'SPEC_REVIEWED':
        if (!bc.stories.length || !bc.ticketsMatch) return { ...a, stage: 6, name: 'Publish tickets', action: bc.stories.length ? `Update the stories for ${bc.id} so they match the scenarios` : `Write the epic and stories for ${bc.id} from the scenarios`, skill: 'bmad-agent-po', gate: 'Ask: "Write the stories now?"', who: 'PM' };
        if (!bc.published && !bc.keptLocal) return { ...a, stage: 6, name: 'Publish tickets', action: `Upload the stories for ${bc.id}`, skill: 'bmad-agent-po', gate: 'Ask: "Upload these to Jira, to Linear, or keep them local?"', who: 'PM' };
        return { ...a, stage: 7, name: 'Build test-first', action: `Build ${bc.id}`, skill: 'bc-implementation', args: bc.id, gate: 'H: tech lead approves the plan, then signs off the tests', who: 'Tech lead', ticketMove: 'In Progress' };
      case 'IMPLEMENTING': return { ...a, stage: 8, name: 'Build and sign off', action: `Finish building ${bc.id} and get the BDD sign-off`, skill: 'bc-implementation', args: bc.id, gate: 'H: tech lead signs off the tests', who: 'Tech lead' };
      case 'CHANGING': return { ...a, stage: 10, name: 'Iterate', action: `Finish the change to ${bc.id}`, skill: 'bc-enhancement', args: bc.id, gate: 'H: tech lead signs off the tests', who: 'Tech lead' };
      case 'IMPLEMENTED':
        if (bc.fullReviewFailed) return { ...a, stage: 10, name: 'Iterate', action: `Fix the full review findings in ${bc.id}`, skill: 'bc-enhancement', args: bc.id, gate: 'H: tech lead approves the plan and signs off the tests', who: 'Tech lead' };
        if (!bc.ticketsMatch && bc.stories.length) return { ...a, stage: 10, name: 'Iterate', action: `Update the stories for ${bc.id} after the change`, skill: 'bmad-agent-po', gate: 'Ask: "Update and republish the changed stories?"', who: 'PM' };
        return { ...a, stage: 9, name: 'Verify', action: `Full review of ${bc.id}`, skill: 'bc-review', args: `${bc.id} full`, reviewer: true, gate: 'H: tech lead approves the review report', who: 'Tech lead', ticketMove: 'In Review' };
      case 'VERIFIED':
        if (bc.stories.length && !bc.ticketsMatch) return { ...a, stage: 10, name: 'Iterate', action: `Update the stories for ${bc.id} after the change`, skill: 'bmad-agent-po', gate: 'Ask: "Update and republish the changed stories?"', who: 'PM' };
        continue;
    }
  }
  for (const j of journeys) {
    const ready = j.bcs.length && j.bcs.every(id => bcs.find(b => b.id === id)?.lifecycle === 'VERIFIED');
    if (ready && !j.validated) return { stage: 11, name: 'Validate the journey', action: `Check the ${j.id} journey across ${j.bcs.join(', ')}`, skill: 'cross-bc-validation', args: j.id, gate: 'H: tech lead confirms the journey sequence', who: 'Tech lead' };
  }
  const notDone = bcs.filter(b => b.lifecycle === 'VERIFIED' && b.stories.length && !b.allDone);
  if (notDone.length) return { stage: 12, name: 'Done', bc: notDone[0].id, action: `Close the stories for ${notDone[0].id}`, skill: 'bmad-agent-po', gate: 'Ask: "Has QA checked staging?" Mark Done only on yes', who: 'QA, then PM', ticketMove: 'Done' };
  if (bcs.length && bcs.every(b => b.lifecycle === 'VERIFIED')) return { stage: 12, name: 'Done', action: 'Everything is verified, validated and closed. New work starts with a client change (PRD update) or a bug.', who: 'PM' };
  return { stage: 4, name: 'Find the bounded contexts', action: 'No bounded contexts in docs/domain-map.md', skill: 'domain-exploration', who: 'Tech lead' };
}
const next = decide();
// Which roles sign this step's gate. The PM records the client's PRD approval; "Ask:" gates are the PM's.
const ROLE_NAMES = { pm: 'PM', 'tech-lead': 'Tech lead' };
next.signers = !next.gate || !teamReady ? []
  : next.stage === 3 || next.gate.startsWith('Ask:') ? ['pm']
  : ['pm', 'tech-lead'].filter(r => r === 'pm' ? /\bPM\b/.test(next.gate.replace(/technical PM/gi, '')) : /tech lead/i.test(next.gate));
const holder = r => team?.[r === 'pm' ? 'pm' : 'techLead'];
const state = {
  next, warnings,
  team: teamReady ? { pm: team.pm, techLead: team.techLead } : null,
  prd, notes: notes.map(rel), activeInitiative,
  areas: bcs.map(b => ({ id: b.id, lifecycle: b.lifecycle, scenarios: b.scenarios.length, stories: b.stories.length, ticketsMatch: b.ticketsMatch, published: b.published, keptLocal: b.keptLocal, tracker: b.tracker, pmRulesApproved: b.pmRulesApproved, storyStates: b.stories.map(s => `${s.title}: ${s.state}${s.trackerId ? ` (${s.trackerId})` : ''}`) })),
  journeys: journeys.map(j => ({ id: j.id, areas: j.bcs, validated: j.validated, openFindings: j.openFindings })),
};
if (asJson) { console.log(JSON.stringify(state, null, 2)); process.exit(0); }
console.log(`Stage ${next.stage}: ${next.name}`);
if (teamReady) console.log(`Team: PM ${team.pm.name} <${team.pm.email}>, tech lead ${team.techLead.name} <${team.techLead.email}>${originUrl && !/github\.com[:/]/.test(originUrl) ? ' (identity checked through GitHub; repo is not on GitHub, so write access is not checked)' : ''}`);
if (prd) console.log(`PRD: ${prd.file} (${prd.status}${prd.approved ? `, approved: ${prd.approved}` : ', not approved'})`);
for (const a of state.areas) console.log(`Area ${a.id}: ${a.lifecycle}, ${a.scenarios} scenarios, ${a.stories} stories${a.stories ? (a.ticketsMatch ? ', tickets match' : ', TICKETS OUT OF DATE') : ''}${a.published ? ', published' : a.keptLocal ? ', kept local' : ''}`);
for (const j of state.journeys) console.log(`Journey ${j.id}: ${j.validated ? (j.openFindings.length ? `findings open: ${j.openFindings.join('; ')}` : 'validated') : 'not checked yet'}`);
for (const w of warnings) console.log(`WARNING: ${w}`);
console.log(`Next: ${next.action}${next.skill ? ` [${next.skill}${next.args ? ' ' + next.args : ''}]` : ''}`);
if (next.gate) console.log(`Gate: ${next.gate}`);
console.log(`Who: ${next.who}`);
for (const r of next.signers) console.log(`Signs: ${ROLE_NAMES[r]} ${holder(r).name} <${holder(r).email}> (check: node tools/pipeline/team.mjs check --role ${r})`);
