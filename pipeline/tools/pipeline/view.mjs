// Opens the Tintash pipeline viewer: one page that shows the whole flow
// (BMad -> hGATE -> Sofia) and hGATE's own Board, Project and Scenarios tabs.
// Usage: node tools/pipeline/view.mjs [--port <n>] [--no-open]
//
// It starts a small web server on this computer only (127.0.0.1) and opens the page.
// Every Refresh re-reads the project's files. It never changes a project file:
// hGATE's projection and status report are generated into a temporary folder.
// Stop it with Ctrl+C.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, lstatSync, readdirSync, realpathSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve, sep, extname, basename, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = process.cwd();
const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const portArg = args.indexOf('--port');
const PORT = portArg >= 0 ? Number(args[portArg + 1]) : 0;
const OPEN = !args.includes('--no-open');
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) { console.error('--port needs a number from 0 to 65535'); process.exit(2); }

const VIEWER_DIR = join(HERE, 'viewer');
const HGATE_DIR = join(ROOT, 'tools', 'gherkin-viewer');
// The files hGATE's viewer reads from a project folder (see readProjectDirectory in
// tools/gherkin-viewer/project-viewer.js). Only these are ever sent to the page.
const PROJECT_DOCS = ['hgate-project.json', 'domain-map.md', 'context-map.md'];
const SKILLS_ROOTS = ['.github/skills', '.claude/skills', '.agents/skills', '.codex/skills'];
const SKILL_FILE = /^(?:SKILL|domain-model|status|bdd-scenarios|[^/]+-acl)\.md$/i;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };

const TMP = mkdtempSync(join(tmpdir(), 'tintash-viewer-'));
const cleanUp = () => { try { rmSync(TMP, { recursive: true, force: true }); } catch { /* already gone */ } };
process.on('exit', cleanUp);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { console.log('\nViewer stopped.'); process.exit(0); });

function run(cmd, cmdArgs) {
  return new Promise(done => execFile(cmd, cmdArgs, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 },
    (error, stdout, stderr) => done({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, stdout: String(stdout), stderr: String(stderr) })));
}
const readText = p => { try { return readFileSync(p, 'utf8'); } catch { return null; } };
const firstLine = s => (s || '').trim().split('\n').find(Boolean) ?? '';

async function pipelineState() {
  const r = await run(process.execPath, [join(HERE, 'state.mjs'), '--json']);
  if (r.code !== 0) return { error: firstLine(r.stderr) || 'tools/pipeline/state.mjs failed' };
  try { return JSON.parse(r.stdout); } catch { return { error: 'tools/pipeline/state.mjs did not print JSON' }; }
}

// hGATE's projection (docs/hgate-project.json) built fresh into the temporary folder,
// and whether the committed copy matches it.
async function hgateProjection() {
  const gen = join(ROOT, 'tools/project-projection/generate.mjs');
  if (!existsSync(gen) || !existsSync(join(ROOT, 'docs/domain-map.md'))) return { text: null, check: null };
  const out = join(TMP, 'hgate-project.json');
  rmSync(out, { force: true });
  const made = await run(process.execPath, [gen, '--root', ROOT, '--out', out]);
  const text = made.code === 0 ? readText(out) : null;
  const committed = readText(join(ROOT, 'docs/hgate-project.json'));
  let check;
  if (text === null) check = { ok: false, message: `hGATE could not build the project view: ${firstLine(made.stderr)}. The viewer shows the committed docs/hgate-project.json.` };
  else if (committed === null) check = { ok: false, message: 'docs/hgate-project.json is missing. Run npm run project:sync and commit it.' };
  else if (committed !== text) check = { ok: false, message: 'docs/hgate-project.json is out of date with the Markdown. The viewer shows the current Markdown; run npm run project:sync and commit it.' };
  else check = { ok: true };
  return { text, check };
}

