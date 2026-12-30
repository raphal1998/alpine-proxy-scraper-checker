// Filtres de listes de proxys : par PAYS et par RÉPUTATION IP.
//
// Crée une NOUVELLE liste à partir d'une liste existante (la liste d'origine n'est jamais modifiée).
// Aucune dépendance npm.
//
//   node ip_filter.js country    <liste.txt> --countries FR,CH,DE   [--out nouvelle.txt]
//   node ip_filter.js reputation <liste.txt> --levels excellent,bon [--out nouvelle.txt]
//        [--sources ipsum,firehol,blocklistde,sfs,tor,datacenter,ipapi,proxycheck,abuseipdb,ipapiis]
//        [--weights ipsum=18,tor=30,...]   points de risque par méthode
//        [--limits proxycheck=50,...]      nombre maximal d'IP envoyées à une API pendant ce lancement
//   node ip_filter.js quota
//
// Sources (toutes gratuites) :
//   - Pays : base locale DB-IP Lite (CC BY 4.0, db-ip.com), sans quota. Secours : ip-api.com.
//   - Réputation, sans quota : listes noires téléchargées (IPsum, FireHOL 1/2/3, blocklist.de,
//     StopForumSpam 7 j, sorties Tor, plages d'hébergeurs).
//   - Réputation, avec quota : ip-api.com (drapeaux proxy/hébergeur, 15 lots de 100 IP par minute),
//     puis un score par IP réparti entre AbuseIPDB, proxycheck.io et ipapi.is selon le quota restant.
//
// Chaque IP vérifiée est mise en cache (ipdata/cache.json) : elle n'est pas redemandée aux API.
// Les clés API se lisent dans le fichier .env placé à côté de ce script (jamais dans le code) :
//   ABUSEIPDB_KEY=...   PROXYCHECK_KEY=...   IPAPIIS_KEY=...
//
// Sortie lue par le site : une ligne « + ip:port | détails » par proxy gardé, puis « = N gardés / T ».

'use strict';
const fs = require('fs');
const path = require('path');
const Protocoles = require('./assets/protocols');

const DIR = __dirname;
const DATA = path.join(DIR, 'ipdata');
const CACHE_FILE = path.join(DATA, 'cache.json');
const QUOTA_FILE = path.join(DATA, 'quota.json');
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const GEO_TTL = 30 * DAY;      // pays et drapeaux ip-api : stables
const SCORE_TTL = 7 * DAY;     // scores de réputation par IP
const LEVELS = ['excellent', 'bon', 'moyen', 'mauvais'];

// Fichiers téléchargés une fois puis rafraîchis quand ils sont trop vieux.
const GH = 'https://raw.githubusercontent.com/';
const FILES = {
  country:    { file: 'dbip-country-ipv4.csv', maxAge: 7 * DAY,
                url: 'https://github.com/sapics/ip-location-db/releases/download/latest/dbip-country-ipv4.csv' },
  ipsum:      { file: 'ipsum.txt', maxAge: DAY, url: GH + 'stamparm/ipsum/master/ipsum.txt' },
  firehol1:   { file: 'firehol_level1.netset', maxAge: DAY, url: GH + 'firehol/blocklist-ipsets/master/firehol_level1.netset' },
  firehol2:   { file: 'firehol_level2.netset', maxAge: DAY, url: GH + 'firehol/blocklist-ipsets/master/firehol_level2.netset' },
  firehol3:   { file: 'firehol_level3.netset', maxAge: DAY, url: GH + 'firehol/blocklist-ipsets/master/firehol_level3.netset' },
  blocklistde:{ file: 'blocklist_de_all.txt', maxAge: DAY, url: 'https://lists.blocklist.de/lists/all.txt' },
  sfs:        { file: 'stopforumspam_7d.ipset', maxAge: DAY, url: GH + 'firehol/blocklist-ipsets/master/stopforumspam_7d.ipset' },
  tor:        { file: 'tor_exits.txt', maxAge: DAY, url: 'https://check.torproject.org/torbulkexitlist' },
  datacenter: { file: 'datacenter_ipv4.txt', maxAge: 7 * DAY, url: GH + 'X4BNet/lists_vpn/main/output/datacenter/ipv4.txt' },
};

