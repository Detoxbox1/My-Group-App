# MY GROUP — Refined App Plan (v1.0)

> **One App, Many Connections.** · Connect. Chat. Belong.
> Status: approved for build · Refined 2026-12-09 · Supabase project already provisioned by owner.

This document supersedes the original draft plan. Changes from the draft are marked **[REFINED]**.
Feature set is unchanged except where noted in the **MVP Definition** section (sequencing, not cutting).

---

## 0. MVP DEFINITION  **[REFINED — NEW]**

**Release 1 (v1) — Core:**
- Auth: email + 6‑digit OTP (sign up, login, forgot password), login alerts
- Profiles: avatar, cover photo, bio, username, join date, edit/share profile
- Friends: search by name/username, friend requests, mutual friends, remove, block/unblock, report
- Private chat: text, emoji, photo, video, voice message, reply, edit, delete, reactions, sent/delivered/seen, typing, online/last seen, timestamps, chat settings (pin, mute, archive, clear, search)
- Groups: create, name/avatar/cover/description/privacy, add by username, group chat (same message features), roles **owner / admin / member**, pinned messages, announcements, leave/delete
- Notifications: in‑app + push (Expo Notifications)
- Settings: account, privacy, notifications, appearance (dark/light/system), change password, logout, delete account
- Security: RLS everywhere, blocking, reporting, rate limiting, secure uploads

**Release 1.5:**
- Stories (24h): photo/video/text, stickers/emoji/backgrounds, viewer list, reactions, replies, privacy
- Social feed: text/photo/video posts, likes, comments, share, report, polls, audience selection
- Message forwarding, custom chat wallpapers, disappearing messages

**Later (Release 2+):**
- Follow/unfollow (v1 is friend-only — simpler graph), moderator role, story text editor,
  voice/video/group calls, GIFs, file sharing, message translation, custom themes,
  desktop/web app, low-data mode, true device verification

---

## 1. APP DESIGN  **[REFINED]**

Modern Premium UI · Dark Mode + Light Mode · Smooth animations · Rounded cards/buttons · Responsive.

**Color tokens**

| Token | Hex | Use |
|---|---|---|
| `navy` (bg) | `#07132B` | Dark background |
| `blue` (primary) | `#086BFA` | Primary actions, links, active states |
| `purple` (accent) | `#742BEB` | Accents, gradients, highlights |
| `white` (text) | `#FFFFFF` | Text on dark |

Light theme derives from the same tokens (navy→surface, blue primary, dark text).
Design tokens live in `src/theme/` (colors, typography scale, spacing scale, radii, shadows).
All screens must use tokens — no hard-coded hex values in screens.

**Component library (v1):** Button (primary/secondary/ghost/danger), Card, Avatar, Input,
Badge, ListItem, ScreenHeader, EmptyState, StoryCircle, MessageBubble, TabBar.

---

## 2. ACCOUNT SYSTEM

Sign Up flow: Email → 6‑digit email code → verify → full name → unique username →
password + confirm → create account.
Login: email, password, **Remember Me**, forgot password, **login alerts**  **[REFINED]**.
Forgot Password: email → code → new password → confirm.

Password rules: 8–20 chars; letters, numbers, symbols all allowed; none compulsory;
confirm must match.  **[REFINED]** add live strength meter and identical validation in DB function.

**[REFINED] Notes:**
- OTP email requires **custom SMTP** (Supabase built‑in email = 2/hour to team addresses only).
- **Age gate (13+ or 16+) + Terms/Privacy acceptance** added to sign up (store requirement).
- **New Device Verification** deferred to v1.5 → v1 ships **login alert email + active sessions list**
  (Supabase has no device fingerprinting; doing this properly is a separate project).

---

## 3. USER PROFILE

Profile picture, cover photo, full name, unique username, bio, join date, friends count,
online/offline + last seen, edit profile, share profile, privacy settings.
Uploads from gallery (cropped; **EXIF/location stripped**  **[REFINED]**).

---

## 4. FRIEND SYSTEM

Search by username and by name (**pg_trgm indexed**  **[REFINED]**), view profiles,
send/accept/reject/cancel friend requests, remove friends, mutual friends, block/unblock, report.
Follow/unfollow → deferred to v1.5  **[REFINED]**.

---

