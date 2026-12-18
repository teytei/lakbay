// Data layer: trips are kept in this browser (localStorage) and, when
// Supabase is configured and you are signed in, synced per trip.
(function () {
  'use strict';

  const KEY = 'lakbay.v1';
  const SEED_ID = '7b0c1e4a-2f1d-4c9b-9a51-0f0a7a12ea01';

  const uid = () =>
    (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === 'x' ? r : (r & 3 | 8)).toString(16);
        });

  const DEFAULT_CATS = [
    ['Flights', 'plane'], ['Hotel', 'bed'], ['Food', 'fork'],
    ['Transport', 'bus'], ['Attractions', 'landmark'], ['Shopping', 'bag']
  ];

  function newTrip(o) {
    return Object.assign({
      id: uid(), name: 'New trip', flag: '', startDate: '', endDate: '',
      budget: 0, travelers: 1, localSym: '$', rate: 1, dayLabels: [],
      stops: [], expenses: [], bookings: [], places: [], notes: [],
      categories: DEFAULT_CATS.map(([name, icon]) => ({ id: uid(), name, icon, planned: 0 })),
      groups: ['Before departure', 'Packing list'], checklist: [],
      updatedAt: Date.now(), deleted: false
    }, o || {});
  }

  // Starter trip. Everything in it is sample content to edit or delete.
  function seedTrip() {
    const cat = (name, icon, planned) => ({ id: uid(), name, icon, planned });
    const cats = [
      cat('Flights', 'plane', 12000), cat('Hotel', 'bed', 10500), cat('Food', 'fork', 7500),
      cat('Transport', 'bus', 3500), cat('Attractions', 'landmark', 4500), cat('Shopping', 'bag', 7000)
    ];
    const stop = (day, time, mins, name, note, cost, lat, lng) =>
      ({ id: uid(), day, time, mins, name, note, cost, lat, lng });
    const item = (group, text) => ({ id: uid(), group, text, done: false });
    return newTrip({
      id: SEED_ID, name: 'Taiwan', flag: '🇹🇼', sample: true, kind: 'abroad', country: 'TW', curCode: 'TWD',
      startDate: '2027-02-12', endDate: '2027-02-15',
      budget: 45000, travelers: 2, localSym: 'NT$', rate: 1.8,
      dayLabels: ['Taipei City', '', '', ''],
      categories: cats,
      stops: [
        stop(0, '09:00', 90, 'Chiang Kai-shek Memorial Hall', 'Main entrance', 0, 25.0346, 121.5218),
        stop(0, '11:30', 60, 'Din Tai Fung · Xinyi', 'Try xiao long bao', 450, 25.0335, 121.5300),
        stop(0, '14:00', 120, 'Taipei 101 Observatory', 'Show e-ticket', 600, 25.0340, 121.5645),
        stop(0, '17:00', 90, 'Elephant Mountain', 'Sunset hike', 0, 25.0273, 121.5708)
      ],
      bookings: [
        { id: uid(), type: 'flight', title: 'Clark to Taipei', date: '2027-02-12', time: '', ref: '', paid: false, amount: 0, link: '' },
        { id: uid(), type: 'hotel', title: 'Hotel 6 Zhonghua', date: '2027-02-12', time: '', ref: '', paid: false, amount: 0, link: '' }
      ],
      checklist: [
        item('Before departure', 'Passport & travel documents'),
        item('Before departure', 'Book travel insurance'),
        item('Before departure', 'Buy a pocket Wi-Fi or eSIM'),
        item('Before departure', 'Save flight confirmations'),
        item('Packing list', 'Clothes for four days'),
        item('Packing list', 'Walking shoes'),
        item('Packing list', 'Power bank & charger'),
        item('Packing list', 'Toiletries')
      ],
      places: [
        { id: uid(), name: 'Jiufen Old Street', area: 'New Taipei', cat: 'Sights', lat: 25.1097, lng: 121.8452 },
        { id: uid(), name: 'Shifen Waterfall', area: 'New Taipei', cat: 'Sights', lat: 25.0493, lng: 121.7875 },
        { id: uid(), name: 'Yongkang Street', area: 'Taipei', cat: 'Food', lat: 25.0329, lng: 121.5298 },
        { id: uid(), name: 'Maokong Tea Hills', area: 'Taipei', cat: 'Sights', lat: 24.9685, lng: 121.5878 }
      ],
      notes: [
        { id: uid(), title: 'Hotel address', body: 'Paste the hotel address in Chinese here to show a taxi driver.' },
        { id: uid(), title: 'Important numbers', body: 'Hotel reception:\nTravel insurance:' },
        { id: uid(), title: 'Transport tips', body: 'Save the MRT map offline. Keep an EasyCard handy for the metro and local buses.' },
        { id: uid(), title: 'Food list', body: 'Beef noodle soup, pineapple cakes and taro balls.' }
      ],
      updatedAt: 1
    });
  }

  // ---------- local persistence ----------
  let state = { trips: [], currentTripId: null, synced: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = Object.assign(state, JSON.parse(raw));
  } catch (e) { /* storage unavailable: run in memory */ }
  if (!state.trips.length) {
    const t = seedTrip();
    state.trips.push(t);
    state.currentTripId = t.id;
  }

  // Trips saved before the destination dropdowns existed: work out their country and currency from the name.
  state.trips.forEach(t => {
    if (t.kind || !window.Geo) return;
    const c = Geo.countries.find(x => x.name === t.name);
    if (c) { t.kind = 'abroad'; t.country = c.code; t.curCode = c.cur; }
    else if (t.localSym === '₱' || Geo.phPlaces.some(p => p.name === t.name)) { t.kind = 'local'; t.country = 'PH'; t.curCode = 'PHP'; }
  });

  function saveLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  const listeners = [];
  const emit = () => listeners.forEach(fn => fn());

  // ---------- Supabase sync ----------
  const cfg = window.LAKBAY_CONFIG || {};
  let sb = null, user = null, syncState = 'off', syncError = '';
  if (cfg.supabaseUrl && cfg.supabaseKey && window.supabase) {
    try {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
      syncState = 'signedout';
    } catch (e) { syncError = String(e.message || e); }
  }

  let pushTimer = null;
  function schedulePush() {
    if (!sb || !user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1200);
  }

  async function push() {
    if (!sb || !user) return;
    const dirty = state.trips.filter(t => (state.synced[t.id] || 0) < t.updatedAt);
    if (!dirty.length) return;
    syncState = 'syncing'; emit();
    const rows = dirty.map(t => ({
      id: t.id, user_id: user.id, data: t, deleted: !!t.deleted,
      updated_at: new Date(t.updatedAt).toISOString()
    }));
    const { error } = await sb.from('lakbay_trips').upsert(rows, { onConflict: 'id' });
    if (error) { syncState = 'error'; syncError = error.message; }
    else {
      dirty.forEach(t => { state.synced[t.id] = t.updatedAt; });
      syncState = 'ok'; syncError = '';
      saveLocal();
    }
    emit();
  }

  async function pull() {
    if (!sb || !user) return;
    syncState = 'syncing'; emit();
    const { data, error } = await sb.from('lakbay_trips').select('id,data,deleted');
    if (error) { syncState = 'error'; syncError = error.message; emit(); return; }
    (data || []).forEach(row => {
      const remote = row.data;
      if (!remote || !remote.id) return;
      const i = state.trips.findIndex(t => t.id === remote.id);
      if (i < 0) { state.trips.push(remote); state.synced[remote.id] = remote.updatedAt; }
      else if ((remote.updatedAt || 0) > (state.trips[i].updatedAt || 0)) {
        state.trips[i] = remote; state.synced[remote.id] = remote.updatedAt;
      }
    });
    if (!Store.trip()) {
      const first = state.trips.find(t => !t.deleted);
      state.currentTripId = first ? first.id : null;
    }
    syncState = 'ok'; syncError = '';
    saveLocal(); emit();
  }

  async function syncNow() { await pull(); await push(); }

  if (sb) {
    sb.auth.onAuthStateChange((_evt, session) => {
      const was = user && user.id;
      user = session ? session.user : null;
      if (user && user.id !== was) setTimeout(syncNow, 0);
      if (!user) syncState = 'signedout';
      emit();
    });
    window.addEventListener('online', () => { if (user) syncNow(); });
  }

  // ---------- public API ----------
  const Store = window.Store = {
    uid, newTrip,
    state: () => state,
    trips: () => state.trips.filter(t => !t.deleted),
    trip: () => state.trips.find(t => t.id === state.currentTripId && !t.deleted) || null,
    select(id) { state.currentTripId = id; saveLocal(); },
    addTrip(t) { state.trips.push(t); state.currentTripId = t.id; Store.touch(t); },
    removeTrip(t) {
      t.deleted = true;
      if (state.currentTripId === t.id) {
        const next = Store.trips()[0];
        state.currentTripId = next ? next.id : null;
      }
      Store.touch(t);
    },
    // Call after changing a trip: stamps it, saves, queues a sync.
    touch(t) {
      if (t) { t.updatedAt = Date.now(); delete t.sample; }
      saveLocal(); schedulePush();
    },
    // Save without marking the trip as edited by hand (used for automatic touches like a suggested cover).
    save(t) { if (t) t.updatedAt = Date.now(); saveLocal(); schedulePush(); },
    onChange(fn) { listeners.push(fn); },
    sync: {
      configured: () => !!sb,
      user: () => user,
      status: () => ({ state: syncState, error: syncError }),
      now: syncNow,
      async signIn(email, password) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        return error ? error.message : '';
      },
      async signUp(email, password) {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) return { error: error.message };
        return { needsConfirm: !data.session };
      },
      async signOut() { await sb.auth.signOut(); }
    }
  };
})();
