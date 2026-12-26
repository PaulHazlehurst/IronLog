// Sends the workout reminders as phone notifications.
//   GET                      the public push key, for signing a phone up
//   POST + x-cron-secret     everyone whose reminder is due (called by the schedule)
//   POST + a person's login  a test notification to that person's own phones
import webpush from 'npm:web-push@3.6.7';

const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const ADMIN_KEY = Deno.env.get('SUPABASE_SECRET_KEYS')
  ? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default
  : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const APP_URL = 'https://paulhazlehurst.github.io/IronLog/';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type' };

type Phone = { user_id: string; endpoint: string; p256dh: string; auth: string };

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

async function rest(path: string, init: RequestInit = {}, headers?: Record<string, string>) {
  // The older service key is a JWT and has to be sent as a login too.
  const admin: Record<string, string> = { apikey: ADMIN_KEY };
  if (ADMIN_KEY.startsWith('ey')) admin.Authorization = `Bearer ${ADMIN_KEY}`;
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(headers || admin) } });
  if (!res.ok) throw new Error(`${path.split('?')[0]}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function pushKeys() {
  const saved = await rest('rpc/push_keys', { method: 'POST', body: '{}' });
  // If two calls race to make the first pair, both get back the one that was kept.
  return saved || await rest('rpc/push_keys', { method: 'POST', body: JSON.stringify({ new_keys: webpush.generateVAPIDKeys() }) });
}

async function send(phones: (Phone & { title: string; body: string })[]) {
  const keys = await pushKeys();
  const results = await Promise.allSettled(phones.map(async p => {
    try {
      await webpush.sendNotification(
        { endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } },
        JSON.stringify({ title: p.title, body: p.body }),
        { vapidDetails: { subject: APP_URL, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 3600, urgency: 'high', timeout: 10000 });
    } catch (e) {
      // The app was removed or notifications were turned off on that phone.
      if ([404, 410].includes((e as { statusCode?: number }).statusCode || 0)) {
        await rest(`push_subscriptions?user_id=eq.${p.user_id}&endpoint=eq.${encodeURIComponent(p.endpoint)}`, { method: 'DELETE' });
      }
      throw e;
    }
  }));
  results.forEach(r => { if (r.status === 'rejected') console.error('Push failed', r.reason?.statusCode, r.reason?.body || r.reason?.message); });
  return results.filter(r => r.status === 'fulfilled').length;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    if (req.method === 'GET') return reply({ key: (await pushKeys()).publicKey });
    if (req.method !== 'POST') return reply({ error: 'Not found' }, 404);

    const secret = req.headers.get('x-cron-secret');
    if (secret) {
      const due = await rest('rpc/take_due_reminders', { method: 'POST', body: JSON.stringify({ secret }) });
      const sent = await send(due.map((d: Phone & { exercises: number; first_exercise: string }) => ({
        ...d,
        title: 'Workout today',
        body: d.exercises > 1 ? `${d.exercises} exercises, starting with ${d.first_exercise}.` : `${d.first_exercise}.`
      })));
      return reply({ sent });
    }

    // Read with the caller's own login, so the database decides whose phones these are.
    const Authorization = req.headers.get('authorization') || '', apikey = req.headers.get('apikey') || '';
    if (!Authorization || !apikey) return reply({ error: 'Sign in first' }, 401);
    let mine: Phone[];
    try { mine = await rest('push_subscriptions?select=user_id,endpoint,p256dh,auth', {}, { Authorization, apikey }); }
    catch { return reply({ error: 'Sign in first' }, 401); }
    return reply({ sent: await send(mine.map(p => ({ ...p, title: 'Iron Log', body: 'Reminders work on this phone.' }))) });
  } catch (e) {
    console.error(e);
    return reply({ error: 'Something went wrong' }, 500);
  }
});