## 5. PRIVATE CHAT SYSTEM  **[REFINED — unified model]**

**Architecture:** one `conversations` table (`type: private | group`) + one `messages` table.
A private chat is a conversation with exactly 2 participants. Group = conversation with many.
One code path, one set of RLS policies, one message renderer.

Messaging: text, emoji, photo, video, voice messages, reply, edit, delete, copy, forward (v1.5),
reactions, sent/delivered/seen, typing indicator, online status, last seen, timestamps.

**Status model**  **[REFINED]:** Sent = `created_at` · Delivered = participant device sync ·
Seen = `conversation_participants.last_read_message_id >= message.id` (no per-message receipt rows).

Chat settings: pin, mute, archive, clear, search messages, block user, disappearing messages (v1.5),
custom wallpaper (v1.5).

---

## 6. GROUP CHAT SYSTEM

Create group: name, profile picture, cover photo, description, privacy (public/private),
add members by username. Features: text/photo/video/emoji/voice, reply, reactions,
edit/delete, pinned messages, announcements, member list, invite, leave, delete.

Roles  **[REFINED]:** v1 = **Owner, Admin, Member** (Moderator deferred to v1.5).
Permissions: owner full control (transfer/delete group) · admin add/remove/promote members,
pin, announcements · member send messages, leave. Member management via role column + RLS checks.

---

## 7. STORY SYSTEM — 24 HOURS *(v1.5)*

Instagram-style: photo/video/text stories, gallery or camera upload, text editor, stickers,
emoji, background colors, multiple stories, viewer list, reactions, replies,
privacy (everyone / friends only / custom), delete, auto-expiry after 24h
(**`expires_at` + scheduled cleanup job**, never client-side delete  **[REFINED]**).

---

## 8. SOCIAL FEED *(v1.5)*

Friends' posts + public posts: text/photo/video, likes, comments (+ replies, comment likes),
share, report, create post (text, photos, videos, optional location, audience selection).
Polls: create, options, duration, vote, results.

---

## 9. HOME SCREEN

Welcome message, profile shortcut, search bar, stories row (v1.5), recent chats,
online friends, friend requests, groups, notifications, new chat button, create group button.

---

## 10. MAIN NAVIGATION

Five bottom tabs: **Home · Friends · Chats · Groups · Profile** (Expo Router file-based tabs).

---

## 11. NOTIFICATIONS

Friend request / accepted · new private message · group invitation / message / member /
announcement · story replies (v1.5) · post likes/comments (v1.5) · password changed ·
new device login. Push via Expo Notifications  **[REFINED]:** payloads carry IDs only
(no message text on lock screen); `devices` table stores Expo push tokens with refresh handling.

---

## 12. CUSTOM BACKGROUND SYSTEM *(v1.5)*

Profile background, private chat wallpaper, group wallpaper (optional shared):
upload from gallery, crop/adjust, default library, change, remove.

---

## 13. SEARCH

People, usernames, groups, public posts, friends.  **[REFINED]:** `pg_trgm` GIN indexes on
`profiles.username`, `profiles.full_name`; Postgres FTS for posts/messages (v1.5 for posts).

---

## 14. SETTINGS

- **Account:** change email, change password, change username, delete account (in-app **and web**
  deletion page — store requirement  **[REFINED]**), logout.
- **Privacy:** profile visibility, who can send friend requests, who can message me,
  online status control, last seen control, story privacy (v1.5).
- **Notifications:** messages, friends, groups, stories (v1.5), posts (v1.5), push toggle.
- **Appearance:** dark / light / system, accent colors, font size, chat wallpaper (v1.5).
- **Other:** language (i18n — translation keys from day one, English v1  **[REFINED]**),
  accessibility, low data mode (later), help & support.

---

## 15. SECURITY SYSTEM

Secure auth (Supabase Auth + OTP) · email verification · password reset verification ·
secure password storage (Supabase managed) · **RLS on every table** · private chat access control ·
group permissions · spam protection · blocking system (enforced in **RLS**, not just UI) ·
reporting system · secure media uploads (**server-side MIME/size validation via signed uploads**,
EXIF stripped) · rate limiting (OTP requests, signups, message sends) · account deletion ·
backup & monitoring · login session management.