// API à quota journalier donnant un score par IP. « keyless » = quota utilisable sans clé.
const SCORERS = [
  { id: 'abuseipdb',  env: 'ABUSEIPDB_KEY',  perDay: 1000, keyless: 0 },
  { id: 'proxycheck', env: 'PROXYCHECK_KEY', perDay: 1000, keyless: 100 },
  { id: 'ipapiis',    env: 'IPAPIIS_KEY',    perDay: 1000, keyless: 0 },
];

// Méthodes de réputation : chacune peut être activée ou non (--sources) et réglée (--weights, --limits).
const LOCAL_SOURCES = ['ipsum', 'firehol', 'blocklistde', 'sfs', 'tor', 'datacenter'];
const API_SOURCES = ['ipapi', 'proxycheck', 'abuseipdb', 'ipapiis'];
const SOURCE_FILES = { ipsum: ['ipsum'], firehol: ['firehol1', 'firehol2', 'firehol3'], blocklistde: ['blocklistde'],
                       sfs: ['sfs'], tor: ['tor'], datacenter: ['datacenter'] };
// Points de risque ajoutés par signal (réglables). ipsum et firehol : par liste où l'IP figure.
const WEIGHTS = { ipsum: 18, firehol: 15, blocklistde: 15, sfs: 10, tor: 30, datacenter: 10, proxy: 15, abuser: 60 };
let enabled = new Set([...LOCAL_SOURCES, ...API_SOURCES]);
const runCap = {};     // plafond d'IP par API pour ce lancement
const runSpent = {};

// ---------- utilitaires ----------
const log = (msg) => console.log(msg);

