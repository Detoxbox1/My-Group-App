#!/usr/bin/env node
// v15-probe.mjs — live verification battery for migrations 0013/0014 (v1.5 B1).
// Multi-account: tanvir (A), nusrat (B), imran (D, NOT a friend), sadia (S), rafi (R).
// Dependency-free (fetch only). Self-cleaning. Run: QA_SEED_PASS=... node scripts/v15-probe.mjs

import { readFileSync } from 'node:fs';

const SUPA = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://djrcqumgfogfklauqrgl.supabase.co';
// read .env when not exported (same convention as rls-tests.mjs)
let ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!ANON) {
  try {
    for (const line of readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n')) {
      const m = line.match(/^EXPO_PUBLIC_SUPABASE_ANON_KEY=(.+)$/);
      if (m) ANON = m[1].trim();
    }
  } catch { /* fall through */ }
}
if (!ANON) { console.error('EXPO_PUBLIC_SUPABASE_ANON_KEY missing'); process.exit(1); }
const QA_PASS = process.env.QA_SEED_PASS;
if (!QA_PASS) { console.error('QA_SEED_PASS missing'); process.exit(1); }

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ✅', name); }
  else { fail++; console.log('  ❌', name, extra); }
};

async function login(email) {
  const r = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: QA_PASS }),
  });
  if (!r.ok) throw new Error(`login ${email}: ${r.status} ${await r.text()}`);
  const j = await r.json();
  return { tok: j.access_token, id: j.user.id, email };
}

