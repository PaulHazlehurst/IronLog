/* ============================================================
   CLOUD — private logins and sync through Supabase
   ------------------------------------------------------------
   The phone stays the main copy: the app reads and writes
   localStorage exactly as before, and this file carries changes
   to and from the database when it can. Offline, or with the
   free project paused, changes simply wait.

   A profile is split into small records ("logs/…", "settings/units",
   "body/steps/2026-12-25"), so two devices only clash when they
   change the very same thing. For each record we remember a hash
   of what was last synced:
     - this phone's copy differs from the hash: changed here, send it
     - the server's copy differs: changed elsewhere, take it
     - both: what's on this phone wins, except that a deletion
       here never removes something edited elsewhere

   ih_private (cycle, feelings, "this hurt") is never read here.
   ============================================================ */

const CLOUD_SESSION = 'ih_cloud_session'; // { access_token, refresh_token, expiresAt, userId, email }
const CLOUD_CARDS = 'ih_cloud_cards';     // { [name]: rewards card } — the other people's, read-only here
const CLOUD_STATE = 'ih_cloud_state';     // { userId, profile, own, shared, lastSync } — kept after signing out

/* ---------------- RECORDS ---------------- */
// How each part of a profile is split. 'map' gives every entry its own
// record, 'list' every item, and anything not named here is one record.
const PROFILE_SHAPE = {
  '': 'map', plan: 'map', 'plan/days': 'map', logs: 'list', goals: 'list', exerciseLibrary: 'list',
  weekOverrides: 'map', vacationOverrides: 'map', settings: 'map',
  body: 'map', 'body/weighIns': 'list', 'body/measures': 'map', 'body/measures/*': 'list', 'body/steps': 'map', 'body/onTarget': 'map', 'body/food': 'map', 'body/food/*': 'list',
  rewards: 'map', 'rewards/prizes': 'list', 'rewards/weeks': 'map', 'rewards/claims': 'list', restDays: 'map',
  routines: 'map', 'routines/saved': 'list', 'routines/done': 'list',
  wellness: 'map', 'wellness/waterLog': 'map', 'wellness/library': 'list', 'wellness/studyLog': 'list', 'wellness/cardioLog': 'list'
};
const SHARED_SHAPE = { '': 'map', posts: 'list', keepsakes: 'list' };

