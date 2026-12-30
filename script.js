const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter', // backup
];

// tags: words in OpenStreetMap "cuisine"; name: words in the place name; kinds: place types that usually sell it
const CRAVINGS = {
  coffee: { group: 'Drinks', icon: '☕', label: 'Coffee', tags: /coffee/, name: /coffee|espresso|roaster|brew/i, kinds: [] },
  chai: { group: 'Drinks', icon: '🫖', label: 'Chai', tags: /(^|;) ?tea\b|chai/, name: /\bchai|\btea\b|chaayos/i, kinds: [] },
  shake: { group: 'Drinks', icon: '🥤', label: 'Shakes', tags: /milk_?shake/, name: /shake/i, kinds: [] },
  juice: { group: 'Drinks', icon: '🧃', label: 'Juice & smoothies', tags: /juice|smoothie/, name: /juice|smoothie/i, kinds: [] },
  bubbletea: { group: 'Drinks', icon: '🧋', label: 'Bubble tea', tags: /bubble_tea/, name: /bubble ?tea|boba/i, kinds: [] },
  cake: { group: 'Sweet', icon: '🍰', label: 'Cake & pastry', tags: /(^|;) ?(cake|dessert|pastry)/, name: /\bcake|patisserie|bakery|bakers|dessert/i, kinds: ['bakery', 'pastry'] },
  icecream: { group: 'Sweet', icon: '🍨', label: 'Ice cream', tags: /ice_cream|gelato/, name: /ice ?cream|gelato|creamery|\bamul\b/i, kinds: ['ice_cream'] },
  donut: { group: 'Sweet', icon: '🍩', label: 'Donuts', tags: /donut|doughnut/, name: /donut|doughnut|dunkin/i, kinds: [] },
  waffle: { group: 'Sweet', icon: '🧇', label: 'Waffles & pancakes', tags: /waffle|pancake|crepe/, name: /waffle|pancake|cr[eê]pe/i, kinds: [] },
  sweets: { group: 'Sweet', icon: '🍬', label: 'Indian sweets', tags: /sweets/, name: /sweets|mithai|haldiram/i, kinds: [] },
  pizza: { group: 'Snacks', icon: '🍕', label: 'Pizza', tags: /pizza/, name: /pizz/i, kinds: [] },
  burger: { group: 'Snacks', icon: '🍔', label: 'Burger', tags: /burger/, name: /burger|mcdonald/i, kinds: [] },
  sandwich: { group: 'Snacks', icon: '🥪', label: 'Sandwich', tags: /sandwich/, name: /sandwich|\bsubway\b/i, kinds: [] },
  momos: { group: 'Snacks', icon: '🥟', label: 'Momos', tags: /momo|dumpling/, name: /momo/i, kinds: [] },
  rolls: { group: 'Snacks', icon: '🌯', label: 'Rolls & wraps', tags: /kebab|wrap/, name: /\brolls?\b|\bwraps?\b|kathi/i, kinds: [] },
  chaat: { group: 'Snacks', icon: '🥘', label: 'Chaat & street food', tags: /chaat|street_food/, name: /chaat|golgappa/i, kinds: [] },
  pasta: { group: 'Meals', icon: '🍝', label: 'Pasta', tags: /pasta|italian/, name: /pasta/i, kinds: [] },
  chinese: { group: 'Meals', icon: '🍜', label: 'Noodles & Chinese', tags: /chinese|noodle|asian/, name: /chinese|noodle|chowmein|wok/i, kinds: [] },
  southindian: { group: 'Meals', icon: '🥞', label: 'South Indian', tags: /south_indian|dosa/, name: /dosa|idli|south ?indian|sagar ratna/i, kinds: [] },
  biryani: { group: 'Meals', icon: '🍛', label: 'Biryani', tags: /biryani/, name: /biryani/i, kinds: [] },
};

// Higher score = stronger evidence that this place serves the item
function matchCraving(cafe, key) {
  const c = CRAVINGS[key];
  if (c.tags.test(cafe.cuisine || '')) return { score: 3, why: `Listed as serving ${c.label.toLowerCase()}` };
  if (c.name.test(cafe.name)) return { score: 2, why: 'The name suggests it' };
  if (c.kinds.includes(cafe.kind)) return { score: 1, why: cafe.kind === 'ice_cream' ? 'It is an ice cream shop' : 'It is a bakery' };
  return null;
}