// En-tête fixe en haut de la console (assets/entete_console.js), comme main.js / mainV2.js.
// Dessiné seulement dans un vrai terminal ou la console web du site : la sortie lue ligne à ligne
// par le site (« + ip:port | … », « = N gardés / T ») ne change pas. Sans le fichier, rien.
const suivi = { phase: 'Préparation', libelle: 'Analysés', total: 0, faits: 0, gardes: null, ecartes: null, niveaux: null };
let entete = { terminer() {}, dessiner() {} };
function demarrerEntete(titre) {
  try {
    entete = require('./assets/entete_console').demarrer({
      titre,
      total: () => suivi.total,
      faits: () => suivi.faits,
      libelleFaits: () => suivi.libelle,
      champs: () => [
        ['Gardés', suivi.gardes, 'green'],
        ['Écartés', suivi.ecartes, 'red'],
        ['Étape', suivi.phase, 'yellow'],
        ...(suivi.niveaux ? LEVELS.map((l) => [l[0].toUpperCase() + l.slice(1), suivi.niveaux[l]]) : []),
      ],
    });
  } catch (e) { /* sans en-tête */ }
}
function etape(phase, libelle, total) { Object.assign(suivi, { phase, libelle, total, faits: 0 }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadEnv() {
  const file = path.join(DIR, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}

function ip2int(ip) {
  const p = String(ip).split('.');
  if (p.length !== 4) return -1;
  let n = 0;
  for (const part of p) {
    if (!/^\d{1,3}$/.test(part)) return -1;
    const v = Number(part);
    if (v > 255) return -1;
    n = n * 256 + v;
  }
  return n;
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

function writeJson(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, file);
}

async function request(url, options = {}, timeoutMs = 30000) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* pas du JSON */ }
  return { status: res.status, headers: res.headers, text, json };
}

// ---------- fichiers locaux ----------
async function ensureFile(key) {
  const spec = FILES[key];
  const file = path.join(DATA, spec.file);
  const age = fs.existsSync(file) ? Date.now() - fs.statSync(file).mtimeMs : Infinity;
  if (age < spec.maxAge) return file;
  try {
    const res = await fetch(spec.url, { signal: AbortSignal.timeout(120000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) throw new Error('fichier trop petit');
    fs.writeFileSync(file + '.tmp', buf);
    fs.renameSync(file + '.tmp', file);
    log(`  ${spec.file} : téléchargé (${(buf.length / 1048576).toFixed(1)} Mo)`);
    return file;
  } catch (e) {
    if (age !== Infinity) {
      log(`  ${spec.file} : mise à jour impossible (${e.message}), copie du ${new Date(Date.now() - age).toISOString().slice(0, 10)} gardée`);
      return file;
    }
    log(`  ${spec.file} : indisponible (${e.message})`);
    return null;
  }
}

// Ensemble de plages IPv4 (IP seules ou CIDR), fusionnées et triées : recherche dichotomique.
class RangeSet {
  constructor(lines) {
    const ranges = [];
    for (let line of lines) {
      line = line.trim();
      if (!line || line[0] === '#') continue;
      const [addr, bits] = line.split(/[\s/]/);
      const start = ip2int(addr);
      if (start < 0) continue;
      const prefix = line.includes('/') ? Number(bits) : 32;
      if (!(prefix >= 0 && prefix <= 32)) continue;
      ranges.push([start, start + Math.pow(2, 32 - prefix) - 1]);
    }
    ranges.sort((a, b) => a[0] - b[0]);
    const starts = [], ends = [];
    for (const [s, e] of ranges) {
      const last = ends.length - 1;
      if (last >= 0 && s <= ends[last] + 1) { if (e > ends[last]) ends[last] = e; } else { starts.push(s); ends.push(e); }
    }
    this.starts = Float64Array.from(starts);
    this.ends = Float64Array.from(ends);
  }
  has(n) {
    let lo = 0, hi = this.starts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.starts[mid] > n) hi = mid - 1; else if (this.ends[mid] < n) lo = mid + 1; else return true;
    }
    return false;
  }
}

async function loadRangeSet(key) {
  const file = await ensureFile(key);
  return file ? new RangeSet(fs.readFileSync(file, 'utf8').split('\n')) : null;
}

async function loadCountryDb() {
  const file = await ensureFile('country');
  if (!file) return null;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const starts = new Float64Array(lines.length), ends = new Float64Array(lines.length), codes = new Array(lines.length);
  let n = 0;
  for (const line of lines) {
    const p = line.trim().split(',');
    if (p.length < 3) continue;
    const s = p[0].includes('.') ? ip2int(p[0]) : Number(p[0]);
    const e = p[1].includes('.') ? ip2int(p[1]) : Number(p[1]);
    if (!(s >= 0) || !(e >= s)) continue;
    starts[n] = s; ends[n] = e; codes[n] = p[2].toUpperCase(); n++;
  }
  return {
    size: n,
    lookup(ip) {
      let lo = 0, hi = n - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (starts[mid] > ip) hi = mid - 1; else if (ends[mid] < ip) lo = mid + 1; else return codes[mid];
      }
      return '';
    },
  };
}

async function loadIpsum() {
  const file = await ensureFile('ipsum');
  if (!file) return null;
  const map = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line || line[0] === '#') continue;
    const [addr, count] = line.split(/\s+/);
    const n = ip2int(addr);
    if (n >= 0) map.set(n, Number(count) || 1);
  }
  return map;
}

// ---------- cache et quotas ----------
let cache = {};
let cacheDirty = false;
let lastSave = Date.now();

function loadCache() { cache = readJson(CACHE_FILE, {}); }
function saveCache(force) {
  if (!cacheDirty || (!force && Date.now() - lastSave < 60000)) return;
  writeJson(CACHE_FILE, cache);
  cacheDirty = false;
  lastSave = Date.now();
}
function entry(ip) { return cache[ip] || (cache[ip] = {}); }
function fresh(rec, ttl) { return !!rec && Date.now() - rec.t < ttl; }

function today() { return new Date().toISOString().slice(0, 10); }  // les quotas se remettent à zéro en UTC
function loadQuota() {
  const q = readJson(QUOTA_FILE, null);
  return q && q.day === today() ? q : { day: today(), used: {} };
}
let quota = { day: '', used: {} };
function spend(id, n) {
  quota.used[id] = (quota.used[id] || 0) + n;
  runSpent[id] = (runSpent[id] || 0) + n;
  writeJson(QUOTA_FILE, quota);
}
function limitOf(s) { return process.env[s.env] ? s.perDay : s.keyless; }
function remaining(s) {
  if (!enabled.has(s.id)) return 0;
  const day = Math.max(0, limitOf(s) - (quota.used[s.id] || 0));
  return runCap[s.id] === undefined ? day : Math.max(0, Math.min(day, runCap[s.id] - (runSpent[s.id] || 0)));
}
function exhaust(s) { quota.used[s.id] = Math.max(quota.used[s.id] || 0, limitOf(s)); writeJson(QUOTA_FILE, quota); }

