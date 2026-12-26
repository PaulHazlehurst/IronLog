/* ============================================================
   REMINDERS — a phone notification on days you plan to train
   ------------------------------------------------------------
   The time is saved once per person and each phone signs itself up.
   Supabase checks every few minutes (supabase/migrations) and stays
   quiet on rest days and once a workout is logged.
   ============================================================ */

const REMINDER_STATE = 'ih_reminders'; // { on, at, tz, endpoint } — what this phone last told the server

const Reminders = {
  local() { return loadJSON(REMINDER_STATE, { on: false, at: '17:00' }); },
  onHere() { return Reminders.local().on && 'Notification' in window && Notification.permission === 'granted'; },
  supported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; },
  tz() { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; },

  save(at) {
    return Cloud.call('/rest/v1/reminders?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
      body: { user_id: Cloud.session().userId, enabled: true, at_time: at, tz: Reminders.tz() } });
  },

  // Signs this phone up. The permission question has to come straight from a tap.
  async turnOn(at) {
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') throw new Error('Notifications are blocked for Iron Log. Allow them in your phone’s settings, then try again.');
    const { key } = await Cloud.call('/functions/v1/reminders');
    const reg = await navigator.serviceWorker.ready;
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    // One made with different signing keys would never receive anything.
    const had = sub?.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
    if (had && (had.length !== bytes.length || had.some((b, i) => b !== bytes[i]))) { await sub.unsubscribe(); sub = null; }
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    await Reminders.register(sub);
    await Reminders.save(at);
    saveJSON(REMINDER_STATE, { on: true, at, tz: Reminders.tz(), endpoint: sub.endpoint });
  },
  register(sub) {
    const { endpoint, keys } = sub.toJSON();
    return Cloud.call('/rest/v1/push_subscriptions?on_conflict=user_id,endpoint', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
      body: { user_id: Cloud.session().userId, endpoint, p256dh: keys.p256dh, auth: keys.auth } });
  },

  // Off on this phone only. The other phones of the same login keep theirs.
  async turnOff(quiet) {
    const { endpoint, at } = Reminders.local();
    if (!endpoint) return;
    try { await Cloud.call(`/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`, { method: 'DELETE' }); } catch (e) { if (!quiet) throw e; }
    try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch (e) { /* gone already */ }
    saveJSON(REMINDER_STATE, { on: false, at });
  },
  async setTime(at) { await Reminders.save(at); saveJSON(REMINDER_STATE, { ...Reminders.local(), at, tz: Reminders.tz() }); },
  test() { return Cloud.call('/functions/v1/reminders', { method: 'POST', body: {} }); },

  // On opening the app: phones sometimes replace their address, and people travel.
  async refresh() {
    if (!Cloud.active() || !Reminders.onHere()) return;
    try {
      const was = Reminders.local(), sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!sub) { saveJSON(REMINDER_STATE, { on: false, at: was.at }); return; }
      if (sub.endpoint !== was.endpoint) await Reminders.register(sub);
      if (was.tz !== Reminders.tz()) await Reminders.save(was.at);
      saveJSON(REMINDER_STATE, { ...was, tz: Reminders.tz(), endpoint: sub.endpoint });
    } catch (e) { /* next time */ }
  }
};