**Keys policy:** app ships with **anon (public) key only**; `service_role` key stays server-side,
never in the repo. Secrets via env (EAS secrets / `.env` git-ignored).

---

## 16. ADMIN PANEL  **[REFINED]**

**Web dashboard** (React + Supabase — same backend), not inside the mobile app.
Dashboard: total/active users, total groups, total reports, app stats.
User management: search, suspend, ban, restore, manage admin roles.
Content moderation: review reported posts/messages/groups, remove content, handle complaints.
Admin settings: permissions, moderator roles, audit logs, help & support management.
Authorized admins only (role check + RLS). Until built, moderation runs via Supabase Studio.

---

## 17. ADVANCED FUTURE FEATURES

Voice calls · video calls · group calls · GIF support · file sharing · message translation ·
advanced search · custom themes · desktop version · web version.

---

## 18. APP TECHNOLOGY  **[REFINED]**

| Purpose | Technology |
|---|---|
| Mobile app | React Native |
| Framework | Expo (**SDK 58**, current) |
| Language | **TypeScript** (supersedes "JavaScript" — SDK 58 strict TS is default) |
| Routing | **Expo Router** (file-based) |
| State/data | React Query (server state) + Zustand (UI state) |
| Auth | Supabase Auth (email OTP via **custom SMTP**) |
| Database | Supabase (Postgres) |
| Media storage | Supabase Storage (buckets: avatars, covers, chat-media, stories, posts) |
| Realtime | Supabase Realtime (messages, presence, typing) |
| Push | Expo Notifications |
| i18n | i18next (keys from day one; RTL-aware layout) |
| Code backup | GitHub |
| Android build | EAS Build (target **API 36 / Android 16** — Play requirement since Aug 2026) |

---

## 19. DATABASE STRUCTURE  **[REFINED]**

**Core tables** (from draft): `profiles`, `friendships`, `follows` (v1.5), `conversations`,
`messages`, `groups` (→ merged into conversations + `group_profiles`), `group_members`
(→ `conversation_participants`), `group_messages` (→ merged into `messages`), `stories`,
`story_views`, `posts`, `comments`, `reactions`, `notifications`, `reports`, `blocked_users`,
`devices`.

**Additions:** `conversation_participants` (role, `last_read_message_id`, muted, pinned, joined_at),
`message_reactions`, `post_reactions`, `comment_reactions` (separate tables — RLS-friendly),
`poll_options`, `poll_votes`, `saved_items`, `user_settings`, `group_invites`,
`story_replies`, `edit_history` (optional).

**Standards:** `id uuid pk default gen_random_uuid()` · `created_at timestamptz default now()` ·
soft delete `deleted_at` for messages/posts/comments · enums for roles/status ·
indexes on every FK + `(conversation_id, created_at)` on messages · username format CHECK constraint.

**RLS priority order (test with 2 accounts first):** messages (participants only) →
blocks (also gate messaging & profiles) → conversation_participants (membership changes) →
groups (member-only content) → stories (privacy scope) → posts/comments (audience) → notifications
(owner-only) → storage buckets (per-bucket policies).

All private data must have proper RLS policies before any public release.

---

## 20. SCREEN LIST  **[REFINED — phased]**

**Starting:** Splash · Welcome · Sign Up · Email Verification · Account Information ·
Profile Setup · Login · Forgot Password.

**v1 main:** Home · Friends · Chats · Groups · My Profile · Private Conversation ·
Chat Attachments · Chat Information · Create Group · Group Conversation · Group Information ·
Member Management · Group Settings · Search · Notifications · Blocked Users · Reports ·
Media Viewer · Help & Support · Account/Privacy/Notification/Appearance/Security Settings.

**v1.5:** Chat Wallpaper Editor · Stories Feed · Story Viewer · Create Story · Story Privacy ·
My Story Management · News Feed · Create Post · Comments · Polls · Follow System ·
Saved Items · Activity History · Language & Accessibility.

**Admin (web):** Admin Dashboard · User Management · Content Moderation · Admin Settings.

---

## 21. DEVELOPMENT ROADMAP  **[REFINED — CURRENT STATUS]**

The project is **past Phase 3**. Phases 0–6 have been implemented; current active work is
Phase 8 hardening and Phase 9 release readiness. Phase 7 has remaining push-provider and
admin/moderation work. The checklist is the source of truth for individual tasks and gates.

