/* =========================================================
   Convoy — suivi de livraison façon VTC pour ETS2 / ATS
   Tout est local : les données restent dans le navigateur.
   ========================================================= */
(() => {
'use strict';

// ---------- Utilitaires ----------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MIN = 60000;

const GAMES = {
  ets2: { unit: 'km', currency: 'EUR', locale: 'fr-FR', massUnit: 't', center: [10, 50.5], zoom: 3.4 },
  ats:  { unit: 'mi', currency: 'USD', locale: 'en-US', massUnit: 'lb', center: [-104, 37.5], zoom: 3.0 }
};
const COUNTRY = { GB:'Royaume-Uni', FR:'France', DE:'Allemagne', NL:'Pays-Bas', BE:'Belgique', LU:'Luxembourg', CH:'Suisse', AT:'Autriche',
  CZ:'Tchéquie', PL:'Pologne', SK:'Slovaquie', HU:'Hongrie', DK:'Danemark', SE:'Suède', NO:'Norvège', FI:'Finlande', EE:'Estonie',
  LV:'Lettonie', LT:'Lituanie', RU:'Russie', IT:'Italie', ES:'Espagne', PT:'Portugal', RO:'Roumanie', BG:'Bulgarie', TR:'Turquie',
  HR:'Croatie', SI:'Slovénie', RS:'Serbie', BA:'Bosnie-Herzégovine', ME:'Monténégro', GR:'Grèce' };
const STATE = { CA:'California', NV:'Nevada', AZ:'Arizona', NM:'New Mexico', OR:'Oregon', WA:'Washington', UT:'Utah', ID:'Idaho',
  CO:'Colorado', WY:'Wyoming', MT:'Montana', TX:'Texas', OK:'Oklahoma', KS:'Kansas', NE:'Nebraska', AR:'Arkansas' };
const EU_PLATE = { GB:'UK', FR:'F', DE:'D', NL:'NL', BE:'B', LU:'L', CH:'CH', AT:'A', CZ:'CZ', PL:'PL', SK:'SK', HU:'H', DK:'DK',
  SE:'S', NO:'N', FI:'FIN', EE:'EST', LV:'LV', LT:'LT', RU:'RUS', IT:'I', ES:'E', PT:'P', RO:'RO', BG:'BG', TR:'TR', HR:'HR',
  SI:'SLO', RS:'SRB', BA:'BIH', ME:'MNE', GR:'GR' };
const flag = (cc) => cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));

const cityList = (game) => window.CONVOY_CITIES[game].map(([name, code, lat, lng]) => ({ name, code, lat, lng }));
const isDuplicate = (game, name) => window.CONVOY_CITIES[game].filter((c) => c[0] === name).length > 1;
const cityLabel = (game, c) => isDuplicate(game, c.name) ? `${c.name} (${c.code})` : c.name;
const cityRegion = (game, code) => game === 'ets2' ? (COUNTRY[code] || code) : (STATE[code] || code);

function findCity(game, text) {
  if (!text) return null;
  const m = text.match(/^(.*?)\s*\(([A-Z]{2})\)\s*$/);
  const name = norm(m ? m[1] : text), code = m ? m[2] : null;
  return cityList(game).find((c) => norm(c.name) === name && (!code || c.code === code)) || null;
}

