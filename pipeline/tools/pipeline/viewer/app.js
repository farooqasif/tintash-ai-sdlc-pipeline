// Tintash pipeline viewer. Served by tools/pipeline/view.mjs (npm run pipeline:view).
// The Pipeline tab is drawn from /api/snapshot. The hGATE tabs are hGATE's own viewer
// (tools/gherkin-viewer) in a frame; it is given the project's files through a
// stand-in for the folder it would otherwise ask you to pick.
'use strict';

const LIFECYCLE = ['DISCOVERED', 'REFINING', 'REFINED', 'SPEC_REVIEWED', 'IMPLEMENTING', 'IMPLEMENTED', 'VERIFIED'];
const HGATE_SKILLS = ['domain-exploration', 'bc-refinement', 'bc-review', 'bc-implementation', 'bc-enhancement', 'cross-bc-validation', 'hgate-guide'];
const TABS = ['pipeline', 'board', 'project', 'scenario'];
const LANES = { bmad: 'BMad', hgate: 'hGATE', sofia: 'Sofia', pipeline: 'Pipeline' };

let snapshot = null;      // last /api/snapshot answer
let fetchedAt = 0;        // when it arrived (ms)
let fetching = null;      // the request in flight, shared by callers
let hgateReady = false;   // the frame has loaded and been given the project

const $ = id => document.getElementById(id);
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const lane = key => h('span', { class: `lane ${key}` }, LANES[key]);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------- data ----------
function fetchSnapshot() {
  if (fetching) return fetching;
  fetching = fetch('/api/snapshot', { cache: 'no-store' })
    .then(r => r.json())
    .then(data => { snapshot = data; fetchedAt = Date.now(); renderPipeline(); return data; })
    .catch(e => { renderError(`Could not read the project: ${e.message}. Is npm run pipeline:view still running?`); throw e; })
    .finally(() => { fetching = null; });
  return fetching;
}
async function refreshAll() {
  const btn = $('refreshBtn');
  btn.disabled = true; btn.textContent = 'Refreshing…';
  try {
    await fetchSnapshot();
    if (hgateReady) frameDocument()?.getElementById('reloadProjectBtn')?.click();
  } catch { /* shown on the page */ }
  btn.disabled = false; btn.textContent = 'Refresh';
}

// ---------- hGATE frame ----------
const frame = () => $('hgateFrame');
function frameDocument() { try { return frame().contentDocument; } catch { return null; } }

// A read-only stand-in for a FileSystemDirectoryHandle over snapshot.files, made with the
// frame's own File and DOMException so hGATE's viewer treats them as its own.
function projectHandle(W) {
  const files = () => (snapshot && snapshot.files) || {};
  const notFound = () => new W.DOMException('Not found', 'NotFoundError');
  const fileHandle = (path, name) => ({ kind: 'file', name, getFile: async () => new W.File([files()[path]], name, { type: 'text/plain' }) });
  const dir = (name, prefix) => ({
    kind: 'directory', name,
    async getDirectoryHandle(seg) {
      // hGATE starts every read at the root: re-read the project unless we just did
      if (!prefix && Date.now() - fetchedAt > 1500) await fetchSnapshot();
      const p = `${prefix}${seg}/`;
      if (!Object.keys(files()).some(k => k.startsWith(p))) throw notFound();
      return dir(seg, p);
    },
    async getFileHandle(seg) {
      const p = prefix + seg;
      if (!(p in files())) throw notFound();
      return fileHandle(p, seg);
    },
    async *entries() {
      const seen = new Set();
      for (const k of Object.keys(files())) {
        if (!k.startsWith(prefix)) continue;
        const rest = k.slice(prefix.length);
        const cut = rest.indexOf('/');
        const n = cut < 0 ? rest : rest.slice(0, cut);
        if (seen.has(n)) continue;
        seen.add(n);
        yield [n, cut < 0 ? fileHandle(k, n) : dir(n, `${prefix}${n}/`)];
      }
    },
  });
  return dir((snapshot && snapshot.project) || 'project', '');
}

