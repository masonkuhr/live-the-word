(function () {
"use strict";
// Koinōnia waitlist (Mason, Jan 1, 2027). Built from the approved design. Private link for now: no link on the home page, not in the sitemap.
var SUPABASE_URL = "https://npgjqtqdvwtkgxmuppfv.supabase.co";
var SUPABASE_KEY = "sb_publishable_L99wOYDyGsMpA7AHfgM1gw_sXEdnebe"; // public key; the server function checks everything
// Same lists as the quizzes. Keep in step with public/quiz/index.html and lib/content.ts.
var ASK = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE","IS","LI","NO","GB","CH","CA","AU"];
var FREE = ["AF","BF","BI","CF","TD","CD","ER","ET","GM","GW","KP","LR","MG","MW","ML","MZ","NE","RW","SL","SO","SS","SD","SY","TG","UG","YE","AO","BD","BJ","BT","BO","CV","KH","CM","KM","CG","CI","DJ","EG","SZ","GH","GN","HT","HN","IN","JO","KE","KI","KG","LA","LB","LS","MR","FM","MN","MA","MM","NP","NI","NG","PK","PG","PH","WS","ST","SN","SB","LK","TJ","TZ","TL","TN","UZ","VU","VN","PS","ZM","ZW"];
let CITIES = [['Tampa',27.9,-82.5],['Orlando',28.5,-81.4],['Miami',25.8,-80.2],['Jacksonville',30.3,-81.7],['Atlanta',33.7,-84.4],['Charlotte',35.2,-80.8],['Raleigh',35.8,-78.6],['Nashville',36.2,-86.8],['Knoxville',36,-83.9],['Birmingham',33.5,-86.8],['New Orleans',30,-90.1],['Houston',29.8,-95.4],['Austin',30.3,-97.7],['San Antonio',29.4,-98.5],['Dallas',32.8,-96.8],['Oklahoma City',35.5,-97.5],['Tulsa',36.2,-96],['Kansas City',39.1,-94.6],['St. Louis',38.6,-90.2],['Chicago',41.9,-87.6],['Indianapolis',39.8,-86.2],['Columbus',40,-83],['Detroit',42.3,-83],['Minneapolis',45,-93.3],['New York',40.7,-74],['Philadelphia',40,-75.2],['Washington, DC',38.9,-77],['Boston',42.4,-71.1],['Denver',39.7,-105],['Colorado Springs',38.8,-104.8],['Salt Lake City',40.8,-111.9],['Boise',43.6,-116.2],['Phoenix',33.4,-112.1],['Las Vegas',36.2,-115.1],['San Diego',32.7,-117.2],['Los Angeles',34,-118.2],['San Francisco',37.8,-122.4],['Redding',40.6,-122.4],['Portland',45.5,-122.7],['Seattle',47.6,-122.3]].map((c) => ({ n: c[0], lat: c[1], lon: c[2] }));
let LINKS = [['Tampa','Nashville'],['Dallas','Atlanta'],['New York','Chicago'],['Los Angeles','Seattle'],['Houston','Denver'],['Phoenix','Dallas'],['Charlotte','New York'],['Denver','Seattle']];
const BUILD = ['A business','A ministry','A family','A creative work','A nonprofit','A career','Still figuring it out'];
const WANT = ['Accountability','Prayer partners','Friendship','A mentor','Someone to mentor','People to build with','A workout crew'];

var $ = function (id) { return document.getElementById(id); };
var started = Date.now(), country = null, busy = false;
var invitedBy = (/[?&]i=([a-z0-9]{8})\b/.exec(location.search) || [])[1] || null;
var st = { step: 0, build: [], want: [] };

// ---------- The globe (same drawing as the design) ----------
function Globe(canvas) {
  this.globe = canvas; this.baseRot = 1.55; this.baseTilt = 0.5; this.rot = 1.55; this.tilt = 0.5; this.zoom = 1; this.target = null; this.drag = null; this.home = null;
  this.byName = {}; for (var i = 0; i < CITIES.length; i++) this.byName[CITIES[i].n] = CITIES[i];
  var self = this;
  this.mq = window.matchMedia("(prefers-reduced-motion: reduce)"); this.still = this.mq.matches;
  if (this.mq.addEventListener) this.mq.addEventListener("change", function () { self.still = self.mq.matches; });
  this.last = performance.now();
  var loop = function (t) { self.frame(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  canvas.addEventListener("pointerdown", function (e) { self.drag = { x: e.clientX, r: self.rot }; self.target = null; });
  canvas.addEventListener("pointermove", function (e) { if (self.drag) self.rot = self.drag.r + (e.clientX - self.drag.x) / (210 * self.zoom); });
  var up = function () { if (!self.drag) return; self.drag = null; var h = self.home; if (h) self.fly(h); else self.target = { rot: self.baseRot + Math.sin(performance.now() / 9000) * 0.28 / Math.pow(self.baseZoom || 1, 1.5), tilt: self.baseTilt, zoom: self.baseZoom || 1 }; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointerleave", up);
}
Globe.prototype = {
v3: function (lat, lon) { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)]; },
rotv: function (v) { const cr = this.cr, sr = this.sr, x = v[0] * cr + v[2] * sr, z = -v[0] * sr + v[2] * cr; return [x, v[1] * this.ct - z * this.st, v[1] * this.st + z * this.ct]; },
fly: function (c) { this.home = c; this.target = { rot: -c.lon * Math.PI / 180, tilt: c.lat * Math.PI / 180 - 0.06, zoom: 1.75 }; if (this.still) { this.rot = this.target.rot; this.tilt = this.target.tilt; this.zoom = this.target.zoom; this.target = null; } },
frame: function (t) {
const dt = Math.min(50, t - this.last); this.last = t;
const c = this.globe; if (!c) return;
const b = c.getBoundingClientRect(); if (b.bottom < -50 || b.top > window.innerHeight + 50) return;
if (this.target) {
const k = 1 - Math.pow(0.93, dt / 16); let d = this.target.rot - this.rot; d = Math.atan2(Math.sin(d), Math.cos(d));
this.rot += d * k; this.tilt += (this.target.tilt - this.tilt) * k; this.zoom += (this.target.zoom - this.zoom) * k;
if (Math.abs(d) < 0.002 && Math.abs(this.target.zoom - this.zoom) < 0.004) this.target = null;
} else if (!this.still && !this.drag && !this.home) this.rot = this.baseRot + Math.sin(t / 9000) * 0.28 / Math.pow(this.baseZoom || 1, 1.5);
const w = Math.round(c.offsetWidth * 1.5), h = Math.round(c.offsetHeight * 1.5);
if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
this.draw(c, t);
},
draw: function (c, t) {
this.cr = Math.cos(this.rot); this.sr = Math.sin(this.rot); this.ct = Math.cos(this.tilt); this.st = Math.sin(this.tilt);
const x = c.getContext('2d'), W = c.width, H = c.height, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.43 * this.zoom, S = (v) => [cx + v[0] * R, cy - v[1] * R];
x.clearRect(0, 0, W, H);
const edge = Math.min(W, H) * 0.5, lens = Math.min(R, edge * 0.94);
x.save();
const halo = x.createRadialGradient(cx, cy, lens * 0.9, cx, cy, edge);
halo.addColorStop(0, 'rgba(235,196,110,0.55)'); halo.addColorStop(1, 'rgba(246,240,228,0)'); x.fillStyle = halo; x.beginPath(); x.arc(cx, cy, edge, 0, 7); x.fill();
x.beginPath(); x.arc(cx, cy, lens, 0, 7); x.clip();
const sea = x.createRadialGradient(cx - lens * 0.35, cy - lens * 0.45, lens * 0.05, cx, cy, lens); sea.addColorStop(0, '#FAF6EA'); sea.addColorStop(0.65, '#E9E7D8'); sea.addColorStop(1, '#D2D5C4'); x.fillStyle = sea; x.fillRect(0, 0, W, H);
for (const f of (window.KWORLD || [])) {
x.beginPath(); let any = false;
for (const r of f.r) {
let front = false; const pts = [];
for (let i = 0; i < r.length; i += 2) { const v = this.rotv(this.v3(r[i + 1] / 10, r[i] / 10)); if (v[2] > 0) front = true; else { const m = Math.hypot(v[0], v[1]) || 1; v[0] /= m; v[1] /= m; } pts.push(v); }
if (!front) continue; any = true;
for (let i = 0; i < pts.length; i++) { const s = S(pts[i]); if (i) x.lineTo(s[0], s[1]); else x.moveTo(s[0], s[1]); } x.closePath();
}
if (!any) continue; const us = f.n === NATION_NAME;
x.fillStyle = us ? '#F0D596' : '#FFFBF3'; x.fill(); x.strokeStyle = us ? 'rgba(142,100,32,0.55)' : 'rgba(194,180,152,0.8)'; x.lineWidth = 1.3; x.stroke();
}
const sh = x.createRadialGradient(cx - lens * 0.4, cy - lens * 0.5, lens * 0.3, cx, cy, lens * 1.02); sh.addColorStop(0, 'rgba(255,255,255,0.22)'); sh.addColorStop(0.7, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(110,80,30,0.2)'); x.fillStyle = sh; x.fillRect(0, 0, W, H);
const links = this.home ? LINKS.concat(HUBS.filter((n) => n !== this.home.n).map((n) => [this.home.n, n])) : LINKS;
links.forEach((l, i) => {
const A = this.byName[l[0]], B = this.byName[l[1]], a = this.v3(A.lat, A.lon), b = this.v3(B.lat, B.lon), om = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), so = Math.sin(om) || 1;
const at = (u) => { const p = Math.sin((1 - u) * om) / so, q = Math.sin(u * om) / so, h = 1 + Math.sin(Math.PI * u) * om * 0.2; return this.rotv([(a[0] * p + b[0] * q) * h, (a[1] * p + b[1] * q) * h, (a[2] * p + b[2] * q) * h]); };
x.strokeStyle = 'rgba(148,106,28,0.75)'; x.lineWidth = 2.6; x.beginPath(); for (let s = 0; s <= 30; s++) { const p = S(at(s / 30)); if (s) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); } x.stroke();
if (!this.still) { const p = S(at((t / 2800 + i * 0.17) % 1)), g = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], 15); g.addColorStop(0, '#FFFDF2'); g.addColorStop(0.3, 'rgba(255,225,140,0.95)'); g.addColorStop(1, 'rgba(255,215,130,0)'); x.fillStyle = g; x.beginPath(); x.arc(p[0], p[1], 15, 0, 7); x.fill(); }
});
const used = new Set(LINKS.flat());
for (const k of CITIES) { if (!used.has(k.n)) continue; const v = this.rotv(this.v3(k.lat, k.lon)); if (v[2] < 0.05) continue; const p = S(v); x.fillStyle = '#946A1C'; x.strokeStyle = '#FFFBF3'; x.lineWidth = 3; x.beginPath(); x.arc(p[0], p[1], 8, 0, 7); x.fill(); x.stroke(); }
if (this.home) {
const p = S(this.rotv(this.v3(this.home.lat, this.home.lon))), pu = this.still ? 0.3 : (t / 1900) % 1;
x.strokeStyle = 'rgba(42,33,24,' + (0.6 * (1 - pu)) + ')'; x.lineWidth = 4; x.beginPath(); x.arc(p[0], p[1], 18 + pu * 42, 0, 7); x.stroke();
x.fillStyle = '#2A2118'; x.strokeStyle = '#FFFBF3'; x.lineWidth = 5; x.beginPath(); x.arc(p[0], p[1], 15, 0, 7); x.fill(); x.stroke();
x.font = '700 24px Inter, sans-serif'; const tw = x.measureText(this.home.n).width; x.fillStyle = '#2A2118'; x.beginPath(); x.roundRect(p[0] - tw / 2 - 18, p[1] - 76, tw + 36, 46, 23); x.fill(); x.fillStyle = '#FFF6E2'; x.textAlign = 'center'; x.fillText(this.home.n, p[0], p[1] - 44);
}
x.restore();
}
};
var globe = new Globe(document.querySelector(".k-globe canvas"));