function hashStr(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function haversineKm(a, b) {
  const R = 6371, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const fmtTime = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function fmtDayTime(ms) {
  const d = new Date(ms), today = new Date();
  const dayDiff = Math.round((new Date(d).setHours(0,0,0,0) - new Date(today).setHours(0,0,0,0)) / 86400000);
  const t = fmtTime(ms);
  if (dayDiff === 0) return t;
  if (dayDiff === 1) return `demain ${t}`;
  if (dayDiff === -1) return `hier ${t}`;
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${t}`;
}
function fmtDur(min) {
  min = Math.max(0, Math.round(min));
  if (min < 60) return `${min} min`;
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (d) return `${d} j ${h} h`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}
const fmtMoney = (v, game) => v == null || v === '' ? '—' :
  new Intl.NumberFormat(GAMES[game].locale, { style: 'currency', currency: GAMES[game].currency, maximumFractionDigits: 0 }).format(v);
const fmtDist = (v, game) => `${Math.round(v).toLocaleString('fr-FR')} ${GAMES[game].unit}`;
const fmtMass = (v, game) => v == null || v === '' ? '—' : `${Number(v).toLocaleString('fr-FR')} ${GAMES[game].massUnit}`;
const initials = (name) => (name || 'Chauffeur').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

// Injecte les icônes déclarées par data-icon
function paintIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (el.dataset.painted === el.dataset.icon) return;
    const svg = window.ICONS[el.dataset.icon];
    if (!svg) return;
    if (el.children.length === 0 && !el.textContent.trim()) el.innerHTML = svg;
    else el.insertAdjacentHTML('afterbegin', svg);
    el.dataset.painted = el.dataset.icon;
  });
}

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- Stockage ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('convoy.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('convoy.' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('convoy.' + k); } catch {} }
};

let trip = store.get('trip', null);         // livraison en cours
if (trip && trip.v !== 2) trip = null;       // ancien format (temps réel) abandonné
let history = store.get('history', []);     // livraisons terminées
let profile = store.get('profile', { driver: '', truck: '', plate: '', theme: 'dark', game: 'ets2' });
const saveTrip = () => trip ? store.set('trip', trip) : store.del('trip');

// ---------- Heure du jeu ----------
// Une heure du jeu = minutes depuis lundi 00:00 (0 … 10079), comme l'horloge d'ETS2/ATS.
const WEEK = 10080;
const GDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const hhmm = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fmtGameTime = (m) => m == null ? '—' : hhmm(((m % WEEK) + WEEK) % WEEK);
const fmtGame = (m) => m == null ? '—' : `${GDAYS[Math.floor((((m % WEEK) + WEEK) % WEEK) / 1440)].slice(0, 3)}. ${fmtGameTime(m)}`;
// écart signé a − b en minutes de jeu, sur une semaine qui boucle
const gameDiff = (a, b) => ((((a - b) % WEEK) + WEEK + WEEK / 2) % WEEK) - WEEK / 2;

// ---------- Modèle de progression (km restants) ----------
// La position affichée est celle de la dernière mise à jour (km restants saisis).
// Entre deux mises à jour, le camion ne bouge pas : une animation montre qu'il roule.
const lastUpd = () => trip.updates[trip.updates.length - 1];
const pOf = (rem) => clamp(1 - rem / trip.distance, 0, 1);
// vitesse observée (deux dernières mises à jour), sinon ~4 min réelles pour 60 km
function speed() {
  const u = trip.updates;
  if (u.length >= 2) {
    const a = u[u.length - 2], b = u[u.length - 1];
    const dt = (b.t - a.t) - (b.pause - a.pause), dp = pOf(b.rem) - pOf(a.rem);
    if (dt > 20000 && dp > 0) return dp / dt;
  }
  const km = trip.distance * (trip.game === 'ats' ? 1.609 : 1);
  return 1 / (Math.max(km, 1) * 0.065 * MIN);
}
function modelP() {
  if (trip.status === 'delivered') return 1;
  return pOf(lastUpd().rem);
}
// glissement doux vers la nouvelle position après une mise à jour
let glide = null;
function progressAt(t = Date.now()) {
  if (!trip) return 0;
  const target = modelP(t);
  if (!glide) return target;
  const k = clamp((performance.now() - glide.start) / 1500, 0, 1);
  if (k >= 1) { glide = null; return target; }
  const e = 1 - Math.pow(1 - k, 3);
  return glide.from + (target - glide.from) * e;
}
// temps réel restant estimé : décompte depuis la dernière mise à jour (pauses exclues)
function remainRealMin(t = Date.now()) {
  const pauseNow = trip.status === 'paused' ? t - trip.pausedAt : 0;
  const driven = (t - lastUpd().t) - (trip.pauseTotal - lastUpd().pause) - pauseNow;
  return Math.max(0, ((1 - modelP()) / speed() - Math.max(0, driven)) / MIN);
}

// Retard : seulement si l'ETA (jeu) dépasse l'heure limite (jeu).
function punctuality() {
  const eta = trip.status === 'delivered' ? trip.deliveredG : trip.etaG;
  if (trip.deadlineG == null || eta == null) return { cls: '', text: "À l'heure", late: 0, ahead: 0, margin: null };
  const m = gameDiff(trip.deadlineG, eta);
  if (m < 0) return { cls: 'late', text: `En retard · ${fmtDur(-m)}`, late: -m, ahead: 0, margin: m };
  if (m >= 15) return { cls: '', text: `En avance · ${fmtDur(m)}`, late: 0, ahead: m, margin: m };
  return { cls: '', text: "À l'heure", late: 0, ahead: 0, margin: m };
}
const agoText = (t) => { const m = Math.round((Date.now() - t) / MIN); return m < 1 ? "à l'instant" : `il y a ${fmtDur(m)}`; };

// ---------- Itinéraire fictif ----------
let route = null; // { coords, cum, total, bbox }
function buildRoute(from, to) {
  const MC = maplibregl.MercatorCoordinate;
  const A = MC.fromLngLat([from.lng, from.lat]), B = MC.fromLngLat([to.lng, to.lat]);
  const vx = B.x - A.x, vy = B.y - A.y, d = Math.hypot(vx, vy) || 1e-9;
  const nx = -vy / d, ny = vx / d;
  const r = rng(hashStr(from.name + '>' + to.name));
  const sign = r() < 0.5 ? -1 : 1;
  const k1 = sign * (0.07 + r() * 0.12), k2 = sign * (r() * 0.16 - 0.05);
  const c1 = { x: A.x + vx * 0.33 + nx * d * k1, y: A.y + vy * 0.33 + ny * d * k1 };
  const c2 = { x: A.x + vx * 0.67 + nx * d * k2, y: A.y + vy * 0.67 + ny * d * k2 };
  const f1 = 4 + r() * 4, f2 = 11 + r() * 8, p1 = r() * 6.28, p2 = r() * 6.28;
  const N = 320, pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    let x = u*u*u*A.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*B.x;
    let y = u*u*u*A.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*B.y;
    const w = d * (0.014 * Math.sin(t * Math.PI * f1 + p1) + 0.006 * Math.sin(t * Math.PI * f2 + p2)) * Math.sin(Math.PI * t) ** 1.5;
    x += nx * w; y += ny * w;
    pts.push({ x, y });
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const coords = pts.map((p) => { const ll = new MC(p.x, p.y).toLngLat(); return [ll.lng, ll.lat]; });
  const lngs = coords.map((c) => c[0]), lats = coords.map((c) => c[1]);
  return { pts, coords, cum, total: cum[cum.length - 1], bbox: [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]] };
}
function pointAt(p) {
  const target = clamp(p, 0, 1) * route.total, cum = route.cum;
  let lo = 0, hi = cum.length - 1;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= target) lo = mid; else hi = mid; }
  const seg = cum[hi] - cum[lo] || 1, f = (target - cum[lo]) / seg;
  const a = route.coords[lo], b = route.coords[hi];
  const pa = route.pts[lo], pb = route.pts[hi];
  const bearing = Math.atan2(pb.x - pa.x, -(pb.y - pa.y)) * 180 / Math.PI;
  return { lngLat: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], bearing, index: lo };
}

// ---------- Carte ----------
const STYLES = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json'
};
let onlineStyles = null; // null = inconnu, true/false après test
let currentStyleKey = 'offline-' + profile.theme;

function fallbackStyle(theme) {
  const c = theme === 'dark'
    ? { water: '#0c0e11', land: '#1a1c20', border: '#33363c', dot: '#44474d' }
    : { water: '#d5dee7', land: '#f3f3f1', border: '#cfcfcf', dot: '#bcbcbc' };
  const bm = window.CONVOY_BASEMAP;
  const cities = ['ets2', 'ats'].flatMap((g) => cityList(g)).map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [c.lng, c.lat] } }));
  return {
    version: 8,
    sources: {
      land: { type: 'geojson', data: bm.land },
      borders: { type: 'geojson', data: bm.borders },
      cities: { type: 'geojson', data: { type: 'FeatureCollection', features: cities } }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': c.water } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': c.land } },
      { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': c.border, 'line-width': 1, 'line-dasharray': [3, 2] } },
      { id: 'cities', type: 'circle', source: 'cities', paint: { 'circle-color': c.dot, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.5, 8, 4] } }
    ]
  };
}

const map = new maplibregl.Map({
  container: 'map',
  style: fallbackStyle(profile.theme),
  center: GAMES[profile.game].center, zoom: GAMES[profile.game].zoom,
  attributionControl: { compact: true },
  dragRotate: false, pitchWithRotate: false
});
map.touchZoomRotate.disableRotation();

async function applyMapStyle() {
  if (onlineStyles === null) {
    try {
      const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(STYLES.dark, { signal: ctrl.signal }); clearTimeout(to);
      onlineStyles = r.ok;
    } catch { onlineStyles = false; }
  }
  const key = (onlineStyles ? 'online-' : 'offline-') + profile.theme;
  if (key === currentStyleKey) return;
  currentStyleKey = key;
  map.setStyle(onlineStyles ? STYLES[profile.theme] : fallbackStyle(profile.theme), { diff: false });
}

const empty = { type: 'FeatureCollection', features: [] };
function addRouteLayers() {
  const routeCol = profile.theme === 'dark' ? '#ffffff' : '#000000';
  const doneCol = profile.theme === 'dark' ? '#5a5a5a' : '#b8b8b8';
  const casing = profile.theme === 'dark' ? '#000000' : '#ffffff';
  if (!map.getSource('route-rest')) {
    map.addSource('route-rest', { type: 'geojson', data: empty });
    map.addSource('route-done', { type: 'geojson', data: empty });
  }
  const lineLayout = { 'line-cap': 'round', 'line-join': 'round' };
  const w = (base) => ['interpolate', ['linear'], ['zoom'], 3, base, 10, base * 1.8];
  if (!map.getLayer('route-casing')) {
    map.addLayer({ id: 'route-done', type: 'line', source: 'route-done', layout: lineLayout, paint: { 'line-color': doneCol, 'line-width': w(4) } });
    map.addLayer({ id: 'route-casing', type: 'line', source: 'route-rest', layout: lineLayout, paint: { 'line-color': casing, 'line-width': w(8), 'line-opacity': 0.55 } });
    map.addLayer({ id: 'route-rest', type: 'line', source: 'route-rest', layout: lineLayout, paint: { 'line-color': routeCol, 'line-width': w(4.5) } });
  }
  lastMapP = -1;
  updateMapRoute(true);
}
map.on('style.load', addRouteLayers);

// Marqueurs HTML
function el(cls, html = '') { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; }
const truckEl = el('mk-truck-wrap', `<div class="mk-truck">${ICONS.truck}</div>`);
const markers = {
  origin: new maplibregl.Marker({ element: el('mk-origin') }),
  dest: new maplibregl.Marker({ element: el('mk-dest') }),
  originLabel: null, destLabel: null,
  truck: new maplibregl.Marker({ element: truckEl, rotationAlignment: 'map', pitchAlignment: 'map' })
};
const originLabelEl = el('mk-label small');
const destLabelEl = el('mk-label');
function placeMarkers() {
  ['origin', 'dest', 'truck'].forEach((k) => markers[k].remove());
  markers.originLabel && markers.originLabel.remove();
  markers.destLabel && markers.destLabel.remove();
  if (!trip || !route) return;
  // étiquettes placées « à l'extérieur » du trajet (au-dessus / en dessous)
  const destNorth = trip.to.lat >= trip.from.lat;
  markers.origin.setLngLat([trip.from.lng, trip.from.lat]).addTo(map);
  markers.dest.setLngLat([trip.to.lng, trip.to.lat]).addTo(map);
  originLabelEl.textContent = cityLabel(trip.game, trip.from);
  markers.originLabel = new maplibregl.Marker({ element: originLabelEl, anchor: destNorth ? 'top' : 'bottom', offset: [0, destNorth ? 16 : -16] })
    .setLngLat([trip.from.lng, trip.from.lat]).addTo(map);
  markers.destLabel = new maplibregl.Marker({ element: destLabelEl, anchor: destNorth ? 'bottom' : 'top', offset: [0, destNorth ? -16 : 16] })
    .setLngLat([trip.to.lng, trip.to.lat]).addTo(map);
  markers.truck.setLngLat([trip.from.lng, trip.from.lat]).addTo(map);
}

let lastMapP = -1, revealStart = 0, smoothBearing = null;
const REVEAL_MS = 1400;
function updateMapRoute(force = false) {
  const rest = map.getSource('route-rest'), done = map.getSource('route-done');
  if (!rest) return;
  if (!trip || !route) { rest.setData(empty); done.setData(empty); return; }
  const now = performance.now();
  const reveal = clamp((now - revealStart) / REVEAL_MS, 0, 1);
  const p = progressAt();
  if (!force && reveal >= 1 && Math.abs(p - lastMapP) < 0.00005) return;
  lastMapP = p;
  const line = (c) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: c } });
  if (reveal < 1) {
    const e = 1 - Math.pow(1 - reveal, 3);
    const n = Math.max(2, Math.round(e * (route.coords.length - 1)) + 1);
    rest.setData(line(route.coords.slice(0, n)));
    done.setData(empty);
    truckEl.style.opacity = '0';
    return;
  }
  const pt = pointAt(p);
  const doneC = route.coords.slice(0, pt.index + 1).concat([pt.lngLat]);
  const restC = [pt.lngLat].concat(route.coords.slice(pt.index + 1));
  done.setData(line(doneC.length > 1 ? doneC : [pt.lngLat, pt.lngLat]));
  rest.setData(line(restC.length > 1 ? restC : [pt.lngLat, pt.lngLat]));
}

// Animation « en route » : le camion clignote en douceur et réapparaît
// HOPS fois plus loin sur le trajet, de sa vraie position vers la destination, en boucle.
const HOPS = 7, HOP_MS = 520;
let animT0 = performance.now();
function animateTruck() {
  if (!trip || !route) return;
  const now = performance.now();
  if (now - revealStart < REVEAL_MS) { truckEl.style.opacity = '0'; return; }
  const p = progressAt();
  const moving = trip.status === 'driving' && !glide;
  let pos = p, alpha = 1;
  if (moving) {
    const k = ((now - animT0) / HOP_MS) % HOPS;
    const hop = Math.floor(k), f = k - hop;
    pos = p + (1 - p) * 0.92 * (hop / (HOPS - 1));   // dernier saut juste avant l'arrivée
    alpha = Math.sin(Math.PI * f) ** 1.5;             // fondu entrée / sortie
    if (hop === 0) alpha = Math.max(alpha, 0.35);      // la vraie position reste repérable
  } else {
    animT0 = now;                                      // l'animation repartira de la vraie position
  }
  const pt = pointAt(pos);
  truckEl.style.opacity = alpha.toFixed(3);
  markers.truck.setLngLat(pt.lngLat).setRotation(pt.bearing);
}

function mapPadding() {
  const peek = sheetState.peek || 260;
  return { top: 130, bottom: peek + 70, left: 80, right: 80 };
}
function fitRoute(animate = true, remainingOnly = false) {
  if (!route) return;
  let bbox = route.bbox;
  if (remainingOnly && progressAt() > 0.02) {
    const pt = pointAt(progressAt());
    const c = route.coords.slice(pt.index).concat([pt.lngLat]);
    const lngs = c.map((x) => x[0]), lats = c.map((x) => x[1]);
    bbox = [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
  }
  map.fitBounds(bbox, { padding: mapPadding(), duration: animate ? 1200 : 0, maxZoom: 9 });
}

// ---------- Hauteur réelle en mode app (iOS) ----------
// Lancée depuis l'écran d'accueil, iOS sous-estime 100dvh de la hauteur de la barre d'état :
// on impose la hauteur physique de l'écran pour que l'app aille jusqu'en bas.
(function fixStandaloneHeight() {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!standalone) return;
  const apply = () => {
    const land = matchMedia('(orientation: landscape)').matches;
    const sh = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    const h = Math.max(sh, window.innerHeight, document.documentElement.clientHeight);
    document.documentElement.style.setProperty('--app-h', h + 'px');
  };
  apply();
  addEventListener('resize', () => { apply(); setTimeout(apply, 300); });
  addEventListener('orientationchange', () => setTimeout(apply, 300));
})();

// ---------- Bottom sheet ----------
const sheet = $('sheet');
const sheetState = { y: 0, peek: 0, collapsedY: 0, expanded: false };
const safeProbe = document.createElement('div');
safeProbe.className = 'safe-probe';
document.body.appendChild(safeProbe);
const safeBottom = () => safeProbe.offsetHeight || 0;
function measureSheet() {
  const H = sheet.offsetHeight;
  const grab = $('grabber').offsetHeight;
  // En suivi, la carte chauffeur fait partie de la vue repliée (comme Uber) : pas de bande vide en bas.
  const driver = $('sheetTrip').querySelector('.card.driver');
  const content = !trip ? $('sheetHome').offsetHeight : isReady() ? $('sheetReady').offsetHeight
    : $('sheetHead').offsetHeight + (driver ? driver.offsetTop - driver.parentNode.offsetTop + driver.offsetHeight + 8 : 0);
  // L'indicateur d'accueil de l'iPhone est fin : on ne réserve qu'une partie de la zone de sécurité.
  sheetState.peek = grab + content + Math.max(0, safeBottom() - 20);
  sheetState.collapsedY = Math.max(0, H - sheetState.peek);
  if (!canExpand()) sheetState.expanded = false;
  setSheetY(sheetState.expanded ? 0 : sheetState.collapsedY);
}
function setSheetY(y) {
  sheetState.y = y;
  sheet.style.setProperty('--sheet-y', `${y}px`);
  const visible = sheet.offsetHeight - y;
  const rc = $('btnRecenter');
  rc.style.bottom = `${visible + 14}px`;
  rc.style.opacity = sheetState.expanded || !trip ? '0' : '1';
  rc.style.pointerEvents = sheetState.expanded || !trip ? 'none' : 'auto';
}
const isReady = () => !!trip && trip.status === 'ready';
const canExpand = () => !!trip && !isReady();
function snapSheet(expanded) { sheetState.expanded = expanded && canExpand(); setSheetY(sheetState.expanded ? 0 : sheetState.collapsedY); }
(function sheetDrag() {
  let startY = 0, startOff = 0, lastY = 0, lastT = 0, vel = 0, dragging = false, moved = false;
  const zones = [$('grabber'), $('sheetHead'), $('sheetHome'), $('sheetReady')];
  const down = (e) => {
    if (e.target.closest('button, input, .chips')) return;
    dragging = true; moved = false; startY = lastY = e.clientY; lastT = performance.now(); startOff = sheetState.y; vel = 0;
    sheet.classList.add('dragging'); e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!dragging) return;
    const dy = e.clientY - startY; if (Math.abs(dy) > 4) moved = true;
    const now = performance.now(); vel = (e.clientY - lastY) / Math.max(1, now - lastT); lastY = e.clientY; lastT = now;
    if (!canExpand()) return;
    setSheetY(clamp(startOff + dy, 0, sheetState.collapsedY));
  };
  const up = () => {
    if (!dragging) return; dragging = false; sheet.classList.remove('dragging');
    if (!canExpand()) return;
    if (!moved) { snapSheet(!sheetState.expanded); return; }
    if (Math.abs(vel) > 0.4) snapSheet(vel < 0);
    else snapSheet(sheetState.y < sheetState.collapsedY / 2);
  };
  zones.forEach((z) => { z.addEventListener('pointerdown', down); z.addEventListener('pointermove', move); z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); });
})();
new ResizeObserver(() => measureSheet()).observe($('sheetHead'));
new ResizeObserver(() => measureSheet()).observe($('sheetHome'));
new ResizeObserver(() => measureSheet()).observe($('sheetReady'));
window.addEventListener('resize', () => { measureSheet(); });

// ---------- Rendu ----------
function setText(id, v) { const e = $(id); if (e.textContent !== v) e.textContent = v; }

function renderHome() {
  const h = new Date().getHours();
  const hello = h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
  setText('homeGreeting', profile.driver ? `${hello}, ${profile.driver.split(' ')[0]}` : hello);
  const box = $('homeRecents');
  const recents = history.slice(0, 3);
  box.innerHTML = recents.length ? recents.map((r, i) => `
    <button class="recent" data-recent="${i}">
      <span class="recent-ic" data-icon="clock"></span>
      <span><div class="recent-t">${esc(cityLabel(r.game, r.from))} → ${esc(cityLabel(r.game, r.to))}</div>
      <div class="recent-s">${fmtDayTime(r.deliveredAt)} · ${fmtMoney(r.revenue, r.game)}</div></span>
    </button>`).join('') : `
    <button class="recent" data-recent="new">
      <span class="recent-ic" data-icon="pin"></span>
      <span><div class="recent-t">Première livraison</div><div class="recent-s">Choisissez un départ et une destination</div></span>
    </button>`;
  paintIcons(box);
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderTrip() {
  if (!trip || isReady()) return;
  const now = Date.now(), g = trip.game;
  const p = progressAt(now), pu = punctuality();
  const delivered = trip.status === 'delivered';
  const toName = cityLabel(g, trip.to);
  let pill, pillCls = '', headline = `vers ${toName}`;
  if (delivered) { pill = 'Livré'; pillCls = 'done static'; headline = `à ${toName}`; }
  else if (trip.status === 'paused') { pill = 'En pause'; pillCls = 'paused static'; }
  else if (p > 0.92) pill = 'Arrivée imminente';
  else pill = 'En route';
  setText('livePillText', pill);
  $('livePill').className = 'live-pill ' + pillCls;
  if ((delivered ? trip.deliveredG : trip.etaG) != null) headline += ' · heure du jeu';
  setText('headline', headline);
  const remain = remainRealMin(now);
  const etaHtml = delivered
    ? (trip.deliveredG != null ? `Livré ${fmtGameTime(trip.deliveredG)}` : 'Livré')
    : trip.etaG != null ? `Arrivée ${fmtGameTime(trip.etaG)}` : `≈ ${fmtDur(remain)}`;
  const et = $('etaTime'); if (et.innerHTML !== etaHtml) et.innerHTML = etaHtml;
  const remainDist = trip.distance * (1 - p);
  $('etaSub').innerHTML = delivered
    ? `<b>${fmtDist(trip.distance, g)}</b> parcourus`
    : `${trip.etaG != null ? `<b>≈ ${fmtDur(remain)}</b> · ` : ''}${fmtDist(remainDist, g)} restants`;
  const badge = $('statusBadge');
  badge.className = 'badge ' + (trip.status === 'paused' ? 'neutral' : pu.cls);
  setText('statusBadge', trip.status === 'paused' ? 'En pause' : pu.text);
  $('progressFill').style.width = `${(p * 100).toFixed(2)}%`;
  $('sheetTrip').classList.toggle('paused', trip.status !== 'driving');
  document.body.classList.toggle('paused-map', trip.status !== 'driving');
  $('step1').className = 'on';
  $('step2').className = !delivered ? 'on' : '';
  $('step3').className = delivered ? 'on' : '';
  destLabelEl.innerHTML = `${esc(toName)}<span class="eta">${trip.etaG != null && !delivered ? fmtGameTime(trip.etaG) : delivered ? '✓' : '≈ ' + fmtDur(remain)}</span>`;
  const cp = $('chipPause');
  const wantPlay = trip.status === 'paused';
  if (cp.dataset.mode !== String(wantPlay)) {
    cp.dataset.mode = String(wantPlay);
    cp.innerHTML = `<span>${wantPlay ? ICONS.play : ICONS.pause}</span>${wantPlay ? 'Reprendre' : 'Pause'}`;
  }
  const kvD = $('kvDelay');
  kvD.textContent = pu.margin == null ? '—' : pu.margin < 0 ? `${fmtDur(-pu.margin)} de retard` : `${fmtDur(pu.margin)} d'avance`;
  kvD.className = pu.late > 0 ? 'late' : pu.margin != null ? 'ok' : '';
  setText('kvUpd', delivered ? '—' : agoText(lastUpd().t));
}

function renderTripStatic() {
  const g = trip.game;
  setText('driverName', trip.driver || 'Chauffeur');
  setText('avatar', initials(trip.driver));
  setText('truckModel', trip.truck || 'Camion');
  setText('driverRating', driverRating());
  const plate = $('plate');
  plate.classList.toggle('us', g === 'ats');
  setText('plateBand', g === 'ets2' ? (EU_PLATE[trip.from.code] || 'EU') : trip.from.code);
  setText('plateText', trip.plate || (g === 'ets2' ? 'CV-726-OY' : 'CNV 726'));
  setText('tlFromCity', cityLabel(g, trip.from));
  setText('tlFromSub', [trip.fromCompany, cityRegion(g, trip.from.code)].filter(Boolean).join(' · '));
  setText('tlToCity', cityLabel(g, trip.to));
  setText('tlToSub', [trip.toCompany, cityRegion(g, trip.to.code)].filter(Boolean).join(' · '));
  setText('tlFromTime', '');
  setText('tlToTime', trip.deadlineG != null ? `avant ${fmtGameTime(trip.deadlineG)}` : '');
  setText('kvCargo', trip.cargo || '—');
  setText('kvMass', fmtMass(trip.mass, g));
  setText('kvDist', fmtDist(trip.distance, g));
  setText('kvDeadline', trip.deadlineG != null ? fmtGame(trip.deadlineG) : 'Libre');
  setText('kvRevenue', fmtMoney(trip.revenue, g));
  updateUnread();
}

function driverRating() {
  const rated = history.filter((h) => h.rating);
  if (!rated.length) return '5.0';
  return (rated.reduce((a, h) => a + h.rating, 0) / rated.length).toFixed(1);
}

function renderAll(refit = true) {
  $('sheetHome').hidden = !!trip;
  $('sheetReady').hidden = !isReady();
  $('sheetTrip').hidden = !trip || isReady();
  if (isReady()) renderReady();
  if (trip) {
    route = buildRoute(trip.from, trip.to);
    smoothBearing = null;
    revealStart = performance.now();
    if (!isReady()) { renderTripStatic(); renderTrip(); }
    placeMarkers();
    lastMapP = -1;
    updateMapRoute(true);
  } else {
    route = null;
    placeMarkers();
    updateMapRoute(true);
    renderHome();
    sheetState.expanded = false;
  }
  renderDrawer();
  requestAnimationFrame(() => {
    measureSheet();
    if (trip && refit) fitRoute(true);
    else if (!trip && refit) map.flyTo({ center: GAMES[profile.game].center, zoom: GAMES[profile.game].zoom, duration: 1200 });
  });
}

function renderDrawer() {
  setText('drawerName', profile.driver || 'Chauffeur');
  setText('drawerAvatar', initials(profile.driver));
  setText('drawerRating', driverRating());
  setText('drawerCount', String(history.length));
  setText('mThemeLabel', profile.theme === 'dark' ? 'Thème clair' : 'Thème sombre');
}

// Boucles
setInterval(() => { if (trip) renderTrip(); }, 1000);
let lastFrame = 0;
(function loop(ts) {
  if (ts - lastFrame > 120 || glide || performance.now() - revealStart < REVEAL_MS + 100) { lastFrame = ts; if (trip) updateMapRoute(); }
  animateTruck();
  requestAnimationFrame(loop);
})(0);

// ---------- Actions sur la livraison ----------
function applyUpdate(rem, etaG, silent = false) {
  if (!trip || trip.status === 'delivered') return;
  const now = Date.now();
  if (rem > trip.distance) trip.distance = rem;
  glide = { from: progressAt(now), start: performance.now() };
  trip.updates.push({ t: now, rem, pause: trip.pauseTotal });
  if (trip.updates.length > 50) trip.updates.splice(1, trip.updates.length - 50);
  if (etaG != null) trip.etaG = etaG;
  saveTrip(); renderTrip();
  if (!silent) toast('Position mise à jour');
}
function togglePause() {
  if (!trip || trip.status === 'delivered') return;
  const now = Date.now();
  if (trip.status === 'paused') {
    trip.pauseTotal += now - trip.pausedAt;
    trip.status = 'driving';
    toast('Reprise de la route');
  } else {
    trip.pausedAt = now; trip.status = 'paused';
    toast('Pause : le camion est à l’arrêt');
  }
  saveTrip(); renderTrip();
}
function completeTrip(deliveredG) {
  if (!trip) return;
  const now = Date.now();
  if (trip.status === 'paused') trip.pauseTotal += now - trip.pausedAt;
  glide = { from: progressAt(now), start: performance.now() };
  trip.status = 'delivered'; trip.deliveredAt = now;
  trip.deliveredG = deliveredG ?? trip.etaG ?? null;
  saveTrip(); renderTrip(); updateMapRoute(true);
  setTimeout(showReceipt, 900);
}

// Panneau « Mettre à jour » / « Livré »
let updMode = 'update', updEtaVal = null;
function setUpdEta(v) {
  updEtaVal = v;
  $('updEta').textContent = v == null ? 'Aucune' : `${GDAYS[Math.floor(v / 1440) % 7]} · ${fmtGameTime(v)}`;
  $('updEta').classList.toggle('is-empty', v == null);
}
function openUpdate(mode) {
  if (!trip || trip.status === 'delivered') return;
  updMode = mode;
  const deliver = mode === 'deliver';
  setText('updTitle', deliver ? 'Livraison terminée' : 'Mise à jour GPS');
  $('updRemWrap').hidden = deliver;
  setText('updRemLbl', `${GAMES[trip.game].unit === 'km' ? 'Km' : 'Miles'} restants (GPS)`);
  $('updEtaLbl').innerHTML = deliver ? 'Heure de livraison <span class="opt">jeu</span>' : 'ETA affichée par le GPS <span class="opt">jeu</span>';
  setText('updOk', deliver ? 'Confirmer la livraison' : 'Mettre à jour');
  $('updRem').value = Math.round(trip.distance * (1 - progressAt()));
  setUpdEta(deliver ? (trip.etaG ?? trip.deadlineG ?? null) : trip.etaG ?? null);
  $('updBack').hidden = false;
  $('upd').classList.add('open'); $('upd').setAttribute('aria-hidden', 'false');
  if (!deliver) setTimeout(() => { $('updRem').focus(); $('updRem').select(); }, 350);
}
function closeUpdate() {
  $('upd').classList.remove('open'); $('upd').setAttribute('aria-hidden', 'true');
  $('updBack').hidden = true; $('updRem').blur();
}
$('updBack').onclick = closeUpdate;
$('updCancel').onclick = closeUpdate;
$('updEta').onclick = () => openPicker({
  title: updMode === 'deliver' ? 'Heure de livraison' : 'ETA du GPS',
  value: updEtaVal ?? trip.etaG ?? trip.deadlineG, clearable: updMode !== 'deliver', onDone: setUpdEta
});
$('updOk').onclick = () => {
  if (updMode === 'deliver') { closeUpdate(); completeTrip(updEtaVal); return; }
  const rem = Number($('updRem').value);
  if ($('updRem').value === '' || !isFinite(rem) || rem < 0) { toast('Indiquez les km restants'); return; }
  closeUpdate();
  if (rem === 0) { completeTrip(updEtaVal); return; }
  applyUpdate(rem, updEtaVal);
};
$('updRem').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('updOk').click(); } });