async function hgateStatus() {
  const gen = join(ROOT, 'tools/project-status/generate.mjs');
  if (!existsSync(gen)) return null;
  const r = await run(process.execPath, [gen, '--root', ROOT, '--stdout']);
  return r.code === 0 && r.stdout.trim() ? r.stdout : null;
}

const isDir = p => { try { return statSync(p).isDirectory(); } catch { return false; } };
async function hgateFiles(projectionText, statusText) {
  const files = {};
  for (const name of PROJECT_DOCS) {
    const t = readText(join(ROOT, 'docs', name));
    if (t !== null) files[`docs/${name}`] = t;
  }
  if (projectionText !== null) files['docs/hgate-project.json'] = projectionText;
  const status = statusText ?? readText(join(ROOT, '.hgate/status.json'));
  if (status !== null) files['.hgate/status.json'] = status;
  for (const root of SKILLS_ROOTS) {
    const dir = join(ROOT, root);
    if (!isDir(dir)) continue;
    for (const id of readdirSync(dir)) {
      const sub = join(dir, id);
      // .claude/skills links to .github/skills; read each folder once, where it really is
      try { if (lstatSync(sub).isSymbolicLink() || !statSync(sub).isDirectory()) continue; } catch { continue; }
      for (const f of readdirSync(sub)) {
        if (!SKILL_FILE.test(f)) continue;
        const t = readText(join(sub, f));
        if (t !== null) files[`${root}/${id}/${f}`] = t;
      }
    }
  }
  return files;
}

async function snapshot() {
  const [state, projection, status] = await Promise.all([pipelineState(), hgateProjection(), hgateStatus()]);
  let pkg = {};
  try { pkg = JSON.parse(readText(join(ROOT, 'package.json')) || '{}'); } catch { /* no package.json */ }
  return {
    project: pkg.name || basename(ROOT),
    generatedAt: new Date().toISOString(),
    hgateViewer: existsSync(join(HGATE_DIR, 'index.html')),
    projectionCheck: projection.check,
    state,
    files: await hgateFiles(projection.text, status),
  };
}

// Serves a file from one folder only, never a path that leads outside it.
function sendStatic(res, base, rel) {
  let file;
  try {
    const realBase = realpathSync(base);
    file = realpathSync(resolve(realBase, '.' + sep + decodeURIComponent(rel || 'index.html')));
    if (file !== realBase && !file.startsWith(realBase + sep)) throw new Error('outside');
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    const body = readFileSync(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  } catch {
    send(res, 404, 'text/plain; charset=utf-8', 'Not found');
  }
}
function send(res, code, type, body) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}

const server = createServer(async (req, res) => {
  // Only pages this server opened may talk to it (blocks DNS-rebinding from other sites)
  const port = server.address().port;
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) return send(res, 403, 'text/plain; charset=utf-8', 'Forbidden');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain; charset=utf-8', 'Read-only');
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/') { res.writeHead(302, { Location: '/viewer/' }); return res.end(); }
  if (path === '/api/snapshot') {
    try { return send(res, 200, 'application/json; charset=utf-8', JSON.stringify(await snapshot())); }
    catch (e) { return send(res, 500, 'application/json; charset=utf-8', JSON.stringify({ error: e.message })); }
  }
  if (path.startsWith('/viewer/')) return sendStatic(res, VIEWER_DIR, path.slice('/viewer/'.length));
  if (path.startsWith('/hgate/')) return sendStatic(res, HGATE_DIR, path.slice('/hgate/'.length));
  send(res, 404, 'text/plain; charset=utf-8', 'Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/viewer/`;
  console.log(`Pipeline viewer for ${basename(ROOT)}: ${url}`);
  console.log('It reads the project files on every Refresh and changes nothing. Press Ctrl+C to stop.');
  if (!OPEN) return;
  const [cmd, cmdArgs] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, cmdArgs, { stdio: 'ignore', detached: true }).on('error', () => console.log(`Open ${url} in your browser.`)).unref();
});
server.on('error', e => { console.error(`Could not start the viewer: ${e.message}`); process.exit(1); });