// ---------- The form ----------
var dl = $("k-cities"); CITIES.forEach(function (c) { var o = document.createElement("option"); o.value = c.n; dl.appendChild(o); });

// Other paid nations (Mason, Jan 1): the globe turns to the visitor's own country, their cities are suggested,
// and where it helps they pick their province/state. The server keeps "Outside the US" and the region goes with the city.
var NATION_NAME = "United States of America";
var HUBS = ["Nashville", "Dallas", "New York", "Denver", "Los Angeles"];
var NATIONS = {
  CA: { label: "Your province", err: "Pick your province.", regions: ["Alberta","British Columbia","Manitoba","New Brunswick","Newfoundland and Labrador","Northwest Territories","Nova Scotia","Nunavut","Ontario","Prince Edward Island","Quebec","Saskatchewan","Yukon"], zoom: 1.5,
        cities: [["Toronto",43.7,-79.4],["Vancouver",49.3,-123.1],["Montreal",45.5,-73.6],["Calgary",51,-114.1],["Edmonton",53.5,-113.5],["Ottawa",45.4,-75.7],["Winnipeg",49.9,-97.1],["Halifax",44.6,-63.6],["Quebec City",46.8,-71.2],["Victoria",48.4,-123.4],["Saskatoon",52.1,-106.7]], center: [52, -96] },
  GB: { map: "United Kingdom", label: "Where in the UK", err: "Pick where in the UK.", regions: ["England","Scotland","Wales","Northern Ireland"], zoom: 2.6,
        cities: [["London",51.5,-0.1],["Manchester",53.5,-2.2],["Birmingham",52.5,-1.9],["Leeds",53.8,-1.5],["Glasgow",55.9,-4.3],["Edinburgh",55.95,-3.2],["Liverpool",53.4,-3],["Bristol",51.45,-2.6],["Belfast",54.6,-5.9],["Cardiff",51.5,-3.2],["Newcastle",55,-1.6],["Sheffield",53.4,-1.5]], center: [54, -2.5] },
  AU: { label: "Your state or territory", err: "Pick your state or territory.", regions: ["Australian Capital Territory","New South Wales","Northern Territory","Queensland","South Australia","Tasmania","Victoria","Western Australia"], zoom: 1.5,
        cities: [["Sydney",-33.9,151.2],["Melbourne",-37.8,145],["Brisbane",-27.5,153],["Perth",-31.95,115.9],["Adelaide",-34.9,138.6],["Gold Coast",-28,153.4],["Canberra",-35.3,149.1],["Hobart",-42.9,147.3],["Darwin",-12.5,130.8]], center: [-27, 134] },
  NZ: { zoom: 2.4, cities: [["Auckland",-36.85,174.8],["Wellington",-41.3,174.8],["Christchurch",-43.5,172.6],["Hamilton",-37.8,175.3],["Tauranga",-37.7,176.2],["Dunedin",-45.9,170.5]], center: [-41, 173] },
  IE: { zoom: 3, cities: [["Dublin",53.35,-6.26],["Cork",51.9,-8.5],["Galway",53.3,-9.05],["Limerick",52.66,-8.63],["Waterford",52.26,-7.11]], center: [53.3, -8] },
  ZA: { label: "Your province", err: "Pick your province.", regions: ["Eastern Cape","Free State","Gauteng","KwaZulu-Natal","Limpopo","Mpumalanga","North West","Northern Cape","Western Cape"], zoom: 1.9,
        cities: [["Johannesburg",-26.2,28],["Cape Town",-33.9,18.4],["Durban",-29.86,31],["Pretoria",-25.75,28.2],["Gqeberha",-33.96,25.6],["Bloemfontein",-29.1,26.2]], center: [-29, 25] }
};
var region = { us: true, list: null, err: "Pick your state." };
function centroid(name) {
  var f = (window.KWORLD || []).filter(function (g) { return g.n === name; })[0]; if (!f) return null;
  var ring = f.r.reduce(function (a, b) { return b.length > a.length ? b : a; }, []), lo = 0, la = 0, n = ring.length / 2;
  for (var i = 0; i < ring.length; i += 2) { lo += ring[i] / 10; la += ring[i + 1] / 10; }
  return n ? [la / n, lo / n] : null;
}
function setNation(c) {
  if (!c || c === "US") return;
  var N = NATIONS[c] || null, name = N && N.map;
  if (!name) { try { name = new Intl.DisplayNames(["en"], { type: "region" }).of(c); } catch (x) { name = null; } if (N && !N.map && c === "CA") name = "Canada"; if (N && c === "AU") name = "Australia"; if (N && c === "NZ") name = "New Zealand"; if (N && c === "IE") name = "Ireland"; if (N && c === "ZA") name = "South Africa"; }
  var ctr = (N && N.center) || (name && centroid(name)); if (!ctr) { region.us = false; region.list = null; regionBox(); return; }
  NATION_NAME = name;
  CITIES = N ? N.cities.map(function (k) { return { n: k[0], lat: k[1], lon: k[2] }; }) : [];
  LINKS = []; for (var i = 0; i + 1 < Math.min(CITIES.length, 8); i++) LINKS.push([CITIES[i].n, CITIES[i + 1].n]);
  HUBS = CITIES.slice(0, 4).map(function (k) { return k.n; });
  globe.byName = {}; CITIES.forEach(function (k) { globe.byName[k.n] = k; });
  globe.baseRot = -ctr[1] * Math.PI / 180; globe.baseTilt = ctr[0] * Math.PI / 180 - 0.1; globe.baseZoom = (N && N.zoom) || 1.6;
  if (!globe.home) { globe.target = { rot: globe.baseRot, tilt: globe.baseTilt, zoom: globe.baseZoom }; if (globe.still) { globe.rot = globe.baseRot; globe.tilt = globe.baseTilt; globe.zoom = globe.baseZoom; globe.target = null; } }
  dl.innerHTML = ""; CITIES.forEach(function (k) { var o = document.createElement("option"); o.value = k.n; dl.appendChild(o); });
  region.us = false; region.list = N && N.regions ? N.regions : null; region.err = N && N.err || ""; region.label = N && N.label || "";
  regionBox();
}
function regionBox() {
  var sel = $("k-state");
  if (region.us) return;
  if (!region.list) { sel.hidden = true; sel.value = ""; return; }
  sel.innerHTML = '<option value="">' + region.label + '</option>' + region.list.map(function (r) { return '<option>' + r + '</option>'; }).join("");
  sel.hidden = false;
}