$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  ({ update: () => openUpdate('update'), pause: togglePause, deliver: () => openUpdate('deliver') })[b.dataset.act]();
});
$('btnRecenter').onclick = () => fitRoute(true, true);
$('btnMessage').onclick = () => openChat();
$('btnCancel').onclick = () => {
  if (!confirm('Annuler cette livraison ?')) return;
  trip = null; saveTrip(); renderAll();
};
$('btnEdit').onclick = () => openEditor(true);

// ---------- Reçu ----------
let rating = 5;
function showReceipt() {
  const g = trip.game, pu = punctuality();
  setText('rcSub', `${cityLabel(g, trip.to)}${trip.deliveredG != null ? ' · ' + fmtGame(trip.deliveredG) + ' (jeu)' : ''}`);
  setText('rcAmount', fmtMoney(trip.revenue || 0, g));
  setText('rcRoute', `${cityLabel(g, trip.from)} → ${cityLabel(g, trip.to)}`);
  setText('rcDist', fmtDist(trip.distance, g));
  setText('rcDuration', `${fmtDur((trip.deliveredAt - trip.startedAt) / MIN)} (réel)`);
  const pc = $('rcPunct');
  pc.textContent = pu.text;
  pc.className = pu.late > 0 ? 'late' : 'ok';
  setText('rcCargo', trip.cargo || '—');
  rating = 5; drawStars();
  $('receipt').hidden = false;
}
function drawStars() {
  $('rcStars').innerHTML = [1, 2, 3, 4, 5].map((i) => `<button data-star="${i}" class="${i <= rating ? 'on' : ''}" aria-label="${i} étoiles">${ICONS.star}</button>`).join('');
}
$('rcStars').addEventListener('click', (e) => { const b = e.target.closest('[data-star]'); if (b) { rating = +b.dataset.star; drawStars(); } });
$('btnFinish').onclick = () => {
  const wasDemo = trip && trip.demo;
  if (trip && !trip.demo) {
    const pu = punctuality();
    history.unshift({
      id: Date.now(), game: trip.game, from: trip.from, to: trip.to, fromCompany: trip.fromCompany, toCompany: trip.toCompany,
      cargo: trip.cargo, mass: trip.mass, revenue: trip.revenue, distance: trip.distance, start: trip.startedAt,
      deliveredAt: trip.deliveredAt, late: pu.late, ahead: pu.ahead, rating
    });
    history = history.slice(0, 200);
    store.set('history', history);
  }
  trip = null; saveTrip();
  $('receipt').hidden = true;
  renderAll();
  toast(wasDemo ? 'Trajet test terminé' : 'Livraison enregistrée');
};

