// Lakbay UI: renders the eight tabs and handles every action.
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
  const imgSrc = u => safeUrl(u) || (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u || '')) ? u : '');
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const isLocal = t => t.kind === 'local' || t.curCode === 'PHP';

  const DAY_COLORS = ['#0a7a5c', '#e0742a', '#7a5ad6', '#1c79d0', '#c2416b', '#8a8a12', '#0f97a6'];
  const dayColor = d => DAY_COLORS[d % DAY_COLORS.length];
  // Four tabs. Plan, Budget and Prep each hold related screens behind a switch at the top.
  const TABS = [['trips', 'Trips', 'trips'], ['plan', 'Plan', 'itinerary'], ['budget', 'Budget', 'budget'], ['prep', 'Prep', 'checklist']];
  // Older links and bookmarks: the screen they pointed to, as [tab, switch name, switch value].
  const OLD = { itinerary: ['plan', 'planSeg', 'days'], map: ['plan', 'planSeg', 'map'], places: ['plan', 'planSeg', 'saved'],
    bookings: ['budget', 'budgetSeg', 'bookings'], checklist: ['prep', 'prepSeg', 'checklist'], notes: ['prep', 'prepSeg', 'notes'] };
  const BOOK_TYPES = { flight: ['Flight', 'plane'], hotel: ['Hotel', 'bed'], ticket: ['Ticket', 'ticket'], transport: ['Transport', 'bus'], other: ['Other', 'dot'] };

  // ---------- dates, money ----------
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const pd = s => { if (!s) return null; const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dShort = d => MON[d.getMonth()] + ' ' + d.getDate();
  const dFull = s => { const d = pd(s); return d ? dShort(d) + ', ' + d.getFullYear() : ''; };
  const today = () => iso(new Date());

  function tripDays(t) {
    const a = pd(t.startDate), b = pd(t.endDate) || a;
    let n = 1;
    if (a && b) n = Math.min(60, Math.max(1, Math.round((b - a) / 864e5) + 1));
    t.stops.forEach(s => { if (s.day + 1 > n) n = s.day + 1; });
    return Array.from({ length: n }, (_, i) => a ? new Date(a.getFullYear(), a.getMonth(), a.getDate() + i) : null);
  }
  function tripRange(t) {
    const a = pd(t.startDate), b = pd(t.endDate);
    if (!a) return 'No dates yet';
    if (!b || +a === +b) return dShort(a) + ', ' + a.getFullYear();
    const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    return dShort(a) + ' – ' + (sameMonth ? b.getDate() : dShort(b)) + ', ' + b.getFullYear();
  }
  function t12(hm) {
    if (!hm) return 'Anytime';
    const p = hm.split(':').map(Number);
    return String(p[0] % 12 || 12).padStart(2, '0') + ':' + String(p[1]).padStart(2, '0') + (p[0] < 12 ? ' AM' : ' PM');
  }
  const addMins = (hm, m) => { const p = hm.split(':').map(Number); const x = p[0] * 60 + p[1] + m; return String(Math.floor(x / 60) % 24).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
  const dur = m => !m ? '' : (m >= 60 ? Math.floor(m / 60) + 'h' : '') + (m % 60 ? (m >= 60 ? ' ' : '') + (m % 60) + 'm' : '');
  const money = (n, sym) => (n < 0 ? '-' : '') + sym + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 });
  const php = n => money(Math.round(n), '₱');
  const hasGeo = s => typeof s.lat === 'number' && typeof s.lng === 'number';

  // ---------- Google Maps links ----------
  const gPoint = s => hasGeo(s) ? s.lat + ',' + s.lng : s.name;
  const gSearch = s => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(gPoint(s));
  function gDir(stops) {
    if (!stops.length) return 'https://www.google.com/maps';
    if (stops.length === 1) return gSearch(stops[0]);
    const p = stops.map(gPoint);
    let u = 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(p[0]) + '&destination=' + encodeURIComponent(p[p.length - 1]);
    const mid = p.slice(1, -1).slice(0, 9);
    if (mid.length) u += '&waypoints=' + encodeURIComponent(mid.join('|'));
    return u;
  }

  // ---------- state ----------
  const ui = { tab: 'trips', day: 0, mapDay: 'all', tripSeg: 'upcoming', bookSeg: 'all', placeSeg: 'All', planSeg: 'days', budgetSeg: 'spending', prepSeg: 'checklist' };
  const fromHash = () => {
    const h = location.hash.slice(1), old = OLD[h];
    if (old) { ui.tab = old[0]; ui[old[1]] = old[2]; }
    else if (TABS.some(x => x[0] === h)) ui.tab = h;
  };
  fromHash();
  if (!location.hash && Store.trip()) ui.tab = 'plan';
  let headSeg = '';

  const view = $('#view'), side = $('#side'), rail = $('#rail'), shell = $('.shell');
  const root = document.documentElement;
  let maps = [], started = false;

  // The tab bar is built once so its marker can slide between tabs:
  // a bar on the phone's bottom bar, a soft pill on the side rail.
  rail.innerHTML = '<div class="pill-nav"><span class="ind"></span>' +
    TABS.map(([k, l, ic]) => `<a href="#${k}" data-tab="${k}">${I[ic]}<span>${l}</span></a>`).join('') + '</div>';
  const ind = $('.ind', rail);
  function moveInd() {
    const a = $('a.on', rail);
    if (!a) return;
    if (root.classList.contains('rail')) {
      ind.style.width = a.offsetWidth + 'px'; ind.style.height = a.offsetHeight + 'px';
      ind.style.transform = 'translate(' + a.offsetLeft + 'px,' + a.offsetTop + 'px)';
    } else {
      const w = Math.min(44, Math.max(18, a.offsetWidth - 18));
      ind.style.width = w + 'px'; ind.style.height = '3px';
      ind.style.transform = 'translate(' + (a.offsetLeft + (a.offsetWidth - w) / 2) + 'px,0)';
    }
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600);
  }
  function commit(t, msg) { Store.touch(t); render(); if (msg) toast(msg); }

  // ---------- shared pieces ----------
  function acctBtn() {
    const s = Store.sync, u = s.user(), st = s.status().state;
    let label = 'Sync is off', inner = I.cloudOff, cls = '';
    if (u) { label = 'Synced as ' + u.email; inner = esc((u.email || '?').slice(0, 2).toUpperCase()); cls = st === 'error' ? ' err' : ' on'; }
    else if (s.configured()) { label = 'Sign in to sync'; inner = I.cloud; }
    return `<button class="acct${cls}" data-act="account" aria-label="${esc(label)}" title="${esc(label)}">${inner}</button>`;
  }
  function tripSwitch(t) {
    const all = Store.trips();
    if (!t || !all.length) return '';
    return `<label class="trip-pill"><span class="flag">${esc(t.flag || '')}</span>
      <select data-change="switchTrip" aria-label="Current trip">${all.map(x => `<option value="${x.id}"${x.id === t.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>${I.down}</label>`;
  }
  function head(t, title, btn, showSwitch) {
    return `<header class="top">
      <a class="brand" href="#trips" aria-label="Lakbay, go to trips"><img src="icons/logo.png" alt="Lakbay" width="420" height="191"></a>
      <div class="top-r">${showSwitch === false ? '' : tripSwitch(t)}${acctBtn()}</div>
    </header>
    <div class="title-row"><h1>${esc(title)}</h1>${btn ? `<button class="btn primary" data-act="${btn[1]}">${I.plus}<span>${esc(btn[0])}</span></button>` : ''}</div>${headSeg}`;
  }
  const seg = (name, cur, items, cls) => `<div class="seg${cls ? ' ' + cls : ''}" role="tablist">${items.map(([v, l]) =>
    `<button role="tab" aria-selected="${v === cur}" class="${v === cur ? 'on' : ''}" data-act="seg" data-name="${name}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  const empty = (icon, title, text) => `<div class="empty">${I[icon]}<b>${esc(title)}</b><p>${esc(text)}</p></div>`;
  const thumb = (img, icon) => imgSrc(img)
    ? `<img src="${esc(imgSrc(img))}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : I[icon];

  // ---------- Trips ----------
  function vTrips() {
    const all = Store.trips(), now = today(), cur = Store.trip();
    const up = all.filter(t => !t.endDate || t.endDate >= now).sort((a, b) => (a.startDate || '9') < (b.startDate || '9') ? -1 : 1);
    const past = all.filter(t => t.endDate && t.endDate < now).sort((a, b) => a.startDate < b.startDate ? 1 : -1);
    const list = ui.tripSeg === 'past' ? past : up;
    const count = t => {
      if (!t.startDate) return '';
      const d = Math.round((pd(t.startDate) - pd(now)) / 864e5);
      if (d > 0) return d + (d === 1 ? ' day to go' : ' days to go');
      return (t.endDate || t.startDate) >= now ? 'Happening now' : '';
    };
    const hero = t => `<article class="card trip-hero">
      <div class="hero-img" data-act="openTrip" data-id="${t.id}" role="button" tabindex="0" aria-label="Open ${esc(t.name)}">
        ${imgSrc(t.img) ? `<img src="${esc(imgSrc(t.img))}" alt="" referrerpolicy="no-referrer">` : ''}
        ${count(t) ? `<span class="chip dark">${I.clock}${esc(count(t))}</span>` : ''}
        <div class="hero-txt"><h2>${esc(t.flag ? t.flag + ' ' : '')}${esc(t.name)}</h2>
          <p>${I.itinerary}${esc(tripRange(t))} · ${tripDays(t).length} ${tripDays(t).length === 1 ? 'day' : 'days'}</p></div>
      </div>
      <button class="icon-btn hero-edit" data-act="editTrip" data-id="${t.id}" aria-label="Edit trip">${I.edit}</button>
      <div class="hero-foot" data-act="openTrip" data-id="${t.id}">
        <span>${I.budget}Trip budget <b>${php(t.budget)}</b></span>
        <span>${I.users}${t.travelers} ${t.travelers === 1 ? 'traveler' : 'travelers'}${I.chevron}</span>
      </div></article>`;
    const row = t => `<article class="card trip-row" data-act="openTrip" data-id="${t.id}" role="button" tabindex="0">
      <div class="thumb lg">${thumb(t.img, 'trips')}</div>
      <div class="grow"><b>${esc(t.flag ? t.flag + ' ' : '')}${esc(t.name)}</b><small>${esc(tripRange(t))}</small><small class="strong">${I.budget}${php(t.budget)}</small></div>
      ${!t.startDate ? '<span class="pill draft">Draft</span>' : ''}
      <button class="icon-btn" data-act="editTrip" data-id="${t.id}" aria-label="Edit trip">${I.edit}</button></article>`;
    let next = '';
    if (cur && cur.checklist.length) {
      const done = cur.checklist.filter(c => c.done).length;
      next = `<article class="card next" data-act="go" data-tab="checklist" role="button" tabindex="0">
        <span class="tile">${I.checklist}</span><div class="grow"><b>Next up · ${esc(cur.name)}</b><small>${done} of ${cur.checklist.length} checklist items done</small></div>${I.chevron}</article>`;
    }
    return head(cur, 'My trips', ['New trip', 'newTrip'], false) +
      seg('tripSeg', ui.tripSeg, [['upcoming', 'Upcoming (' + up.length + ')'], ['past', 'Past trips']]) +
      (list.length
        ? list.map((t, i) => (i === 0 && ui.tripSeg !== 'past') ? hero(t) : row(t)).join('')
        : empty('trips', ui.tripSeg === 'past' ? 'No past trips' : 'No trips yet', ui.tripSeg === 'past' ? 'Finished trips move here after their last day.' : 'Add your first trip to start planning.')) +
      next;
  }

  // ---------- Itinerary ----------
  function dayTabs(t, cur, act, withAll) {
    const days = tripDays(t);
    return `<div class="tabs" role="tablist">${withAll ? `<button class="tab${cur === 'all' ? ' on' : ''}" data-act="${act}" data-d="all"><b>All days</b><small>${t.stops.length} ${t.stops.length === 1 ? 'stop' : 'stops'}</small></button>` : ''}${days.map((d, i) =>
      `<button class="tab${cur === i ? ' on' : ''}" data-day-tab="${i}" data-act="${act}" data-d="${i}"><b>Day ${i + 1}</b><small>${d ? (withAll ? dShort(d) : DOW[d.getDay()] + ', ' + dShort(d)) : 'No date'}</small></button>`).join('')}</div>`;
  }
  function stopCard(t, s, i) {
    return `<li class="card stop" data-id="${s.id}" data-act="editStop" role="button" tabindex="0">
      <div class="thumb" style="--c:${dayColor(s.day)}">${thumb(s.img, 'pin')}<span class="num">${i + 1}</span></div>
      <div class="grow">
        <div class="stop-t">${I.clock}<span>${t12(s.time)}${s.mins ? ' · ' + dur(s.mins) : ''}</span></div>
        <div class="stop-n">${esc(s.name)}</div>
        <div class="stop-m"><span>${s.note ? I.link + esc(s.note) : ''}</span><b>${s.cost ? money(s.cost, t.localSym) : 'Free'}</b></div>
        <button class="go-btn" data-act="route" data-id="${s.id}">${I.route}<span>How to get there</span></button>
      </div>
      <button class="grip" data-act="noop" aria-label="Drag to reorder">${I.grip}</button></li>`;
  }
  function vItin(t) {
    const days = tripDays(t);
    if (ui.day >= days.length) ui.day = 0;
    const stops = t.stops.filter(s => s.day === ui.day);
    const total = stops.reduce((a, s) => a + num(s.cost), 0);
    const label = (t.dayLabels || [])[ui.day];
    return head(t, 'Itinerary', ['Add stop', 'addStop']) + dayTabs(t, ui.day, 'day') +
      `<div class="sub-row"><button class="label-btn" data-act="dayLabel">${esc(label || 'Name this day')}${I.down}</button>
        <span class="muted">${stops.length} ${stops.length === 1 ? 'stop' : 'stops'} · ${money(total, t.localSym)}</span></div>` +
      (stops.length
        ? `<ul class="stops" id="stops">${stops.map((s, i) => stopCard(t, s, i)).join('')}</ul>
           <p class="hint">${I.grip}Drag to reorder, or drop on a day tab to move it</p>`
        : empty('itinerary', 'Nothing planned for Day ' + (ui.day + 1), 'Add a stop, or send one over from Saved.')) +
      (t.sample ? '<p class="hint">Sample plan. Edit or delete anything.</p>' : '');
  }
  function sideHTML(t) {
    const stops = t.stops.filter(s => s.day === ui.day);
    const timed = stops.filter(s => s.time);
    const span = timed.length ? t12(timed[0].time) + ' – ' + t12(addMins(timed[timed.length - 1].time, timed[timed.length - 1].mins || 0)) : 'No times set';
    return `<div class="side-h"><h2>Day ${ui.day + 1} route</h2><span class="chip">${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}</span></div>
      <div class="mapbox tall"><div id="sideMap" class="map"></div></div>
      <div class="card sum"><span class="tile">${I.route}</span><div class="grow"><b>${esc((t.dayLabels || [])[ui.day] || 'Day ' + (ui.day + 1))}</b><small>${span}</small></div></div>
      <a class="btn primary block" href="${esc(gDir(stops))}" target="_blank" rel="noopener">${I.pin}<span>Open in Google Maps</span></a>`;
  }

  // ---------- Map ----------
  function vMap(t) {
    const days = tripDays(t);
    if (ui.mapDay !== 'all' && ui.mapDay >= days.length) ui.mapDay = 'all';
    const stops = ui.mapDay === 'all' ? t.stops.slice().sort((a, b) => a.day - b.day) : t.stops.filter(s => s.day === ui.mapDay);
    const missing = stops.filter(s => !hasGeo(s)).length;
    return head(t, 'Trip map') + dayTabs(t, ui.mapDay, 'mapDay', true) +
      `<div class="mapbox"><div id="mainMap" class="map"></div></div>
      <div class="legend">${days.map((_, i) => `<span><i style="background:${dayColor(i)}"></i>Day ${i + 1}</span>`).join('')}</div>` +
      (missing ? `<p class="hint">${missing} ${missing === 1 ? 'stop has' : 'stops have'} no map location. Edit the stop and tap Find.</p>` : '') +
      `<a class="btn primary block" href="${esc(gDir(stops))}" target="_blank" rel="noopener">${I.pin}<span>Open in Google Maps</span></a>`;
  }
  // ---------- Google Maps (used when config.js has a key; otherwise the free OpenStreetMap map) ----------
  const GKEY = (window.LAKBAY_CONFIG || {}).googleMapsKey || '';
  let gReady = null, gFailed = false;
  const gOn = () => !!GKEY && !gFailed;
  function loadGoogle() {
    if (!gOn()) return Promise.resolve(false);
    if (gReady) return gReady;
    gReady = new Promise(res => {
      // Google calls this when it refuses the key (wrong site, billing off). The free map takes over.
      window.gm_authFailure = () => { gFailed = true; res(false); toast('Google Maps refused the key. Using the free map.'); render(); };
      window.__lakbayGM = async () => {
        try { await Promise.all(['maps', 'marker', 'places'].map(l => google.maps.importLibrary(l))); res(true); }
        catch (e) { gFailed = true; res(false); }
      };
      const s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(GKEY) + '&v=weekly&loading=async&libraries=places&callback=__lakbayGM';
      s.async = true;
      s.onerror = () => { gFailed = true; res(false); };
      document.head.appendChild(s);
    });
    return gReady;
  }
  function drawMap(el, t, dayFilter) {
    if (!el || el.offsetParent === null) return;
    if (!gOn()) return drawLeaflet(el, t, dayFilter);
    loadGoogle().then(ok => {
      if (!document.body.contains(el) || el.dataset.drawn) return; // the screen changed while Google was loading
      if (ok && !gFailed) drawGoogle(el, t, dayFilter); else drawLeaflet(el, t, dayFilter);
    });
  }
  function drawGoogle(el, t, dayFilter) {
    el.dataset.drawn = 1;
    const map = new google.maps.Map(el, { center: { lat: 14.6, lng: 121 }, zoom: 4, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false });
    const bounds = new google.maps.LatLngBounds(), info = new google.maps.InfoWindow(), items = [];
    let n = 0, only = null;
    tripDays(t).forEach((_, d) => {
      if (dayFilter !== 'all' && d !== dayFilter) return;
      const path = [];
      t.stops.filter(s => s.day === d).forEach((s, i) => {
        if (!hasGeo(s)) return;
        const pos = { lat: s.lat, lng: s.lng }; path.push(pos); bounds.extend(pos); n++; only = pos;
        const m = new google.maps.Marker({
          position: pos, map, title: s.name,
          label: { text: String(i + 1), color: '#fff', fontWeight: '700', fontSize: '13px' },
          icon: { path: google.maps.SymbolPath.CIRCLE, scale: 14, fillColor: dayColor(d), fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2.5 }
        });
        m.addListener('click', () => {
          info.setContent(`<div class="gm-pop"><b>${esc(s.name)}</b><br>Day ${d + 1} · ${t12(s.time)}${s.cost ? ' · ' + esc(money(s.cost, t.localSym)) : ''}<br><a href="${esc(gSearch(s))}" target="_blank" rel="noopener">Open in Google Maps</a></div>`);
          info.open({ map, anchor: m });
        });
        items.push(m);
      });
      if (path.length > 1) items.push(new google.maps.Polyline({ path, map, strokeColor: dayColor(d), strokeWeight: 4, strokeOpacity: .85 }));
    });
    if (n === 1) { map.setCenter(only); map.setZoom(15); }
    else if (n > 1) map.fitBounds(bounds, 48);
    else {
      // No located stops yet: show the destination instead of an empty world map.
      findPlaces(t.name, t).then(r => { if (r[0] && maps.indexOf(handle) >= 0) { map.setCenter({ lat: r[0].lat, lng: r[0].lng }); map.setZoom(t.kind === 'local' ? 12 : 7); } });
    }
    const handle = { remove() { items.forEach(x => x.setMap(null)); el.innerHTML = ''; delete el.dataset.drawn; }, invalidateSize() {} };
    maps.push(handle);
  }

  // Place search: Google when it is on, OpenStreetMap otherwise. Returns [{ name, label, lat, lng }].
  async function findPlaces(q, t) {
    const where = t ? (t.kind === 'local' ? 'Philippines' : t.name) : '';
    const full = where && q.toLowerCase().indexOf(where.toLowerCase()) < 0 ? q + ', ' + where : q;
    if (gOn() && await loadGoogle()) {
      try {
        const r = await google.maps.places.Place.searchByText({ textQuery: full, fields: ['displayName', 'formattedAddress', 'location'], maxResultCount: 5 });
        return (r.places || []).filter(p => p.location).map(p => ({ name: p.displayName, label: p.displayName + (p.formattedAddress ? ' · ' + p.formattedAddress : ''), lat: p.location.lat(), lng: p.location.lng() }));
      } catch (e) { /* fall through to the free search */ }
    }
    const res = await (await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(full))).json();
    return res.map(x => ({ name: '', label: x.display_name, lat: +x.lat, lng: +x.lon }));
  }
  // Suggestions while typing (Google only). Returns [{ label, pick() -> { name, lat, lng } }].
  let gSession = null;
  async function suggestPlaces(input, t) {
    if (!gOn() || !(await loadGoogle())) return [];
    try {
      gSession = gSession || new google.maps.places.AutocompleteSessionToken();
      const req = { input, sessionToken: gSession };
      const cc = t && (t.kind === 'local' ? 'ph' : (t.country || '').toLowerCase());
      if (cc) req.includedRegionCodes = [cc];
      const r = await google.maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
      return (r.suggestions || []).filter(s => s.placePrediction).slice(0, 5).map(s => ({
        label: s.placePrediction.text.toString(),
        async pick() {
          const p = s.placePrediction.toPlace();
          await p.fetchFields({ fields: ['displayName', 'location'] });
          gSession = null; // a pick ends the billing session
          return { name: p.displayName, lat: p.location.lat(), lng: p.location.lng() };
        }
      }));
    } catch (e) { return []; }
  }
  function drawLeaflet(el, t, dayFilter) {
    if (!el || !window.L || el.offsetParent === null) return;
    el.dataset.drawn = 1;
    const map = L.map(el, { scrollWheelZoom: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }).addTo(map);
    const pts = [];
    tripDays(t).forEach((_, d) => {
      if (dayFilter !== 'all' && d !== dayFilter) return;
      const line = [];
      t.stops.filter(s => s.day === d).forEach((s, i) => {
        if (!hasGeo(s)) return;
        const ll = [s.lat, s.lng]; line.push(ll); pts.push(ll);
        L.marker(ll, {
          title: s.name,
          icon: L.divIcon({ className: '', html: `<span class="mk" style="background:${dayColor(d)}">${i + 1}</span>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] })
        }).addTo(map).bindPopup(`<b>${esc(s.name)}</b><br>Day ${d + 1} · ${t12(s.time)}${s.cost ? ' · ' + esc(money(s.cost, t.localSym)) : ''}<br><a href="${esc(gSearch(s))}" target="_blank" rel="noopener">Open in Google Maps</a>`);
      });
      if (line.length > 1) L.polyline(line, { color: dayColor(d), weight: 4, opacity: .85 }).addTo(map);
    });
    if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 15 });
    else map.setView([20, 110], 3);
    maps.push(map);
    [60, 650].forEach(ms => setTimeout(() => { if (maps.indexOf(map) >= 0) map.invalidateSize(); }, ms));
  }

  // ---------- Budget ----------
  function vBudget(t) {
    const spent = t.expenses.reduce((a, e) => a + num(e.php), 0), left = num(t.budget) - spent;
    const pct = t.budget > 0 ? Math.min(100, Math.round(spent / t.budget * 100)) : 0;
    const byCat = id => t.expenses.filter(e => e.catId === id).reduce((a, e) => a + num(e.php), 0);
    const stopsLocal = t.stops.reduce((a, s) => a + num(s.cost), 0);
    const exp = t.expenses.slice().sort((a, b) => (a.date || '') < (b.date || '') ? 1 : -1);
    const catOf = id => t.categories.find(c => c.id === id) || { name: 'Uncategorized', icon: 'dot' };
    return head(t, 'Budget', ['Expense', 'addExpense']) +
      `<section class="bud${left < 0 ? ' over' : ''}">
        <div class="bud-row"><span>${left < 0 ? 'Over budget by' : 'Remaining budget'}</span><span>PHP</span></div>
        <div class="bud-n">${php(Math.abs(left))}</div>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
        <div class="bud-row"><span>${php(spent)} spent</span><span>of ${php(t.budget)}</span></div>
      </section>
      <div class="sub-row"><h2>By category</h2><span class="muted">Planned / Actual</span></div>
      <ul class="card rows">${t.categories.map(c => {
        const a = byCat(c.id);
        return `<li data-act="editCat" data-id="${c.id}" role="button" tabindex="0"><span class="tile k-${esc(c.icon)}">${I[c.icon] || I.dot}</span><span class="grow">${esc(c.name)}</span><span class="muted n">${php(c.planned)}</span><b class="n${a > c.planned && c.planned > 0 ? ' bad' : ''}">${php(a)}</b></li>`;
      }).join('')}
        <li class="add" data-act="addCat" role="button" tabindex="0">${I.plus}<span>Add category</span></li></ul>
      <div class="sub-row"><h2>Expenses</h2><span class="muted">${exp.length ? exp.length + ' logged' : ''}</span></div>` +
      (exp.length
        ? `<ul class="card rows">${exp.map(e => { const c = catOf(e.catId); return `<li data-act="editExpense" data-id="${e.id}" role="button" tabindex="0"><span class="tile k-${esc(c.icon)}">${I[c.icon] || I.dot}</span><span class="grow"><span>${esc(e.note || c.name)}</span><small>${esc(c.name)}${e.date ? ' · ' + dFull(e.date) : ''}</small></span><b class="n">${php(e.php)}</b></li>`; }).join('')}</ul>`
        : empty('budget', 'No expenses yet', 'Log what you pay and the remaining budget updates itself.')) +
      (isLocal(t)
        ? `<p class="hint left">Stops in the itinerary add up to ${php(stopsLocal)}.</p>`
        : `<div class="rate"><span>${I.budget}${esc(t.localSym)}1 = ₱${num(t.rate)}</span><span class="rate-acts">${t.curCode ? '<button class="link" data-act="refreshRate">Get today’s rate</button>' : ''}<button class="link" data-act="editRate">Edit</button></span></div>
      <p class="hint left">Stops in the itinerary add up to ${esc(money(stopsLocal, t.localSym))}, about ${php(stopsLocal * num(t.rate))}.</p>`);
  }

  // ---------- Bookings ----------
  function vBookings(t) {
    const all = t.bookings, paid = all.filter(b => b.paid), un = all.filter(b => !b.paid);
    const list = (ui.bookSeg === 'paid' ? paid : ui.bookSeg === 'unpaid' ? un : all)
      .slice().sort((a, b) => ((a.date || '') + (a.time || '')) < ((b.date || '') + (b.time || '')) ? -1 : 1);
    return head(t, 'Bookings', ['Booking', 'addBooking']) +
      seg('bookSeg', ui.bookSeg, [['all', 'All (' + all.length + ')'], ['paid', 'Paid (' + paid.length + ')'], ['unpaid', 'Unpaid (' + un.length + ')']], 'sub') +
      (list.length ? `<ul class="plain">${list.map(b => {
        const ty = BOOK_TYPES[b.type] || BOOK_TYPES.other, link = safeUrl(b.link);
        return `<li class="card book" data-act="editBooking" data-id="${b.id}" role="button" tabindex="0">
          <div class="book-top"><span class="tile k-${ty[1]}">${I[ty[1]]}</span>
            <div class="grow"><b>${esc(b.title)}</b><small>${esc([dFull(b.date), b.time ? t12(b.time) : ''].filter(Boolean).join(' · ') || 'No date yet')}</small></div>
            <span class="pill ${b.paid ? 'paid' : 'unpaid'}">${b.paid ? 'Paid' : 'Unpaid'}</span></div>
          <div class="book-bot"><span class="muted">${b.ref ? 'Ref. ' + esc(b.ref) : 'No reference yet'}${b.amount ? ' · ' + php(b.amount) : ''}</span>
            ${link ? `<a class="link" href="${esc(link)}" target="_blank" rel="noopener" data-act="noop">${I.link}Confirmation</a>` : ''}</div></li>`;
      }).join('')}</ul>` : empty('bookings', 'No bookings here', 'Add flights, hotels and tickets with their reference numbers.'));
  }

  // ---------- Checklist ----------
  function vChecklist(t) {
    const done = t.checklist.filter(c => c.done).length, n = t.checklist.length;
    const pct = n ? Math.round(done / n * 100) : 0;
    return head(t, 'Checklist', ['Add item', 'addItem']) +
      `<section class="card prog"><div class="bud-row"><b>${done} of ${n} completed</b><b class="green">${pct}%</b></div>
        <div class="bar light" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div></section>` +
      t.groups.map(g => {
        const items = t.checklist.filter(c => c.group === g);
        return `<div class="sub-row"><h2>${esc(g)}</h2><span class="green strong">${items.filter(c => c.done).length} / ${items.length}</span></div>` +
          (items.length ? `<ul class="card rows checks">${items.map(c =>
            `<li class="${c.done ? 'done' : ''}"><button class="box" role="checkbox" aria-checked="${!!c.done}" data-act="toggleItem" data-id="${c.id}" aria-label="${esc(c.text)}">${c.done ? I.check : ''}</button>
              <span class="grow" data-act="toggleItem" data-id="${c.id}">${esc(c.text)}</span>
              <button class="icon-btn sm" data-act="editItem" data-id="${c.id}" aria-label="Edit item">${I.edit}</button></li>`).join('')}</ul>`
            : '<p class="hint left">Nothing here yet.</p>');
      }).join('');
  }

  // ---------- Places ----------
  function vPlaces(t) {
    const cats = ['All'].concat(Array.from(new Set(t.places.map(p => p.cat || 'Other'))));
    if (cats.indexOf(ui.placeSeg) < 0) ui.placeSeg = 'All';
    const list = t.places.filter(p => ui.placeSeg === 'All' || (p.cat || 'Other') === ui.placeSeg);
    const days = tripDays(t);
    if (ui.day >= days.length) ui.day = 0;
    return head(t, 'Places', ['Save place', 'addPlace']) +
      seg('placeSeg', ui.placeSeg, cats.map(c => [c, c + ' (' + (c === 'All' ? t.places.length : t.places.filter(p => (p.cat || 'Other') === c).length) + ')']), 'sub') +
      (list.length ? `<ul class="grid2">${list.map(p => `<li class="card place">
          <div class="place-img k-${(p.cat || '').toLowerCase() === 'food' ? 'fork' : 'landmark'}" data-act="editPlace" data-id="${p.id}" role="button" tabindex="0" aria-label="Edit ${esc(p.name)}">${thumb(p.img, (p.cat || '').toLowerCase() === 'food' ? 'fork' : 'landmark')}</div>
          <div class="place-b"><b>${esc(p.name)}</b><small>${I.pin}${esc(p.area || (hasGeo(p) ? 'On the map' : 'No location yet'))}</small>
            <button class="btn soft" data-act="placeToDay" data-id="${p.id}">${I.itinerary}<span>Add to Day ${ui.day + 1}</span></button></div></li>`).join('')}</ul>
        <label class="pick">Selected day ·
          <select data-change="pickDay" aria-label="Day to add places to">${days.map((d, i) => `<option value="${i}"${i === ui.day ? ' selected' : ''}>Day ${i + 1}${d ? ' · ' + dShort(d) : ''}</option>`).join('')}</select>${I.down}</label>`
        : empty('places', 'No saved places', 'Keep a wishlist here, then send places to a day when you decide.'));
  }

  // ---------- Notes ----------
  function vNotes(t) {
    return head(t, 'Notes', ['New note', 'addNote']) +
      (t.notes.length ? t.notes.map(n => `<article class="card note" data-act="editNote" data-id="${n.id}" role="button" tabindex="0">
        <div class="note-h">${I.notes}<b class="grow">${esc(n.title || 'Untitled')}</b>${I.edit}</div><p>${esc(n.body)}</p></article>`).join('')
        : empty('notes', 'No notes yet', 'Keep addresses, phone numbers and tips where you can find them fast.'));
  }

  // ---------- Routes screen: any place to any place ----------
  ui.route = { fromText: '', toText: '', from: null, to: null, html: '', sug: { from: [], to: [] } };
  function vRoutes(t) {
    const r = ui.route, mode = ui.routeMode || 'TRANSIT';
    const side = (k, label, ph) => `<div class="field r-field"><label for="r_${k}">${label}</label>
        <div class="place-row"><input id="r_${k}" class="r-inp" data-side="${k}" value="${esc(r[k + 'Text'])}" placeholder="${ph}" autocomplete="off" enterkeyhint="search">
          ${k === 'from' ? `<button type="button" class="btn soft" data-act="rMe">${I.pin}<span>Me</span></button>` : ''}</div>
        <ul class="geo-list" id="r_${k}_list"></ul></div>`;
    return head(t, 'Directions') +
      `<section class="card r-card">${side('from', 'From', 'Apalit, Pampanga')}${side('to', 'To', 'Baguio')}
        ${seg('routeMode', mode, [['TRANSIT', 'Commute'], ['DRIVE', 'Drive']])}
        <button class="btn primary block-sm" data-act="rGo">${I.route}<span>Show route</span></button></section>
      <section class="card r-out" id="rBox"${r.html ? '' : ' hidden'}>${r.html}</section>`;
  }
  const rSet = html => { ui.route.html = html; const b = $('#rBox'); if (b) { b.innerHTML = html; b.hidden = !html; } };
  let rTimer = null, rSeq = 0;
  document.addEventListener('input', e => {
    const inp = e.target.closest('.r-inp');
    if (!inp) return;
    const k = inp.dataset.side, r = ui.route, q = inp.value.trim(), mine = ++rSeq;
    r[k + 'Text'] = inp.value; r[k] = null;
    clearTimeout(rTimer);
    const ul = $('#r_' + k + '_list');
    if (q.length < 3) { ul.innerHTML = ''; return; }
    rTimer = setTimeout(async () => {
      const list = await suggestPlaces(q, null);
      if (mine !== rSeq) return;
      r.sug[k] = list;
      ul.innerHTML = list.map((x, i) => `<li><button type="button" data-act="rPick" data-side="${k}" data-i="${i}">${I.pin}<span>${esc(x.label)}</span></button></li>`).join('');
    }, 350);
  });
  async function rResolve(k) {
    const r = ui.route;
    if (r[k]) return r[k];
    const q = (r[k + 'Text'] || '').trim();
    if (!q) return null;
    const res = await findPlaces(q, null);
    if (res[0]) { r[k] = { lat: res[0].lat, lng: res[0].lng }; return r[k]; }
    return null;
  }
  async function rGo() {
    const r = ui.route, mode = ui.routeMode || 'TRANSIT';
    if (!r.fromText.trim() || !r.toText.trim()) return rSet('<p class="route-msg">Fill in both From and To.</p>');
    rSet('<p class="route-msg">Looking up the route…</p>');
    try {
      const from = await rResolve('from'), to = await rResolve('to');
      if (!from || !to) return rSet(`<p class="route-msg">Could not find "${esc(!from ? r.fromText : r.toText)}". Add the town or province and try again.</p>`);
      const link = `<a class="btn soft block-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from.lat + ',' + from.lng)}&destination=${encodeURIComponent(to.lat + ',' + to.lng)}&travelmode=${mode === 'DRIVE' ? 'driving' : 'transit'}">${I.pin}<span>Open in Google Maps</span></a>`;
      if (!gOn()) return rSet('<p class="route-msg">Step-by-step routes need Google Maps.</p>' + link);
      const route = await computeRoute(from, to, new Date(Date.now() + 60000), mode);
      if (!route && mode === 'TRANSIT') return rSet('<p class="route-msg">Google has no public transport data for this trip. This is common in the Philippines. Try Drive for the road distance and time, or Open in Google Maps.</p>' + link);
      rSet((mode === 'DRIVE' ? driveHTML(route) : routeHTML(route)) + link);
    } catch (e) {
      rSet(`<p class="route-msg">${routeError(e)}</p>`);
    }
  }

  const GROUPS = {
    plan: ['planSeg', [['days', 'Days', vItin], ['map', 'Map', vMap], ['saved', 'Saved', vPlaces], ['routes', 'Routes', vRoutes]]],
    budget: ['budgetSeg', [['spending', 'Spending', vBudget], ['bookings', 'Bookings', vBookings]]],
    prep: ['prepSeg', [['checklist', 'Checklist', vChecklist], ['notes', 'Notes', vNotes]]]
  };
  function group(name, t) {
    const g = GROUPS[name], cur = g[1].find(i => i[0] === ui[g[0]]) || g[1][0];
    headSeg = seg(g[0], cur[0], g[1].map(i => [i[0], i[1]]));
    const html = cur[2](t);
    headSeg = '';
    return html;
  }
  const VIEWS = { trips: vTrips, plan: t => group('plan', t), budget: t => group('budget', t), prep: t => group('prep', t) };

  // ---------- render ----------
  function render() {
    const t = Store.trip();
    if (!t) ui.tab = 'trips';
    maps.forEach(m => m.remove()); maps = [];
    $$('a', rail).forEach(a => {
      const k = a.dataset.tab, on = k === ui.tab;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      if (!t && k !== 'trips') a.setAttribute('aria-disabled', 'true'); else a.removeAttribute('aria-disabled');
    });
    const y = window.scrollY;
    view.innerHTML = VIEWS[ui.tab](t);
    const showSide = ui.tab === 'plan' && ui.planSeg === 'days' && !!t;
    side.hidden = !showSide;
    side.innerHTML = showSide ? sideHTML(t) : '';
    shell.classList.toggle('has-side', showSide);
    document.title = (t && ui.tab !== 'trips' ? t.name + ' · ' : '') + 'Lakbay trip planner';
    if (render.last === ui.tab) window.scrollTo(0, y);
    else {
      // The new view comes in from the side its tab is on: sideways on the bottom bar, up or down on the rail.
      const order = TABS.map(x => x[0]), railMode = root.classList.contains('rail');
      const dir = !render.last ? 0 : order.indexOf(ui.tab) > order.indexOf(render.last) ? 1 : -1;
      [view, side].forEach(el => {
        el.style.setProperty('--dx', railMode ? '0px' : dir * 30 + 'px');
        el.style.setProperty('--dy', railMode ? dir * 26 + 'px' : '0px');
        el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
      });
      clearTimeout(render.t);
      render.t = setTimeout(() => { view.classList.remove('enter'); side.classList.remove('enter'); }, 1100);
      window.scrollTo(0, 0); view.scrollTop = 0; side.scrollTop = 0;
    }
    render.last = ui.tab;
    moveInd();
    if (!t) return;
    if (ui.tab === 'plan' && ui.planSeg === 'map') drawMap($('#mainMap'), t, ui.mapDay);
    if (showSide) drawMap($('#sideMap'), t, ui.day);
    const ul = $('#stops');
    if (ul && window.Sortable) {
      Sortable.create(ul, {
        handle: '.grip', animation: 160, forceFallback: true, fallbackTolerance: 4,
        onEnd(evt) {
          const e = evt.originalEvent || {}, p = (e.changedTouches && e.changedTouches[0]) || e;
          const under = p.clientX != null ? document.elementFromPoint(p.clientX, p.clientY) : null;
          const tab = under && under.closest('[data-day-tab]');
          const s = t.stops.find(x => x.id === evt.item.dataset.id);
          if (tab && s && +tab.dataset.dayTab !== s.day) {
            const d = +tab.dataset.dayTab;
            t.stops = t.stops.filter(x => x !== s); s.day = d; t.stops.push(s);
            return commit(t, 'Moved to Day ' + (d + 1));
          }
          const order = $$('li', ul).map(li => li.dataset.id);
          const mine = order.map(id => t.stops.find(x => x.id === id)).filter(Boolean);
          t.stops = t.stops.filter(x => x.day !== ui.day).concat(mine);
          commit(t);
        }
      });
    }
  }

  // ---------- modal forms ----------
  const modal = $('#modal');
  function closeModal() { modal.hidden = true; modal.innerHTML = ''; }
  function field(f) {
    const id = 'f_' + f.k, v = f.v == null ? '' : f.v;
    const lab = `<label for="${id}">${esc(f.l)}</label>`;
    if (f.t === 'select') return `<div class="field">${lab}<select id="${id}" name="${f.k}">${f.o.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(v) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>`;
    if (f.t === 'textarea') return `<div class="field">${lab}<textarea id="${id}" name="${f.k}" rows="${f.rows || 4}" placeholder="${esc(f.p || '')}">${esc(v)}</textarea></div>`;
    if (f.t === 'checkbox') return `<div class="field check"><input type="checkbox" id="${id}" name="${f.k}"${v ? ' checked' : ''}>${lab}</div>`;
    if (f.t === 'place') return `<div class="field">${lab}<div class="place-row"><input id="${id}" name="${f.k}" value="${esc(v)}" placeholder="${esc(f.p || '')}" required autocomplete="off">
        <button type="button" class="btn soft" data-geo>${I.search}<span>Find</span></button></div>
        <input type="hidden" name="lat" value="${f.lat == null ? '' : f.lat}"><input type="hidden" name="lng" value="${f.lng == null ? '' : f.lng}">
        <p class="geo-status">${f.lat != null ? 'Map location set.' : gOn() ? 'Start typing and pick a suggestion.' : 'No map location yet. Tap Find to place it on the map.'}</p><ul class="geo-list"></ul></div>`;
    return `<div class="field${f.half ? ' half' : ''}">${lab}<input id="${id}" name="${f.k}" type="${f.t || 'text'}" value="${esc(v)}" placeholder="${esc(f.p || '')}"${f.req ? ' required' : ''}${f.t === 'number' ? ' step="any" inputmode="decimal"' : ''} autocomplete="off"></div>`;
  }
  function openForm(o) {
    modal.innerHTML = `<form class="sheet" novalidate>
      <div class="sheet-h"><h2>${esc(o.title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${I.x}</button></div>
      <div class="sheet-b">${o.html || ''}${(o.fields || []).map(field).join('')}<p class="form-err" role="alert" hidden></p></div>
      <div class="sheet-f">${o.onDelete ? '<button type="button" class="btn danger" data-del>Delete</button>' : ''}<span class="grow"></span>
        <button type="button" class="btn ghost" data-close>${o.onSave ? 'Cancel' : 'Close'}</button>${o.onSave ? `<button class="btn primary">${esc(o.save || 'Save')}</button>` : ''}</div></form>`;
    modal.hidden = false;
    const form = $('form', modal), err = $('.form-err', form);
    if (o.init) o.init(form);
    form.addEventListener('change', e => { if (o.onChange) o.onChange(e, form); });
    // Place fields: with Google Maps on, suggestions appear while typing.
    const placeInput = $('.place-row input', form);
    if (placeInput && gOn()) {
      let timer = null, seq = 0;
      placeInput.addEventListener('input', () => {
        $('[name=lat]', form).value = ''; $('[name=lng]', form).value = '';
        clearTimeout(timer);
        const q = placeInput.value.trim(), mine = ++seq;
        if (q.length < 3) { $('.geo-list', form).innerHTML = ''; return; }
        timer = setTimeout(async () => {
          const list = await suggestPlaces(q, Store.trip());
          if (mine !== seq) return;
          form._sug = list;
          $('.geo-status', form).textContent = list.length ? 'Pick a place:' : 'No suggestions. Tap Find to search.';
          $('.geo-list', form).innerHTML = list.map((x, i) => `<li><button type="button" data-sug="${i}">${I.pin}<span>${esc(x.label)}</span></button></li>`).join('');
        }, 350);
      });
    }
    const first = $('input:not([type=hidden]):not([type=file]),select,textarea', form);
    if (first && !o.html && !('ontouchstart' in window)) first.focus();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!o.onSave) return;
      const bad = $$('[required]', form).find(el => !el.value.trim());
      if (bad) { err.textContent = 'Fill in ' + (bad.labels && bad.labels[0] ? bad.labels[0].textContent.toLowerCase() : 'the required field') + '.'; err.hidden = false; bad.focus(); return; }
      const v = {};
      $$('[name]', form).forEach(el => { v[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
      const msg = await o.onSave(v);
      if (msg) { err.textContent = msg; err.hidden = false; } else closeModal();
    });
    form.addEventListener('click', async e => {
      if (e.target.closest('[data-close]')) return closeModal();
      const del = e.target.closest('[data-del]');
      if (del) {
        if (del.dataset.sure) { o.onDelete(); return closeModal(); }
        del.dataset.sure = 1; del.textContent = 'Tap again to delete'; return;
      }
      const geo = e.target.closest('[data-geo]');
      if (geo) {
        const q = $('[name=name]', form).value.trim(), st = $('.geo-status', form), ul = $('.geo-list', form);
        if (!q) { st.textContent = 'Type a place name first.'; return; }
        st.textContent = 'Searching…'; ul.innerHTML = '';
        try {
          const res = await findPlaces(q, Store.trip());
          if (!res.length) { st.textContent = 'No match. Add the city or area to the name and try again.'; return; }
          st.textContent = 'Pick the right one:';
          ul.innerHTML = res.map(x => `<li><button type="button" data-lat="${x.lat}" data-lng="${x.lng}" data-name="${esc(x.name)}">${I.pin}<span>${esc(x.label)}</span></button></li>`).join('');
        } catch (x) { st.textContent = 'Search failed. Check your connection and try again.'; }
        return;
      }
      const pick = e.target.closest('.geo-list button');
      if (pick) {
        let lat = pick.dataset.lat, lng = pick.dataset.lng, name = pick.dataset.name;
        if (pick.dataset.sug != null && form._sug && form._sug[+pick.dataset.sug]) {
          $('.geo-status', form).textContent = 'Getting the location…';
          try { const p = await form._sug[+pick.dataset.sug].pick(); lat = p.lat; lng = p.lng; name = p.name; }
          catch (x) { $('.geo-status', form).textContent = 'Could not get that place. Tap Find instead.'; return; }
        }
        $('[name=lat]', form).value = lat; $('[name=lng]', form).value = lng;
        if (name) $('[name=name]', form).value = name;
        $('.geo-status', form).textContent = 'Map location set.'; $('.geo-list', form).innerHTML = '';
      }
      if (o.onClick) o.onClick(e, form);
    });
  }
  const geoOf = v => (v.lat !== '' && v.lng !== '' && isFinite(+v.lat) && isFinite(+v.lng)) ? { lat: +v.lat, lng: +v.lng } : { lat: null, lng: null };
  // ---------- How to get there (Google Routes API, public transport) ----------
  const routeCache = {};
  // Timetables only reach about 100 days ahead, so a far-off trip day is looked up on the same weekday of the coming week.
  function departFor(t, s, prev) {
    const day = tripDays(t)[s.day], hm = (prev && prev.time ? addMins(prev.time, prev.mins || 0) : s.time) || '09:00';
    const p = hm.split(':').map(Number), now = new Date();
    let d = day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), p[0], p[1]) : null, sample = false;
    if (!d || d < now || (d - now) / 864e5 > 90) {
      const wd = day ? day.getDay() : now.getDay();
      d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), p[0], p[1]);
      do { d.setDate(d.getDate() + 1); } while (d.getDay() !== wd);
      sample = true;
    }
    return { when: d, sample };
  }
  async function computeRoute(from, to, when, mode) {
    const key = [mode, from.lat, from.lng, to.lat, to.lng, when.toISOString().slice(0, 15)].join(',');
    if (routeCache[key] !== undefined) return routeCache[key];
    const pt = x => ({ location: { latLng: { latitude: x.lat, longitude: x.lng } } });
    const body = { origin: pt(from), destination: pt(to), travelMode: mode, languageCode: 'en', units: 'METRIC' };
    if (mode === 'TRANSIT') body.departureTime = when.toISOString();
    const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', 'X-Goog-Api-Key': GKEY,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,routes.legs.steps.distanceMeters,routes.legs.steps.transitDetails,routes.legs.steps.navigationInstruction,routes.travelAdvisory.transitFare,routes.localizedValues'
      },
      body: JSON.stringify(body)
    });
    if (!r.ok) { const e = new Error('routes ' + r.status); e.status = r.status; throw e; }
    const d = await r.json();
    return (routeCache[key] = (d.routes && d.routes[0]) || null);
  }
  const transitRoute = (from, to, when) => computeRoute(from, to, when, 'TRANSIT');
  // What to tell the person when Google turns a route request down.
  const routeError = e => e && e.status === 403
    ? 'Google refused this request for the map key (403). In Google Cloud, the key must allow Routes API and the website https://teytei.github.io/* . Open in Google Maps still works.'
    : 'Could not load the route. Check your connection.';
  function driveHTML(route) {
    if (!route) return '<p class="route-msg">Google found no road route for this.</p>';
    const steps = [];
    (route.legs || []).forEach(leg => (leg.steps || []).forEach(st => {
      const txt = st.navigationInstruction && st.navigationInstruction.instructions;
      if (txt && (st.distanceMeters || 0) >= 1500) steps.push({ txt, m: st.distanceMeters });
    }));
    return `<div class="route-sum"><b>${dur(Math.round(secs(route.duration) / 60)) || '1m'}</b><span>${meters(route.distanceMeters || 0)} by road · traffic not included</span></div>
      <ol class="route-steps">${steps.slice(0, 14).map(x => `<li class="walk"><span class="dotw"></span><div><b>${esc(x.txt)}</b><small>${meters(x.m)}</small></div></li>`).join('')}</ol>
      ${steps.length > 14 ? '<p class="route-note">Only the longer stretches are listed. Open in Google Maps for turn-by-turn.</p>' : ''}`;
  }
  const secs = v => parseInt(v, 10) || 0;
  const meters = m => m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m';
  function routeHTML(route) {
    if (!route) return '<p class="route-msg">Google has no public transport route for this. Try Open in Google Maps for other ways to go.</p>';
    // Merge the many small walking steps between rides into one line each.
    const parts = [];
    (route.legs || []).forEach(leg => (leg.steps || []).forEach(st => {
      const last = parts[parts.length - 1];
      if (st.transitDetails) parts.push({ ride: st.transitDetails, secs: secs(st.staticDuration) });
      else if (last && !last.ride) { last.secs += secs(st.staticDuration); last.m += st.distanceMeters || 0; }
      else parts.push({ secs: secs(st.staticDuration), m: st.distanceMeters || 0 });
    }));
    const fare = route.localizedValues && route.localizedValues.transitFare && route.localizedValues.transitFare.text;
    const total = Math.round(secs(route.duration) / 60);
    return `<div class="route-sum"><b>${dur(total) || '1m'}</b><span>${parts.filter(p => p.ride).length} ${parts.filter(p => p.ride).length === 1 ? 'ride' : 'rides'}${fare ? ' · ' + esc(fare) : ''}</span></div>
      <ol class="route-steps">${parts.filter(p => p.ride || p.secs >= 60).map(p => {
        if (!p.ride) return `<li class="walk"><span class="dotw"></span><div><b>Walk ${dur(Math.max(1, Math.round(p.secs / 60)))}</b><small>${meters(p.m)}</small></div></li>`;
        const d = p.ride, line = d.transitLine || {}, veh = (line.vehicle && line.vehicle.name && line.vehicle.name.text) || 'Ride';
        const lv = d.localizedValues || {}, dep = lv.departureTime && lv.departureTime.time && lv.departureTime.time.text, arr = lv.arrivalTime && lv.arrivalTime.time && lv.arrivalTime.time.text;
        const short = !!line.nameShort && line.nameShort.length <= 8; // long route names go in the title, not the badge
        const sd = d.stopDetails || {}, color = /^#[0-9a-f]{6}$/i.test(line.color || '') ? line.color : '#0a7a5c', ink = /^#[0-9a-f]{6}$/i.test(line.textColor || '') ? line.textColor : '#ffffff';
        return `<li class="ride"><span class="line-badge" style="background:${color};color:${ink}">${esc(short ? line.nameShort : veh)}</span>
          <div><b>${esc(short ? veh : (line.nameShort || veh))}${line.name ? ' · ' + esc(line.name) : ''}</b>
          <small>Board at <strong>${esc((sd.departureStop || {}).name || '')}</strong>${dep ? ' · ' + esc(dep) : ''}</small>
          <small>Get off at <strong>${esc((sd.arrivalStop || {}).name || '')}</strong>${arr ? ' · ' + esc(arr) : ''}</small>
          <small>${d.stopCount ? d.stopCount + (d.stopCount === 1 ? ' stop' : ' stops') + ' · ' : ''}${dur(Math.max(1, Math.round(p.secs / 60)))}${d.headsign ? ' · toward ' + esc(d.headsign) : ''}</small></div></li>`;
      }).join('')}</ol>`;
  }
  function routeForm(t, s) {
    const mine = t.stops.filter(x => x.day === s.day), i = mine.indexOf(s), prev = i > 0 ? mine[i - 1] : null;
    const canPrev = prev && hasGeo(prev);
    let from = canPrev ? 'prev' : 'me', seq = 0;
    const link = o => 'https://www.google.com/maps/dir/?api=1' + (o ? '&origin=' + encodeURIComponent(gPoint(o)) : '') + '&destination=' + encodeURIComponent(gPoint(s)) + '&travelmode=transit';
    openForm({
      title: 'Getting to ' + s.name,
      html: `<div class="field"><span class="lab">From</span><div class="seg" role="group">
          ${canPrev ? `<button type="button" data-from="prev">${esc(prev.name)}</button>` : ''}<button type="button" data-from="me">Where I am now</button></div></div>
        <div class="route-box" id="routeBox"></div>
        <a class="btn soft block-sm" id="routeLink" target="_blank" rel="noopener">${I.pin}<span>Open in Google Maps</span></a>`,
      init(form) {
        const box = $('#routeBox', form);
        const run = async () => {
          const me = ++seq;
          $$('[data-from]', form).forEach(b => b.classList.toggle('on', b.dataset.from === from));
          $('#routeLink', form).href = link(from === 'prev' ? prev : null);
          if (!hasGeo(s)) { box.innerHTML = '<p class="route-msg">This stop has no map location yet. Edit it and pick a place first.</p>'; return; }
          if (!gOn()) { box.innerHTML = '<p class="route-msg">Step-by-step rides need Google Maps. Open in Google Maps shows them.</p>'; return; }
          let origin = prev;
          if (from === 'me') {
            box.innerHTML = '<p class="route-msg">Finding where you are…</p>';
            try {
              const pos = await new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }) : no(new Error('none')));
              origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            } catch (e) {
              if (me === seq) box.innerHTML = '<p class="route-msg">Lakbay could not get your location. Allow location for this app in your phone settings, or use Open in Google Maps.</p>';
              return;
            }
          }
          if (me !== seq) return;
          const dep = from === 'me' ? { when: new Date(Date.now() + 60000), sample: false } : departFor(t, s, prev);
          box.innerHTML = '<p class="route-msg">Looking up rides…</p>';
          try {
            const route = await transitRoute(origin, s, dep.when);
            if (me !== seq) return;
            box.innerHTML = routeHTML(route) + (route && dep.sample ? `<p class="route-note">Times are from next ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dep.when.getDay()]}'s timetable, leaving ${t12(String(dep.when.getHours()).padStart(2, '0') + ':' + String(dep.when.getMinutes()).padStart(2, '0'))}. Check again close to the trip.</p>` : '');
          } catch (e) {
            if (me !== seq) return;
            box.innerHTML = `<p class="route-msg">${routeError(e)}</p>`;
          }
        };
        form._run = run; run();
      },
      onClick(e, form) {
        const b = e.target.closest('[data-from]');
        if (b && b.dataset.from !== from) { from = b.dataset.from; form._run(); }
      }
    });
  }

  // If no location was picked, take the best match for the name, so the stop still lands on the map.
  async function geoOrFind(v, t) {
    const g = geoOf(v);
    if (g.lat != null) return g;
    try { const r = await findPlaces(v.name, t); if (r[0]) return { lat: r[0].lat, lng: r[0].lng }; } catch (e) { /* stays unlocated */ }
    return g;
  }
  const byId = (arr, id) => arr.find(x => x.id === id);
  const dayOpts = t => tripDays(t).map((d, i) => [i, 'Day ' + (i + 1) + (d ? ' · ' + DOW[d.getDay()] + ', ' + dShort(d) : '')]);

  // ---------- forms per item ----------
  function tripForm(t) {
    const isNew = !t; t = t || {};
    const byName = Geo.countries.find(c => c.name === t.name);
    const st = {
      kind: t.kind || (byName ? 'abroad' : 'local'),
      country: t.country || (byName ? byName.code : ''),
      place: '', img: t.img || '', auto: isNew || !!t.imgAuto || !t.img,
      rate: t.rate || 0, rateNote: '', seq: 0
    };
    if (st.kind === 'local' && t.name) st.place = Geo.phPlaces.some(p => p.name === t.name) ? t.name : '__other';
    const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
    openForm({
      title: isNew ? 'New trip' : 'Edit trip',
      html: `<div class="field"><span class="lab">Where to</span>
          <div class="seg" role="group"><button type="button" data-kind="local">Philippines</button><button type="button" data-kind="abroad">Abroad</button></div></div>
        <div class="field" data-for="abroad"><label for="f_country">Country</label>
          <select id="f_country" name="country">${opt('', 'Choose a country', st.country)}${Geo.countries.map(c => opt(c.code, c.flag + '  ' + c.name, st.country)).join('')}</select></div>
        <div class="field" data-for="local"><label for="f_place">Place</label>
          <select id="f_place" name="place">${opt('', 'Choose a place', st.place)}${Geo.phPlaces.map(p => opt(p.name, p.name, st.place)).join('')}${opt('__other', 'Other place…', st.place)}</select></div>
        <div class="field" data-for="other"><label for="f_other">Place name</label>
          <input id="f_other" name="other" value="${esc(st.place === '__other' ? t.name : '')}" placeholder="Type the place" autocomplete="off"></div>
        <div class="field half"><label for="f_startDate">First day</label><input id="f_startDate" name="startDate" type="date" value="${esc(t.startDate || '')}"></div>
        <div class="field half"><label for="f_endDate">Last day</label><input id="f_endDate" name="endDate" type="date" value="${esc(t.endDate || '')}"></div>
        <div class="field half"><label for="f_travelers">Travelers</label><input id="f_travelers" name="travelers" type="number" inputmode="numeric" min="1" value="${esc(t.travelers || 1)}"></div>
        <div class="field half"><label for="f_budget">Budget in pesos</label><input id="f_budget" name="budget" type="number" inputmode="decimal" step="any" value="${esc(t.budget || '')}" placeholder="45000"></div>
        <div class="field" data-for="abroad"><span class="lab">Currency</span><p class="cur-line" id="curLine"></p></div>
        <div class="field"><span class="lab">Cover photo</span>
          <div class="cover-prev" id="coverPrev"></div>
          <div class="cover-acts"><label class="btn soft"><input type="file" id="f_file" accept="image/*" hidden>${I.edit}<span>Choose my own</span></label>
            <button type="button" class="btn ghost" data-suggest>Suggest one</button></div></div>`,
      init(form) {
        const show = () => {
          const other = st.kind === 'local' && $('#f_place', form).value === '__other';
          $$('[data-for]', form).forEach(el => { const f = el.dataset.for; el.hidden = f === 'other' ? !other : f !== st.kind; });
          $$('[data-kind]', form).forEach(b => b.classList.toggle('on', b.dataset.kind === st.kind));
        };
        const title = () => {
          if (st.kind === 'abroad') { const c = Geo.country($('#f_country', form).value); return c ? c.city : ''; }
          const v = $('#f_place', form).value;
          if (v === '__other') return $('#f_other', form).value.trim();
          const p = Geo.phPlaces.find(x => x.name === v); return p ? p.title : '';
        };
        const paint = msg => {
          const src = imgSrc(st.img);
          $('#coverPrev', form).innerHTML = (src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : '') + (msg ? `<span>${esc(msg)}</span>` : '');
        };
        const suggest = async () => {
          const q = title(), mine = ++st.seq;
          if (!q) { st.img = ''; return paint('Pick a destination to get a cover photo.'); }
          paint('Looking for a photo…');
          const url = await Geo.cover(q);
          if (mine !== st.seq) return;
          st.img = url || ''; st.auto = true;
          paint(url ? '' : url === null ? 'Could not reach the photo service. Tap Suggest one to try again.' : 'No photo found. The trip will use a color cover, or choose your own.');
        };
        const currency = async () => {
          const c = Geo.country($('#f_country', form).value), line = $('#curLine', form);
          if (!c) { line.textContent = 'Set automatically from the country.'; return; }
          line.textContent = c.cur + ' (' + c.sym.trim() + ') · getting today’s rate…';
          try {
            const r = await Geo.rate(c.cur);
            if (Geo.country($('#f_country', form).value) !== c) return;
            st.rate = r.rate; line.textContent = c.cur + ' · ' + c.sym + '1 = ₱' + r.rate + (r.date ? ' · rate of ' + r.date : '');
          } catch (e) {
            if (!(t.country === c.code && t.rate)) st.rate = 0;
            line.textContent = c.cur + ' (' + c.sym.trim() + ') · could not get the rate now. Set it later in Budget.';
          }
        };
        st.refresh = (what) => { show(); if (what !== 'kind' || st.kind === 'abroad') currency(); if (st.auto) suggest(); };
        st.suggest = suggest; st.paint = paint;
        show(); paint(st.img ? '' : 'Pick a destination to get a cover photo.');
        if (st.kind === 'abroad') currency();
        if (st.auto && !st.img && title()) suggest();
      },
      onClick(e, form) {
        const k = e.target.closest('[data-kind]');
        if (k && k.dataset.kind !== st.kind) { st.kind = k.dataset.kind; st.refresh('kind'); }
        if (e.target.closest('[data-suggest]')) st.suggest();
      },
      onChange(e, form) {
        if (e.target.id === 'f_country' || e.target.id === 'f_place' || e.target.id === 'f_other') st.refresh('dest');
        if (e.target.id === 'f_file' && e.target.files[0]) {
          shrinkImage(e.target.files[0]).then(url => { st.seq++; st.img = url; st.auto = false; st.paint(''); })
            .catch(() => st.paint('That file could not be read as a photo.'));
        }
      },
      onSave(v) {
        const c = Geo.country(v.country);
        let name = '';
        if (st.kind === 'abroad') { if (!c) return 'Choose a country.'; name = c.name; }
        else { name = v.place === '__other' ? v.other : v.place; if (!name) return 'Choose a place.'; }
        if (v.startDate && v.endDate && v.endDate < v.startDate) return 'The last day is before the first day.';
        const abroad = st.kind === 'abroad';
        const patch = {
          name, kind: st.kind, country: abroad ? c.code : 'PH', flag: abroad ? c.flag : Geo.flagOf('PH'),
          curCode: abroad ? c.cur : 'PHP', localSym: abroad ? c.sym : '₱', rate: abroad ? (st.rate || 1) : 1,
          travelers: Math.max(1, Math.round(num(v.travelers)) || 1), startDate: v.startDate, endDate: v.endDate || v.startDate,
          budget: num(v.budget), img: st.img, imgAuto: st.auto
        };
        if (isNew) { const n = Store.newTrip(patch); Store.addTrip(n); ui.tab = 'plan'; ui.planSeg = 'days'; ui.day = 0; location.hash = 'plan'; render(); toast('Trip added'); }
        else { Object.assign(t, patch); commit(t, 'Trip saved'); }
      },
      onDelete: isNew ? null : () => { Store.removeTrip(t); render(); toast('Trip deleted'); }
    });
  }
  // A photo from the phone is made small before it is kept with the trip.
  function shrinkImage(file) {
    return new Promise((ok, fail) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => { URL.revokeObjectURL(url); fail(); };
      img.src = url;
    });
  }
  function stopForm(t, s) {
    const isNew = !s; s = s || { day: ui.day, time: '', mins: 60 };
    openForm({
      title: isNew ? 'Add stop' : 'Edit stop',
      fields: [
        { k: 'name', l: 'Place', t: 'place', v: s.name, lat: s.lat, lng: s.lng, p: 'Taipei 101, Taiwan' },
        { k: 'day', l: 'Day', t: 'select', v: s.day, o: dayOpts(t) },
        { k: 'time', l: 'Start time', t: 'time', v: s.time, half: 1 },
        { k: 'mins', l: 'Minutes there', t: 'number', v: s.mins || '', p: '60', half: 1 },
        { k: 'cost', l: 'Cost in ' + t.localSym + ' (0 if free)', t: 'number', v: s.cost || '', p: '0' },
        { k: 'note', l: 'Note', v: s.note, p: 'Main entrance' },
        { k: 'img', l: 'Photo link (optional)', v: s.img, p: 'https://…' }
      ],
      async onSave(v) {
        Object.assign(s, { name: v.name, day: +v.day, time: v.time, mins: Math.round(num(v.mins)), cost: num(v.cost), note: v.note, img: v.img }, await geoOrFind(v, t));
        if (isNew) {
          s.id = Store.uid();
          const mine = t.stops.filter(x => x.day === s.day);
          const at = s.time ? mine.findIndex(x => x.time && x.time > s.time) : -1;
          if (at < 0) t.stops.push(s); else t.stops.splice(t.stops.indexOf(mine[at]), 0, s);
        }
        ui.day = s.day; commit(t, isNew ? 'Stop added' : 'Stop saved');
      },
      onDelete: isNew ? null : () => { t.stops = t.stops.filter(x => x !== s); commit(t, 'Stop deleted'); }
    });
  }
  function expenseForm(t, e) {
    const isNew = !e; e = e || { cur: 'PHP', date: today(), catId: (t.categories[0] || {}).id };
    openForm({
      title: isNew ? 'Add expense' : 'Edit expense',
      fields: [
        { k: 'amount', l: 'Amount', t: 'number', v: e.amount || '', req: 1, half: 1 },
        { k: 'cur', l: 'Currency', t: 'select', v: e.cur, o: isLocal(t) ? [['PHP', 'Pesos (₱)']] : [['PHP', 'Pesos (₱)'], ['LOCAL', t.localSym.trim() + ' (' + t.name + ')']], half: 1 },
        { k: 'catId', l: 'Category', t: 'select', v: e.catId, o: t.categories.map(c => [c.id, c.name]) },
        { k: 'note', l: 'What for', v: e.note, p: 'Airport MRT' },
        { k: 'date', l: 'Date', t: 'date', v: e.date }
      ],
      onSave(v) {
        const a = num(v.amount);
        if (a <= 0) return 'Enter an amount above zero.';
        Object.assign(e, { amount: a, cur: v.cur, php: v.cur === 'LOCAL' ? a * num(t.rate) : a, catId: v.catId, note: v.note, date: v.date });
        if (isNew) { e.id = Store.uid(); t.expenses.push(e); }
        commit(t, isNew ? 'Expense added' : 'Expense saved');
      },
      onDelete: isNew ? null : () => { t.expenses = t.expenses.filter(x => x !== e); commit(t, 'Expense deleted'); }
    });
  }
  function catForm(t, c) {
    const isNew = !c; c = c || { icon: 'dot' };
    openForm({
      title: isNew ? 'Add category' : 'Edit category',
      fields: [{ k: 'name', l: 'Name', v: c.name, req: 1 }, { k: 'planned', l: 'Planned amount in pesos', t: 'number', v: c.planned || '', p: '0' }],
      onSave(v) {
        Object.assign(c, { name: v.name, planned: num(v.planned) });
        if (isNew) { c.id = Store.uid(); t.categories.push(c); }
        commit(t, 'Category saved');
      },
      onDelete: isNew ? null : () => { t.categories = t.categories.filter(x => x !== c); commit(t, 'Category deleted'); }
    });
  }
  function bookingForm(t, b) {
    const isNew = !b; b = b || { type: 'flight', date: t.startDate };
    openForm({
      title: isNew ? 'Add booking' : 'Edit booking',
      fields: [
        { k: 'title', l: 'Title', v: b.title, req: 1, p: 'Clark to Taipei' },
        { k: 'type', l: 'Type', t: 'select', v: b.type, o: Object.keys(BOOK_TYPES).map(k => [k, BOOK_TYPES[k][0]]) },
        { k: 'date', l: 'Date', t: 'date', v: b.date, half: 1 },
        { k: 'time', l: 'Time', t: 'time', v: b.time, half: 1 },
        { k: 'ref', l: 'Reference number', v: b.ref },
        { k: 'amount', l: 'Amount in pesos', t: 'number', v: b.amount || '' },
        { k: 'link', l: 'Confirmation link', v: b.link, p: 'https://…' },
        { k: 'paid', l: 'Paid', t: 'checkbox', v: b.paid }
      ],
      onSave(v) {
        if (v.link && !safeUrl(v.link)) return 'The link must start with https://';
        Object.assign(b, { title: v.title, type: v.type, date: v.date, time: v.time, ref: v.ref, amount: num(v.amount), link: v.link, paid: v.paid });
        if (isNew) { b.id = Store.uid(); t.bookings.push(b); }
        commit(t, isNew ? 'Booking added' : 'Booking saved');
      },
      onDelete: isNew ? null : () => { t.bookings = t.bookings.filter(x => x !== b); commit(t, 'Booking deleted'); }
    });
  }
  function itemForm(t, c) {
    const isNew = !c; c = c || { group: t.groups[0] };
    openForm({
      title: isNew ? 'Add item' : 'Edit item',
      fields: [
        { k: 'text', l: 'Item', v: c.text, req: 1 },
        { k: 'group', l: 'List', t: 'select', v: c.group, o: t.groups.map(g => [g, g]) },
        { k: 'newGroup', l: 'Or start a new list', v: '', p: 'Things to buy' }
      ],
      onSave(v) {
        const g = v.newGroup || v.group;
        if (t.groups.indexOf(g) < 0) t.groups.push(g);
        Object.assign(c, { text: v.text, group: g });
        if (isNew) { c.id = Store.uid(); c.done = false; t.checklist.push(c); }
        commit(t, isNew ? 'Item added' : 'Item saved');
      },
      onDelete: isNew ? null : () => { t.checklist = t.checklist.filter(x => x !== c); commit(t, 'Item deleted'); }
    });
  }
  function placeForm(t, p) {
    const isNew = !p; p = p || { cat: 'Sights' };
    openForm({
      title: isNew ? 'Save place' : 'Edit place',
      fields: [
        { k: 'name', l: 'Place', t: 'place', v: p.name, lat: p.lat, lng: p.lng, p: 'Jiufen Old Street, Taiwan' },
        { k: 'area', l: 'Area', v: p.area, p: 'New Taipei', half: 1 },
        { k: 'cat', l: 'Kind', t: 'select', v: p.cat, o: [['Sights', 'Sights'], ['Food', 'Food'], ['Shopping', 'Shopping'], ['Other', 'Other']], half: 1 },
        { k: 'img', l: 'Photo link (optional)', v: p.img, p: 'https://…' }
      ],
      async onSave(v) {
        Object.assign(p, { name: v.name, area: v.area, cat: v.cat, img: v.img }, await geoOrFind(v, t));
        if (isNew) { p.id = Store.uid(); t.places.push(p); }
        commit(t, isNew ? 'Place saved' : 'Place updated');
      },
      onDelete: isNew ? null : () => { t.places = t.places.filter(x => x !== p); commit(t, 'Place deleted'); }
    });
  }
  function noteForm(t, n) {
    const isNew = !n; n = n || {};
    openForm({
      title: isNew ? 'New note' : 'Edit note',
      fields: [{ k: 'title', l: 'Title', v: n.title, req: 1 }, { k: 'body', l: 'Note', t: 'textarea', v: n.body, rows: 6 }],
      onSave(v) {
        Object.assign(n, { title: v.title, body: v.body });
        if (isNew) { n.id = Store.uid(); t.notes.push(n); }
        commit(t, 'Note saved');
      },
      onDelete: isNew ? null : () => { t.notes = t.notes.filter(x => x !== n); commit(t, 'Note deleted'); }
    });
  }
  function accountForm() {
    const s = Store.sync, u = s.user(), st = s.status();
    if (!s.configured()) {
      return openForm({ title: 'Sync is off', html: `<p class="lead">Your trips are saved in this browser only.</p>
        <p class="muted">To use them on your phone and computer, create a Supabase project, run <code>supabase/schema.sql</code> in its SQL editor, then paste the project URL and publishable key into <code>config.js</code>. The README has the steps.</p>` });
    }
    if (u) {
      return openForm({
        title: 'Sync', save: 'Sync now',
        html: `<p class="lead">Signed in as <b>${esc(u.email)}</b></p><p class="muted">${st.state === 'error' ? 'Last sync failed: ' + esc(st.error) : st.state === 'syncing' ? 'Syncing…' : 'Changes sync a moment after you make them.'}</p>
          <button type="button" class="btn ghost" data-signout>Sign out</button>`,
        async onSave() { await s.now(); const e = s.status(); if (e.state === 'error') return 'Sync failed: ' + e.error; toast('Synced'); },
        onClick(e) { if (e.target.closest('[data-signout]')) { s.signOut(); closeModal(); toast('Signed out'); } }
      });
    }
    openForm({
      title: 'Sign in to sync', save: 'Sign in',
      html: '<p class="muted">Use the same email and password on every device. Your trips stay private to your account.</p>',
      fields: [{ k: 'email', l: 'Email', t: 'email', req: 1 }, { k: 'password', l: 'Password', t: 'password', req: 1 }, { k: 'create', l: 'This is my first time, create the account', t: 'checkbox' }],
      async onSave(v) {
        if (v.create) {
          if (v.password.length < 8) return 'Use a password of at least 8 characters.';
          const r = await s.signUp(v.email, v.password);
          if (r.error) return r.error;
          toast(r.needsConfirm ? 'Check your email to confirm, then sign in' : 'Account created');
          return;
        }
        const msg = await s.signIn(v.email, v.password);
        if (msg) return msg;
        toast('Signed in');
      }
    });
  }

  // ---------- actions ----------
  const A = {
    noop() {},
    go(el) { const o = OLD[el.dataset.tab]; if (o) { ui[o[1]] = o[2]; location.hash = o[0]; } else location.hash = el.dataset.tab; },
    seg(el) { ui[el.dataset.name] = el.dataset.v; const again = el.dataset.name === 'routeMode' && ui.route.html; render(); if (again) rGo(); },
    account: accountForm,
    newTrip() { tripForm(null); },
    editTrip(el) { tripForm(byId(Store.trips(), el.dataset.id)); },
    openTrip(el) { Store.select(el.dataset.id); ui.day = 0; ui.mapDay = 'all'; ui.planSeg = 'days'; ui.tab = 'plan'; location.hash = 'plan'; render(); },
    day(el) { ui.day = +el.dataset.d; render(); },
    mapDay(el) { ui.mapDay = el.dataset.d === 'all' ? 'all' : +el.dataset.d; render(); },
    dayLabel(_, t) {
      openForm({ title: 'Name Day ' + (ui.day + 1), fields: [{ k: 'label', l: 'Area or theme', v: (t.dayLabels || [])[ui.day], p: 'Taipei City' }],
        onSave(v) { t.dayLabels = t.dayLabels || []; t.dayLabels[ui.day] = v.label; commit(t); } });
    },
    addStop(_, t) { stopForm(t, null); },
    editStop(el, t) { stopForm(t, byId(t.stops, el.dataset.id)); },
    route(el, t) { const s = byId(t.stops, el.dataset.id); if (s) routeForm(t, s); },
    rGo,
    async rPick(el) {
      const k = el.dataset.side, r = ui.route, x = r.sug[k][+el.dataset.i];
      if (!x) return;
      $('#r_' + k + '_list').innerHTML = '';
      $('#r_' + k).value = r[k + 'Text'] = x.label;
      try { const p = await x.pick(); r[k] = { lat: p.lat, lng: p.lng }; } catch (e) { r[k] = null; }
    },
    rMe() {
      const r = ui.route, inp = $('#r_from');
      if (!navigator.geolocation) return toast('This device does not share its location.');
      inp.value = r.fromText = 'Finding where you are…';
      navigator.geolocation.getCurrentPosition(pos => {
        r.from = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        r.fromText = 'My location'; const i = $('#r_from'); if (i) i.value = r.fromText;
      }, () => {
        r.from = null; r.fromText = ''; const i = $('#r_from'); if (i) i.value = '';
        toast('Allow location for this app in your phone settings.');
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    },
    addExpense(_, t) { expenseForm(t, null); },
    editExpense(el, t) { expenseForm(t, byId(t.expenses, el.dataset.id)); },
    addCat(_, t) { catForm(t, null); },
    editCat(el, t) { catForm(t, byId(t.categories, el.dataset.id)); },
    editRate(_, t) {
      openForm({ title: 'Exchange rate', fields: [{ k: 'localSym', l: 'Local currency symbol', v: t.localSym, req: 1, half: 1 }, { k: 'rate', l: 'Pesos per 1 local unit', t: 'number', v: t.rate, req: 1, half: 1 }],
        onSave(v) { if (num(v.rate) <= 0) return 'Enter a rate above zero.'; t.localSym = v.localSym; t.rate = num(v.rate); commit(t, 'Rate saved'); } });
    },
    async refreshRate(_, t) {
      try { const r = await Geo.rate(t.curCode); t.rate = r.rate; commit(t, t.localSym + '1 = ₱' + r.rate); }
      catch (e) { toast('Could not get the rate. Check your connection.'); }
    },
    addBooking(_, t) { bookingForm(t, null); },
    editBooking(el, t) { bookingForm(t, byId(t.bookings, el.dataset.id)); },
    addItem(_, t) { itemForm(t, null); },
    editItem(el, t) { itemForm(t, byId(t.checklist, el.dataset.id)); },
    toggleItem(el, t) { const c = byId(t.checklist, el.dataset.id); if (c) { c.done = !c.done; commit(t); } },
    addPlace(_, t) { placeForm(t, null); },
    editPlace(el, t) { placeForm(t, byId(t.places, el.dataset.id)); },
    placeToDay(el, t) {
      const p = byId(t.places, el.dataset.id); if (!p) return;
      t.stops.push({ id: Store.uid(), day: ui.day, time: '', mins: 60, name: p.name, note: p.area || '', cost: 0, lat: p.lat, lng: p.lng, img: p.img });
      t.places = t.places.filter(x => x !== p);
      commit(t, 'Moved to Day ' + (ui.day + 1));
    },
    addNote(_, t) { noteForm(t, null); },
    editNote(el, t) { noteForm(t, byId(t.notes, el.dataset.id)); }
  };
  const C = {
    switchTrip(el) { Store.select(el.value); ui.day = 0; ui.mapDay = 'all'; render(); },
    pickDay(el) { ui.day = +el.value; render(); }
  };

  function run(e) {
    const el = e.target.closest('[data-act]');
    if (!el || modal.contains(el)) return;
    const fn = A[el.dataset.act];
    if (fn) fn(el, Store.trip(), e);
  }
  document.addEventListener('click', e => {
    if (e.target === modal) return closeModal();
    const dis = e.target.closest('[aria-disabled="true"]');
    if (dis) { e.preventDefault(); return toast('Add a trip first'); }
    run(e);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modal.hidden) return closeModal();
    if (e.key === 'Enter' && e.target.matches && e.target.matches('.r-inp')) { e.preventDefault(); e.target.blur(); return rGo(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-act]')) { e.preventDefault(); run(e); }
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-change]');
    if (el && C[el.dataset.change]) C[el.dataset.change](el);
  });
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1);
    fromHash();
    if (OLD[h]) history.replaceState(null, '', '#' + ui.tab);
    render();
  });
  Store.onChange(() => { if (modal.hidden) render(); });

  // ---------- phone, folded Duo, unfolded ----------
  // Phone: one column with a bottom tab bar. Folded Duo: the tabs sit in the system strip at the right.
  // 640 points or more: side rail. 800 or more (unfolded, tablets, computers): the itinerary gets its map pane.
  // The right safe area is measured on an element that stays in the page and measured again whenever it changes:
  // an installed app can report 0 while it starts and the real width a moment later, with no resize event.
  const vp = $('#vp'), probe = document.createElement('div');
  probe.className = 'rail-probe'; document.body.appendChild(probe);
  let isWide = false, lastW = window.innerWidth, wasRail = null;
  function setRail() {
    let w = probe.getBoundingClientRect().width || 0;
    const m = /[?&]rail=(\d+)/.exec(location.search);
    if (m) w = +m[1];
    // A wide strip at the right in portrait is the folded Duo's system strip. In landscape it is a notch or corner area.
    const portrait = window.innerHeight > window.innerWidth, nowWide = window.innerWidth >= 800, inset = w >= 56 && portrait;
    const railNow = inset || window.innerWidth >= 640;
    const changed = nowWide !== isWide || railNow !== root.classList.contains('rail') || inset !== root.classList.contains('inset');
    isWide = nowWide;
    root.classList.toggle('rail', railNow); root.classList.toggle('inset', inset); root.classList.toggle('wide', isWide);
    // Unfolded Duo: the system strip floats over the top of the rail's column, so the tabs start below it.
    root.classList.toggle('strip', !inset && !portrait && w >= 20 && window.innerHeight >= 480);
    // The strip's clock sits 36 points in from the inner edge of the right safe area (measured on the Duo, folded and
    // unfolded). The tab pill is lined up under it instead of being centered in its own column.
    const stripOn = inset || root.classList.contains('strip'), pillW = 66;
    const padR = stripOn ? Math.max(4, Math.round((w >= 72 ? w - 36 : w / 2) - pillW / 2)) : 0;
    root.style.setProperty('--pill-r', padR + 'px');
    root.style.setProperty('--rail', (inset ? Math.max(w, 72) : stripOn ? pillW + padR + 12 : 92 + Math.min(w, 60)) + 'px');
    if (changed && started) render(); else moveInd();
    // After a fold, make the browser work out the page size again.
    if (window.innerWidth !== lastW) { lastW = window.innerWidth; vp.setAttribute('content', vp.getAttribute('content')); }
    pinSoon();
  }
  // With the side rail only the content columns scroll, so the rail has nothing to scroll away with.
  // The height comes from the visible screen, measured again after every fold.
  function pinSoon() {
    const railMode = root.classList.contains('rail'), vv = window.visualViewport;
    if (railMode) root.style.setProperty('--vh', Math.round(vv ? vv.height : window.innerHeight) + 'px'); else root.style.removeProperty('--vh');
    if (railMode !== wasRail) { wasRail = railMode; view.scrollTop = 0; window.scrollTo(0, 0); }
    else if (railMode && (window.pageYOffset || root.scrollTop || document.body.scrollTop)) window.scrollTo(0, 0);
  }
  window.addEventListener('scroll', pinSoon, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('scroll', pinSoon);
    window.visualViewport.addEventListener('resize', setRail);
  }
  document.addEventListener('visibilitychange', setRail);
  if (window.ResizeObserver) new ResizeObserver(setRail).observe(probe);
  ['resize', 'orientationchange', 'pageshow', 'load'].forEach(n => window.addEventListener(n, setRail));
  [100, 400, 1200, 3000].forEach(ms => setTimeout(setRail, ms));

  setRail();
  render();
  started = true;

  // Inbox: stops prepared outside the app (data/inbox.json in the repository) are added once to the matching trip.
  fetch('data/inbox.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(box => {
    let added = 0, where = '';
    ((box && box.items) || []).forEach(it => {
      if (!it || !it.id || !Array.isArray(it.stops)) return;
      const fits = x => x.country === it.country || (it.trip && x.name === it.trip);
      const cur = Store.trip(), t = (cur && fits(cur)) ? cur : Store.trips().find(fits);
      if (!t || (t.inbox || []).indexOf(it.id) >= 0) return;
      const day = Math.max(0, it.day | 0);
      it.stops.forEach(x => {
        if (!x || !x.name) return;
        t.stops.push({ id: Store.uid(), day, time: x.time || '', mins: x.mins || 60, name: String(x.name), note: x.note ? String(x.note) : '', cost: num(x.cost),
          lat: typeof x.lat === 'number' ? x.lat : null, lng: typeof x.lng === 'number' ? x.lng : null });
        added++;
      });
      t.dayLabels = t.dayLabels || [];
      if (it.dayLabel && !t.dayLabels[day]) t.dayLabels[day] = String(it.dayLabel);
      t.inbox = (t.inbox || []).concat(it.id);
      where = 'Day ' + (day + 1) + ' of ' + t.name;
      Store.touch(t);
    });
    if (added) { if (modal.hidden) render(); toast('Added ' + added + ' stops to ' + where); }
  }).catch(() => {});

  // Stops saved without a map location get one from their name, once, a few per visit.
  (async () => {
    const t = Store.trip();
    if (!t) return;
    const todo = t.stops.filter(x => !hasGeo(x) && !x.geoTried).slice(0, 8);
    let hit = false;
    for (const x of todo) {
      try {
        const r = await findPlaces(x.name, t);
        x.geoTried = true;
        if (r[0]) { x.lat = r[0].lat; x.lng = r[0].lng; hit = true; }
      } catch (e) { break; }
      if (!gOn()) await new Promise(r => setTimeout(r, 1100)); // the free search allows one request a second
    }
    if (todo.length) Store.save(t);
    if (hit && modal.hidden) render();
  })();

  // Trips with no cover yet get a suggested photo of the destination, once.
  Store.trips().forEach(async t => {
    if (t.img || t.imgTried) return;
    const c = t.kind === 'abroad' && Geo.country(t.country), p = Geo.phPlaces.find(x => x.name === t.name);
    const title = c ? c.city : t.kind === 'local' ? (p ? p.title : t.name) : '';
    if (!title) return;
    const url = await Geo.cover(title);
    if (url === null) return; // offline or busy: try again on the next visit
    t.imgTried = true;
    if (url && !t.img) { t.img = url; t.imgAuto = true; }
    Store.save(t);
    if (url && modal.hidden) render();
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // When a new version of the app takes over, load it once, so an update shows without closing the app.
    const hadWorker = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }
})();