function setUpFrame() {
  const W = frame().contentWindow;
  const doc = frameDocument();
  if (!W || !doc) return;
  // Our tab bar replaces hGATE's (its tabs are still driven by clicking them)
  doc.head.append(Object.assign(doc.createElement('style'), { textContent: '.app-tabs { display: none !important; }' }));
  W.showDirectoryPicker = async () => projectHandle(W);
  const load = doc.getElementById('welcomeLoadBtn') || doc.getElementById('boardLoadProjectBtn');
  if (load) load.click();
  hgateReady = true;
  const tab = location.hash.slice(1);
  if (TABS.includes(tab) && tab !== 'pipeline') showTab(tab);
}

function showTab(tab) {
  history.replaceState(null, '', tab === 'pipeline' ? location.pathname : `#${tab}`);
  for (const b of document.querySelectorAll('nav.tabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  const isPipeline = tab === 'pipeline';
  $('pipelinePanel').classList.toggle('hidden', !isPipeline);
  frame().classList.toggle('hidden', isPipeline);
  if (!isPipeline) requestAnimationFrame(() => frameDocument()?.getElementById(`${tab}Tab`)?.click());
}

// ---------- Pipeline tab ----------
const STAGES = [
  { n: 0, title: 'Setup', lane: 'pipeline', desc: 'Install the pipeline, set up BMad and the project initiative.' },
  { n: 1, title: 'Clean the notes', lane: 'bmad', desc: 'BMad turns the call notes into a cited note.' },
  { n: 2, title: 'Draft the PRD', lane: 'bmad', desc: 'John drafts the PRD with the PM.' },
  { n: 3, title: 'Approve the PRD', lane: 'bmad', desc: 'PM and tech lead review it, then the client approves the version.' },
  { n: 4, title: 'Find the areas', lane: 'hgate', desc: 'hGATE splits the PRD into areas (bounded contexts).' },
  { n: 5, title: 'Write the scenarios', lane: 'hgate', desc: 'BDD scenarios for each area, then a separate spec review.' },
  { n: 6, title: 'Publish tickets', lane: 'sofia', desc: 'Sofia copies the scenarios into an epic and stories.' },
  { n: 7, title: 'Build test-first', lane: 'hgate', desc: 'The tech lead approves the build plan; tests come first.' },
  { n: 8, title: 'Build and sign off', lane: 'hgate', desc: 'The code passes the scenarios; the tech lead signs off the tests.' },
  { n: 9, title: 'Verify', lane: 'hgate', desc: 'A full review by a reviewer who has not seen the build.' },
  { n: 10, title: 'Iterate', lane: 'hgate', desc: 'Only when a change, a review finding or a journey finding needs fixing.', optional: true },
  { n: 11, title: 'Validate the journeys', lane: 'hgate', desc: 'Check the journeys that cross areas, end to end.' },
  { n: 12, title: 'Done', lane: 'sofia', desc: 'QA checks staging, then the stories are closed.' },
];
const COUNTED = STAGES.filter(s => !s.optional).map(s => s.n); // the 12 stages every project passes
const STATUS_TEXT = { done: 'Done', current: 'You are here', partial: 'In progress', attention: 'Needs attention', todo: 'Not started', optional: 'Only when needed' };
const AREA_MARK = { done: '✓', active: '●', warn: '!', todo: '' };

function laneOf(skill) {
  if (!skill) return 'pipeline';
  if (skill === 'bmad-agent-po') return 'sofia';
  if (skill.startsWith('bmad')) return 'bmad';
  if (HGATE_SKILLS.includes(skill)) return 'hgate';
  return 'pipeline';
}
const lifecycleIndex = a => (a.lifecycle === 'CHANGING' ? 4 : LIFECYCLE.indexOf(a.lifecycle));
const ticketsDone = a => a.stories > 0 && a.ticketsMatch && (a.published || a.keptLocal);
const ticketsWhere = a => (a.published ? `published${a.tracker ? ` to ${a.tracker}` : ''}` : a.keptLocal ? 'kept local' : 'not published');

// Where one area stands in one of the stages that repeat per area (5 to 9)
function areaInStage(n, a) {
  const i = lifecycleIndex(a);
  const changing = a.lifecycle === 'CHANGING';
  switch (n) {
    case 5: return i >= 3 ? ['done', 'spec reviewed'] : i === 2 ? ['active', 'in spec review'] : i === 1 ? ['active', 'writing scenarios'] : ['todo', 'not started'];
    case 6:
      if (a.stories > 0 && !a.ticketsMatch) return ['warn', 'stories out of date'];
      if (ticketsDone(a)) return ['done', `${plural(a.stories, 'story', 'stories')}, ${ticketsWhere(a)}`];
      if (i === 3) return ['active', a.stories ? 'to publish' : 'to write'];
      if (i > 3) return ['warn', a.stories ? `${plural(a.stories, 'story', 'stories')}, not published` : 'built without stories'];
      return ['todo', a.stories ? `${plural(a.stories, 'story', 'stories')}, not published` : i < 3 ? 'after spec review' : 'no stories'];
    case 7: return i >= 4 ? ['done', 'plan approved'] : ['todo', i === 3 ? 'ready to build' : 'not started'];
    case 8: return changing ? ['active', 'changing'] : i >= 5 ? ['done', 'signed off'] : i === 4 ? ['active', 'building'] : ['todo', 'not started'];
    case 9: return i === 6 && !changing ? ['done', 'verified'] : i === 5 ? ['active', 'awaiting full review'] : ['todo', 'not started'];
  }
  return ['todo', ''];
}

// Works out every stage's status from the state, in plain words
function buildStages(state) {
  const { prd, areas, journeys, next = {} } = state;
  const approved = !!(prd && prd.status === 'final' && prd.approved);
  const allVerified = areas.length > 0 && areas.every(a => a.lifecycle === 'VERIFIED');
  const finished = next.stage === 12 && !next.bc;
  const rows = STAGES.map(s => ({ ...s, areas: [], detail: '' }));
  const set = (n, status, detail) => Object.assign(rows[n], { status, detail });

  set(0, next.stage === 0 && next.name === 'Setup' ? 'todo' : 'done', state.activeInitiative ? `Initiative ${state.activeInitiative}` : '');
  set(1, state.notes.length || prd ? 'done' : 'todo', plural(state.notes.length, 'cleaned note'));
  set(2, prd ? 'done' : 'todo', prd ? `PRD ${prd.status}` : '');
  set(3, approved ? 'done' : prd ? 'partial' : 'todo', approved ? `Approved: ${prd.approved}` : prd && prd.openQuestions ? plural(prd.openQuestions, 'open question') : '');
  set(4, areas.length ? 'done' : 'todo', areas.length ? `${plural(areas.length, 'area')}: ${areas.map(a => a.name || a.id).join(', ')}` : '');

  for (const n of [5, 6, 7, 8, 9]) {
    const list = areas.map(a => { const [st, note] = areaInStage(n, a); return { id: a.id, name: a.name || a.id, st, note }; });
    const done = list.filter(x => x.st === 'done').length;
    let status = 'todo';
    if (list.length && done === list.length) status = 'done';
    else if (list.some(x => x.st === 'warn')) status = 'attention';
    else if (list.some(x => x.st !== 'todo')) status = 'partial';
    rows[n].areas = list;
    set(n, status, list.length > 1 && status !== 'todo' ? `${done} of ${list.length} areas done` : '');
  }

  const changing = areas.filter(a => a.lifecycle === 'CHANGING');
  set(10, changing.length ? 'partial' : 'optional', changing.length ? `Changing: ${changing.map(a => a.name || a.id).join(', ')}` : '');

  const findings = journeys.filter(j => j.openFindings.length);
  const checked = journeys.filter(j => j.validated && !j.openFindings.length);
  if (!journeys.length) set(11, allVerified ? 'done' : 'todo', 'No journeys in docs/context-map.md');
  else if (findings.length) set(11, 'attention', `${plural(findings.length, 'journey')} with open findings`);
  else set(11, checked.length === journeys.length ? 'done' : checked.length ? 'partial' : 'todo', `${checked.length} of ${plural(journeys.length, 'journey')} checked`);

  set(12, finished ? 'done' : 'todo', finished ? 'Everything is verified and closed' : '');
  const cur = !finished && next.name !== 'Blocked' && rows[next.stage];
  if (cur) {
    cur.status = 'current';
    const a = next.bc && areas.find(x => x.id === next.bc);
    // name the area this step is about, when the stage does not list areas itself
    if (a && !cur.areas.length) cur.areas = [{ id: a.id, name: a.name || a.id, st: 'active', note: 'next step' }];
  }
  return rows;
}

function nextStepCard(state, rows) {
  const n = state.next || {};
  const key = laneOf(n.skill);
  const done = rows.filter(r => COUNTED.includes(r.n) && r.status === 'done').length;
  const finished = n.stage === 12 && !n.bc;
  const tile = (label, value) => value ? h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, value)) : null;
  const terminalOnly = !n.skill && /Terminal/.test(n.who || '');
  return h('section', { class: `hero lane-${key}` },
    h('div', { class: 'hero-main' },
      h('div', { class: 'eyebrow' },
        h('span', { class: 'here' }, finished ? 'Finished' : n.name === 'Blocked' ? 'Blocked' : 'You are here'),
        `Stage ${n.stage} · ${n.name || ''}`, lane(key)),
      h('h2', { class: `hero-action${(n.action || '').length > 90 ? ' long' : ''}` }, n.action || ''),
      h('div', { class: 'tiles' },
        tile('Who acts', n.who),
        tile('Waits for', n.gate),
        tile('Runs', n.skill ? h('code', {}, `${n.skill}${n.args ? ` ${n.args}` : ''}`) : null),
        tile('Tickets', n.ticketMove ? `Move the stories to ${n.ticketMove}` : null),
        tile('How to start', terminalOnly ? null : h('span', {}, 'Type ', h('code', {}, '/pipeline'), ' in Claude Code')))),
    h('div', { class: 'hero-progress' }, progressRing(done, COUNTED.length), h('div', { class: 'ring-label' }, `${done} of ${COUNTED.length} stages done`)));
}

