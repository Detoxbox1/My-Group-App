# Play Store Submission Guide — My Group

Everything needed to publish **My Group** ("Connect. Chat. Belong.") on Google Play.
Filled-in answers for the Play Console questionnaires are in **bold**.

---

## 0. Before you start (developer account)

1. Create a Google Play Developer account ($25 one-time) — needs a Google account + identity verification.
2. Complete **identity verification** and the **D-U-N-S / organization** step if publishing as an org.
3. Create the app in Play Console → *All apps → Create app*: name **My Group**, language **English (US)**,
   **App** (not game), **Free**. Category: **Social**.

## 1. Data safety form (Play Console → App content → Data safety)

The app's disclosures must match the in-app Privacy Policy (`src/app/legal/privacy.tsx`).

**Does your app collect or share any of the required data types?** → **Yes**

| Data type | Collected | Shared | Purpose | Processing |
|---|---|---|---|---|
| **Email address** (Personal info) | **Yes** | **No** | **App functionality, account management** | **Data in transit; encrypted at rest (cloud)** |
| **Photos or videos** (Media) | **Yes** | **No** | **App functionality (chat media, profile images)** | **Data in transit; encrypted at rest (cloud)** |
| **Audio files / voice notes** (Media) | **Yes** | **No** | **App functionality (voice messages)** | **Data in transit; encrypted at rest (cloud)** |
| **Other in-app messages or chat** (Messages & chat) | **Yes** | **No** | **App functionality** | **Data in transit; encrypted at rest (cloud)** |
| **App interactions** (App activity — basic analytics/errors only) | **Yes** | **No** | **Analytics, app functionality (crash/security logs)** | **Data in transit** |
| **Device or other IDs** (Identifiers) | **Yes** | **No** | **Security, account sign-in (auth tokens)** | **Data in transit** |

**Not collected** (answer **No**): precise location, approximate location, physical address, phone number,
contacts, calendar, SMS, audio recordings (microphone beyond voice notes), web browsing, search history,
user IDs for ads, crash logs tied to identity for advertising, health/fitness, financial info.

- **Is this data collected, shared, or both?** → **Collected, not shared with third parties.**
- **Is this data processed ephemerally?** → **No** (stored until account deletion).
- **Can users request data deletion?** → **Yes** (Profile → Delete account, in-app).

*Note: voice notes require the microphone permission at record time — declare "Audio files" as above.*

## 2. Privacy policy

- Host the policy text (same content as `src/app/legal/privacy.tsx`) at a public URL, e.g. GitHub Pages
  on the repo, or a simple site. Put the URL in Play Console → *App content → Privacy policy*.
- Suggested URL: `https://detoxbox1.github.io/My-Group-App/privacy` (create the page in the repo's
  GitHub Pages before submitting).
- The in-app screens (`/legal/terms`, `/legal/privacy`) must keep matching this hosted copy.

## 3. App content questionnaires

- **Ads** → *Does your app show ads?* → **No**.
- **Content rating (IARC)** — questionnaire answers (generates the rating):

  | Question | Answer |
  |---|---|
  | Violence | **No** |
  | Sexual content / nudity | **No** |
  | Language (profanity) | **No** (user-generated content possible → see below) |
  | Controlled substances | **No** |
  | Gambling | **No** |
  | User-generated content: can users exchange content with each other? | **Yes — text, photos, voice messages** |
  | User-generated content: is it moderated? | **Yes — block & report, group admins, delete tools** |
  | In-app purchases | **No** |
  | Shares location | **No** |
  | External links out of the app | **Minimal** (support email) |
  | Social features | **Yes — chat, groups, friend requests** |
  | Login required? | **Yes** (email + OTP) |

  Expected result: **Teen (13+)** — confirm the generated certificate matches the 13+ age gate.

- **Target audience** → **13 and over** (age gate enforced in sign-up). *Families → not designed for children.*
- **News app** → **No**. **COVID-19 contact tracing / status** → **No**.
- **Account deletion declaration** (App content → Account deletion):
  - **In-app deletion available?** → **Yes** — Profile → Delete account (wipes profile, friends,
    messages, media; deletes the auth user).
  - **Web URL for deletion?** → provide a support page/email as fallback: the support email below.

## 4. Store listing

- **App name**: My Group (≤30 chars)
- **Short description** (≤80): **Connect. Chat. Belong. Private chats and groups with friends.**
- **Full description** (≤4000):

  > My Group is a private social app for you and your friends. Chat 1:1 or in groups, share photos
  > and voice notes, reply and react, pin important messages, and keep everyone close.
  >
  > • Fast private messaging with read receipts and typing indicators
  > • Group chats with roles, pinned messages, and announcements mode
  > • Photos and voice notes, replies, edits, reactions, and search
  > • Friend requests and full control: block, mute, and privacy settings
  > • You own your data — delete your account anytime, right in the app
  >
  > Made for real friends. No ads. No data selling. 13+.

- **App icon**: 512×512 (the `assets/icon.png` master).
- **Feature graphic**: 1024×500.
- **Phone screenshots**: min 2, ideally 4–8 (welcome, DM chat, group chat, profile).
- **Category**: Social. **Contact email**: mygroup.app.contact@gmail.com. **Website** (optional).

## 5. Technical requirements (before the first build)

- **Target Android 16 (API 36)** — mandatory for new apps since 2026-08-31 (expo-audio etc. comply).
- Build with `eas build -p android --profile preview` (AAB for release: `--profile production`).
- Expo SDK 58 / RN 0.88 — already current.
- **App Signing by Google Play** — enrol automatically (recommended).

## 6. SMTP for OTP emails

**Status: configured ✅ (Resend, since Phase 2)** — `smtp.resend.com:465`, user `resend`,
sender name "My Group", custom OTP templates live ("My Group verification code/sign-in
code/reset code", 8-digit codes). Per-user min interval 60s, ~30 emails/hour.

**One step left before real users:** the sender is still Resend's test-mode address
(`onboarding@resend.dev`), which only delivers to the Resend account owner's own inbox.

1. In Resend: verify your sending domain (e.g. mygroup.app) → DNS records.
2. Supabase Dashboard → Authentication → Emails/SMTP: set the sender to your verified
   address (e.g. `My Group <mail@mygroup.app>`), or hand me the address and I'll set it.
3. Test: sign up with a real personal email and confirm the 8-digit OTP arrives <1 minute.

## 7. Release checklist

- [ ] RLS + rate limiting live (`scripts/rls-tests.mjs` → 25/25)
- [ ] Account deletion works end-to-end (verified)
- [ ] Terms & Privacy in-app screens wired
- [ ] This doc + privacy policy URL in Play Console
- [ ] SMTP configured & tested
- [ ] IARC questionnaire completed, certificate attached
- [ ] Data safety form matches §1 exactly
- [ ] Screenshots + graphics uploaded
- [ ] Closed testing track (12 testers × 14 days for new personal accounts) → production
- [ ] Play App Signing + upload key via EAS

## 8. Support

**mygroup.app.contact@gmail.com** — also used as the in-app contact address.