// ---------- Historique ----------
function renderHistory() {
  const sum = (g, f) => history.filter((h) => h.game === g).reduce((a, h) => a + (Number(h[f]) || 0), 0);
  const km = sum('ets2', 'distance') + sum('ats', 'distance') * 1.609;
  const money = [['ets2', sum('ets2', 'revenue')], ['ats', sum('ats', 'revenue')]].filter(([, v]) => v > 0).map(([g, v]) => fmtMoney(v, g)).join(' · ') || '—';
  $('hStats').innerHTML = `
    <div class="stat"><b>${history.length}</b><span>livraisons</span></div>
    <div class="stat"><b>${Math.round(km).toLocaleString('fr-FR')}</b><span>km parcourus</span></div>
    <div class="stat"><b>${driverRating()}</b><span>note moyenne</span></div>
    <div class="stat" style="grid-column: span 3"><b>${money}</b><span>gains cumulés</span></div>`;
  $('hList').innerHTML = history.length ? history.map((h) => `
    <div class="h-item">
      <div class="h-top"><div class="h-route">${esc(cityLabel(h.game, h.from))} → ${esc(cityLabel(h.game, h.to))}</div><div class="h-amount">${fmtMoney(h.revenue, h.game)}</div></div>
      <div class="h-sub">
        <span>${new Date(h.deliveredAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · ${fmtTime(h.deliveredAt)}</span>
        <span>${fmtDist(h.distance, h.game)}</span>
        <span class="mini-badge ${h.late > 0 ? 'late' : ''}">${h.late > 0 ? 'Retard ' + fmtDur(h.late) : h.ahead > 0 ? 'Avance ' + fmtDur(h.ahead) : "À l'heure"}</span>
        <span class="h-stars">${'★'.repeat(h.rating || 0)}</span>
      </div>
      ${h.cargo ? `<div class="h-sub">${esc(h.cargo)}${h.toCompany ? ' · ' + esc(h.toCompany) : ''}</div>` : ''}
    </div>`).join('') : '<div class="empty">Aucune livraison terminée pour le moment.</div>';
}

