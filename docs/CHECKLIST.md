# My Group — Development Checklist

> Living document. Update after every work session. Rule #9 of the plan.
> Legend: [ ] todo · [~] in progress · [x] done

## Phase 0 — Foundation *(new)*
- [x] Refined plan written (`my-group-plan/PLAN.md`)
- [x] Development checklist created (this file)
- [x] Expo project scaffolded (TypeScript strict, Expo Router, SDK 58.1.2, `my-group/`)
- [x] Design tokens in `src/theme/` + UI component library (12 components)
- [x] App logo + welcome hero; icon/splash/adaptive/favicon processed
- [x] `.env.example` + `.env` (Supabase URL + anon key; gitignored)
- [x] Type-check passes · web dev server runs
- [x] Supabase migrations written (`supabase/migrations/0001–0003` + `SETUP_ALL_IN_ONE.sql`)
- [x] Supabase migrations **applied** to live project (verified: tables + trigger + RLS live)
- [x] GitHub repo + first commit (owner action) ✅ — https://github.com/Detoxbox1/My-Group-App (private, phase commits pushed)
- [x] CI: type-check + lint ✅ — GitHub Actions runs both on every push (`.github/workflows/ci.yml`), 0 errors / 0 warnings locally

## Phase 1 — App Foundation ✅ **APPROVED 2026-12-09**
- [x] Welcome · Sign In · Sign Up · Forgot Password screens
- [x] Root navigation (auth stack + 5 bottom tabs)
- [x] Home · Friends · Chats · Groups · Profile screens
- [x] Private conversation screen (mock data)
- [x] Dark + light + system theme toggle

## Phase 2 — Authentication ✅ **LIVE CHAIN VERIFIED 2026-12-09**
- [x] Supabase client + AuthProvider (demo-mode fallback)
- [x] Custom SMTP (Resend) enabled — delivery to Gmail confirmed
- [x] Email templates → code-style `{{ .Token }}` (Confirm signup, Magic Link, Reset Password)
- [x] Live OTP round-trip: email → code → verify (`magiclink`/`signup`) → session ✅
- [x] Signup trigger verified (auto profile row + user_settings)
- [x] Password set + password login verified (API level)
- [x] RLS verified on `profiles` (select-own + update-own)
- [x] Code inputs accept long codes (8-digit codes observed)
- [x] In-app UX test (sign up / log in via the preview screens) ✅ owner-confirmed 2026-12-09
- [ ] Login alerts (email on new device) — feature, scheduled Phase 6–7
- [x] Multi-account test (2 devices/accounts) ✅ owner-confirmed 2026-12-09 (2-account friends test)

## Phase 3 — Profiles & Friends ✅ **COMPLETE 2026-12-09** *(designs approved; 3A + 3B built; migrations 0004/0005 applied & verified; owner-tested)*
- [x] Profile view/edit wired to Supabase (avatar, cover, bio, username) ✅
- [x] Image upload (crop + EXIF strip) ✅
- [x] Username/name search (pg_trgm) ✅
- [x] Friend requests (send/accept/reject/cancel) ✅
- [x] Mutual friends, remove friend ✅
- [x] Block/unblock + report ✅
- [x] Privacy settings wired to RLS ✅

## Phase 4 — Private Chat ✅ *designs APPROVED 2026-12-09 ("all")*
- [x] Conversations list (pin, mute ✓ — archive = later)
- [x] Realtime 1:1 messaging (unified conversations model) — 4A
- [x] Message status (sent/delivered/seen ✓), typing indicator ✓
- [x] Reply, edit, delete, copy, reactions — 4B (action sheet + live pills)
- [x] Photo sharing (signed uploads) · **video deferred to Android build** (EXIF strip needs FFmpeg)
- [x] Voice messages
- [x] Message search, chat info, block from chat — 4D (DB-enforced, migration 0009)
- [x] Multi-account test (seeded world 8 accounts + recipe)
- [x] Verify OTP page (dedicated screen)
- [x] Placeholder sweep — no dead taps (a6b7d4c)
- [x] **Playwright QA round 1 (2026-12-10)** — 16/16 flows green; bug found+fixed: Enter-to-send on web composer (8d0595d); dedupe/one-react fixes verified live. Harness: `/home/user/qa/test.mjs` (PART=1/2), report `/home/user/qa/REPORT.md`