// ---------- API ----------
// ip-api.com : lots de 100 IP, 15 lots par minute et par IP source (HTTP seulement en gratuit).
async function ipApiBatch(ips) {
  let done = 0, failures = 0;
  for (let i = 0; i < ips.length; i += 100) {
    const chunk = ips.slice(i, i + 100);
    let res;
    try {
      res = await request('http://ip-api.com/batch?fields=status,query,countryCode,proxy,hosting,mobile', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(chunk),
      });
    } catch (e) {
      if (++failures >= 3) { log(`  ip-api.com injoignable (${e.message}) : suite sans lui.`); return done; }
      await sleep(5000); i -= 100; continue;
    }
    const left = Number(res.headers.get('x-rl'));
    const ttl = Number(res.headers.get('x-ttl')) || 60;
    if (res.status === 429) { await sleep((ttl + 1) * 1000); i -= 100; continue; }
    if (res.status !== 200 || !Array.isArray(res.json)) {
      if (++failures >= 3) { log(`  ip-api.com répond ${res.status} : suite sans lui.`); return done; }
      await sleep(5000); i -= 100; continue;
    }
    failures = 0;
    for (const row of res.json) {
      if (!row || !row.query) continue;
      const e = entry(row.query);
      e.ia = row.status === 'success'
        ? { p: row.proxy ? 1 : 0, h: row.hosting ? 1 : 0, m: row.mobile ? 1 : 0, cc: row.countryCode || '', t: Date.now() }
        : { p: 0, h: 0, m: 0, cc: '', t: Date.now() };
    }
    done += chunk.length;
    suivi.faits = done;
    spend('ipapi', chunk.length);
    cacheDirty = true;
    saveCache(false);
    if (done % 1500 === 0 || done === ips.length) log(`  ip-api.com : ${done}/${ips.length}`);
    if (left === 0 && i + 100 < ips.length) await sleep((ttl + 1) * 1000);
  }
  return done;
}

const SCORE_CALLS = {
  // AbuseIPDB : une IP par appel, score de confiance d'abus 0-100.
  async abuseipdb(ips, s) {
    let done = 0;
    for (const ip of ips) {
      const res = await request('https://api.abuseipdb.com/api/v2/check?maxAgeInDays=90&ipAddress=' + ip, {
        headers: { Key: process.env[s.env], Accept: 'application/json' },
      });
      if (res.status === 429) { exhaust(s); break; }
      if (res.status !== 200 || !res.json || !res.json.data) throw new Error('HTTP ' + res.status);
      entry(ip).ab = { s: Number(res.json.data.abuseConfidenceScore) || 0, t: Date.now() };
      spend(s.id, 1); cacheDirty = true; done++;
    }
    return done;
  },
  // proxycheck.io : plusieurs IP par appel (chacune compte pour une requête), risque 0-100.
  async proxycheck(ips, s) {
    let done = 0;
    const key = process.env[s.env] ? '&key=' + encodeURIComponent(process.env[s.env]) : '';
    for (let i = 0; i < ips.length; i += 50) {
      const chunk = ips.slice(i, i + 50);
      const res = await request('https://proxycheck.io/v2/?vpn=1&risk=1' + key, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'ips=' + chunk.join(','),
      });
      const body = res.json || {};
      if (res.status === 429 || body.status === 'denied') { exhaust(s); break; }
      if (res.status !== 200 || (body.status !== 'ok' && body.status !== 'warning')) throw new Error('HTTP ' + res.status);
      let got = 0;
      for (const ip of chunk) {
        const row = body[ip];
        if (!row || typeof row !== 'object') continue;
        entry(ip).pc = { r: Number(row.risk) || 0, p: row.proxy === 'yes' ? 1 : 0, t: Date.now() };
        got++;
      }
      spend(s.id, chunk.length); cacheDirty = true; done += got;
      if (got < chunk.length) { exhaust(s); break; }   // réponse partielle : quota atteint en cours de lot
    }
    return done;
  },
  // ipapi.is : lots de 100 IP (clé obligatoire), drapeaux abuseur / proxy / VPN / Tor / datacenter.
  async ipapiis(ips, s) {
    let done = 0;
    for (let i = 0; i < ips.length; i += 100) {
      const chunk = ips.slice(i, i + 100);
      const res = await request('https://api.ipapi.is', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ips: chunk, key: process.env[s.env] }),
      });
      if (res.status === 429) { exhaust(s); break; }
      if (res.status !== 200 || !res.json) throw new Error('HTTP ' + res.status);
      for (const ip of chunk) {
        const row = res.json[ip];
        if (!row || typeof row !== 'object') continue;
        entry(ip).is = { ab: row.is_abuser ? 1 : 0, px: (row.is_proxy || row.is_vpn) ? 1 : 0,
                         tor: row.is_tor ? 1 : 0, dc: row.is_datacenter ? 1 : 0, t: Date.now() };
        done++;
      }
      spend(s.id, chunk.length); cacheDirty = true;
    }
    return done;
  },
};