function progressRing(done, total) {
  const r = 34, c = 2 * Math.PI * r, frac = total ? done / total : 0;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 80 80'); svg.setAttribute('class', 'ring');
  svg.innerHTML = `<circle cx="40" cy="40" r="${r}" class="ring-track"/><circle cx="40" cy="40" r="${r}" class="ring-fill" stroke-dasharray="${c * frac} ${c}" transform="rotate(-90 40 40)"/><text x="40" y="46" text-anchor="middle" class="ring-text">${Math.round(frac * 100)}%</text>`;
  return svg;
}

// One small box per stage: an overview that jumps to the stage below
function stageStrip(rows) {
  return h('nav', { class: 'strip', 'aria-label': 'Stages' }, rows.map(r =>
    h('button', { type: 'button', class: `seg ${r.status} lane-${r.lane}`, title: `Stage ${r.n}: ${r.title} (${STATUS_TEXT[r.status]})`,
      onclick: () => document.getElementById(`stage-${r.n}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }) },
      h('span', { class: 'seg-n' }, r.status === 'done' ? '✓' : String(r.n)), h('span', { class: 'seg-t' }, r.title))));
}

function timeline(rows) {
  return h('ol', { class: 'timeline' }, rows.map(r =>
    h('li', { id: `stage-${r.n}`, class: `t-row ${r.status} lane-${r.lane}` },
      h('div', { class: 'dot' }, r.status === 'done' ? '✓' : r.status === 'attention' ? '!' : String(r.n)),
      h('div', { class: 't-body' },
        h('div', { class: 't-head' },
          h('span', { class: 't-title' }, r.title), lane(r.lane),
          h('span', { class: `status ${r.status}` }, STATUS_TEXT[r.status])),
        h('div', { class: 't-desc' }, r.desc),
        r.detail ? h('div', { class: 't-detail' }, r.detail) : null,
        r.areas.length ? h('div', { class: 'chips' }, r.areas.map(a =>
          h('span', { class: `chip ${a.st}`, title: a.note }, AREA_MARK[a.st] ? h('b', {}, AREA_MARK[a.st]) : null, a.name, h('span', { class: 'chip-note' }, a.note)))) : null))));
}

function lifecycleRail(a) {
  const i = lifecycleIndex(a);
  return h('div', { class: 'rail', title: a.lifecycle },
    LIFECYCLE.map((s, k) => h('span', { class: `rail-dot ${k < i || (k === i && i === 6) ? 'done' : k === i ? 'now' : ''}`, title: s })),
    h('span', { class: 'rail-label' }, a.lifecycle.replace('_', ' ').toLowerCase()));
}

function areasCard(state, hg) {
  if (!state.areas.length) return h('section', { class: 'card' }, h('h3', {}, 'Areas'), h('p', { class: 'empty' }, 'No areas yet. They appear after stage 4, Find the areas.'));
  const n = state.next || {};
  return h('section', { class: 'card' }, h('h3', {}, 'Areas', h('span', { class: 'count' }, String(state.areas.length))),
    h('div', { class: 'table-wrap' }, h('table', { class: 'areas' },
      h('thead', {}, h('tr', {}, ['Area', 'Lifecycle', 'Gates', 'Tickets', 'Scenarios'].map(t => h('th', {}, t)))),
      h('tbody', {}, state.areas.flatMap(a => {
        const g = hg[a.id] || {};
        const gs = g.gateStatus;
        const blockers = (g.blockers || []).filter(b => !/^\s*none\b/i.test(b));
        const [tst, tnote] = areaInStage(6, a);
        const row = h('tr', { class: n.bc === a.id ? 'is-next' : '' },
          h('td', {}, h('div', { class: 'area-name' }, a.name || a.id, n.bc === a.id ? h('span', { class: 'pill ok' }, 'next step') : null,
            a.lifecycle === 'CHANGING' ? h('span', { class: 'pill warn' }, 'iterating') : null,
            a.lifecycle === 'BLOCKED' ? h('span', { class: 'pill bad' }, 'blocked') : null), h('code', {}, a.id)),
          h('td', {}, lifecycleRail(a)),
          h('td', {}, gs && gs.total ? h('span', { class: `pill ${gs.valid ? 'ok' : 'bad'}`, title: `Gates for ${gs.transition}` }, `${gs.satisfied}/${gs.total}`) : h('span', { class: 'muted' }, '–')),
          h('td', {}, h('span', { class: `tickets ${tst}` }, tnote),
            a.storyStates && a.storyStates.length ? h('details', {}, h('summary', {}, 'stories'), h('ul', {}, a.storyStates.map(s => h('li', {}, s)))) : null),
          h('td', {}, a.scenarios ? h('button', { type: 'button', class: 'linkish', onclick: () => showTab('scenario') }, `${a.scenarios} →`) : h('span', { class: 'muted' }, '0')));
        return blockers.length
          ? [row, h('tr', { class: 'blocker-row' }, h('td', { colspan: '5' }, blockers.map(b => h('div', { class: 'blocker' }, h('b', {}, 'Blocker '), b.replace(/`/g, '')))))]
          : [row];
      })))));
}

