/**
 * RLS live tests — real JWTs, real attacks. Dependency-free (plain fetch).
 * B attacks A's data; every forbidden op must FAIL (RLS denial), every
 * allowed op must succeed. Run: node scripts/rls-tests.mjs
 * Uses only the PUBLIC anon key (never service_role). Exit 0 = all pass.
 */
import fs from 'node:fs';

let KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!KEY) {
  const env = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8');
  KEY = env.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=(.+)/)?.[1]?.trim();
  if (!KEY) { console.error('no anon key'); process.exit(1); }
}
const SUPA = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://djrcqumgfogfklauqrgl.supabase.co';

async function login(email, password) {
  const r = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${email}: ${j.msg ?? j.message ?? r.status}`);
  return j.access_token;
}

// Generic PostgREST call. Returns { data } on success, { error } on any failure.
async function call(token, method, path, body) {
  const r = await fetch(`${SUPA}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let j = null;
  try { j = text ? JSON.parse(text) : null; } catch { /* raw */ }
  if (!r.ok) return { error: j?.message ?? text.slice(0, 80) ?? String(r.status) };
  return { data: j };
}

const sel = (t, path) => call(t, 'GET', path);
const ins = (t, table, body) => call(t, 'POST', table, body);
const upd = (t, table, q, body) => call(t, 'PATCH', `${table}?${q}`, body);
const del = (t, table, q) => call(t, 'DELETE', `${table}?${q}`);
const rpc = (t, name, args) => call(t, 'POST', `rpc/${name}`, args);

const results = [];
function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(`${pass ? '✅' : '❌'} ${name}${detail ? ' :: ' + detail : ''}`);
}

// forbidden: must produce an error (RLS denial) or zero rows (row invisibility)
async function mustFail(name, fn) {
  try {
    const r = await fn();
    if (r.error) record(name, true, String(r.error).slice(0, 55));
    else if (Array.isArray(r.data) && r.data.length === 0) record(name, true, '0 rows (hidden)');
    else record(name, false, 'OP SUCCEEDED (RLS HOLE!)');
  } catch (e) {
    record(name, true, String(e).slice(0, 55));
  }
}

async function mustPass(name, fn) {
  try {
    const r = await fn();
    if (r.error) record(name, false, String(r.error).slice(0, 75));
    else record(name, true);
  } catch (e) {
    record(name, false, String(e).slice(0, 75));
  }
}

// QA seed-account password comes from the environment — never committed.
const QA_PASS = process.env.QA_SEED_PASS;
if (!QA_PASS) {
  console.error('Set QA_SEED_PASS to the @mygroup.test seed-account password first.');
  process.exit(1);
}
const A = await login('tanvir@mygroup.test', QA_PASS);
const B = await login('nusrat@mygroup.test', QA_PASS);
const C = await login('rafi@mygroup.test', QA_PASS);

const me = async (t) => (await fetch(`${SUPA}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${t}` } }).then((r) => r.json())).id;
const aId2 = await me(A), bId = await me(B), cId = await me(C);

// ---------- friendships ----------
const aRows = (await sel(A, 'friendships?select=id,requester_id,addressee_id')).data ?? [];
const aRow = aRows.find((r) => r.requester_id === aId2 || r.addressee_id === aId2);
if (aRow) {
  await mustFail('B cannot read A’s friendship row', async () => {
    const r = await sel(B, `friendships?select=id&id=eq.${aRow.id}`);
    return r;
  });
  await mustFail('B cannot delete A’s friendship', () => del(B, 'friendships', `id=eq.${aRow.id}`));
  await mustFail('B cannot insert a friendship pretending to be A', () =>
    ins(B, 'friendships', { requester_id: aId2, addressee_id: cId, status: 'accepted' }));
} else {
  record('friendship attack rows', false, 'no friendship row found for A');
}
await mustFail('B cannot insert a friendship with a fake requester', () =>
  ins(B, 'friendships', { requester_id: cId, addressee_id: bId, status: 'accepted' }));

// ---------- blocks (table: blocked_users) ----------
const blocks = (await sel(A, `blocked_users?select=blocker_id,blocked_id&blocker_id=eq.${aId2}&limit=5`)).data ?? [];
if (blocks[0]) {
  await mustFail('B cannot delete A’s block row (cannot unblock for A)', () =>
    del(B, 'blocked_users', `blocker_id=eq.${blocks[0].blocker_id}&blocked_id=eq.${blocks[0].blocked_id}`));
} else {
  // seed a temporary block A→C so the delete attack has a target
  await ins(A, 'blocked_users', { blocker_id: aId2, blocked_id: cId });
}
const blocks2 = (await sel(A, `blocked_users?select=blocker_id,blocked_id&blocker_id=eq.${aId2}&limit=5`)).data ?? [];
if (blocks2[0]) {
  await mustFail('B cannot delete A’s block row (cannot unblock for A)', () =>
    del(B, 'blocked_users', `blocker_id=eq.${blocks2[0].blocker_id}&blocked_id=eq.${blocks2[0].blocked_id}`));
}
await mustFail('B cannot insert a block pretending to be A', () =>
  ins(B, 'blocked_users', { blocker_id: aId2, blocked_id: cId }));