function hasScore(ip) {
  const e = cache[ip] || {};
  return (enabled.has('abuseipdb') && fresh(e.ab, SCORE_TTL)) || (enabled.has('proxycheck') && fresh(e.pc, SCORE_TTL))
    || (enabled.has('ipapiis') && fresh(e.is, SCORE_TTL));
}

// Répartit les IP entre les API à score selon le quota restant ; bascule sur la suivante quand une
// API est épuisée ou en erreur. Renvoie le nombre d'IP ayant reçu un score.
async function scoreWithApis(ips) {
  let pending = ips.filter((ip) => !hasScore(ip));
  let scored = 0;
  const dead = new Set();
  while (pending.length) {
    const live = SCORERS.filter((s) => !dead.has(s.id) && remaining(s) > 0);
    if (!live.length) break;
    const total = live.reduce((sum, s) => sum + remaining(s), 0);
    const todo = pending.slice(0, total);
    let offset = 0;
    for (const s of live) {
      // Part proportionnelle au quota restant de chaque API.
      const share = s === live[live.length - 1] ? todo.length - offset
        : Math.min(remaining(s), Math.round(todo.length * remaining(s) / total));
      const part = todo.slice(offset, offset + share);
      offset += share;
      if (!part.length) continue;
      try {
        const done = await SCORE_CALLS[s.id](part, s);
        scored += done;
        suivi.faits = scored;
        log(`  ${s.id} : ${done} IP notées (reste ${remaining(s)} aujourd'hui)`);
        if (done < part.length) dead.add(s.id);
      } catch (e) {
        dead.add(s.id);
        log(`  ${s.id} : erreur (${e.message}), bascule sur une autre API`);
      }
      saveCache(true);
    }
    pending = pending.filter((ip) => !hasScore(ip));
  }
  return { scored, left: pending.length };
}