const $ = (selector) => document.querySelector(selector);
const listEl = $('#list');
const statusEl = $('#status');

const map = L.map('map', { scrollWheelZoom: false }).setView([28.6139, 77.209], 12); // New Delhi
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  referrerPolicy: 'strict-origin-when-cross-origin',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);
const markerLayer = L.layerGroup().addTo(map);

let origin = null;   // { lat, lon }
let cafes = [];
let radius = 5000;      // metres; widens to 10 km when there are few cafes
let accuracyCircle = null;
let requestId = 0;   // lets us ignore out-of-date responses
const filters = new Set();
let craving = null;
const cache = new Map();
let saved = loadSaved(); // Map of id -> cafe, so saved cafes show even without a search
let youMarker = null;
let note = '';           // extra hint shown after results
let loading = false;

function loadSaved() {
  try { return new Map(JSON.parse(localStorage.getItem('savedCafeList')) || []); }
  catch { return new Map(); }
}
function storeSaved() {
  try { localStorage.setItem('savedCafeList', JSON.stringify([...saved])); } catch { /* storage blocked */ }
}

const CUP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/></svg>';
const cupIcon = L.divIcon({ className: 'pin cafe', html: CUP, iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -16] });
const youIcon = L.divIcon({ className: 'pin you', html: 'You', iconSize: [34, 34], iconAnchor: [17, 17] });

// Set the search centre from GPS, area search, a map click or dragging the pin
function setOrigin(lat, lon, hint = '') {
  origin = { lat, lon };
  note = hint;
  if (filters.has('saved')) toggleFilter('saved');
  findCafes();
  showAccuracy(null);
}

// Straight-line distance in metres (haversine formula)
function distance(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
const formatDistance = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

async function queryOverpass(query) {
  for (const url of OVERPASS_SERVERS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      // A "remark" with no results means the server gave up part-way
      if (data.remark && !data.elements.length) continue;
      return data.elements;
    } catch { /* try the next server */ }
  }
  throw new Error('Cafe servers are busy');
}

function toCafe(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  return {
    id: `${el.type}/${el.id}`,
    name: t.name || t['name:en'] || 'Unnamed spot',
    kind: t.amenity || t.shop, // 'cafe', 'restaurant', 'bakery' and so on
    cuisine: t.cuisine || '',
    lat, lon,
    address: [t['addr:housenumber'], t['addr:street'], t['addr:suburb']].filter(Boolean).join(', '),
    hours: t.opening_hours || '',
    wifi: ['wlan', 'yes', 'wifi'].includes(t.internet_access),
    outdoor: t.outdoor_seating === 'yes',
    takeaway: ['yes', 'only'].includes(t.takeaway),
  };
}

async function findCafes() {
  if (!origin) return;
  const id = ++requestId;
  const { lat, lon } = origin;
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;

  cafes = [];
  loading = true;
  render();

  youMarker?.remove();
  youMarker = L.marker([lat, lon], { icon: youIcon, draggable: true, zIndexOffset: -100 }).addTo(map);
  youMarker.on('dragend', () => {
    const p = youMarker.getLatLng();
    setOrigin(p.lat, p.lng);
  });
  map.setView([lat, lon], 13, { animate: false });

  try {
    if (!cache.has(key)) {
      let found = await queryNearby(lat, lon, 5000);
      let used = 5000;
      if (found.filter((el) => el.tags?.amenity === 'cafe').length < 10) {
        if (id !== requestId) return;
        statusEl.textContent = 'Few cafes close by, looking up to 10 km…';
        try { found = await queryNearby(lat, lon, 10000); used = 10000; }
        catch { /* keep the 5 km results */ }
      }
      cache.set(key, { found, used });
    }
    if (id !== requestId) return;
    const result = cache.get(key);
    radius = result.used;
    cafes = result.found.map(toCafe);
    loading = false;
    render();
  } catch {
    if (id !== requestId) return;
    loading = false;
    cafes = [];
    statusEl.textContent = 'The free cafe servers are busy. Wait a minute, then search or click the map again.';
  }
}

