# Direct native push setup (Supabase → FCM / APNs)

My Group stores native device tokens in Supabase and dispatches notifications from the deployed `send-push` Edge Function. It does **not** call the Expo Push Service. The database trigger, `pg_net` dispatch, function webhook secret, native-token columns, and Edge Function are already configured in the production Supabase project.

## Android (FCM)

1. In Firebase Console, create/select a Firebase project and register an Android app with package ID `com.detoxbox.mygroup`.
2. Download that app's `google-services.json` into the project root. Add `android.googleServicesFile: "./google-services.json"` under `expo` in `app.json` (alongside the existing Android package configuration), then rebuild the native app. This file contains app identifiers; the service-account key below is the sensitive credential.
3. In Firebase Project Settings → Service accounts, create a private service-account key with Firebase Cloud Messaging API permissions. In the Supabase Dashboard, open Project Settings → Edge Functions → Secrets and add `FCM_SERVICE_ACCOUNT_JSON` with the complete service-account JSON. Never commit or send the private-key JSON.
4. Build and install a native Android app on a physical device. Expo Go/web is not a suitable test for this native-token registration path.
5. Sign in, open Notification Settings, enable push, and grant Android notification permission. Generate a supported notification for that account from a second account to test end-to-end delivery.

## iOS (APNs), if needed

Set the iOS bundle identifier to `com.detoxbox.mygroup` (already set in `app.json`). Create an APNs authentication key in the Apple Developer account and add these Supabase Edge Function secrets:

- `APNS_AUTH_KEY_P8_BASE64`: base64-encoded contents of the `.p8` private key
- `APNS_KEY_ID`: Apple key ID
- `APNS_TEAM_ID`: Apple Developer Team ID
- `APNS_TOPIC`: `com.detoxbox.mygroup`
- `APNS_ENVIRONMENT`: `sandbox` for a sandbox-token build or `production` for a production-token build

Build/sign the iOS app with the APNs push capability and install it on a physical iPhone. A paid Apple Developer account is required for Apple push credentials.

The Expo Push Service project ID and Expo push token are **not** used by this direct-provider path. EAS can still be used as a native build service if desired; it is not the push relay. A local native build is another option where the Android/iOS toolchain is available.