// ---------- score de réputation ----------
// Risque 0 (propre) à 100 (très mauvais), puis niveau.
function reputation(ip, n, lists, hits) {
  const e = cache[ip] || {};
  const why = [], src = [];
  const hit = (id) => { if (hits) hits[id] = (hits[id] || 0) + 1; };
  let risk = 0;
  if (LOCAL_SOURCES.some((id) => enabled.has(id))) src.push('listes');
  const count = lists.ipsum ? lists.ipsum.get(n) || 0 : 0;
  if (count) { risk += Math.min(85, count * WEIGHTS.ipsum); why.push('ipsum:' + count); hit('ipsum'); }
  let fire = 0;
  for (const key of ['firehol1', 'firehol2', 'firehol3']) {
    if (lists[key] && lists[key].has(n)) { fire += WEIGHTS.firehol; why.push(key); }
  }
  if (fire) { risk += Math.min(45, fire); hit('firehol'); }
  if (lists.blocklistde && lists.blocklistde.has(n)) { risk += WEIGHTS.blocklistde; why.push('blocklistde'); hit('blocklistde'); }
  if (lists.sfs && lists.sfs.has(n)) { risk += WEIGHTS.sfs; why.push('spam'); hit('sfs'); }
  let tor = !!(lists.tor && lists.tor.has(n));
  if (tor) hit('tor');
  let proxy = false, hosting = !!(lists.datacenter && lists.datacenter.has(n));
  if (hosting) hit('datacenter');
  const ia = enabled.has('ipapi') && fresh(e.ia, GEO_TTL) ? e.ia : null;
  const is = enabled.has('ipapiis') && fresh(e.is, SCORE_TTL) ? e.is : null;
  const pc = enabled.has('proxycheck') && fresh(e.pc, SCORE_TTL) ? e.pc : null;
  const ab = enabled.has('abuseipdb') && fresh(e.ab, SCORE_TTL) ? e.ab : null;
  if (ia) { src.push('ip-api'); proxy = proxy || !!ia.p; hosting = hosting || !!ia.h; if (ia.p || ia.h) hit('ipapi'); }
  if (is) { src.push('ipapi.is'); proxy = proxy || !!is.px; hosting = hosting || !!is.dc; tor = tor || !!is.tor; }
  if (pc) { src.push('proxycheck'); proxy = proxy || !!pc.p; }
  if (tor) { risk += WEIGHTS.tor; why.push('tor'); }
  if (proxy) { risk += WEIGHTS.proxy; why.push('proxy'); }
  if (hosting) { risk += WEIGHTS.datacenter; why.push('hebergeur'); }
  if (ab) { src.push('abuseipdb'); risk = Math.max(risk, ab.s); if (ab.s) { why.push('abuseipdb:' + ab.s); hit('abuseipdb'); } }
  if (pc) { risk = Math.max(risk, pc.r); if (pc.r) { why.push('proxycheck:' + pc.r); hit('proxycheck'); } }
  if (is && is.ab) { risk = Math.max(risk, WEIGHTS.abuser); why.push('abuseur'); hit('ipapiis'); }
  risk = Math.min(100, risk);
  const level = risk < 10 ? 'excellent' : risk < 30 ? 'bon' : risk < 60 ? 'moyen' : 'mauvais';
  return { risk, level, why: why.join(',') || 'propre', src: src.join('+') || 'aucune' };
}

// ---------- entrée / sortie ----------
function readList(file) {
  const proxies = [];
  let invalid = 0;
  const seen = new Set();
  const contenu = fs.readFileSync(file, 'utf8');
  const types = Protocoles.selection();
  for (const line of contenu.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const developpes = Protocoles.developperLigne(line, types, types);
    if (!developpes.length) { invalid++; continue; }
    for (const p of developpes) {
      const n = ip2int(p.host);
      if (n < 0) { invalid++; continue; }
      if (seen.has(p.raw)) continue;
      seen.add(p.raw);
      proxies.push({ raw: p.raw, ip: p.host, n, type: p.type });
    }
  }
  return { proxies, invalid };
}

function parseArgs(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--local-only') opts.localOnly = true;
    else if (a.startsWith('--')) opts[a.slice(2)] = argv[++i] || '';
    else opts._.push(a);
  }
  return opts;
}

function finish(kept, total, invalid, outFile) {
  entete.terminer();
  if (outFile) {
    fs.writeFileSync(path.resolve(DIR, path.basename(outFile)), kept.map((k) => k.raw).join('\n') + (kept.length ? '\n' : ''));
    log(`Liste écrite : ${path.basename(outFile)}`);
  }
  if (invalid) log(`Lignes ignorées (pas au format IPv4:port) : ${invalid}`);
  log(`= ${kept.length} gardés / ${total}`);
}

function top(counts, max) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, max).map(([k, v]) => `${k}:${v}`).join('  ');
}

async function resolveCountries(proxies, db) {
  const missing = [];
  for (const p of proxies) {
    p.cc = db ? db.lookup(p.n) : '';
    if (!p.cc && fresh((cache[p.ip] || {}).ia, GEO_TTL)) p.cc = cache[p.ip].ia.cc;
    if (!p.cc) missing.push(p.ip);
  }
  return [...new Set(missing)];
}