function queryNearby(lat, lon, metres) {
  const near = `(around:${metres},${lat},${lon})`;
  // One request covers every craving, so switching cravings costs no extra API calls
  return queryOverpass(`[out:json][timeout:25];(nwr["amenity"~"^(cafe|ice_cream|fast_food|restaurant)$"]${near};nwr["shop"~"^(bakery|pastry)$"]${near};);out center tags;`);
}

function render() {
  const savedView = filters.has('saved');
  // Without a craving, show cafes only; with one, rank everything that matches it
  let source = savedView ? [...saved.values()] : cafes;
  let fallback = false;
  if (craving) {
    const hits = source
      .map((c) => ({ ...c, match: matchCraving(c, craving) }))
      .filter((c) => c.match);
    fallback = !hits.length && !savedView && source.length > 0;
    source = fallback ? source.filter((c) => c.kind === 'cafe') : hits;
  } else if (!savedView) {
    source = source.filter((c) => c.kind === 'cafe');
  }
  const shown = source
    .filter((c) => [...filters].every((f) => f === 'saved' || c[f]))
    .map((c) => ({ ...c, distance: origin ? distance(origin, c) : null }))
    .sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0) || (a.distance ?? 0) - (b.distance ?? 0));
  if (shown[0]?.match) shown[0].top = true;
  const total = shown.length;
  shown.splice(50); // keep the page fast in busy areas

  // Show how many results each filter would match
  document.querySelectorAll('#features button').forEach((b) => {
    const f = b.dataset.filter;
    const count = f === 'saved' ? saved.size : source.filter((c) => c[f]).length;
    b.textContent = source.length || f === 'saved' ? `${b.dataset.label} (${count})` : b.dataset.label;
  });

  listEl.replaceChildren();
  markerLayer.clearLayers();
  shown.forEach(addCafe);
  if (savedView && shown.length) {
    map.fitBounds(shown.map((c) => [c.lat, c.lon]), { maxZoom: 15, padding: [30, 30], animate: false });
  }

  const plural = `${shown.length} ${craving ? 'place' : 'cafe'}${shown.length === 1 ? '' : 's'}`;
  if (savedView) statusEl.textContent = shown.length ? `${plural} saved` : 'No saved places match. Tap ♡ Save on one, or clear the craving.';
  else if (loading) statusEl.textContent = 'Brewing your results…';
  else if (!origin) statusEl.textContent = craving
    ? `${CRAVINGS[craving].label} it is. Now use your location or search an area.`
    : 'Use your location, search an area, or click the map.';
  else if (!source.length) statusEl.textContent = 'Nothing is mapped within 10 km. Check that the "You" pin is in the right place.';
  else if (!shown.length) statusEl.textContent = 'No cafe here lists that feature on OpenStreetMap. Turn the filter off to see more.';
  else if (fallback) statusEl.textContent = `No place nearby is tagged for ${CRAVINGS[craving].label.toLowerCase()}. Showing nearest cafes, so check the menu first.`;
  else if (total > shown.length) statusEl.textContent = `Showing the top ${shown.length} of ${total}. ${note}`;
  else statusEl.textContent = `${plural} within ${radius / 1000} km, ${craving ? 'best match' : 'nearest'} first. ${note}`;
}