- **Phase 0 — Foundation** ✅ complete: repo + GitHub, TypeScript, design tokens, Expo project,
  migrations workflow, env/secrets setup, CI.
- **Phase 1 — App Foundation** ✅ complete: logo, splash, welcome, design system, navigation,
  and primary screens.
- **Phase 2 — Authentication** ✅ complete/live: sign up, email OTP, login, password reset.
- **Phase 3 — Profiles & Friends** ✅ complete: profiles, media, username search, friend
  requests, privacy, block/report flows.
- **Phase 4 — Private Chat** ✅ implemented: realtime messaging, media, voice, reactions,
  message status, and chat actions.
- **Phase 5 — Groups** ✅ implemented: creation, membership, roles, messaging, and settings.
- **Phase 6 — Stories & Feed** ✅ implemented: stories, posts, reactions, comments, and polls.
- **Phase 7 — Notifications & Admin** 🟡 partial: in-app notifications and backend triggers are
  implemented; provider push setup/verification, admin web panel, and moderation remain.
- **Phase 8 — Hardening** 🟡 active: static audit/fixes are complete; live database/RLS validation,
  native-device verification, performance checks, and beta fixes remain.
- **Phase 9 — Release** 🟡 active preparation: Android/F-Droid and Play submission gates remain.
- **Phase 10 — Future** ⏳: iOS and other future work.

See [`CHECKLIST.md`](CHECKLIST.md) for current task-level completion and release blockers.

---

## 22. DEVELOPMENT RULES

1. Build the app step by step.
2. Design each screen individually; **approve each design before moving forward**.
3. Write and test code carefully (TypeScript strict; lint + type-check in CI).
4. Connect the backend properly (migrations in Git; no manual drift).
5. Test features with multiple accounts (continuous — end of every phase).
6. Never expose secret keys (`service_role` never leaves the server).
7. Apply security rules (RLS) before public release.
8. Fix bugs before adding more features.
9. Keep a checklist of completed work (`CHECKLIST.md`).
10. No hard-coded colors/spacing — design tokens only.

---

## 23. RELEASE & COMPLIANCE CHECKLIST  **[REFINED — NEW]**

- [ ] Target API 36 (Android 16) — Play requirement for new apps (since 2026-08-31)
- [ ] Privacy Policy URL + Terms of Service + community guidelines (live pages)
- [ ] Google Play Data Safety form (email, user content, photos/videos, optional location)
- [ ] IARC content rating questionnaire (social + chat → expect Teen)
- [ ] In-app **and web** account deletion (Play policy)
- [ ] Age gate + consent in signup
- [ ] UGC moderation ready: report + block + human moderation path
- [ ] Custom SMTP configured and tested (OTP deliverability)
- [ ] Play upload keystore generated, exported, backed up offline
- [ ] App name availability checked ("My Group" is generic — consider distinct brand)
- [ ] Store listing assets: icon, feature graphic, screenshots (phone), short + full description
- [ ] Supabase: Pro plan before public launch (backups, no idle-pause, storage headroom)

---

## 24. SUPABASE PLAN NOTES  **[REFINED — NEW]**

Free tier (Dec 2026): 500 MB DB · 1 GB storage · 5 GB egress · 50k MAU · 200 realtime peak
connections · 2M realtime messages · 500k edge function calls · **auth email 2/hour to team
addresses only → custom SMTP mandatory** · **no backups** · **pauses after ~1 week idle** ·
no image transformations (resize client-side).

Dev runs on free tier fine. At launch: Pro ($25/mo) for daily backups, storage/egress headroom,
no pausing. Storage (1 GB) is the first wall for a media-sharing app — compress aggressively
(images ~1080px, videos capped ~50 MB).

**What the build needs from the owner (Phase 2):** Project URL + **anon key** only
(Settings → API). Enable custom SMTP (Auth → Email). Create storage buckets + policies
(I can generate the SQL). **Never share the `service_role` key.**

---

## 25. FINAL GOAL

Build **My Group** as a modern, secure, worldwide social networking and messaging app:
create accounts, find friends, chat privately, create groups, share stories, publish posts,
react and comment, customize profiles & backgrounds, receive notifications, control privacy.

**Final Goal: My Group — One App, Many Connections.**