function prdCard(state) {
  const prd = state.prd;
  const row = (k, v) => h('div', { class: 'kv' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v || h('span', { class: 'empty' }, 'none yet')));
  return h('section', { class: 'card' }, h('h3', {}, 'Notes and PRD', lane('bmad')),
    row('Initiative', state.activeInitiative),
    row('Notes', state.notes.length ? state.notes.map(n => h('div', { class: 'path', title: n }, n.split('/').pop())) : null),
    row('PRD', prd ? h('div', { class: 'path', title: prd.file }, prd.file.split('/').pop()) : null),
    prd ? row('Status', h('span', { class: `pill ${prd.status === 'final' ? 'ok' : ''}` }, prd.status)) : null,
    prd ? row('Open questions', String(prd.openQuestions)) : null,
    prd ? row('Client approval', prd.approved) : null);
}

function journeysCard(state) {
  return h('section', { class: 'card' }, h('h3', {}, 'Journeys', lane('hgate')),
    state.journeys.length ? state.journeys.map(j => h('div', { class: 'journey' },
      h('div', { class: 'j-head' }, h('span', { class: 'j-name' }, j.name || j.id),
        !j.validated ? h('span', { class: 'pill' }, 'not checked') : j.openFindings.length ? h('span', { class: 'pill warn' }, plural(j.openFindings.length, 'finding')) : h('span', { class: 'pill ok' }, 'validated')),
      h('div', { class: 'small muted' }, `${j.id} · ${j.areas.join(', ')}`),
      j.openFindings.map(f => h('div', { class: 'finding' }, f))))
      : h('p', { class: 'empty' }, 'No journeys in docs/context-map.md yet.'));
}

