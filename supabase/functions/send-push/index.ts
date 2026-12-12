const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-notification-webhook-secret',
};

interface DeviceRow {
  id: string;
  native_push_token: string | null;
  native_push_provider: 'fcm' | 'apns' | null;
}

interface PushData {
  notificationId: string;
  type: string;
  entityId?: string;
  actorId?: string;
}

class ProviderConfigurationError extends Error {}

function constantTimeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

function secretKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const values = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
    return values.default ?? Object.values(values)[0] ?? '';
  } catch {
    return '';
  }
}

function apiHeaders(key: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: key,
    'Content-Type': 'application/json',
  };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  return headers;
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}

function base64UrlJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value.replace(/\s/g, ''));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function pemToBytes(pem: string): Uint8Array {
  const base64 = pem.replace(/\\n/g, '\n').replace(/-----BEGIN [^-]+-----|-----END [^-]+-----|\s/g, '');
  return decodeBase64(base64);
}

interface FcmAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedFcmAccessToken: { value: string; expiresAt: number } | undefined;
async function getFcmAccessToken(): Promise<{ token: string; projectId: string }> {
  const rawAccount = Deno.env.get('FCM_SERVICE_ACCOUNT_JSON');
  if (!rawAccount) throw new ProviderConfigurationError('fcm_not_configured');
  let account: FcmAccount;
  try {
    account = JSON.parse(rawAccount) as FcmAccount;
  } catch {
    throw new ProviderConfigurationError('fcm_service_account_invalid');
  }
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new ProviderConfigurationError('fcm_service_account_incomplete');
  }
  if (cachedFcmAccessToken && cachedFcmAccessToken.expiresAt > Date.now() + 60_000) {
    return { token: cachedFcmAccessToken.value, projectId: account.project_id };
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlJson({ alg: 'RS256', typ: 'JWT' });
  const claims = base64UrlJson({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const unsigned = `${header}.${claims}`;
  const signingKey = await crypto.subtle.importKey(
    'pkcs8', pemToBytes(account.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signingKey, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${base64Url(new Uint8Array(signature))}`;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const result = await response.json() as { access_token?: string; expires_in?: number };
  if (!response.ok || !result.access_token) throw new ProviderConfigurationError('fcm_oauth_failed');
  cachedFcmAccessToken = {
    value: result.access_token,
    expiresAt: Date.now() + (result.expires_in ?? 3600) * 1000,
  };
  return { token: result.access_token, projectId: account.project_id };
}

let cachedApnsToken: { value: string; issuedAt: number } | undefined;
async function getApnsProviderToken(): Promise<string> {
  const keyId = Deno.env.get('APNS_KEY_ID') ?? '';
  const teamId = Deno.env.get('APNS_TEAM_ID') ?? '';
  const encodedKey = Deno.env.get('APNS_AUTH_KEY_P8_BASE64') ?? '';
  const topic = Deno.env.get('APNS_TOPIC') ?? '';
  const environment = Deno.env.get('APNS_ENVIRONMENT') ?? 'production';
  if (!keyId || !teamId || !encodedKey || !topic) throw new ProviderConfigurationError('apns_not_configured');
  if (environment !== 'production' && environment !== 'sandbox') {
    throw new ProviderConfigurationError('apns_environment_invalid');
  }
  if (cachedApnsToken && Date.now() - cachedApnsToken.issuedAt < 50 * 60 * 1000) return cachedApnsToken.value;

  const header = base64UrlJson({ alg: 'ES256', kid: keyId, typ: 'JWT' });
  const claims = base64UrlJson({ iss: teamId, iat: Math.floor(Date.now() / 1000) });
  const unsigned = `${header}.${claims}`;
  const signingKey = await crypto.subtle.importKey(
    'pkcs8', decodeBase64(encodedKey),
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, signingKey, new TextEncoder().encode(unsigned),
  );
  const token = `${unsigned}.${base64Url(new Uint8Array(signature))}`;
  cachedApnsToken = { value: token, issuedAt: Date.now() };
  return token;
}

function notificationTitle(type: string): string {
  if (type === 'message') return 'New message';
  if (type === 'group_message') return 'Group message';
  if (type === 'friend_request') return 'Friend request';
  if (type === 'friend_accept') return 'Friend update';
  if (type === 'follow') return 'New follower';
  if (type.startsWith('post_') || type === 'poll_vote') return 'Post activity';
  return 'Group update';
}

function tokenData(record: Record<string, unknown>): PushData {
  const data: PushData = {
    notificationId: String(record.id),
    type: String(record.type ?? ''),
  };
  if (typeof record.entity_id === 'string') data.entityId = record.entity_id;
  if (typeof record.actor_id === 'string') data.actorId = record.actor_id;
  return data;
}

function stringData(data: PushData): Record<string, string> {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value)]));
}

async function sendFcm(
  device: DeviceRow, access: { token: string; projectId: string }, title: string, body: string, data: PushData,
): Promise<{ sent: boolean; invalid: boolean }> {
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(access.projectId)}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token: device.native_push_token,
        notification: { title, body },
        data: stringData(data),
        android: { priority: 'HIGH', notification: { channel_id: 'default', sound: 'default' } },
      },
    }),
  });
  if (response.ok) return { sent: true, invalid: false };
  let result: { error?: { details?: { errorCode?: string }[] } } = {};
  try { result = await response.json(); } catch { /* keep the provider failure generic */ }
  const invalid = result.error?.details?.some((detail) => detail.errorCode === 'UNREGISTERED') ?? false;
  return { sent: false, invalid };
}

async function sendApns(
  device: DeviceRow, providerToken: string, title: string, body: string, data: PushData,
): Promise<{ sent: boolean; invalid: boolean }> {
  const topic = Deno.env.get('APNS_TOPIC') ?? '';
  if (!topic) throw new ProviderConfigurationError('apns_topic_not_configured');
  const environment = Deno.env.get('APNS_ENVIRONMENT') ?? 'production';
  if (environment !== 'production' && environment !== 'sandbox') {
    throw new ProviderConfigurationError('apns_environment_invalid');
  }
  const host = environment === 'sandbox' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
  const response = await fetch(`https://${host}/3/device/${encodeURIComponent(device.native_push_token ?? '')}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${providerToken}`,
      'apns-topic': topic,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      aps: { alert: { title, body }, sound: 'default' },
      ...stringData(data),
    }),
  });
  if (response.status === 200) return { sent: true, invalid: false };
  return { sent: false, invalid: response.status === 410 };
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return Response.json({ error: 'method_not_allowed' }, { status: 405, headers: corsHeaders });

  const webhookSecret = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '';
  const suppliedSecret = request.headers.get('x-notification-webhook-secret') ?? '';
  if (!webhookSecret || !constantTimeEqual(suppliedSecret, webhookSecret)) {
    return Response.json({ error: 'unauthorized' }, { status: 401, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = secretKey();
  if (!supabaseUrl || !serviceKey) {
    return Response.json({ error: 'push_service_not_configured' }, { status: 503, headers: corsHeaders });
  }

  try {
    const payload = await request.json() as { type?: string; table?: string; schema?: string; record?: Record<string, unknown> };
    const record = payload.record;
    if (payload.type !== 'INSERT' || payload.table !== 'notifications' || payload.schema !== 'public' || !record) {
      return Response.json({ error: 'invalid_event' }, { status: 400, headers: corsHeaders });
    }
    const userId = typeof record.user_id === 'string' ? record.user_id : '';
    if (!userId || typeof record.id !== 'string') {
      return Response.json({ error: 'invalid_notification' }, { status: 400, headers: corsHeaders });
    }

    const headers = apiHeaders(serviceKey);
    const deviceUrl = new URL(`${supabaseUrl}/rest/v1/devices`);
    deviceUrl.searchParams.set('select', 'id,native_push_token,native_push_provider');
    deviceUrl.searchParams.set('user_id', `eq.${userId}`);
    deviceUrl.searchParams.set('native_push_token', 'not.is.null');
    const devicesResponse = await fetch(deviceUrl, { headers });
    if (!devicesResponse.ok) return Response.json({ error: 'could_not_load_devices' }, { status: 502, headers: corsHeaders });
    const devices = (await devicesResponse.json() as DeviceRow[])
      .filter((device) => device.native_push_token && (device.native_push_provider === 'fcm' || device.native_push_provider === 'apns'));
    if (!devices.length) return Response.json({ sent: 0, reason: 'no_registered_devices' }, { headers: corsHeaders });

    const providers = new Set(devices.map((device) => device.native_push_provider));
    let fcmAccess: { token: string; projectId: string } | undefined;
    let apnsToken: string | undefined;
    const providerErrors: string[] = [];
    if (providers.has('fcm')) {
      try { fcmAccess = await getFcmAccessToken(); }
      catch (error) {
        if (!(error instanceof ProviderConfigurationError)) throw error;
        providerErrors.push(error.message);
      }
    }
    if (providers.has('apns')) {
      try { apnsToken = await getApnsProviderToken(); }
      catch (error) {
        if (!(error instanceof ProviderConfigurationError)) throw error;
        providerErrors.push(error.message);
      }
    }
    const sendableDevices = devices.filter((device) =>
      device.native_push_provider === 'fcm' ? Boolean(fcmAccess) : Boolean(apnsToken));
    const skippedForProviderConfig = devices.length - sendableDevices.length;
    if (!sendableDevices.length) {
      return Response.json({ error: 'provider_credentials_missing', providers: [...new Set(providerErrors)] }, { status: 503, headers: corsHeaders });
    }

    const title = notificationTitle(String(record.type ?? ''));
    const body = typeof record.body === 'string' ? record.body.slice(0, 180) : 'You have a new notification.';
    const data = tokenData(record);
    const results = await Promise.all(sendableDevices.map((device) => device.native_push_provider === 'fcm'
      ? sendFcm(device, fcmAccess!, title, body, data)
      : sendApns(device, apnsToken!, title, body, data)));
    const invalidIds = sendableDevices.filter((_, index) => results[index].invalid).map((device) => device.id);
    if (invalidIds.length) {
      const deleteUrl = new URL(`${supabaseUrl}/rest/v1/devices`);
      deleteUrl.searchParams.set('id', `in.(${invalidIds.join(',')})`);
      const deleteResponse = await fetch(deleteUrl, { method: 'DELETE', headers });
      if (!deleteResponse.ok) return Response.json({ error: 'could_not_remove_invalid_tokens' }, { status: 502, headers: corsHeaders });
    }
    return Response.json({
      sent: results.filter((result) => result.sent).length,
      failed: results.filter((result) => !result.sent && !result.invalid).length,
      skippedForProviderConfig,
      providerConfigErrors: [...new Set(providerErrors)],
      invalidTokensRemoved: invalidIds.length,
    }, { headers: corsHeaders });
  } catch (error) {
    if (error instanceof ProviderConfigurationError) {
      return Response.json({ error: error.message }, { status: 503, headers: corsHeaders });
    }
    return Response.json({ error: 'push_delivery_failed' }, { status: 502, headers: corsHeaders });
  }
});