## QA & Verification infrastructure (2026-12-10)
- [x] Playwright harness driving the real app (login → chats → DM actions → chat-info → groups/friends/profile)
- [x] Production-build QA path: `expo export --platform web` + `npx expo serve` (dev Metro OOMs the 2 GB sandbox)
- [x] Console-error + failed-request capture (currently 0/0)
- [ ] Re-run QA after each future feature; keep /home/user/uploads clean (delete qa-*.png after review)

## Phase 5 — Groups ✅ *scope APPROVED 2026-12-11 ("full", Chat Info hub)*
- [x] Create group (name + description at create; avatar/cover/privacy in Group Settings — one entry point each)
- [x] Add members by username (chat-info → Add member) · *invites/links = v1.5*
- [x] Group chat (shared message code path)
- [x] Roles: owner / admin / member + permissions — **DB-enforced** (migration 0010 RPCs + announcements trigger; owner-handover on leave; admin removes members only; owner/admin moderate messages)
- [x] Pinned messages (one pin/group, banner + tap-to-jump, Pin/Unpin in action sheet) + announcements mode (owner/admin-only send, composer lock UI)
- [x] Member management (add/remove/promote/demote) in Chat Info hub
- [x] Leave / delete group (confirm dialogs; owner leave transfers ownership)
- [x] Multi-account test → **v1 closed beta gate**: `qa/groups-test.mjs` 13/13 green (tanvir owner + nusrat member, full lifecycle in throwaway group) + main suite 17/17 regression, 0 console errors

## Phase 6 — Stories & Feed *(v1.5)*
- [x] Story create · viewer · 24h auto-expiry · privacy (`story_privacy`) — **B3 built + QA GREEN 2026-12-11** (photo + tap-to-edit text + ≤30 s voice, segmented viewer, reply→DM, ❤️, author viewer list, delete; `qa/story-test.mjs` 14-step multi-account incl. web voice recording)
- [x] News feed + create post (text/photo/poll, audience friends|followers) — **B2 built + QA GREEN 2026-12-11**
- [x] Video posts + stories — **QA GREEN**; MP4/MOV, 50 MiB cap, stories ≤60 s, posts ≤180 s, muted playback with controls, resumable TUS uploads, database media types, and a lossless MP4/MOV container-privacy pass (common location/device tags removed; creation timestamps neutralized). Native-device validation and deep codec-level/opaque vendor metadata scrubbing remain open; composers disclose this limitation.
- [x] Likes, comments, polls (feed + chat-message polls; single-choice replace semantics) — **B2**, `qa/feed-test.mjs` 18-step green

## Settings
- [x] Profile settings menu actions: account/email change, privacy controls, activity-feed preferences, password/session security, persistent appearance, and help/policy links (`qa/report-settings-smoke-rerun.txt`)
- [x] Device-local appearance and language preference (English, বাংলা, हिन्दी); shared AppText, inputs, primary tab labels, and settings/notification strings use the selected locale. About 92% of distinct static AppText phrases have Bengali/Hindi entries; unmatched and dynamic copy remains English.

## Phase 7 — Notifications & Admin
- [x] Notification center UI, unread badge, Realtime updates, read/delete actions, notification routing, and category preferences
- [x] Database notification triggers and direct FCM/APNs Supabase Edge Function deployed; native-token schema migration applied; webhook secret remains in Supabase Vault/Edge Function secrets
- [ ] Configure Android FCM service-account JSON in Supabase Edge Function secrets and Firebase `google-services.json` in the native app config; configure APNs key/team/topic/environment for iOS
- [ ] End-to-end direct-provider push verification on a physical Android/iOS build with push permission granted
- [ ] Broader translation coverage and language QA (English, Bengali, Hindi)

- [ ] Admin web dashboard (stats, users, reports)
- [ ] Moderation + audit logs

## Phase 8 — Hardening
- [x] RLS live test suite (**`scripts/rls-tests.mjs` — 25/25 checks, 3 seeded accounts, self-cleaning**, verified 2026-12-11)
- [x] Rate limiting live (migration **0011**: 30 msgs/min + 20 friend-req/day triggers; verified by probe) + block-stops-friend-requests (DB trigger, verified both directions)
- [~] Static repository security audit and fixes completed; migration `0026_security_and_private_chat_media.sql` is not yet applied, so live database/RLS validation against the PLAN §23 matrix remains before Play submission
- [ ] Performance pass · beta bug fixes