async function runCountry(opts) {
  const wanted = new Set(String(opts.countries || '').toUpperCase().split(',').map((c) => c.trim()).filter((c) => /^[A-Z]{2}$/.test(c)));
  if (!wanted.size) throw new Error('Aucun pays : --countries FR,CH (codes ISO à 2 lettres).');
  const { proxies, invalid } = readList(opts._[1]);
  log(`Filtre par pays (${[...wanted].join(', ')}) : ${proxies.length} proxys à classer.`);
  etape('Base des pays (DB-IP)', 'Proxys', proxies.length);
  const db = await loadCountryDb();
  log(db ? `Base locale DB-IP : ${db.size} plages.` : 'Base locale absente : géolocalisation par ip-api.com.');
  const missing = await resolveCountries(proxies, db);
  if (missing.length) {
    log(`${missing.length} IP absentes de la base locale : ip-api.com (1 500 IP/min).`);
    etape('Géolocalisation (ip-api.com)', 'IP localisées', missing.length);
    await ipApiBatch(missing);
    for (const p of proxies) if (!p.cc && cache[p.ip] && cache[p.ip].ia) p.cc = cache[p.ip].ia.cc;
  }
  const counts = {};
  const kept = [];
  etape('Classement', 'Classés', proxies.length);
  for (const p of proxies) {
    counts[p.cc || '??'] = (counts[p.cc || '??'] || 0) + 1;
    if (wanted.has(p.cc)) { kept.push(p); log(`+ ${p.raw} | ${p.cc}`); }
    suivi.faits++;
    suivi.gardes = kept.length;
    suivi.ecartes = suivi.faits - kept.length;
  }
  log(`Pays les plus présents dans la liste : ${top(counts, 20)}`);
  finish(kept, proxies.length, invalid, opts.out);
}

async function runReputation(opts) {
  const wanted = new Set(String(opts.levels || '').toLowerCase().split(',').map((l) => l.trim()).filter((l) => LEVELS.includes(l)));
  if (!wanted.size) throw new Error('Aucun niveau : --levels excellent,bon (parmi ' + LEVELS.join(', ') + ').');
  const { proxies, invalid } = readList(opts._[1]);
  log(`Filtre par réputation (${[...wanted].join(', ')}) : ${proxies.length} proxys à noter.`);
  etape('Listes de réputation', 'Proxys', proxies.length);
  applyMethodOptions(opts);
  log(`Méthodes actives : ${[...enabled].join(', ') || 'aucune'}`);
  log(`Points de risque : ${Object.entries(WEIGHTS).map(([k, v]) => `${k}=${v}`).join('  ')}`);
  const lists = { ipsum: enabled.has('ipsum') ? await loadIpsum() : null };
  for (const id of LOCAL_SOURCES) {
    if (id === 'ipsum' || !enabled.has(id)) continue;
    for (const key of SOURCE_FILES[id]) lists[key] = await loadRangeSet(key);
  }
  const db = await loadCountryDb();
  await resolveCountries(proxies, db);
  const ips = [...new Set(proxies.map((p) => p.ip))];
  const numOf = new Map(proxies.map((p) => [p.ip, p.n]));

  if (enabled.has('ipapi')) {
    const need = ips.filter((ip) => !fresh((cache[ip] || {}).ia, GEO_TTL));
    log(`ip-api.com : ${ips.length - need.length} IP en cache, ${need.length} à demander` +
        (need.length > 1500 ? ` (environ ${Math.ceil(need.length / 1500)} min, 1 500 IP/min)` : '') + '.');
    etape('Drapeaux (ip-api.com)', 'IP vérifiées', need.length);
    if (need.length) await ipApiBatch(need);
    saveCache(true);
  }
  if (SCORERS.some((s) => enabled.has(s.id))) {
    // Score par IP : réservé aux IP qui seraient gardées, pour ne pas dépenser le quota sur les autres.
    const candidates = ips.filter((ip) => wanted.has(reputation(ip, numOf.get(ip), lists).level));
    const quotaLeft = SCORERS.reduce((sum, s) => sum + remaining(s), 0);
    log(`Score par IP : ${candidates.length} candidats, ${candidates.filter(hasScore).length} déjà en cache, quota restant ${quotaLeft}.`);
    etape('Score par IP', 'IP notées', candidates.filter((ip) => !hasScore(ip)).length);
    const result = await scoreWithApis(candidates);
    if (result.left) log(`  ${result.left} candidats sans score par IP (quota du jour épuisé) : jugés sur les listes et ip-api.com.`);
  }

  const counts = { excellent: 0, bon: 0, moyen: 0, mauvais: 0 };
  const kept = [];
  const hits = {};
  etape('Classement', 'Notés', proxies.length);
  suivi.niveaux = counts;
  for (const p of proxies) {
    const r = reputation(p.ip, p.n, lists, hits);
    counts[r.level]++;
    if (wanted.has(r.level)) { kept.push(p); log(`+ ${p.raw} | ${p.cc || '??'} | ${r.level} | risque ${r.risk} | ${r.why} | ${r.src}`); }
    suivi.faits++;
    suivi.gardes = kept.length;
    suivi.ecartes = suivi.faits - kept.length;
  }
  log(`Répartition de la liste : ${LEVELS.map((l) => `${l}:${counts[l]}`).join('  ')}`);
  log(`Proxys signalés par méthode : ${[...enabled].map((id) => `${id}:${hits[id] || 0}`).join('  ') || 'aucune méthode'}`);
  printQuota();
  finish(kept, proxies.length, invalid, opts.out);
}

