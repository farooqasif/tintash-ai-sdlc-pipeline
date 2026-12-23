// The project's PM and tech lead, and who is signed in to GitHub on this machine.
// The team lives in .tintash-team.json (committed). Only the people named there, checked
// through their GitHub sign-in (`gh`), may sign that role's gates or change the team.
//
// Usage: node tools/pipeline/team.mjs <command> [options]
//   show                     The team and its history (default; needs no GitHub sign-in)
//   whoami [--json]          Who is signed in to GitHub here, and which roles they hold
//   check --role <role>      Exit 0 if the person signed in here may sign <role>'s gates
//   init  --pm-name <n> --pm-email <e> --tl-name <n> --tl-email <e>
//                            First run: name the PM and tech lead (anyone signed in may do it)
//   set   --role <role> --name <n> --email <e>
//                            Change a role (only the current PM or tech lead)
//   bind                     Link this GitHub account to the role(s) whose email it owns
// <role> is pm or tech-lead. The PM and the tech lead may be the same person.
//
// Identity is always checked through GitHub, wherever the code is hosted. Write access to the
// repo is checked only when the repo is on GitHub.
// This is a guide, not a lock: anyone can edit the file by hand. Use GitHub CODEOWNERS and
// branch protection when a gate must be enforced.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const FILE = '.tintash-team.json';
const ROLES = { pm: { key: 'pm', label: 'PM' }, 'tech-lead': { key: 'techLead', label: 'Tech lead' } };
const argv = process.argv.slice(2);
const cmd = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'show';
const opt = k => { const i = argv.indexOf(`--${k}`); return i >= 0 ? (argv[i + 1] ?? '') : ''; };
const asJson = argv.includes('--json');
const die = (msg, code = 1) => { console.error(msg); process.exit(code); };
const today = () => new Date().toISOString().slice(0, 10);
const norm = s => String(s ?? '').trim().toLowerCase();
const person = p => p ? `${p.name} <${p.email}>${p.github ? ` (GitHub: ${p.github})` : ''}` : 'not set';

function readTeam() {
  if (!existsSync(FILE)) return null;
  try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { die(`${FILE} is not valid JSON. Fix it or restore it with git.`); }
}
function writeTeam(team) { writeFileSync(FILE, JSON.stringify(team, null, 2) + '\n'); }
function run(c, args) {
  try { return { ok: true, out: execFileSync(c, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim() }; }
  catch (e) { return { ok: false, out: (e.stderr?.toString() || e.message || '').trim(), missing: e.code === 'ENOENT' }; }
}

// ---------- who is signed in to GitHub here ----------
function identity() {
  const v = run('gh', ['--version']);
  if (v.missing) return { error: 'The GitHub CLI (gh) is not installed. In Terminal: brew install gh, then gh auth login' };
  const user = run('gh', ['api', 'user', '--jq', '.login + " " + (.email // "")']);
  if (!user.ok) return { error: 'You are not signed in to GitHub here. In Terminal: gh auth login' };
  const [login, publicEmail] = user.out.split(' ');
  const em = run('gh', ['api', 'user/emails', '--jq', '.[] | select(.verified) | .email']);
  const emails = new Set([publicEmail, ...(em.ok ? em.out.split('\n') : [])].map(norm).filter(Boolean));
  return { login, emails: [...emails], emailsReadable: em.ok };
}
// Write access is checked only for a GitHub repo. A repo on another host (such as Bitbucket)
// can't be checked through GitHub; pushing the sign-off there needs write access anyway. A
// project with no remote yet (a practice project, or work before the first push) gets a warning.
function remote() {
  const r = run('git', ['remote', 'get-url', 'origin']);
  if (!r.ok || !r.out) return { url: '', slug: '' };
  return { url: r.out, slug: r.out.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1] ?? '' };
}
function repoAccess(login) {
  const { url, slug } = remote();
  if (!url) return { slug: '', permission: 'local', note: 'WARNING: this project has no remote yet, so write access was not checked. Push it to GitHub before the tech lead signs.' };
  if (!slug) return { slug: '', permission: 'other-host', note: `Identity checked through GitHub. This project's remote (${url}) is not on GitHub, so write access was not checked here; pushing the sign-off needs write access on that host.` };
  const r = run('gh', ['api', `repos/${slug}/collaborators/${login}/permission`, '--jq', '.permission']);
  if (!r.ok) return { slug, permission: 'none', note: `${login} is not a collaborator on ${slug}, or GitHub would not say.` };
  return { slug, permission: r.out, note: '' };
}
const canWrite = a => ['local', 'other-host', 'admin', 'maintain', 'write'].includes(a.permission);

// A person matches by their linked GitHub username, or (before it is linked) by email
function matches(p, id) {
  if (!p || !id?.login) return false;
  if (p.github) return norm(p.github) === norm(id.login);
  return id.emails.includes(norm(p.email));
}
function rolesOf(team, id) {
  return Object.entries(ROLES).filter(([, r]) => matches(team?.[r.key], id)).map(([name]) => name);
}
function needId() { const id = identity(); if (id.error) die(id.error); return id; }
function needTeam() { const t = readTeam(); if (!t) die(`No team yet. Name the PM and tech lead first: node tools/pipeline/team.mjs init ...`); return t; }
function roleArg() { const r = opt('role'); if (!ROLES[r]) die('Give --role pm or --role tech-lead'); return r; }
function newPerson(name, email, id) {
  if (!name || !email || !/^[^@\s]+@[^@\s]+$/.test(email)) die('Give a name and a valid email address.');
  const p = { name: name.trim(), email: email.trim() };
  if (id.emails.includes(norm(email))) p.github = id.login; // the person doing this owns the email
  return p;
}
function emailHint(id) {
  return id.emailsReadable ? '' : '\nGitHub would not share your email addresses. To let the pipeline match you by email, in Terminal: gh auth refresh -h github.com -s user:email';
}