## Phase 9 — Release
- [ ] Release checklist (`PLAN.md` §23) completed
- [ ] Android build (API 36), icon, screenshots, store listing (see `docs/PLAY-SUBMISSION.md` §5–7)
- [ ] **F-Droid official listing** (user's choice 2026-12-11): repo **public** ✅ + MIT ✅ + history scrubbed ✅ + fastlane metadata ✅ + `docs/FDROID.md` guide ✅; left: generated `android/` with Expo prebuild and unignored it for tracking; still commit native sources, verify `gradlew assembleRelease` with an Android SDK, capture phone screenshots, tag v1.0.0, and submit MR to fdroiddata (metadata in FDROID.md §3). FCM push still depends on an FCM-capable device service; in-app notifications remain available.
- [x] Privacy policy + Terms: **in-app screens live** (`/legal/privacy`, `/legal/terms`, wired from welcome + sign-up consent)
- [ ] Privacy policy **hosted URL** + Play Console data safety + IARC questionnaire (answers ready in `docs/PLAY-SUBMISSION.md` §1–3)
- [x] Account deletion: **in-app + backend live & verified** (Profile → Delete account → media purge + `delete_my_account()` RPC, migration 0012)
- [ ] Account deletion web fallback page
- [ ] **SMTP configured** (user's task — guide in `docs/PLAY-SUBMISSION.md` §6; OTP capped at 2/h until then)
- [ ] Publish!

## Phase 10 — Future
- [ ] iOS · voice/video calls · web/desktop · advanced features

---
## Decisions Log
- 2026-12-09 — Unified conversations model (one `messages` table) accepted
- 2026-12-09 — TypeScript replaces JavaScript accepted
- 2026-12-09 — MVP cut list accepted (stories/feed → v1.5, follow → v1.5, moderator → v1.5)
- 2026-12-09 — Admin panel becomes web dashboard (not in RN app)
- 2026-12-09 — "New Device Verification" → v1 ships login alerts only
- 2026-12-09 — **Phase 1 designs APPROVED and locked**
- 2026-12-09 — App runs demo mode until keys in `.env` (now live)
- 2026-12-09 — Email codes via `{{ .Token }}`; verify accepts `signup` + `magiclink` types
- 2026-12-09 — Test account created via API (temp password rotated since)

## Blockers / Owner Actions
- [x] ~~Supabase keys into `.env`~~ ✅ done
- [x] ~~Custom SMTP + templates~~ ✅ done (Resend)
- [x] ~~Apply migrations~~ ✅ done — 0001–0003 earlier + **0004 & 0005 applied 2026-12-09 via Supabase Management API** (all verified: bucket, 9 RPCs, storage RLS, trgm indexes)
- [x] ~~GitHub pairing~~ ✅ done (device auth, gh CLI, persistent session) — repo: https://github.com/Detoxbox1/My-Group-App
- [x] ~~Owner: create GitHub repo~~ ✅ done (private, pushed)
- [x] **Owner: try it in the preview** ✅ done 2026-12-09 (login + theme toggles confirmed)
- [x] **Owner: 2-account test of the friends system (Phase 3)** ✅ done 2026-12-09
- [x] ~~Owner: change the temp password~~ ✅ done (old password rejected on login = changed)
- [x] ~~Owner: decide — keep or revoke the Supabase access token used for migrations~~ ✅ **KEEP** (2026-12-09) — stored at `~/.supabase-pat` (chmod 600, outside all repos); used for all future migrations; revoke anytime at dashboard → Account → Access Tokens
- [ ] Later: Resend domain verification (needed before real users — `onboarding@resend.dev` only mails your own address)
- [x] v1.5 B1: social graph + groups v2 DB live (0013+0014) — 53/53 multi-account probe ×2 (follows, audience, polls, stories, invites, requests, discover, transfer)
- [x] v1.5 B4: Discover + invites + join requests + ownership transfer — mockups F/G/H, migrations 0015–0016 live; Playwright 8-step 4-account flow green (`qa/report-b4-f2.txt`); story/feed/groups/main regressions green.
- [x] v1.5 B5: 1:1 voice/video calls — migrations 0017–0021 live; native WebRTC + foreground ringing, call history/redial, mute/speaker/camera controls; `qa/report-b5-ship.txt` PASS; all four regressions PASS. `eas.json` dev profile ready. Release gates: native device build, TURN relay, and background push ringing are not yet verified/provisioned (see `docs/CALLS-DEV-BUILD.md`).