// textContent (not innerHTML) keeps public map data from injecting HTML
function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function addCafe(cafe) {
  const card = make('li', 'card');
  card.tabIndex = 0;

  const top = make('div', 'row');
  top.append(make('h2', '', cafe.name));
  if (cafe.distance !== null) top.append(make('span', 'distance', formatDistance(cafe.distance)));
  card.append(top);
  if (cafe.match) card.append(make('p', 'match', `${cafe.top ? '⭐ Top pick · ' : ''}${cafe.match.why}`));
  if (cafe.address) card.append(make('p', 'meta', cafe.address));
  if (cafe.hours) card.append(make('p', 'meta', `Hours: ${cafe.hours}`));

  const tags = [cafe.wifi && 'Wi-Fi', cafe.outdoor && 'Outdoor seating', cafe.takeaway && 'Takeaway'].filter(Boolean);
  if (tags.length) card.append(make('p', 'meta', tags.join(' · ')));

  const actions = make('div', 'actions');
  const link = (text, href) => {
    const el = make('a', '', text);
    el.href = href;
    el.target = '_blank';
    el.rel = 'noopener';
    return el;
  };
  const spot = `${cafe.lat},${cafe.lon}`;
  const named = !cafe.name.startsWith('Unnamed');
  // Coordinates alone get labelled with the nearest building, so search by name near the pin
  if (named) {
    actions.append(link('Google Maps',
      `https://www.google.com/maps/search/${encodeURIComponent(cafe.name)}/@${spot},18z`));
  }
  actions.append(link('Route to pin', `https://www.google.com/maps/dir/?api=1&destination=${spot}`));

  const save = make('button', '', saved.has(cafe.id) ? '♥ Saved' : '♡ Save');
  save.type = 'button';
  save.setAttribute('aria-pressed', saved.has(cafe.id));
  save.addEventListener('click', () => {
    saved.has(cafe.id) ? saved.delete(cafe.id) : saved.set(cafe.id, cafe);
    storeSaved();
    render();
  });
  actions.append(save);
  card.append(actions);
  const wrong = link('Wrong location? Report it', `https://www.openstreetmap.org/note/new#map=19/${cafe.lat}/${cafe.lon}`);
  wrong.className = 'wrong';
  card.append(wrong);

  // Places that match the craving show that food; everything else keeps the coffee cup
  const icon = cafe.match
    ? L.divIcon({ className: 'pin food', html: CRAVINGS[craving].icon, iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -17] })
    : cupIcon;
  const marker = L.marker([cafe.lat, cafe.lon], { icon, title: cafe.name });
  marker.bindPopup(make('strong', '', cafe.name)).addTo(markerLayer);

  const select = () => {
    document.querySelector('.card.active')?.classList.remove('active');
    card.classList.add('active');
  };
  const focus = (event) => {
    if (event.target.closest('a, button')) return;
    select();
    $('.map-box').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    map.setView([cafe.lat, cafe.lon], 17, { animate: false });
    marker.openPopup();
  };
  card.addEventListener('click', focus);
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter') focus(e); });
  marker.on('click', () => { select(); card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });

  listEl.append(card);
}

// The first reading is often rough, so watch for up to 12 s and keep the most accurate one
function bestPosition() {
  return new Promise((resolve, reject) => {
    let best = null;
    let lastError = null;
    let watch = null;
    const finish = () => {
      clearTimeout(timer);
      navigator.geolocation.clearWatch(watch);
      if (best) resolve(best);
      else reject(lastError || { code: 3 });
    };
    const timer = setTimeout(finish, 12000);
    watch = navigator.geolocation.watchPosition(
      (position) => {
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        statusEl.textContent = `Finding you… accurate to about ${formatDistance(best.coords.accuracy)}`;
        if (best.coords.accuracy <= 100) finish();
      },
      (error) => {
        lastError = error;
        if (error.code === 1) finish(); // permission denied, waiting won't help
      },
      { enableHighAccuracy: true, maximumAge: 0 },
    );
  });
}

function showAccuracy(metres) {
  accuracyCircle?.remove();
  accuracyCircle = null;
  $('#spot').hidden = false;
  if (metres === null) {
    $('#accuracy').textContent = 'Spot set by you.';
    return;
  }
  accuracyCircle = L.circle([origin.lat, origin.lon], { radius: metres, color: '#2f6fd6', weight: 1, fillOpacity: .08, interactive: false }).addTo(map);
  $('#accuracy').textContent = metres > 500
    ? `⚠️ Your device is only accurate to ${formatDistance(metres)}. Drag the "You" pin or type your area, then save it.`
    : `Accurate to about ${formatDistance(metres)}.`;
}