// ---------- Menu ----------
function openDrawer(open) {
  $('drawer').classList.toggle('open', open);
  $('drawer').setAttribute('aria-hidden', String(!open));
  $('drawerBack').hidden = !open;
}
$('btnMenu').onclick = () => openDrawer(true);
$('drawerBack').onclick = () => openDrawer(false);
$('mNew').onclick = () => { openDrawer(false); if (trip && !confirm('Remplacer la livraison en cours ?')) return; openEditor(false); };
$('mHistory').onclick = () => { openDrawer(false); renderHistory(); $('history').hidden = false; };
$('mTheme').onclick = () => { profile.theme = profile.theme === 'dark' ? 'light' : 'dark'; store.set('profile', profile); applyTheme(); openDrawer(false); };
$('mReset').onclick = () => {
  if (!confirm('Effacer la livraison en cours, l’historique et le profil ?')) return;
  ['trip', 'history', 'profile'].forEach(store.del);
  location.hash = ''; location.reload();
};
function applyTheme() {
  document.body.classList.toggle('theme-dark', profile.theme === 'dark');
  document.body.classList.toggle('theme-light', profile.theme === 'light');
  document.querySelector('meta[name="theme-color"]').content = profile.theme === 'dark' ? '#000000' : '#ffffff';
  document.documentElement.style.backgroundColor = profile.theme === 'dark' ? '#121212' : '#ffffff';
  renderDrawer();
  applyMapStyle();
}
document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => { $(b.dataset.close).hidden = true; });