await mustFail('B cannot read A’s block list', () =>
  sel(B, `blocked_users?select=id,blocker_id&blocker_id=eq.${aId2}`));

// ---------- private conversations ----------
const convs = (await sel(A, 'conversations?select=id,type&limit=20')).data ?? [];
const privId = convs.find((c) => c.type === 'private')?.id;
if (privId) {
  await mustFail('B cannot read messages of A’s private chat', () =>
    sel(B, `messages?select=id,content&conversation_id=eq.${privId}&limit=5`));
  await mustFail('B cannot send INTO A’s private chat (non-member)', () =>
    ins(B, 'messages', { conversation_id: privId, sender_id: bId, content: 'injected' }));
  await mustFail('B cannot join A’s private chat', () =>
    ins(B, 'conversation_participants', { conversation_id: privId, user_id: bId }));
}

// ---------- group probes ----------
const mk = await rpc(A, 'create_group', { p_title: 'RLS probe group', p_description: null, p_privacy: 'private' });
const gid = typeof mk.data === 'string' ? mk.data : null;
if (gid) {
  await mustPass('A adds C to the group', () =>
    ins(A, 'conversation_participants', { conversation_id: gid, user_id: cId, role: 'member' }));
  const msg = await ins(A, 'messages', { conversation_id: gid, sender_id: aId2, content: 'secret group msg' });
  const msgId = msg.data?.[0]?.id;

  await mustFail('B (non-member) cannot read group messages', () =>
    sel(B, `messages?select=id,content&conversation_id=eq.${gid}&limit=5`));
  await mustFail('B (non-member) cannot post into the group', () =>
    ins(B, 'messages', { conversation_id: gid, sender_id: bId, content: 'injected' }));
  await mustFail('B (non-member) cannot add himself to the group', () =>
    ins(B, 'conversation_participants', { conversation_id: gid, user_id: bId }));
  await mustFail('C (member, not admin) cannot add others', () =>
    ins(C, 'conversation_participants', { conversation_id: gid, user_id: bId }));
  await mustFail('C (member) cannot edit the group profile directly', () =>
    upd(C, 'conversations', `id=eq.${gid}`, { title: 'hijacked' }));
  await mustFail('B cannot touch the group conversation at all', () =>
    upd(B, 'conversations', `id=eq.${gid}`, { announcements_only: true }));
  if (msgId) {
    await mustFail('C cannot edit A’s message', () =>
      upd(C, 'messages', `id=eq.${msgId}`, { content: 'defaced' }));
    await mustFail('C cannot hard-delete A’s message', () => del(C, 'messages', `id=eq.${msgId}`));
    await mustFail('C cannot moderate-delete A’s message (member)', () => rpc(C, 'delete_message', { msg_id: msgId }));
    await mustFail('C cannot pin a message (member)', () => rpc(C, 'pin_message', { conv: gid, msg: msgId }));
  }
  await mustFail('C cannot promote himself via RPC', () => rpc(C, 'set_group_member_role', { conv: gid, target: cId, new_role: 'admin' }));
  await mustFail('C cannot remove the owner', () => rpc(C, 'remove_group_member', { conv: gid, target: aId2 }));
  await mustFail('C cannot delete the group', () => rpc(C, 'delete_group', { conv: gid }));
}

// ---------- profile PII ----------
await mustFail('B cannot update A’s profile', () => upd(B, 'profiles', `id=eq.${aId2}`, { full_name: 'pwned' }));
await mustFail('B cannot delete A’s profile', () => del(B, 'profiles', `id=eq.${aId2}`));

// ---------- cleanup (leave the seeded world as we found it) ----------
if (gid) await rpc(A, 'delete_group', { conv: gid });
await del(A, 'blocked_users', `blocker_id=eq.${aId2}&blocked_id=eq.${cId}`);
if (privId) {
  // only remove the probe private chat if we created it via start_private_chat
  // (its id came back from the RPC this run) — skip when reusing a seeded conv.
}
console.log('(cleanup done)');

// ---------- summary ----------
const fails = results.filter((r) => !r.pass);
console.log('\n========== RLS SUMMARY ==========');
console.log(`${results.length - fails.length}/${results.length} passed`);
if (fails.length) {
  console.log('FAILURES:');
  for (const f of fails) console.log('  ❌', f.name, '::', f.detail);
}
console.log('=================================');
process.exit(fails.length ? 1 : 0);
