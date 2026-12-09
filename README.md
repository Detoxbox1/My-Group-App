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

| Phase | Feature | State |
|---|---|---|
| 0 | Foundation (design system, tooling, DB schema) | ✅ done |
| 1 | App UI — 11 screens, navigation, themes | ✅ approved |
| 2 | Authentication — email OTP, login, reset | ✅ live |
| 3 | Profiles & Friends | 🚧 next |
| 4 | Private Chat (realtime) | 📋 planned |
| 5 | Groups (roles: owner/admin/member) | 📋 planned |
| 6+ | Stories · Feed · Notifications · Admin · Release | 📋 planned |

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Mobile app | React Native · Expo (SDK 58) |
| Language | TypeScript (strict) |
| Routing | Expo Router (file-based) |
| Backend | Supabase — Postgres · Auth · Storage · Realtime |
| Email OTP | Custom SMTP (Resend) with `{{ .Token }}` code templates |
| Push (planned) | Expo Notifications (ID-only payloads) |
| Builds | EAS Build (target: Android 16 / API 36) |

## 🚀 Getting Started

**Prerequisites:** Node.js ≥ 22.13 LTS recommended · npm · a Supabase project

```bash
npm install
cp .env.example .env      # fill in EXPO_PUBLIC_SUPABASE_URL + EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start            # press a (Android) / i (iOS) / w (web)
```

**Database setup** — run `supabase/SETUP_ALL_IN_ONE.sql` (or `migrations/0001–0003`
in order) in the Supabase SQL Editor: 12 tables, triggers, helper functions, RLS.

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
- **Row Level Security on every table** (messages members-only, blocks gate messaging)
- Email verification required · passwords hashed by Supabase Auth
- Media pipeline: EXIF/location stripping · server-validated uploads · rate limiting

## 🗺️ Roadmap

Full product plan, living checklist and development history live in `docs/`
(`PLAN.md` · `CHECKLIST.md` · `CHAT-LOG.md`). Features ship in stages —
v1 core = auth · profiles · friends · private chat · groups · notifications.

## 📄 License

Private — all rights reserved. *(Set a license before any public release.)*

---

**My Group — One App, Many Connections.**