// Lit --sources, --weights et --limits (valeurs inconnues ignorées).
function applyMethodOptions(opts) {
  const all = [...LOCAL_SOURCES, ...API_SOURCES];
  if (opts.sources !== undefined) enabled = new Set(String(opts.sources).split(',').map((s) => s.trim()).filter((s) => all.includes(s)));
  if (opts.localOnly) API_SOURCES.forEach((id) => enabled.delete(id));
  for (const pair of String(opts.weights || '').split(',')) {
    const [key, value] = pair.split('=');
    if (key in WEIGHTS && /^\d{1,3}$/.test(value || '')) WEIGHTS[key] = Math.min(100, Number(value));
  }
  for (const pair of String(opts.limits || '').split(',')) {
    const [key, value] = pair.split('=');
    if (SCORERS.some((s) => s.id === key) && /^\d{1,5}$/.test(value || '')) runCap[key] = Number(value);
  }
}

function printQuota() {
  log(`Quotas du jour (${quota.day} UTC) :`);
  log(`  ip-api.com : ${quota.used.ipapi || 0} IP demandées (limite 1 500 IP/min, pas de plafond journalier)`);
  for (const s of SCORERS) {
    const lim = limitOf(s);
    log(`  ${s.id} : ${quota.used[s.id] || 0}/${lim} ${process.env[s.env] ? '(clé présente)' : lim ? '(sans clé)' : `(inactif : ${s.env} absent du .env)`}`);
  }
  log(`  cache : ${Object.keys(cache).length} IP connues`);
}

async function main() {
  loadEnv();
  fs.mkdirSync(DATA, { recursive: true });
  const opts = parseArgs(process.argv.slice(2));
  const mode = opts._[0];
  quota = loadQuota();
  loadCache();
  if (mode === 'quota') { printQuota(); return; }
  if (mode !== 'country' && mode !== 'reputation') {
    throw new Error('Usage : node ip_filter.js country|reputation <liste.txt> --countries FR,CH | --levels excellent,bon');
  }
  if (!opts._[1] || !fs.existsSync(opts._[1])) throw new Error('Liste introuvable : ' + (opts._[1] || '(aucune)'));
  demarrerEntete(mode === 'country' ? 'Filtre pays' : 'Filtre réputation');
  try {
    if (mode === 'country') await runCountry(opts); else await runReputation(opts);
  } finally {
    saveCache(true);
  }
}

main().catch((error) => {
  console.log('Erreur : ' + error.message);
  process.exitCode = 1;
});