// ---------- Partage ----------
function encodeTrip(t) { return btoa(unescape(encodeURIComponent(JSON.stringify(t)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function decodeTrip(s) { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); }
$('btnShare').onclick = async () => {
  if (!trip) { toast('Aucune livraison à partager'); return; }
  const { chat, unread, ...shareable } = trip;
  const url = `${location.origin}${location.pathname}#d=${encodeTrip(shareable)}`;
  const text = `Livraison ${cityLabel(trip.game, trip.from)} → ${cityLabel(trip.game, trip.to)}${trip.etaG != null ? ' · arrivée ' + fmtGameTime(trip.etaG) + ' (jeu)' : ''}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Convoy', text, url });
    else { await navigator.clipboard.writeText(url); toast('Lien de suivi copié'); }
  } catch { /* partage annulé */ }
};

// ---------- Éditeur ----------
let formGame = profile.game, autoDist = true, editing = false;
const F = (id) => $(id);
function setFormGame(g) {
  formGame = g;
  document.querySelectorAll('#gameSeg button').forEach((b) => b.classList.toggle('active', b.dataset.game === g));
  setText('lblMass', `Masse (${GAMES[g].massUnit})`);
  setText('lblRevenue', `Rémunération (${g === 'ets2' ? '€' : '$'})`);
  setText('lblDist', `Distance (${GAMES[g].unit})`);
}
document.querySelectorAll('#gameSeg button').forEach((b) => b.onclick = () => {
  if (b.dataset.game === formGame) return;
  setFormGame(b.dataset.game);
  F('fFrom').value = ''; F('fTo').value = '';
  autoDist = true; F('fDist').value = '';
});

function autoFill() {
  const a = findCity(formGame, F('fFrom').value), b = findCity(formGame, F('fTo').value);
  if (!a || !b) return;
  const km = haversineKm(a, b) * 1.28;
  const dist = formGame === 'ets2' ? km : km / 1.609;
  if (autoDist) F('fDist').value = Math.round(dist);
}
F('fDist').addEventListener('input', () => { autoDist = !F('fDist').value; autoFill(); });

function openEditor(edit) {
  stopSearch();
  editing = edit && !!trip;
  setText('editorTitle', editing ? 'Modifier la livraison' : 'Nouvelle livraison');
  setText('btnSubmit', editing ? 'Enregistrer' : 'Démarrer la livraison');
  const src = editing ? trip : null;
  setFormGame(src ? src.game : profile.game);
  F('fFrom').value = src ? cityLabel(src.game, src.from) : '';
  F('fTo').value = src ? cityLabel(src.game, src.to) : '';
  F('fFromCo').value = src?.fromCompany || '';
  F('fToCo').value = src?.toCompany || '';
  F('fCargo').value = src?.cargo || '';
  F('fMass').value = src?.mass ?? '';
  F('fRevenue').value = src?.revenue ?? '';
  F('fDist').value = src ? Math.round(src.distance) : '';
  setPickerField('fDeadline', src?.deadlineG ?? null);
  setPickerField('fEta', src?.etaG ?? null);
  F('fDriver').value = src?.driver ?? profile.driver;
  F('fPlate').value = src?.plate ?? profile.plate;
  F('fTruck').value = src?.truck ?? profile.truck;
  autoDist = !src;
  $('editor').hidden = false;
  $('editor').querySelector('.screen-body').scrollTop = 0;
}
$('btnNewFromHome').onclick = () => openEditor(false);
$('homeRecents').addEventListener('click', (e) => {
  const b = e.target.closest('[data-recent]'); if (!b) return;
  openEditor(false);
  if (b.dataset.recent === 'new') return;
  const r = history[+b.dataset.recent];
  setFormGame(r.game);
  F('fFrom').value = cityLabel(r.game, r.from); F('fTo').value = cityLabel(r.game, r.to);
  F('fFromCo').value = r.fromCompany || ''; F('fToCo').value = r.toCompany || '';
  F('fCargo').value = r.cargo || ''; F('fMass').value = r.mass ?? ''; F('fRevenue').value = r.revenue ?? '';
  autoFill();
});
$('btnSwap').onclick = () => { const a = F('fFrom').value; F('fFrom').value = F('fTo').value; F('fTo').value = a; autoFill(); };

// Autocomplétion des villes
function setupAC(inputId, listId) {
  const input = F(inputId), list = $(listId);
  let items = [], hl = -1;
  const close = () => { list.classList.remove('open'); hl = -1; };
  const render = () => {
    const q = norm(input.value);
    const all = cityList(formGame);
    items = (q ? all.filter((c) => norm(c.name).startsWith(q)).concat(all.filter((c) => !norm(c.name).startsWith(q) && norm(c.name).includes(q)))
               : all.slice().sort((x, y) => x.name.localeCompare(y.name))).slice(0, 8);
    if (!items.length) { close(); return; }
    list.innerHTML = items.map((c, i) => `
      <button type="button" class="ac-item ${i === hl ? 'hl' : ''}" data-i="${i}">
        <span class="ac-ic">${formGame === 'ets2' ? flag(c.code) : `<b style="font-size:11px">${c.code}</b>`}</span>
        <span><div class="ac-name">${esc(c.name)}</div><div class="ac-sub">${esc(cityRegion(formGame, c.code))}</div></span>
      </button>`).join('');
    list.classList.add('open');
  };
  const choose = (i) => { const c = items[i]; if (!c) return; input.value = cityLabel(formGame, c); close(); autoFill(); };
  input.addEventListener('input', () => { hl = input.value.trim() ? 0 : -1; render(); });
  input.addEventListener('focus', render);
  input.addEventListener('blur', () => setTimeout(close, 160));
  input.addEventListener('keydown', (e) => {
    if (!list.classList.contains('open')) return;
    if (e.key === 'ArrowDown') { hl = Math.min(items.length - 1, hl + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { hl = Math.max(0, hl - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter') { if (items.length) { choose(Math.max(0, hl)); e.preventDefault(); } }
    else if (e.key === 'Escape') close();
  });
  list.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); choose(+b.dataset.i); } });
}
setupAC('fFrom', 'acFrom');
setupAC('fTo', 'acTo');

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const from = findCity(formGame, F('fFrom').value), to = findCity(formGame, F('fTo').value);
  if (!from) { toast('Ville de départ inconnue'); F('fFrom').focus(); return; }
  if (!to) { toast('Ville de destination inconnue'); F('fTo').focus(); return; }
  if (from === to || (from.name === to.name && from.code === to.code)) { toast('Départ et destination identiques'); return; }
  autoFill();
  const num = (id) => F(id).value === '' ? null : Number(F(id).value);
  const distance = num('fDist');
  if (!distance || distance <= 0) { toast('Indiquez la distance de la mission'); F('fDist').focus(); return; }
  const data = {
    game: formGame, from, to,
    fromCompany: F('fFromCo').value.trim(), toCompany: F('fToCo').value.trim(),
    cargo: F('fCargo').value.trim(), mass: num('fMass'), revenue: num('fRevenue'),
    distance, deadlineG: formTimes.fDeadline, etaG: formTimes.fEta,
    driver: F('fDriver').value.trim(), truck: F('fTruck').value.trim(), plate: F('fPlate').value.trim().toUpperCase()
  };
  // Mémorise le profil pour les prochaines fois
  profile = { ...profile, driver: data.driver, truck: data.truck, plate: data.plate, game: formGame };
  store.set('profile', profile);
  const now = Date.now();
  if (editing && isReady()) {
    Object.assign(trip, data, { demo: false });
    trip.updates = [{ t: now, rem: data.distance, pause: 0 }];
  } else if (editing && trip && trip.status !== 'delivered') {
    const pNow = progressAt(now);
    const distChanged = data.distance !== trip.distance;
    Object.assign(trip, data);
    if (distChanged) trip.updates.push({ t: now, rem: Math.round((1 - pNow) * trip.distance), pause: trip.pauseTotal });
  } else {
    trip = { v: 2, ...data, status: 'ready', startedAt: now, updates: [{ t: now, rem: distance, pause: 0 }],
      pauseTotal: 0, pausedAt: 0, deliveredAt: 0, deliveredG: null, chat: [] };
  }
  saveTrip();
  $('editor').hidden = true;
  renderAll();
});

// ---------- Sélecteur d'heure du jeu (jour de la semaine + heure) ----------
const formTimes = { fDeadline: null, fEta: null };
const ITEM_H = 44;
function setPickerField(id, v) {
  formTimes[id] = v;
  const b = $(id);
  b.textContent = v == null ? 'Aucune' : fmtGame(v);
  b.classList.toggle('is-empty', v == null);
}
$('fDeadline').onclick = () => openPicker({ title: 'Heure limite (jeu)', value: formTimes.fDeadline ?? (formTimes.fEta != null ? formTimes.fEta + 120 : null), clearable: true, onDone: (v) => setPickerField('fDeadline', v) });
$('fEta').onclick = () => openPicker({ title: 'ETA du GPS (jeu)', value: formTimes.fEta ?? (formTimes.fDeadline != null ? formTimes.fDeadline - 120 : null), clearable: true, onDone: (v) => setPickerField('fEta', v) });

const picker = { day: 0, h: 12, m: 0, onDone: null };
function buildWheel(el, count, step, kind) {
  el.innerHTML = '<div class="wheel-pad"></div>' +
    Array.from({ length: count }, (_, i) => `<div class="wheel-item" data-v="${i * step}">${String(i * step).padStart(2, '0')}</div>`).join('') +
    '<div class="wheel-pad"></div>';
  let t;
  el.onscroll = () => {
    const idx = clamp(Math.round(el.scrollTop / ITEM_H), 0, count - 1);
    picker[kind] = idx * step;
    el.querySelectorAll('.wheel-item').forEach((it, i) => it.classList.toggle('sel', i === idx));
    clearTimeout(t); t = setTimeout(updatePickerSummary, 60);
  };
  el.onclick = (e) => { const it = e.target.closest('.wheel-item'); if (it) el.scrollTo({ top: (+it.dataset.v / step) * ITEM_H, behavior: 'smooth' }); };
}
buildWheel($('wheelH'), 24, 1, 'h');
buildWheel($('wheelM'), 12, 5, 'm');
$('pickerDays').classList.add('week');
function renderDays() {
  $('pickerDays').innerHTML = GDAYS.map((d, i) =>
    `<button type="button" class="day-chip ${i === picker.day ? 'sel' : ''}" data-day="${i}"><b>${d.slice(0, 3)}</b></button>`).join('');
}
$('pickerDays').addEventListener('click', (e) => {
  const b = e.target.closest('[data-day]'); if (!b) return;
  picker.day = +b.dataset.day;
  $('pickerDays').querySelectorAll('.day-chip').forEach((c) => c.classList.toggle('sel', c === b));
  updatePickerSummary();
});
const pickerValue = () => picker.day * 1440 + picker.h * 60 + picker.m;
function updatePickerSummary() {
  $('pickerSummary').innerHTML = `${GDAYS[picker.day]} à <b>${hhmm(pickerValue())}</b> · heure du jeu`;
}
function openPicker({ title, value, clearable, onDone }) {
  const v = value == null ? 12 * 60 : ((Math.round(value / 5) * 5) % WEEK + WEEK) % WEEK;
  picker.day = Math.floor(v / 1440); picker.h = Math.floor((v % 1440) / 60); picker.m = v % 60;
  picker.onDone = onDone;
  setText('pickerTitle', title);
  $('pickerNow').hidden = true;
  $('pickerClear').hidden = !clearable;
  renderDays(); updatePickerSummary();
  $('pickerBack').hidden = false;
  $('picker').classList.add('open'); $('picker').setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => {
    $('wheelH').scrollTop = picker.h * ITEM_H; $('wheelH').onscroll();
    $('wheelM').scrollTop = (picker.m / 5) * ITEM_H; $('wheelM').onscroll();
  });
}
function closePicker() {
  $('picker').classList.remove('open'); $('picker').setAttribute('aria-hidden', 'true');
  $('pickerBack').hidden = true;
}
$('pickerBack').onclick = closePicker;
$('pickerOk').onclick = () => { picker.onDone && picker.onDone(pickerValue()); closePicker(); };
$('pickerClear').onclick = () => { picker.onDone && picker.onDone(null); closePicker(); };

// ---------- Récapitulatif avant lancement ----------
function renderReady() {
  const g = trip.game;
  setText('rdFrom', cityLabel(g, trip.from));
  setText('rdTo', cityLabel(g, trip.to));
  setText('rdSub', [trip.fromCompany, trip.toCompany].filter(Boolean).join(' → ') || `${cityRegion(g, trip.from.code)} → ${cityRegion(g, trip.to.code)}`);
  setText('rdDist', fmtDist(trip.distance, g));
  setText('rdDeadline', trip.deadlineG != null ? fmtGame(trip.deadlineG) : 'Libre');
  setText('rdEta', trip.etaG != null ? fmtGame(trip.etaG) : '—');
  setText('rdCargo', [trip.cargo || 'Cargaison', trip.mass != null ? fmtMass(trip.mass, g) : ''].filter(Boolean).join(' · '));
  setText('rdRevenue', trip.revenue != null ? fmtMoney(trip.revenue, g) : '');
  destLabelEl.innerHTML = `${esc(cityLabel(g, trip.to))}<span class="eta">${trip.etaG != null ? fmtGameTime(trip.etaG) : fmtDist(trip.distance, g)}</span>`;
}
// Animation « Confirmation de la livraison… » avant le départ
let searchTimers = [], searchRing = null;
function stopSearch() {
  searchTimers.forEach(clearTimeout); searchTimers = [];
  if (searchRing) { searchRing.remove(); searchRing = null; }
  $('sheetReady').classList.remove('searching');
  $('readySearch').hidden = true;
}
$('btnSearchCancel').onclick = stopSearch;
$('btnLaunch').onclick = () => {
  if (!isReady() || searchTimers.length) return;
  const steps = [`Contact avec ${trip.fromCompany || 'l’expéditeur'}`, 'Attribution du quai', 'Chargement de la remorque', 'Documents de transport prêts'];
  const stepEl = $('searchStep');
  stepEl.textContent = steps[0];
  $('readySearch').hidden = false;
  $('sheetReady').classList.add('searching');
  if (map) {
    const el = document.createElement('div'); el.className = 'search-ring';
    searchRing = new maplibregl.Marker({ element: el }).setLngLat([trip.from.lng, trip.from.lat]).addTo(map);
  }
  steps.slice(1).forEach((txt, i) => searchTimers.push(setTimeout(() => {
    stepEl.classList.add('fade');
    searchTimers.push(setTimeout(() => { stepEl.textContent = txt; stepEl.classList.remove('fade'); }, 250));
  }, 1100 * (i + 1))));
  searchTimers.push(setTimeout(() => { stopSearch(); startTrip(); }, 1100 * steps.length + 300));
};
function startTrip() {
  if (!isReady()) return;
  const now = Date.now();
  Object.assign(trip, { status: 'driving', startedAt: now, updates: [{ t: now, rem: trip.distance, pause: 0 }],
    pauseTotal: 0, pausedAt: 0, chat: [] });
  saveTrip();
  renderAll(false);
  toast(trip.demo ? 'Trajet test lancé 🧪' : 'C’est parti, bonne route ! 🚛');
};
$('btnReadyEdit').onclick = () => { stopSearch(); openEditor(true); };
$('btnReadyCancel').onclick = () => { stopSearch(); trip = null; saveTrip(); renderAll(); };

// ---------- Trajet test (option cachée) ----------
// Toucher 5 fois le texte « Convoy » en bas du menu pour faire apparaître « Trajet test ».
let footTaps = [];
$('drawerFoot').addEventListener('click', () => {
  const now = Date.now();
  footTaps = footTaps.filter((t) => now - t < 2500).concat(now);
  if (footTaps.length >= 5) {
    footTaps = [];
    profile.demoUnlocked = !profile.demoUnlocked;
    store.set('profile', profile);
    $('mDemo').hidden = !profile.demoUnlocked;
    toast(profile.demoUnlocked ? 'Mode test débloqué 🧪' : 'Mode test masqué');
  }
});
$('mDemo').hidden = !profile.demoUnlocked;
const DEMO = {
  cargo: ['Pièces automobiles', 'Électroménager', 'Bois de construction', 'Produits laitiers', 'Médicaments', 'Machines agricoles', 'Boissons', 'Acier en bobines', 'Fruits frais'],
  companies: {
    ets2: ['Tradeaux', 'Posped', 'Stokes', 'Kaarfor', 'ITCC', 'Transinet', 'Lisette Logistics', 'EuroGoodies', 'Wallbert', 'Sellplan'],
    ats: ['Bushnell Farms', 'Chemso', 'Coastline Mining', 'Gallon Oil', 'Sunshine Crops', 'Voltison Motors', 'Wallbert', 'Plaster & Sons']
  },
  trucks: { ets2: ['Scania S 730 · Noir', 'Volvo FH16 · Blanc', 'DAF XG+ · Rouge', 'Mercedes Actros · Argent'], ats: ['Peterbilt 389 · Chrome', 'Kenworth W900 · Bleu', 'Freightliner Cascadia · Blanc'] }
};
$('mDemo').onclick = () => {
  openDrawer(false);
  stopSearch();
  if (trip && trip.status !== 'ready' && !confirm('Remplacer la livraison en cours par un trajet test ?')) return;
  const g = profile.game || 'ets2', list = cityList(g), pick = (a) => a[Math.floor(Math.random() * a.length)];
  let a, b, km, n = 0;
  do { a = pick(list); b = pick(list); km = haversineKm(a, b); n++; } while ((a === b || km < 220 || km > 700) && n < 300);
  const distance = Math.round(km * 1.28 / (g === 'ats' ? 1.609 : 1));
  const etaG = (Math.floor(Math.random() * 7) * 1440) + (6 + Math.floor(Math.random() * 14)) * 60 + Math.floor(Math.random() * 12) * 5;
  const deadlineG = (etaG + [-25, 10, 45, 90, 150][Math.floor(Math.random() * 5)] + WEEK) % WEEK;
  trip = {
    v: 2, demo: true, game: g, from: a, to: b,
    fromCompany: pick(DEMO.companies[g]), toCompany: pick(DEMO.companies[g]), cargo: pick(DEMO.cargo),
    mass: g === 'ets2' ? 8 + Math.floor(Math.random() * 16) : 18000 + Math.floor(Math.random() * 26000),
    revenue: Math.round(distance * (g === 'ets2' ? 28 : 4.5) / 10) * 10,
    distance, deadlineG, etaG,
    driver: profile.driver || 'Alex Martin', truck: profile.truck || pick(DEMO.trucks[g]), plate: profile.plate || (g === 'ets2' ? 'CV-726-OY' : '7TRK459'),
    status: 'ready', startedAt: Date.now(), updates: [{ t: Date.now(), rem: distance, pause: 0 }],
    pauseTotal: 0, pausedAt: 0, deliveredAt: 0, deliveredG: null, chat: []
  };
  saveTrip(); renderAll();
};
// Le trajet test se met à jour tout seul toutes les 12 secondes
setInterval(() => {
  if (!trip || !trip.demo || trip.status !== 'driving') return;
  if (Date.now() - lastUpd().t < 12000) return;
  const rem = Math.max(0, Math.round(lastUpd().rem - trip.distance * (0.07 + Math.random() * 0.05)));
  if (trip.etaG != null && Math.random() < 0.4) trip.etaG = (trip.etaG + [-5, 5, 10, 15][Math.floor(Math.random() * 4)] + WEEK) % WEEK;
  if (rem <= 0) completeTrip(trip.etaG);
  else applyUpdate(rem, null, true);
}, 1000);

// ---------- Conversation avec le client ----------
let replyTimer = null, typingEl = null;
const clientName = () => trip.toCompany || 'Client';
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dockNo = () => 1 + (hashStr((trip.toCompany || '') + trip.to.name) % 14);

function chatCtx() {
  const now = Date.now(), pu = punctuality();
  const delivered = trip.status === 'delivered';
  const remain = fmtDur(remainRealMin(now));
  const etaG = delivered ? trip.deliveredG : trip.etaG;
  return {
    // « vers 14:20 » (heure du jeu) si l'ETA est connue, sinon « d'ici 12 min » (réel)
    eta: etaG != null ? `vers ${fmtGameTime(etaG)}` : `d'ici ${remain}`,
    city: cityLabel(trip.game, trip.to), company: clientName(),
    deadline: trip.deadlineG != null ? fmtGameTime(trip.deadlineG) : null,
    dock: dockNo(), remain, late: pu.late, p: progressAt(now), delivered,
    cargo: trip.cargo ? trip.cargo.toLowerCase() : 'la marchandise',
    driver: (trip.driver || '').split(' ')[0]
  };
}

// Réponses automatiques : on repère l'intention du message, puis on choisit une variante adaptée à la situation
function autoReply(text) {
  const t = norm(text), c = chatCtx();
  const has = (re) => re.test(t);
  if (has(/(accident|panne|creve|crevaison|pneu|casse|depann|souci mecanique|probleme moteur)/)) return pickOne([
    'Oh mince ! Vous allez bien ? 🙏 Prenez le temps qu’il faut, la sécurité passe avant tout.',
    'Merci de nous prévenir. Tenez-nous au courant quand vous pouvez repartir, on adapte le planning de notre côté.',
    'Aïe… Rien de grave j’espère ? On garde votre créneau au chaud, dites-nous quand vous repartez.'
  ]);
  if (has(/(retard|bouchon|embouteill|trafic|circulation|ralenti|travaux|douane|ferry|bloque|neige|meteo|police|controle)/)) {
    if (c.late > 0) return pickOne([
      `Merci de prévenir. Avec une arrivée ${c.eta}, vous dépasserez le créneau de ${c.deadline}. Je préviens le quai, pas de panique.`,
      `D’accord, on décale votre créneau. L’équipe vous attendra ${c.eta} à ${c.city}.`,
      `Bien noté. Le créneau de ${c.deadline} sera dépassé, mais on s’organise. Roulez prudemment !`
    ]);
    if (c.deadline) return pickOne([
      `Pas de souci, vous restez dans les temps pour le créneau de ${c.deadline}. Arrivée estimée ${c.eta} 👍`,
      `Merci de l’info ! Ça passe encore avant ${c.deadline}, pas de stress.`,
      `Aucun problème, on vous attend ${c.eta}. Le quai est ouvert jusqu’à ${c.deadline}.`
    ]);
    return pickOne([
      `Merci de prévenir, on vous attend ${c.eta}.`,
      'Pas de souci, prenez votre temps. Prudence sur la route !',
      `C’est noté, merci ! Arrivée estimée ${c.eta} alors.`
    ]);
  }
  if (has(/(pause|repos|dormir|sieste|manger|dejeuner|diner|cafe|station|essence|gasoil|carburant|plein)/)) return pickOne([
    `Bonne pause ! On vous attend ${c.eta}.`,
    `Profitez-en, c’est important de se reposer. À tout à l’heure à ${c.city} !`,
    'Pas de problème, bonne pause 😊 Tenez-nous au courant quand vous repartez.'
  ]);
  if (has(/(je suis (arrive|la|sur place|devant|a l'entree|au portail)|suis arrive|sur place|devant (le|la|l'|chez|vos|votre)|a l'entree|au portail)/)) {
    if (c.delivered || c.p > 0.85) return pickOne([
      `Parfait, bienvenue chez ${c.company} ! Présentez-vous au quai ${c.dock}, on s’occupe du déchargement.`,
      `Super, on vous a vu arriver 👋 Quai ${c.dock}, reculez dès que le feu passe au vert.`,
      `Top ! Garez-vous au quai ${c.dock}, un cariste arrive tout de suite.`
    ]);
    return `Déjà ? 😄 Notre suivi vous indique encore ${c.remain} de route. Vous êtes sûr d’être au bon endroit ?`;
  }
  if (has(/(bientot|dans \d+|d'ici \d+|j'arrive|presque|plus que|\d+ ?min|\d+ ?km|tout pres|proche)/)) return pickOne([
    `Top, on prépare le quai ${c.dock}. À tout de suite !`,
    'Bien reçu, l’équipe de déchargement est prévenue 👍',
    `Parfait ! Quai ${c.dock}, on vous attend.`
  ]);
  if (has(/(quai|garer|stationn|parking|adresse|entree|portail|ou (dois|faut)|me presenter|acces|gps)/)) return pickOne([
    `Présentez-vous à l’accueil poids lourds, puis au quai ${c.dock}. Entrée par le portail principal.`,
    `Quai ${c.dock}. Il y a un parking camions juste à gauche de l’entrée si vous devez patienter.`,
    `Suivez le fléchage « Livraisons », c’est le quai ${c.dock}. Gilet obligatoire sur le site 🦺`
  ]);
  if (has(/(ferme|ouvert|horaire|jusqu'a quelle|quelle heure|a quelle heure)/)) return c.deadline
    ? `Le quai est ouvert jusqu’à ${c.deadline}. Votre arrivée estimée : ${c.eta}.`
    : `On réceptionne jusqu’à 22:00, vous avez de la marge. Arrivée estimée ${c.eta}.`;
  if (has(/(marchandise|cargaison|palette|colis|chargement|remorque|bon de livraison|cmr|documents?)/)) return pickOne([
    `Oui, ${c.cargo} est bien attendue. Pensez au bon de livraison signé 📄`,
    'Tout est prêt pour la réception. Gardez la CMR à portée de main, merci !'
  ]);
  if (has(/(merci|super|parfait|top|genial|cool|ok\b|d'accord|ca marche)/)) return pickOne([
    'Avec plaisir ! Bonne route 🚛', 'Merci à vous, à tout à l’heure.', 'Parfait 👍'
  ]);
  if (has(/(bonjour|salut|hello|bonsoir|coucou|hey)/)) return pickOne([
    `Bonjour ! Tout se passe bien sur la route ? On vous attend ${c.eta}.`,
    `Bonjour${c.driver ? ' ' + c.driver : ''} 👋 Ici ${c.company}. Que puis-je faire pour vous ?`
  ]);
  if (has(/(en route|parti|depart|roule|a l'heure|dans les temps|tout va bien|ca roule)/)) return pickOne([
    `Parfait, merci ! On suit votre camion, arrivée prévue ${c.eta}.`,
    `Super, bonne route ! On vous attend à ${c.city}.`
  ]);
  return pickOne([
    `Bien noté, merci. On vous attend ${c.eta} à ${c.city}.`,
    'D’accord ! N’hésitez pas si besoin, bonne route.',
    `Reçu 👍 Le quai ${c.dock} vous sera réservé.`
  ]);
}

function quickReplies() {
  const c = chatCtx();
  const mins = Math.max(5, Math.round(remainRealMin() / 5) * 5);
  const soon = mins < 60 ? `J'arrive dans ${mins} min` : `J'arrive ${c.eta}`;
  return c.delivered
    ? ['Je suis arrivé', 'Où dois-je me présenter ?', 'Merci, bonne journée !']
    : ['Je suis en route 🚛', 'J’aurai du retard', soon, 'Je fais une pause', 'Je suis arrivé', 'Où dois-je me présenter ?'];
}

function renderChat() {
  const body = $('chatBody');
  const msgs = trip.chat || [];
  const d0 = msgs[0]?.t || Date.now();
  const dayLbl = new Date(d0).toDateString() === new Date().toDateString() ? "Aujourd'hui" : new Date(d0).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  let html = `<div class="chat-day">${esc(dayLbl)}</div>`;
  msgs.forEach((m, i) => {
    html += `<div class="bubble ${m.from}">${esc(m.text)}</div>`;
    const next = msgs[i + 1];
    if (!next || next.from !== m.from || next.t - m.t > 5 * MIN) html += `<div class="bubble-time ${m.from}">${fmtTime(m.t)}</div>`;
  });
  body.innerHTML = html;
  if (typingEl) body.appendChild(typingEl);
  body.scrollTop = body.scrollHeight;
  $('chatQuick').innerHTML = quickReplies().map((q) => `<button type="button" class="chip">${esc(q)}</button>`).join('');
}

function openChat() {
  if (!trip) return;
  trip.chat = trip.chat || [];
  if (!trip.chat.length) {
    const c = chatCtx();
    trip.chat.push({ from: 'them', t: Math.min(Date.now(), Math.max(trip.startedAt, Date.now() - 60000)),
      text: `Bonjour${c.driver ? ' ' + c.driver : ''} ! Ici ${c.company}. Nous attendons votre livraison${trip.cargo ? ' de ' + c.cargo : ''} ${c.eta}. Bonne route ! 🚛` });
  }
  trip.unread = false; saveTrip(); updateUnread();
  setText('chatName', clientName());
  setText('chatAvatar', initials(clientName()));
  setText('chatSub', `Destinataire · ${cityLabel(trip.game, trip.to)}`);
  renderChat();
  $('chat').hidden = false;
}
function updateUnread() { $('unreadDot').hidden = !(trip && trip.unread); }

function sendChat(text) {
  text = text.trim();
  if (!text || !trip) return;
  trip.chat.push({ from: 'me', text, t: Date.now() });
  saveTrip(); renderChat();
  clearTimeout(replyTimer);
  const answer = autoReply(text);
  const forTrip = trip;
  replyTimer = setTimeout(() => {
    typingEl = el('bubble them typing', '<i></i><i></i><i></i>');
    if (!$('chat').hidden) renderChat();
    replyTimer = setTimeout(() => {
      typingEl = null;
      if (trip !== forTrip) return;
      trip.chat.push({ from: 'them', text: answer, t: Date.now() });
      if ($('chat').hidden) { trip.unread = true; toast(`💬 ${clientName()} vous a répondu`); }
      saveTrip(); updateUnread();
      if (!$('chat').hidden) renderChat();
    }, 900 + Math.min(2600, answer.length * 22));
  }, 600);
}
$('chatForm').addEventListener('submit', (e) => { e.preventDefault(); sendChat($('chatText').value); $('chatText').value = ''; });
$('chatQuick').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) sendChat(b.textContent); });

// ---------- Démarrage ----------
paintIcons();
(function boot() {
  const m = location.hash.match(/#d=([\w-]+)/);
  if (m) {
    try {
      const t = decodeTrip(m[1]);
      if (t && t.v === 2 && t.from && t.to) { trip = { chat: [], ...t }; saveTrip(); }
    } catch { toast('Lien de suivi invalide'); }
    window.history.replaceState(null, '', location.pathname + location.search);
  }
  if (trip && trip.status === 'delivered') {
    // reçu non validé lors de la dernière visite
    setTimeout(showReceipt, 400);
  }
  applyTheme();
  renderAll(false);
  map.once('load', () => {
    requestAnimationFrame(() => { measureSheet(); if (trip) fitRoute(false); });
  });
  document.fonts && document.fonts.ready.then(() => measureSheet());
})();

})();