function renderPipeline() {
  $('loading').classList.add('hidden');
  const c = $('content');
  c.replaceChildren();
  const snap = snapshot;
  $('projectName').textContent = snap.project || '';
  $('generatedAt').textContent = snap.generatedAt ? `Read at ${new Date(snap.generatedAt).toLocaleTimeString()}` : '';
  const state = snap.state || {};
  if (state.error) { c.append(h('div', { class: 'notice bad' }, `Could not work out the stage: ${state.error}`)); return; }
  state.notes = state.notes || []; state.areas = state.areas || []; state.journeys = state.journeys || []; state.warnings = state.warnings || [];

  const notices = [...state.warnings.map(w => h('div', { class: 'notice' }, w))];
  if (snap.projectionCheck && !snap.projectionCheck.ok) notices.push(h('div', { class: 'notice' }, snap.projectionCheck.message));
  if (!snap.hgateViewer) notices.push(h('div', { class: 'notice' }, "hGATE's viewer (tools/gherkin-viewer) is not in this project, so the Board, Project and Scenarios tabs are off. Re-run the Tintash install.sh to add it."));

  const rows = buildStages(state);
  c.append(
    ...notices,
    nextStepCard(state, rows),
    stageStrip(rows),
    h('div', { class: 'columns' },
      h('section', { class: 'card' }, h('h3', {}, 'Stages'),
        h('div', { class: 'legend' }, ['done', 'current', 'partial', 'attention', 'todo'].map(s => h('span', { class: `status ${s}` }, STATUS_TEXT[s]))),
        timeline(rows)),
      h('div', { class: 'side' }, prdCard(state), journeysCard(state))),
    areasCard(state, hgateAreas()));
}

// hGATE's projection of each area (blockers, gate progress), by area id
function hgateAreas() {
  try {
    const p = JSON.parse(snapshot.files['docs/hgate-project.json']);
    return Object.fromEntries((p.boundedContexts || []).map(b => [b.id, b]));
  } catch { return {}; }
}

function renderError(msg) {
  $('loading').classList.add('hidden');
  $('content').replaceChildren(h('div', { class: 'notice bad' }, msg));
}

// ---------- start ----------
for (const b of document.querySelectorAll('nav.tabs [data-tab]')) b.addEventListener('click', () => showTab(b.dataset.tab));
$('refreshBtn').addEventListener('click', refreshAll);
fetchSnapshot().then(snap => {
  if (!snap.hgateViewer) {
    for (const b of document.querySelectorAll('nav.tabs [data-tab]:not([data-tab="pipeline"])')) { b.disabled = true; b.title = "hGATE's viewer is not installed"; }
    return;
  }
  frame().addEventListener('load', setUpFrame, { once: true });
  frame().src = '/hgate/index.html';
}).catch(() => {});