$('#locate').addEventListener('click', async () => {
  if (!navigator.geolocation) {
    statusEl.textContent = 'Your browser has no location support. Search an area or click the map.';
    return;
  }
  const button = $('#locate');
  const before = requestId;
  button.disabled = true;
  statusEl.textContent = 'Finding you…';

  try {
    const { latitude, longitude, accuracy } = (await bestPosition()).coords;
    if (requestId !== before) return; // the user chose another spot meanwhile
    setOrigin(latitude, longitude);
    showAccuracy(accuracy);
  } catch (error) {
    if (requestId !== before) return;
    const reasons = {
      1: 'Location is blocked. Click the icon left of the address bar, allow Location, then reload.',
      2: 'Your device could not find a position. Turn on location services (Windows: Settings > Privacy & security > Location).',
      3: 'Finding your location took too long.',
    };
    statusEl.textContent = `${reasons[error.code] || 'Location failed.'} You can also click your spot on the map.`;
  } finally {
    button.disabled = false;
  }
});

function loadSpot() {
  try {
    const spot = JSON.parse(localStorage.getItem('mySpot'));
    return Number.isFinite(spot?.lat) && Number.isFinite(spot?.lon) ? spot : null;
  } catch { return null; }
}

$('#save-spot').addEventListener('click', () => {
  try {
    localStorage.setItem('mySpot', JSON.stringify(origin));
    $('#accuracy').textContent = 'Saved. The app will start here next time.';
    $('#forget-spot').hidden = false;
  } catch {
    $('#accuracy').textContent = 'Your browser blocked saving.';
  }
});

$('#forget-spot').addEventListener('click', () => {
  try { localStorage.removeItem('mySpot'); } catch { /* storage blocked */ }
  $('#forget-spot').hidden = true;
  $('#accuracy').textContent = 'Saved spot removed.';
});

map.on('click', (event) => {
  const { lat, lng } = event.latlng.wrap();
  setOrigin(lat, lng);
});

$('#toggle-map').addEventListener('click', () => {
  const el = $('#map');
  el.hidden = !el.hidden;
  $('#toggle-map').textContent = el.hidden ? 'Show map' : 'Hide map';
  if (!el.hidden) map.invalidateSize();
});

// Nominatim's policy: search only on submit (no autocomplete), max 1 request per second
let lastGeocode = 0;
$('#search').addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = $('#place').value.trim();
  if (!text || Date.now() - lastGeocode < 1100) return;
  lastGeocode = Date.now();
  const before = requestId;
  statusEl.textContent = 'Looking up that area…';

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(text)}`);
    if (!res.ok) throw new Error(res.status);
    const [hit] = await res.json();
    if (requestId !== before) return;
    if (!hit) {
      statusEl.textContent = 'Area not found. Add the city name and try again.';
      return;
    }
    setOrigin(Number(hit.lat), Number(hit.lon), `Distances are from ${hit.name || text}.`);
  } catch {
    if (requestId === before) statusEl.textContent = 'Area search failed. Check your connection and try again.';
  }
});

function toggleFilter(name) {
  filters.has(name) ? filters.delete(name) : filters.add(name);
  $(`#features [data-filter="${name}"]`).setAttribute('aria-pressed', filters.has(name));
}

$('#features').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  toggleFilter(button.dataset.filter);
  render();
  if (!origin && !filters.has('saved') && filters.size) {
    statusEl.textContent = 'Filter is on. Now use your location or search an area.';
  }
});

// Fill the dropdown, grouped by type
const groups = {};
Object.entries(CRAVINGS).forEach(([key, c]) => {
  if (!groups[c.group]) {
    groups[c.group] = make('optgroup');
    groups[c.group].label = c.group;
    $('#craving').append(groups[c.group]);
  }
  const option = make('option', '', `${c.icon} ${c.label}`);
  option.value = key;
  groups[c.group].append(option);
});
$('#craving').value = ''; // browsers can restore the old choice on reload
$('#craving').addEventListener('change', (event) => {
  craving = event.target.value || null;
  render();
});

render();
const home = loadSpot();
if (home) {
  $('#forget-spot').hidden = false;
  setOrigin(home.lat, home.lon, 'Using your saved spot.');
}

if (location.protocol === 'file:') {
  statusEl.textContent = 'Open this with a local server (VS Code Live Server), or the map tiles will be blocked.';
}