const Records = {
  // The database reorders object keys, so hashes are taken with them sorted.
  canonical(v) {
    if (Array.isArray(v)) return `[${v.map(Records.canonical).join(',')}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${Records.canonical(v[k])}`).join(',')}}`;
    return JSON.stringify(v === undefined ? null : v);
  },
  hash(v) {
    const s = Records.canonical(v);
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  },

  shapeOf(shape, path) { return shape[path] || shape[path.replace(/[^/]+$/, '*')]; },
  esc(s) { return String(s).replace(/%/g, '%25').replace(/\//g, '%2F'); },
  unesc(s) { return s.replace(/%2F/g, '/').replace(/%25/g, '%'); },
  // Weigh-ins and measurements are one per date. Workouts saved before logins
  // have no id, so what they contain is their name: the same workout on two
  // devices is recognised as one.
  itemKey(item, path) {
    if (/^body\/(weighIns$|measures\/)/.test(path) && item?.date) return item.date;
    return Records.esc(item?.id || 'h' + Records.hash(item));
  },

  // → Map of key → value. Empty (null) values are left out.
  split(data, shape) {
    const out = new Map();
    const walk = (value, path) => {
      if (value === null || value === undefined) return;
      const kind = Records.shapeOf(shape, path);
      if (kind === 'map' && typeof value === 'object' && !Array.isArray(value)) {
        Object.keys(value).forEach(k => walk(value[k], (path ? path + '/' : '') + Records.esc(k)));
      } else if (kind === 'list' && Array.isArray(value)) {
        value.forEach(item => out.set(`${path}/${Records.itemKey(item, path)}`, item));
      } else if (!kind) out.set(path, value);
    };
    walk(data, '');
    return out;
  },

  // Puts one record back where it came from. No value means it was deleted.
  put(data, shape, key, value) {
    const parts = key.split('/');
    let at = data, path = '';
    for (let i = 0; i < parts.length; i++) {
      const last = i === parts.length - 1, name = Records.unesc(parts[i]);
      if (Array.isArray(at)) {
        const n = at.findIndex(item => Records.itemKey(item, path) === parts[i]);
        if (value === undefined) { if (n >= 0) at.splice(n, 1); }
        else if (n >= 0) at[n] = value;
        else {
          at.push(value);
          if (at.every(x => x?.date)) at.sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || a.id || '').localeCompare(String(b.createdAt || b.id || '')));
          else if (path === 'routines/saved') at.sort((a, b) => String(b.savedOn).localeCompare(String(a.savedOn))); // newest first
        }
        return;
      }
      path = path ? `${path}/${parts[i]}` : parts[i];
      if (last) {
        if (value === undefined) delete at[name]; else at[name] = value;
        return;
      }
      const list = Records.shapeOf(shape, path) === 'list';
      if (list ? !Array.isArray(at[name]) : (!at[name] || typeof at[name] !== 'object')) {
        if (value === undefined) return;
        at[name] = list ? [] : {};
      }
      at = at[name];
    }
  }
};

/* ---------------- TALKING TO SUPABASE ---------------- */
class CloudError extends Error {
  // kind: 'offline' (try again later), 'signin' (login has ended) or 'refused'
  constructor(kind, message, status) { super(message); this.kind = kind; this.status = status; }
}

const Cloud = {
  timer: null,
  running: null,
  again: false,
  problem: null,

  available() { return !!(CLOUD_CONFIG.url && CLOUD_CONFIG.key); },
  session() { return loadJSON(CLOUD_SESSION, null); },
  state() { return loadJSON(CLOUD_STATE, null); },
  signedIn() { return !!Cloud.session(); },
  // Once a profile here belongs to a login, the GitHub Gist is left exactly as
  // it is, even while signed out.
  linked() { return !!Cloud.state()?.profile; },
  active() { return Cloud.signedIn() && Cloud.linked() && Cloud.state().userId === Cloud.session().userId; },

  async request(path, { method = 'GET', body, headers = {}, token } = {}) {
    const signal = AbortSignal.timeout ? AbortSignal.timeout(25000) : undefined;
    let res, text;
    try {
      res = await fetch(CLOUD_CONFIG.url + path, {
        method, signal, cache: 'no-store',
        headers: { apikey: CLOUD_CONFIG.key, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      text = await res.text();
    } catch (e) { throw new CloudError('offline', 'You’re offline, or the database can’t be reached.'); }
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (res.ok) return data;
    const message = data?.msg || data?.message || data?.error_description || data?.error || `Error ${res.status}`;
    // A paused project answers 540, and an overloaded one other 5xx codes.
    // Neither says anything about the login, so nothing is signed out.
    if (res.status === 429 || (res.status >= 500 && data?.code !== 'P0001')) throw new CloudError('offline', 'The database isn’t answering right now.', res.status);
    throw new CloudError('refused', String(message), res.status);
  },

  keepSession(r) {
    const s = { access_token: r.access_token, refresh_token: r.refresh_token, expiresAt: Date.now() + (r.expires_in || 3600) * 1000, userId: r.user.id, email: r.user.email };
    if (!saveJSON(CLOUD_SESSION, s)) throw new CloudError('refused', 'This phone is out of storage space.');
    return s;
  },
  endSession() { localStorage.removeItem(CLOUD_SESSION); },

  // A refresh token works once, so only one tab may use it at a time.
  async token(rejected) {
    const fresh = s => s && s.access_token !== rejected && s.expiresAt - Date.now() > 60000;
    if (fresh(Cloud.session())) return Cloud.session().access_token;
    const refresh = async () => {
      const s = Cloud.session();
      if (!s) throw new CloudError('signin', 'Sign in to sync.');
      if (fresh(s)) return s.access_token;
      try {
        return Cloud.keepSession(await Cloud.request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })).access_token;
      } catch (e) {
        if (e.kind !== 'refused') throw e;
        // Someone may have signed in again while this was in the air.
        if (Cloud.session()?.refresh_token === s.refresh_token) Cloud.endSession();
        throw new CloudError('signin', 'Your login has ended. Sign in again to keep syncing.');
      }
    };
    return navigator.locks ? navigator.locks.request('ih-cloud-token', refresh) : refresh();
  },

  // A request as the signed-in person.
  async call(path, options = {}) {
    const token = await Cloud.token();
    try { return await Cloud.request(path, { ...options, token }); } catch (e) {
      if (e.status !== 401) throw e;
      return Cloud.request(path, { ...options, token: await Cloud.token(token) });
    }
  },

  async signUp(email, password, invite) {
    const r = await Cloud.request('/auth/v1/signup', { method: 'POST', body: { email, password, data: { invite } } });
    if (!r.access_token) throw new CloudError('refused', 'The login was made, but Supabase wants the email confirmed first. Turn off “Confirm email” in the Supabase dashboard, then sign in.');
    return Cloud.keepSession(r);
  },
  async signIn(email, password) {
    return Cloud.keepSession(await Cloud.request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
  },
  async changePassword(password) { await Cloud.call('/auth/v1/user', { method: 'PUT', body: { password } }); },
  async signOut() {
    try {
      await Reminders.turnOff(true);
      await Cloud.request('/auth/v1/logout?scope=local', { method: 'POST', token: await Cloud.token() });
    } catch (e) { /* signing out has to work offline too */ }
    clearTimeout(Cloud.timer);
    Cloud.endSession();
    Cloud.problem = null;
  },
  // Undoes the move on this device: the old GitHub sync picks up again.
  unlink() { [CLOUD_STATE, CLOUD_CARDS].forEach(k => localStorage.removeItem(k)); },

  /* ---------------- MOVING IN ---------------- */
  async hasData() { return (await Cloud.call('/rest/v1/records?select=key&deleted=is.false&limit=1')).length > 0; },
  async members() { return Cloud.call('/rest/v1/members?select=user_id,name,card'); },

  // Ties a profile on this device to the login. `local` is an existing
  // profile's name, or null to start from what the login already has.
  async link(local, name) {
    const s = Cloud.session();
    await saveOldCopy();
    const profiles = getAllProfilesRaw();
    let profile = local;
    if (!profile) {
      profile = name;
      for (let i = 2; profiles[profile]; i++) profile = `${name} (${i})`;
      profiles[profile] = defaultProfile();
      if (!saveJSON(DB.PROFILES, profiles)) throw new CloudError('refused', 'This phone is out of storage space.');
    }
    await Cloud.call('/rest/v1/members?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: { user_id: s.userId, name: profile } });
    if (!saveJSON(CLOUD_STATE, { userId: s.userId, profile, own: null, shared: null, lastSync: null })) throw new CloudError('refused', 'This phone is out of storage space.');
    Profiles.setActive(profile);
    return Cloud.sync();
  },

  // Reads everything back and compares it with this device, record by record.
  async check() {
    const remote = new Map((await Cloud.fetchRows(SCOPES.own, 0)).filter(r => !r.deleted).map(r => [r.key, Records.hash(r.data)]));
    const local = SCOPES.own.read(Cloud.state()) || new Map();
    const same = [...local].filter(([k, v]) => remote.get(k) === Records.hash(v));
    const count = prefix => same.filter(([k]) => k.startsWith(prefix)).length;
    return { total: local.size, matching: same.length, workouts: count('logs/'), weighIns: count('body/weighIns/'), planDays: same.filter(([k, v]) => k.startsWith('plan/days/') && v.length).length };
  },

  /* ---------------- SYNC ---------------- */
  // Resolves to { ok, changed, message }. Never throws.
  sync() {
    if (Cloud.running) { Cloud.again = true; return Cloud.running; }
    clearTimeout(Cloud.timer);
    const once = async () => {
      let changed = false;
      try {
        do {
          Cloud.again = false;
          if (!Cloud.active()) throw new CloudError('signin', 'Sign in to sync.');
          for (const scope of [SCOPES.own, SCOPES.shared]) {
            if (await Cloud.receive(scope)) changed = true;
            await Cloud.send(scope);
          }
        } while (Cloud.again);
        if (await Cloud.syncMembers()) changed = true;
        Cloud.patchState(st => { st.lastSync = new Date().toISOString(); });
        Cloud.problem = null;
        return { ok: true, changed, message: 'Synced.' };
      } catch (e) {
        if (!(e instanceof CloudError)) console.error(e);
        Cloud.problem = { kind: e.kind || 'refused', message: e.message };
        return { ok: false, changed, message: e.message };
      }
    };
    // One tab at a time, so two open copies can't undo each other's work.
    Cloud.running = (navigator.locks ? navigator.locks.request('ih-cloud-sync', once) : once()).then(res => {
      Cloud.running = null;
      if (Cloud.again) Cloud.schedule(); // something was saved right at the end
      if (res.changed) redrawAfterSync(true);
      return res;
    });
    return Cloud.running;
  },

  schedule(ms = 1000) {
    if (!Cloud.active()) return;
    if (Cloud.running) { Cloud.again = true; return; }
    clearTimeout(Cloud.timer);
    Cloud.timer = setTimeout(() => Cloud.sync(), ms);
  },

  patchState(change) {
    const st = Cloud.state();
    // Signed out, wiped or switched login while a request was in the air.
    if (!st || st.userId !== Cloud.session()?.userId) throw new CloudError('signin', 'Sign in to sync.');
    change(st);
    if (!saveJSON(CLOUD_STATE, st)) throw new CloudError('refused', 'This phone is out of storage space, so syncing has stopped.');
    return st;
  },

  async fetchRows(scope, after) {
    const rows = [];
    for (;;) {
      const page = await Cloud.call(`/rest/v1/${scope.table}?select=key,data,deleted,rev&rev=gt.${after}&order=rev&limit=500`);
      rows.push(...page);
      if (page.length < 500) return rows;
      after = page[page.length - 1].rev;
    }
  },

  async receive(scope) {
    let st = Cloud.state();
    if (!scope.read(st)) {
      // The profile is gone from this device (the browser cleared part of its
      // storage). That isn't the person deleting everything: fetch it again.
      scope.restore(st);
      Cloud.patchState(s => { s[scope.name] = null; });
      st = Cloud.state();
    }
    const userId = st.userId, rows = await Cloud.fetchRows(scope, st[scope.name]?.cursor || 0);

    // No awaits from here on, so nothing typed meanwhile can be lost.
    st = Cloud.state();
    const local = scope.read(st);
    if (st?.userId !== userId || !Cloud.active() || !local) throw new CloudError('signin', 'Sign in to sync.');
    // The first time, what the login already has beats what's on the device,
    // which may be an old copy. Things only the device has are still sent up.
    const joining = !st[scope.name];
    const mine = st[scope.name] || { cursor: 0, base: {}, sent: {} };
    const changes = [];
    rows.forEach(row => {
      mine.cursor = Math.max(mine.cursor, row.rev);
      const echo = mine.sent[row.key] === row.rev;
      if (row.rev >= (mine.sent[row.key] || 0)) delete mine.sent[row.key];
      if (echo) return; // our own upload coming back
      const here = local.has(row.key) ? Records.hash(local.get(row.key)) : undefined;
      const there = row.deleted || row.data === null ? undefined : Records.hash(row.data);
      if (here !== there) {
        const editedHere = !joining && here !== mine.base[row.key];
        const deletedHere = here === undefined;
        if (editedHere && !(deletedHere && there !== undefined)) return; // goes up in send()
        changes.push([row.key, there === undefined ? undefined : row.data]);
      }
      if (there === undefined) delete mine.base[row.key]; else mine.base[row.key] = there;
    });
    // Data first, then the notes about it: if the app dies in between, the
    // worst case is sending the same thing again.
    if (changes.length && !scope.write(st, changes)) throw new CloudError('refused', 'This phone is out of storage space, so syncing has stopped.');
    if (rows.length || joining) Cloud.patchState(s => { s[scope.name] = mine; });
    return changes.length > 0;
  },

  async send(scope) {
    const st = Cloud.state(), local = scope.read(st), base = st[scope.name].base;
    if (!local) return;
    const edits = [...local].filter(([k, v]) => base[k] !== Records.hash(v)).map(([key, data]) => ({ key, data, deleted: false }));
    const gone = Object.keys(base).filter(k => !local.has(k)).map(key => ({ key, deleted: true }));
    // Deletions are sent without data, so the last version stays on the server.
    for (const list of [edits, gone]) {
      while (list.length) {
        const batch = [];
        for (let size = 0; list.length && batch.length < 200 && size < 1e6;) {
          size += JSON.stringify(list[0]).length;
          batch.push(list.shift());
        }
        const saved = await Cloud.call(`/rest/v1/${scope.table}?on_conflict=${scope.conflict}&select=key,rev`, {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
          body: batch.map(r => ({ ...scope.owner(st), ...r }))
        });
        const revs = Object.fromEntries(saved.map(r => [r.key, r.rev]));
        Cloud.patchState(s => {
          batch.forEach(r => {
            if (r.deleted) delete s[scope.name].base[r.key]; else s[scope.name].base[r.key] = Records.hash(r.data);
            if (revs[r.key] > s[scope.name].cursor) s[scope.name].sent[r.key] = revs[r.key];
          });
        });
      }
    }
  },

  // Names, and the rewards card each person shows the other.
  partnerCards() { return Cloud.linked() ? loadJSON(CLOUD_CARDS, {}) : {}; },
  async syncMembers() {
    const st = Cloud.state(), all = await Cloud.members(), me = all.find(m => m.user_id === st.userId);
    const cards = Object.fromEntries(all.filter(m => m !== me && m.card).map(m => [m.name, m.card]));
    const changed = Records.hash(cards) !== Records.hash(Cloud.partnerCards());
    if (changed) saveJSON(CLOUD_CARDS, cards);
    if (!me) return changed;
    const card = getAllProfilesRaw()[st.profile]?.rewards;
    if (card && Records.hash(card) !== Records.hash(me.card)) {
      await Cloud.call(`/rest/v1/members?user_id=eq.${st.userId}`, { method: 'PATCH', body: { card } });
    }
    await Cloud.syncName(st, me);
    return changed;
  },
  async syncName(st, me) {
    if (st.renamed) {
      await Cloud.call(`/rest/v1/members?user_id=eq.${st.userId}`, { method: 'PATCH', body: { name: st.profile } });
      Cloud.patchState(s => { if (s.profile === st.profile) delete s.renamed; });
    } else if (me.name !== st.profile && !st.keepName && Cloud.state().profile === st.profile) {
      // Renamed on another device. If the name is taken here, leave it be.
      if (Profiles.rename(st.profile, me.name)) Cloud.patchState(s => { delete s.renamed; });
      else Cloud.patchState(s => { s.keepName = true; });
    }
  },
  onRename(from, to) {
    const st = Cloud.state();
    if (st?.profile !== from) return;
    saveJSON(CLOUD_STATE, { ...st, profile: to, renamed: true });
  },

  /* ---------------- SENDING A PLAN ---------------- */
  async others() { const me = Cloud.session()?.userId; return (await Cloud.members()).filter(m => m.user_id !== me); },
  async sharePlan(toUser) {
    await Cloud.call('/rest/v1/plan_shares?on_conflict=from_user,to_user', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
      body: { from_user: Cloud.session().userId, to_user: toUser, plan: Storage.getPlan(), created_at: new Date().toISOString() } });
  },
  async waitingPlans() {
    const me = Cloud.session().userId;
    const plans = await Cloud.call(`/rest/v1/plan_shares?select=from_user,plan&to_user=eq.${me}`);
    if (!plans.length) return [];
    const names = Object.fromEntries((await Cloud.members()).map(m => [m.user_id, m.name]));
    return plans.map(p => ({ ...p, name: names[p.from_user] || 'Someone' }));
  },
  async clearPlan(fromUser) { await Cloud.call(`/rest/v1/plan_shares?from_user=eq.${fromUser}&to_user=eq.${Cloud.session().userId}`, { method: 'DELETE' }); },

  async stepKey() {
    const rows = await Cloud.call('/rest/v1/step_keys?select=key');
    if (rows.length) return rows[0].key;
    const made = await Cloud.call('/rest/v1/step_keys', { method: 'POST', headers: { Prefer: 'return=representation' }, body: { user_id: Cloud.session().userId } });
    return made[0].key;
  }
};

// The two sets of records: your own, and what you both see.
const SCOPES = {
  own: {
    name: 'own', table: 'records', conflict: 'user_id,key',
    owner: st => ({ user_id: st.userId }),
    read(st) { const p = getAllProfilesRaw()[st?.profile]; return p ? Records.split(p, PROFILE_SHAPE) : null; },
    write(st, changes) {
      const all = getAllProfilesRaw();
      changes.forEach(([k, v]) => Records.put(all[st.profile], PROFILE_SHAPE, k, v));
      return saveJSON(DB.PROFILES, all);
    },
    restore(st) {
      const all = getAllProfilesRaw();
      all[st.profile] = defaultProfile();
      saveJSON(DB.PROFILES, all);
      Profiles.setActive(st.profile);
    }
  },
  shared: {
    name: 'shared', table: 'shared_records', conflict: 'key',
    owner: () => ({}),
    raw() { return { ...defaultShared(), ...loadJSON(DB.SHARED, {}) }; },
    read() {
      if (!localStorage.getItem(DB.SHARED)) return null;
      const { deletedProfiles, ...rest } = SCOPES.shared.raw(); // only the Gist needs that list
      return Records.split(rest, SHARED_SHAPE);
    },
    write(st, changes) {
      const all = SCOPES.shared.raw();
      changes.forEach(([k, v]) => Records.put(all, SHARED_SHAPE, k, v));
      return saveJSON(DB.SHARED, all);
    },
    restore() { saveJSON(DB.SHARED, defaultShared()); }
  }
};

/* ---------------- THE COPY FROM BEFORE THE MOVE ---------------- */
// Everything on this device as it was before its first login, kept in
// IndexedDB because localStorage may not have room for it twice.
function oldCopyDb(mode, use) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('iron-log-old-copy', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('copies');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('copies', mode), req = use(tx.objectStore('copies'));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });
}
async function getOldCopy() { try { return await oldCopyDb('readonly', s => s.get('first')) || null; } catch (e) { return null; } }
async function saveOldCopy() {
  if (!Object.keys(getAllProfilesRaw()).length || await getOldCopy()) return;
  const copy = { savedAt: new Date().toISOString(), profiles: getAllProfilesRaw(), shared: loadJSON(DB.SHARED, {}) };
  try { await oldCopyDb('readwrite', s => s.put(copy, 'first')); } catch (e) {
    console.error(e);
    throw new CloudError('refused', 'A backup couldn’t be saved on this device first, so nothing was moved.');
  }
}

const syncWithGist = onDataChanged;
onDataChanged = () => { if (Cloud.linked()) Cloud.schedule(); else syncWithGist(); };
