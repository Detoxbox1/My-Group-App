<div align="center">

# My Group

### Connect. Chat. Belong.

A modern, secure **social networking, private messaging & community app** —
Android first, iOS next. Built with React Native + TypeScript + Supabase.

</div>

---

## ✨ Overview

My Group brings the whole social experience into one app: real-time private chat,
group chats with roles, a friend system, 24-hour stories, a social feed with polls,
push notifications, deep privacy controls — wrapped in a premium dark-first UI
(dark navy · electric blue · purple accent).

## 🚦 Status

**Current focus: Phase 8 hardening and Phase 9 release readiness. Phase 3 (Profiles & Friends) is complete—not the current stopping point.** See [`docs/CHECKLIST.md`](docs/CHECKLIST.md) for detailed progress and remaining gates.

| Phase | Feature | State |
|---|---|---|
| 0–2 | Foundation, app UI, authentication | ✅ complete |
| 3 | Profiles & Friends | ✅ complete |
| 4 | Private Chat (realtime) | ✅ implemented |
| 5 | Groups (roles: owner/admin/member) | ✅ implemented |
| 6 | Stories & Feed | ✅ implemented |
| 7 | Notifications & Admin | 🟡 notifications implemented; provider push setup, admin dashboard, and moderation remain |
| 8 | Hardening | 🟡 static audit/fixes complete; live database/RLS and native-device verification remain |
| 9 | Release | 🟡 release preparation; store/F-Droid submission gates remain |
| 10 | Future | ⏳ iOS and other future work |

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Mobile app | React Native · Expo (SDK 58) |
| Language | TypeScript (strict) |
| Routing | Expo Router (file-based) |
| Backend | Supabase — Postgres · Auth · Storage · Realtime |
| Email OTP | Custom SMTP (Resend) with `{{ .Token }}` code templates |
| Push | Native FCM/APNs tokens via a Supabase Edge Function; in-app notifications |
| Builds | EAS Build (target: Android 16 / API 36) |

## 🚀 Getting Started

**Prerequisites:** Node.js ≥ 22.13 LTS recommended · npm · a Supabase project

```bash
npm install
cp .env.example .env      # fill in EXPO_PUBLIC_SUPABASE_URL + EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start            # press a (Android) / i (iOS) / w (web)
```

**Database setup** — for a new Supabase project, run `supabase/SETUP_ALL_IN_ONE.sql` once in the SQL Editor. It is generated from the complete ordered migration chain. For an existing project, apply only the unapplied files in `supabase/migrations/` (not the all-in-one script); the security and private-chat-media fixes are in `0026_security_and_private_chat_media.sql`.

After applying migration 0026 to an existing project, migrate legacy public chat attachments with `scripts/migrate-public-chat-media.mjs`. It requires `SUPABASE_URL` and a server-only `SUPABASE_SERVICE_ROLE_KEY`; never put that key in an `EXPO_PUBLIC_` variable or commit it.

**Email OTP** — enable custom SMTP in Supabase → Auth → Email, and set the
"Confirm signup", "Magic Link" and "Reset Password" templates to code-style
`{{ .Token }}` (see `docs/CHAT-LOG.md` for the exact snippets).

## 📁 Project Structure

```
my-group/
├── src/app/                # Expo Router routes
│   ├── (auth)/             # welcome · sign-in · sign-up · forgot-password
│   └── (main)/             # home · friends · chats · groups · profile · chat/[id]
├── src/theme/              # design tokens + ThemeProvider (dark/light/system)
├── src/components/ui/      # Button · Card · Avatar · Input · MessageBubble · …
├── src/auth/               # AuthProvider — Supabase sessions + OTP flows
├── src/lib/supabase.ts     # lazy, SSR-safe Supabase client
├── src/data/mock.ts        # mock data (replaced as phases wire up)
├── supabase/
│   ├── migrations/         # 0001 schema · 0002 functions · 0003 RLS
│   └── SETUP_ALL_IN_ONE.sql
├── docs/                   # PLAN.md · CHECKLIST.md · CHAT-LOG.md
└── assets/                 # logo · splash · icons
```

## 🔒 Security

- App ships with the **anon (public) key only** — `service_role` never leaves the server
- **Row Level Security on every table**; profile visibility, friendship decisions, group roles, and message access are enforced by database policies/RPCs
- Private-chat attachments live in a non-public bucket and signed URLs require current conversation membership; public profile/feed media remains separate
- Email verification required · passwords hashed by Supabase Auth
- Media pipeline: EXIF/location stripping · MIME/size validation · rate limiting

## 🗺️ Roadmap

The project has moved beyond Phase 3. The core product (auth, profiles, friends, chat, groups, stories/feed, and in-app notifications) is implemented. Current work is **hardening and release readiness**; remaining blockers include live validation of the latest security migration, native-device/push checks, and store/F-Droid submission tasks.

Track the live phase-by-phase state in [`docs/CHECKLIST.md`](docs/CHECKLIST.md), with the product scope in [`docs/PLAN.md`](docs/PLAN.md) and development history in [`docs/CHAT-LOG.md`](docs/CHAT-LOG.md).

## 📄 License

Private — all rights reserved. *(Set a license before any public release.)*

---

**My Group — One App, Many Connections.**