// ---------- commands ----------
if (cmd === 'show') {
  const team = readTeam();
  if (!team) { console.log('No team yet: the PM and tech lead have not been named.'); process.exit(0); }
  if (asJson) { console.log(JSON.stringify(team, null, 2)); process.exit(0); }
  console.log(`PM: ${person(team.pm)}`);
  console.log(`Tech lead: ${person(team.techLead)}`);
  for (const h of team.history ?? []) console.log(`  ${h.date} ${h.by}: ${h.change}`);
} else if (cmd === 'whoami') {
  const team = readTeam();
  const id = identity();
  if (id.error) { if (asJson) console.log(JSON.stringify({ error: id.error })); else console.log(id.error); process.exit(1); }
  const roles = rolesOf(team, id);
  const access = repoAccess(id.login);
  const unlinked = team ? Object.entries(ROLES).filter(([, r]) => team[r.key] && !team[r.key].github && id.emails.includes(norm(team[r.key].email))).map(([n]) => n) : [];
  const out = { login: id.login, emails: id.emails, emailsReadable: id.emailsReadable, roles, repo: access.slug, permission: access.permission, canSign: roles.length > 0 && canWrite(access), unlinked, note: access.note };
  if (asJson) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
  console.log(`Signed in to GitHub as ${id.login}`);
  console.log(`Roles here: ${roles.length ? roles.map(r => ROLES[r].label).join(' and ') : 'none (you can run the stages but not sign gates)'}`);
  if (access.slug) console.log(`Access to ${access.slug}: ${access.permission}`);
  if (access.note) console.log(access.note);
  if (unlinked.length) console.log(`Your GitHub account is not linked to your role yet. Run: node tools/pipeline/team.mjs bind`);
  if (!roles.length && team) console.log(emailHint(id).trim());
} else if (cmd === 'check') {
  const role = roleArg();
  const team = needTeam();
  const holder = team[ROLES[role].key];
  const id = needId();
  const waiting = `Signing blocked: this gate waits on ${person(holder)}, the ${ROLES[role].label}.`;
  if (!matches(holder, id)) die(`${waiting}\nYou are signed in to GitHub as ${id.login}.${emailHint(id)}`, 2);
  const access = repoAccess(id.login);
  if (!canWrite(access)) die(`Signing blocked: ${id.login} has ${access.permission} access to ${access.slug}; a signer needs write access.`, 2);
  console.log(`OK: ${id.login} is the ${ROLES[role].label} (${holder.name}) and may sign.${access.note ? ' ' + access.note : ''}`);
} else if (cmd === 'init') {
  if (readTeam()) die(`${FILE} already exists. To change a role use: node tools/pipeline/team.mjs set --role <pm|tech-lead> --name <name> --email <email>`);
  const id = needId();
  const team = {
    pm: newPerson(opt('pm-name'), opt('pm-email'), id),
    techLead: newPerson(opt('tl-name'), opt('tl-email'), id),
    history: [],
  };
  team.history.push({ date: today(), by: id.login, change: `team named: PM ${person(team.pm)}, tech lead ${person(team.techLead)}` });
  writeTeam(team);
  console.log(`Saved ${FILE}. PM: ${person(team.pm)}. Tech lead: ${person(team.techLead)}. Commit it.`);
} else if (cmd === 'set') {
  const role = roleArg();
  const team = needTeam();
  const id = needId();
  if (!rolesOf(team, id).length) die(`Only the PM (${person(team.pm)}) or the tech lead (${person(team.techLead)}) can change a role. You are signed in to GitHub as ${id.login}.${emailHint(id)}`, 2);
  const key = ROLES[role].key;
  const before = team[key];
  team[key] = newPerson(opt('name'), opt('email'), id);
  (team.history ??= []).push({ date: today(), by: id.login, change: `${ROLES[role].label} changed from ${person(before)} to ${person(team[key])}` });
  writeTeam(team);
  console.log(`Saved ${FILE}. ${ROLES[role].label} is now ${person(team[key])}. Commit it.`);
} else if (cmd === 'bind') {
  const team = needTeam();
  const id = needId();
  const linked = [];
  for (const [name, r] of Object.entries(ROLES)) {
    const p = team[r.key];
    if (p && !p.github && id.emails.includes(norm(p.email))) { p.github = id.login; linked.push(ROLES[name].label); }
  }
  if (!linked.length) die(`Nothing to link: no role without a GitHub account has an email that ${id.login} owns.${emailHint(id)}`);
  (team.history ??= []).push({ date: today(), by: id.login, change: `GitHub account ${id.login} linked to ${linked.join(' and ')}` });
  writeTeam(team);
  console.log(`Linked ${id.login} to ${linked.join(' and ')}. Commit ${FILE}.`);
} else {
  die(`Unknown command: ${cmd}. Commands: show, whoami, check, init, set, bind`);
}