async function rest(path, method, body, tok) {
  const r = await fetch(`${SUPA}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: ANON, Authorization: `Bearer ${tok}`,
      'Content-Type': 'application/json', Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data; try { data = JSON.parse(text || 'null'); } catch { data = text; }
  return { status: r.status, data };
}
const rpc = (name, args, tok) => rest(`rpc/${name}`, 'POST', args, tok);

console.log('— v15 B1 database probe —');
const A = await login('tanvir@mygroup.test');
const B = await login('nusrat@mygroup.test');
const D = await login('imran@mygroup.test');
const S = await login('sadia@mygroup.test');
const R = await login('rafi@mygroup.test');
console.log('logins ok');

const created = { posts: [], polls: [], stories: [], follows: [], groups: [], blocks: [] };
try {
  // ---------- follows ----------
  let r = await rest('follows', 'POST', { follower_id: A.id, followed_id: D.id }, A.tok);
  ok('follow non-friend ok', r.status === 201, `got ${r.status}`);
  if (r.status === 201) created.follows.push([A.id, D.id]);
  r = await rest('follows', 'POST', { follower_id: A.id, followed_id: A.id }, A.tok);
  ok('self-follow rejected', r.status >= 400, `got ${r.status}`);
  r = await rest('follows?select=*&follower_id=eq.' + A.id + '&followed_id=eq.' + B.id, 'GET', null, A.tok);
  ok('friends auto-follow each other', (r.data?.length ?? 0) > 0, JSON.stringify(r.data).slice(0, 80));

  // block-pair follow denial
  r = await rest('blocked_users', 'POST', { blocker_id: A.id, blocked_id: D.id }, A.tok);
  ok('block created for test', r.status === 201);
  if (r.status === 201) created.blocks.push([A.id, D.id]);
  r = await rest('follows', 'POST', { follower_id: D.id, followed_id: A.id }, D.tok);
  ok('follow from blocked pair rejected', r.status >= 400 && JSON.stringify(r.data).includes('user_blocked'), `got ${r.status} ${JSON.stringify(r.data).slice(0, 60)}`);
  r = await rest('blocked_users?blocker_id=eq.' + A.id + '&blocked_id=eq.' + D.id, 'DELETE', null, A.tok);
  ok('block cleanup', r.status < 300);

  // ---------- posts visibility ----------
  r = await rest('posts', 'POST', { author_id: A.id, content: 'probe friends post', audience: 'friends' }, A.tok);
  const post1 = r.status === 201 ? r.data[0] : null;
  ok('create friends post', !!post1, `got ${r.status}`);
  if (post1) created.posts.push(post1.id);
  r = await rpc('get_feed', { p_limit: 50 }, B.tok);
  ok('friend sees friends post in feed', !!r.data?.find?.((p) => p.id === post1?.id));
  r = await rpc('get_feed', { p_limit: 50 }, D.tok);
  ok('non-friend does NOT see friends post', !r.data?.find?.((p) => p.id === post1?.id));

  r = await rest('posts', 'POST', { author_id: A.id, content: 'probe followers post', audience: 'followers' }, A.tok);
  const post2 = r.status === 201 ? r.data[0] : null;
  ok('create followers post', !!post2);
  if (post2) created.posts.push(post2.id);
  r = await rpc('get_feed', { p_limit: 50 }, D.tok);
  ok('non-follower does NOT see followers post', !r.data?.find?.((p) => p.id === post2?.id));
  r = await rest('follows', 'POST', { follower_id: D.id, followed_id: A.id }, D.tok);
  ok('follow for followers-audience', r.status === 201);
  if (r.status === 201) created.follows.push([D.id, A.id]);
  r = await rpc('get_feed', { p_limit: 50 }, D.tok);
  ok('follower sees followers post', !!r.data?.find?.((p) => p.id === post2?.id));

  // ---------- likes / comments ----------
  r = await rest('post_likes', 'POST', { post_id: post1.id, user_id: B.id }, B.tok);
  ok('friend likes post', r.status === 201, `got ${r.status}`);
  r = await rpc('get_feed', { p_limit: 50 }, B.tok);
  const seen1 = r.data?.find?.((p) => p.id === post1.id);
  ok('like_count + liked_by_me in feed', seen1?.like_count === 1 && seen1?.liked_by_me === true, JSON.stringify({ c: seen1?.like_count, m: seen1?.liked_by_me }));
  r = await rest('post_comments', 'POST', { post_id: post1.id, author_id: B.id, content: 'nice!' }, B.tok);
  const cmt = r.status === 201 ? r.data[0] : null;
  ok('comment on post', !!cmt);
  r = await rpc('get_feed', { p_limit: 50 }, A.tok);
  ok('comment_count in feed', r.data?.find?.((p) => p.id === post1.id)?.comment_count === 1);
  r = await rest(`post_comments?id=eq.${cmt.id}`, 'DELETE', null, A.tok);
  ok('post author can delete comment', r.status < 300, `got ${r.status}`);
  // non-visible like must fail
  const post3r = await rest('posts', 'POST', { author_id: A.id, content: 'invisible to imran', audience: 'friends' }, A.tok);
  if (post3r.status === 201) created.posts.push(post3r.data[0].id);
  r = await rest('post_likes', 'POST', { post_id: post3r.data[0].id, user_id: D.id }, D.tok);
  ok('like on invisible post rejected', r.status >= 400, `got ${r.status}`);

  // ---------- polls ----------
  r = await rest('polls', 'POST', { creator_id: A.id, question: 'probe poll?', options: ['a', 'b', 'c', 'd'], multiple: false, ends_at: new Date(Date.now() + 864e5).toISOString() }, A.tok);
  const poll = r.status === 201 ? r.data[0] : null;
  ok('create poll', !!poll, `got ${r.status}`);
  if (poll) created.polls.push(poll.id);
  if (!poll) { console.log('  (poll steps skipped)'); } else {
  const ppost = await rest('posts', 'POST', { author_id: A.id, poll_id: poll.id, audience: 'friends' }, A.tok);
  if (ppost.status === 201) created.posts.push(ppost.data[0].id);
  ok('poll post created', ppost.status === 201);
  r = await rest('poll_votes', 'POST', { poll_id: poll.id, user_id: B.id, option_index: 0 }, B.tok);
  ok('vote ok', r.status === 201, `got ${r.status} ${JSON.stringify(r.data).slice(0, 60)}`);
  r = await rest('poll_votes', 'POST', { poll_id: poll.id, user_id: B.id, option_index: 1 }, B.tok);
  ok('change vote (single) ok', r.status === 201);
  r = await rest('poll_votes?poll_id=eq.' + poll.id, 'GET', null, B.tok);
  ok('single vote replaced', r.data?.length === 1 && r.data[0].option_index === 1, JSON.stringify(r.data).slice(0, 80));
  r = await rest('poll_votes', 'POST', { poll_id: poll.id, user_id: B.id, option_index: 8 }, B.tok);
  ok('out-of-range option rejected', r.status >= 400 && JSON.stringify(r.data).includes('bad_option'), `got ${r.status}`);
  r = await rest('poll_votes', 'POST', { poll_id: poll.id, user_id: D.id, option_index: 0 }, D.tok);
  ok('vote on invisible poll rejected', r.status >= 400, `got ${r.status} ${JSON.stringify(r.data).slice(0, 60)}`);
  }

  r = await rest('polls', 'POST', { creator_id: A.id, question: 'multi?', options: ['x', 'y'], multiple: true, ends_at: new Date(Date.now() + 864e5).toISOString() }, A.tok);
  const mpoll = r.status === 201 ? r.data[0] : null;
  if (mpoll) {
  if (mpoll) created.polls.push(mpoll.id);
  const mppost = await rest('posts', 'POST', { author_id: A.id, poll_id: mpoll.id, audience: 'friends' }, A.tok);
  if (mppost.status === 201) created.posts.push(mppost.data[0].id);
  await rest('poll_votes', 'POST', { poll_id: mpoll.id, user_id: B.id, option_index: 0 }, B.tok);
  r = await rest('poll_votes', 'POST', { poll_id: mpoll.id, user_id: B.id, option_index: 1 }, B.tok);
  r = await rest('poll_votes?poll_id=eq.' + mpoll.id, 'GET', null, B.tok);
  ok('multi-choice accumulates', r.data?.length === 2, `got ${r.data?.length}`);
  }

  r = await rest('polls', 'POST', { creator_id: A.id, question: 'closed?', options: ['p', 'q'], ends_at: new Date(Date.now() - 6e4).toISOString() }, A.tok);
  const cpoll = r.status === 201 ? r.data[0] : null;
  if (cpoll) created.polls.push(cpoll.id);
  if (cpoll) {
  r = await rest('poll_votes', 'POST', { poll_id: cpoll.id, user_id: B.id, option_index: 0 }, B.tok);
  ok('vote after close rejected', r.status >= 400 && JSON.stringify(r.data).includes('poll_closed'), `got ${r.status}`);
  }

  // ---------- stories ----------
  r = await rest('stories', 'POST', { author_id: A.id, content: 'probe story', media_url: 'https://example.com/x.jpg' }, A.tok);
  const story = r.status === 201 ? r.data[0] : null;
  ok('create story', !!story, `got ${r.status}`);
  if (story) created.stories.push(story.id);
  r = await rpc('get_stories', {}, B.tok);
  ok('friend sees story', !!r.data?.find?.((s) => s.id === story?.id));
  r = await rpc('get_stories', {}, S.tok);
  ok('non-friend does NOT see story', !r.data?.find?.((s) => s.id === story?.id));
  r = await rest('story_views', 'POST', { story_id: story.id, viewer_id: B.id }, B.tok);
  ok('story view marked', r.status === 201);
  r = await rpc('get_stories', {}, A.tok);
  ok('author sees view_count 1', r.data?.find?.((s) => s.id === story.id)?.view_count === 1);

  // ---------- groups: invite links, requests, discovery, transfer ----------
  r = await rest('conversations', 'POST', { type: 'group', created_by: A.id, title: 'probe group public', privacy: 'public', category: 'study' }, A.tok);
  const g1 = r.status === 201 ? r.data[0] : null;
  ok('create group row (public)', !!g1, `got ${r.status} ${JSON.stringify(r.data).slice(0, 80)}`);
  if (g1) created.groups.push(g1.id);
  if (!g1) { console.log('  (group steps skipped)'); } else {
  r = await rest('conversation_participants', 'POST', { conversation_id: g1.id, user_id: A.id, role: 'owner' }, A.tok);
  ok('owner participant row', r.status === 201, `got ${r.status}`);
  r = await rest('conversation_participants', 'POST', { conversation_id: g1.id, user_id: B.id, role: 'member' }, B.tok === undefined ? B.tok : A.tok);
  ok('add member by owner', r.status === 201, `got ${r.status} ${JSON.stringify(r.data).slice(0, 60)}`);

  r = await rpc('create_invite_link', { conv: g1.id }, A.tok);
  const code = typeof r.data === 'string' ? r.data : r.data?.code;
  ok('create invite link', r.status === 200 && typeof r.data === 'string', `got ${r.status} ${JSON.stringify(r.data).slice(0, 60)}`);
  r = await rpc('group_invite_details', { p_code: code }, D.tok);
  ok('invite details resolve for outsider', r.data?.found === true && r.data.title === 'probe group public', JSON.stringify(r.data).slice(0, 80));
  r = await rpc('join_group_by_invite', { p_code: code }, D.tok);
  ok('join via link (anyone)', r.data?.status === 'joined', JSON.stringify(r.data));
  r = await rest('conversation_participants?conversation_id=eq.' + g1.id + '&user_id=eq.' + D.id, 'GET', null, A.tok);
  ok('joined participant row exists', r.data?.length === 1);

  await rpc('set_invite_link_options', { conv: g1.id, p_anyone_can_join: false, p_expires_at: null }, A.tok);
  r = await rpc('join_group_by_invite', { p_code: code }, S.tok);
  ok('join via link (request mode) -> requested', r.data?.status === 'requested', JSON.stringify(r.data));
  r = await rest('join_requests?conversation_id=eq.' + g1.id + '&user_id=eq.' + S.id + '&status=eq.pending', 'GET', null, A.tok);
  const req1 = r.data?.[0];
  ok('join request visible to admin', !!req1);
  r = await rpc('decide_join_request', { p_request_id: req1.id, p_approve: true }, A.tok);
  ok('approve join request', r.data?.status === 'approved', JSON.stringify(r.data));
  r = await rpc('join_group_by_invite', { p_code: code }, R.tok);
  const req2rows = await rest('join_requests?conversation_id=eq.' + g1.id + '&user_id=eq.' + R.id + '&status=eq.pending', 'GET', null, A.tok);
  r = await rpc('decide_join_request', { p_request_id: req2rows.data[0].id, p_approve: false }, A.tok);
  ok('decline join request', r.data?.status === 'declined', JSON.stringify(r.data));

  r = await rpc('discover_groups', { p_search: 'probe group' }, D.tok);
  ok('discover finds public group', !!r.data?.find?.((g) => g.id === g1.id) && r.data.find((g) => g.id === g1.id).member_count >= 3, JSON.stringify(r.data?.[0]).slice(0, 100));
  r = await rpc('join_public_group', { conv: g1.id }, R.tok);
  ok('join public group directly', r.data?.status === 'joined', JSON.stringify(r.data));

  r = await rest('conversations', 'POST', { type: 'group', created_by: A.id, title: 'probe group private', privacy: 'private' }, A.tok);
  const g2 = r.data[0];
  if (g2) created.groups.push(g2.id);
  await rest('conversation_participants', 'POST', { conversation_id: g2.id, user_id: A.id, role: 'owner' }, A.tok);
  r = await rpc('discover_groups', { p_search: 'probe group private' }, D.tok);
  ok('private group hidden from discover', !r.data?.find?.((g) => g.id === g2.id));
  r = await rpc('request_join', { conv: g2.id }, S.tok);
  ok('request join private group', r.data?.status === 'requested', JSON.stringify(r.data));
  r = await rest('join_requests?conversation_id=eq.' + g2.id + '&status=eq.pending', 'GET', null, A.tok);
  ok('private join request pending', r.data?.length === 1);

  r = await rpc('transfer_ownership', { conv: g1.id, p_new_owner: B.id }, A.tok);
  ok('transfer ownership A->B', r.status < 300, `got ${r.status} ${JSON.stringify(r.data).slice(0, 60)}`);
  r = await rest('conversation_participants?conversation_id=eq.' + g1.id + '&user_id=eq.' + B.id, 'GET', null, A.tok);
  ok('new owner has owner role', r.data?.[0]?.role === 'owner', JSON.stringify(r.data));
  r = await rpc('transfer_ownership', { conv: g1.id, p_new_owner: A.id }, B.tok);
  ok('transfer ownership back', r.status < 300);

  // non-admin cannot create invite link
  r = await rpc('create_invite_link', { conv: g1.id }, D.tok);
  ok('non-admin invite link rejected', r.status >= 400 && JSON.stringify(r.data).includes('admin_only'), `got ${r.status}`);
  }
} finally {
  // ---------- cleanup ----------
  console.log('— cleanup —');
  for (const [b, d] of created.blocks) await rest(`blocked_users?blocker_id=eq.${b}&blocked_id=eq.${d}`, 'DELETE', null, A.tok);
  for (const g of created.groups) {
    const del = await rpc('delete_group', { conv: g }, A.tok).catch(() => null);
    if (del && del.status >= 400) {
      await rest(`conversation_participants?conversation_id=eq.${g}`, 'DELETE', null, A.tok);
      await rest(`conversations?id=eq.${g}`, 'DELETE', null, A.tok);
    }
  }
  for (const p of created.posts) await rest(`posts?id=eq.${p}`, 'DELETE', null, A.tok);
  for (const p of created.polls) await rest(`polls?id=eq.${p}`, 'DELETE', null, A.tok);
  for (const s of created.stories) await rest(`stories?id=eq.${s}`, 'DELETE', null, A.tok);
  for (const [f, t] of created.follows) {
    // delete as the follower themselves — RLS only allows removing own follows
    const tok = [A, B, D, S, R].find((u) => u.id === f)?.tok ?? A.tok;
    await rest(`follows?follower_id=eq.${f}&followed_id=eq.${t}`, 'DELETE', null, tok);
  }
  console.log('cleanup done');
}

console.log(`\nVERDICT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