function chips(el, all, key) {
  el.innerHTML = "";
  all.forEach(function (t) {
    var on = st[key].indexOf(t) >= 0, b = document.createElement("button");
    b.type = "button"; b.textContent = t; b.setAttribute("aria-pressed", on ? "true" : "false");
    b.style.cssText = "min-height:46px;padding:0 18px;border-radius:23px;font-size:16px;font-weight:600;cursor:pointer;border:1.5px solid " + (on ? "#2A2118" : "#CDBD9C") + ";background:" + (on ? "#2A2118" : "#FFFDF8") + ";color:" + (on ? "#FFF6E2" : "#2A251F");
    b.onclick = function () { st[key] = on ? st[key].filter(function (v) { return v !== t; }) : st[key].concat(t); err(""); chips(el, all, key); el.querySelectorAll("button")[all.indexOf(t)].focus(); };
    el.appendChild(b);
  });
}
chips($("k-build"), BUILD, "build"); chips($("k-want"), WANT, "want");
function err(m) { $("k-err").textContent = m; $("k-err").hidden = !m; }
function show() {
  document.querySelectorAll(".k-s").forEach(function (d) { d.hidden = +d.getAttribute("data-s") !== st.step; });
  $("k-step").innerHTML = "Join the waitlist &middot; " + (st.step + 1) + " of 5";
  $("k-back").hidden = st.step === 0; $("k-fine").hidden = st.step !== 4;
  $("k-go").textContent = st.step === 4 ? "Join the waitlist" : "Next";
  var f = document.querySelector('.k-s[data-s="' + st.step + '"] input, .k-s[data-s="' + st.step + '"] textarea, .k-s[data-s="' + st.step + '"] button');
  if (f && document.activeElement && document.activeElement.closest && document.activeElement.closest("#k-f")) f.focus();
}
function askBox() { $("k-consent-wrap").hidden = !(!country || ASK.indexOf(country) >= 0); }
$("k-city").addEventListener("input", function () {
  err(""); var v = this.value.trim().toLowerCase();
  for (var i = 0; i < CITIES.length; i++) if (CITIES[i].n.toLowerCase() === v) { globe.fly(CITIES[i]); break; }
});
$("k-state").addEventListener("change", function () { err(""); });
$("k-cross").addEventListener("input", function () { this.value = this.value.replace(/\n/g, " "); err(""); });
$("k-back").onclick = function () { st.step--; err(""); show(); };
$("k-f").addEventListener("submit", function (e) {
  e.preventDefault(); if (busy) return;
  if (st.step === 0 && !$("k-city").value.trim()) return err("Add your city so we know where to open next.");
  if (st.step === 0 && (region.us || region.list) && !$("k-state").value) return err(region.err || "Pick your state.");
  if (st.step === 1 && !st.build.length) return err("Pick at least one.");
  if (st.step === 2 && !st.want.length) return err("Pick at least one.");
  if (st.step === 3 && !$("k-cross").value.trim()) return err("Answer in one sentence.");
  if (st.step < 4) { st.step++; err(""); show(); return; }
  var name = $("k-name").value.trim(), email = $("k-email").value.trim();
  if (!name) return err("Add your first name.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return err("Check your email address.");
  if (!$("k-consent-wrap").hidden && !$("k-consent").checked) return err("Tick the box so we can email you when your city opens.");
  busy = true; $("k-go").textContent = "Joining…"; err("");
  var body = { first_name: name, email: email, city: region.us ? $("k-city").value.trim() : ($("k-city").value.trim() + ($("k-state").value ? ", " + $("k-state").value : "")).slice(0, 80), state: region.us ? $("k-state").value : "Outside the US", country: country, build: st.build, want: st.want, cross: $("k-cross").value.trim(),
    online: $("k-online").checked, consent: $("k-consent").checked, invited_by: invitedBy, website: $("k-website").value, ms: Date.now() - started };
  fetch(SUPABASE_URL + "/functions/v1/koinonia-join", { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) throw new Error(j.error || "That didn't save. Please try again in a moment."); return j; }); })
    .then(function (j) { done(name, $("k-city").value.trim(), j.code, j.already); })
    .catch(function (x) { busy = false; $("k-go").textContent = "Join the waitlist"; err(x && x.message && x.message.length < 140 ? x.message : "That didn't save. Please try again in a moment."); });
});
var myLink = "";
function done(name, city, code, already) {
  myLink = "https://livethewordapp.com/koinonia/?i=" + code;
  $("k-f").hidden = true; $("k-done").hidden = false;
  $("k-done-h").textContent = (already ? "You're already on the list, " : "You\u2019re on the list, ") + name + ".";
  $("k-done-p").textContent = "We\u2019ll email you when Koin\u014dnia opens in " + city + ". Know someone who should be at the table? When they join with your link, you move up.";
  $("k-link").textContent = myLink.replace("https://", "");
  $("k-done").focus && $("k-done").setAttribute("tabindex", "-1"); $("k-done").focus();
}
$("k-copy").onclick = function () {
  var ok = function () { $("k-copy").textContent = "Link copied"; };
  if (navigator.share && /iPhone|iPad|Android/i.test(navigator.userAgent)) { navigator.share({ title: "Koin\u014dnia", text: "Join me on the Koin\u014dnia waitlist.", url: myLink }).catch(function () {}); return; }
  try { navigator.clipboard.writeText(myLink).then(ok, function () { window.prompt("Copy your invite link:", myLink); }); } catch (x) { window.prompt("Copy your invite link:", myLink); }
};

// Country of this connection (two letters, from Cloudflare), same as the quizzes: paid nations only, and the ticked box where the law asks for it.
function trace(u) { return fetch(u).then(function (r) { return r.text(); }).then(function (t) { var m = /^loc=([A-Z]{2})$/m.exec(t); return m ? m[1] : null; }); }
askBox();
trace("https://www.cloudflare.com/cdn-cgi/trace").catch(function () { return trace("https://1.1.1.1/cdn-cgi/trace"); }).then(function (c) {
  country = c; askBox(); if (!(c && FREE.indexOf(c) >= 0)) setNation(c);
  if (c && FREE.indexOf(c) >= 0) { $("k-f").hidden = true; $("k-closed").hidden = false; }
}, function () {});
show();
})();
