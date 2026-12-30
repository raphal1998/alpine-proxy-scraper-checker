'use strict';

const ALL = ['http', 'https', 'socks4', 'socks5'];
const SOCKS = require('./socks');

function normaliserType(type) {
  const t = String(type || '').trim().toLowerCase().replace(/:$/, '');
  if (t === 'http' || t === 'https') return t;
  if (t.startsWith('socks4')) return 'socks4';
  if (t === 'socks' || t.startsWith('socks5')) return 'socks5';
  return null;
}

function selection(valeur = process.env.PROXY_TYPES) {
  let valeurs = valeur;
  if (typeof valeurs === 'string') {
    try { valeurs = JSON.parse(valeurs); } catch (e) { valeurs = valeurs.split(/[,+;\s]+/); }
  }
  if (!Array.isArray(valeurs)) valeurs = [];
  const propres = [...new Set(valeurs.map(normaliserType).filter(Boolean))];
  return propres.length ? ALL.filter((t) => propres.includes(t)) : ALL.slice();
}

function autorise(type, types = selection()) { return types.includes(normaliserType(type)); }

function lireLigne(ligne, typeParDefaut = null) {
  let texte = String(ligne || '').trim();
  if (!texte || texte.startsWith('#')) return null;
  texte = texte.split(/\s+[-|]\s+/)[0].trim().replace(/[,;|]+$/, '');
  const m = texte.match(/^(?:(https?|socks4a?|socks5h?|socks):\/\/)?(?:([^:@\s/]+):([^@\s/]*)@)?([A-Za-z0-9.-]{1,253}):(\d{1,5})\/?$/i);
  if (!m) return null;
  const type = normaliserType(m[1]) || normaliserType(typeParDefaut);
  const port = Number(m[5]);
  if (!(port > 0 && port <= 65535)) return null;
  const user = m[2] ? decodeURIComponent(m[2]) : null;
  const pass = m[2] ? decodeURIComponent(m[3] || '') : null;
  const auth = user ? `${encodeURIComponent(user)}:${encodeURIComponent(pass)}@` : '';
  return { type, host: m[4], port, user, pass, raw: type ? `${type}://${auth}${m[4]}:${port}` : `${auth}${m[4]}:${port}` };
}

// Une ligne typée conserve son protocole. Une ancienne ligne ip:port est
// développée vers chacun des protocoles sélectionnés afin de pouvoir la tester.
function developperLigne(ligne, types = selection(), typesParDefaut = types) {
  const p = lireLigne(ligne);
  if (p && p.type) {
    // Dans le format public préfixé demandé, http:// représente un proxy HTTP
    // pouvant être testé en HTTP et/ou en HTTPS (CONNECT). On le développe donc
    // vers les capacités HTTP sélectionnées. https:// reste accepté comme type explicite.
    if (/^http:\/\//i.test(String(ligne || '').trim())) {
      return types.filter((t) => t === 'http' || t === 'https').map((type) => ({
        ...p, type, raw: `${type}://${p.user ? `${encodeURIComponent(p.user)}:${encodeURIComponent(p.pass || '')}@` : ''}${p.host}:${p.port}`,
      }));
    }
    return autorise(p.type, types) ? [p] : [];
  }
  if (!p) return [];
  return typesParDefaut.filter((t) => types.includes(t)).map((type) => {
    const auth = p.user ? `${encodeURIComponent(p.user)}:${encodeURIComponent(p.pass || '')}@` : '';
    return { ...p, type, raw: `${type}://${auth}${p.host}:${p.port}` };
  });
}

function lireListe(contenu, types = selection(), typesParDefaut = types) {
  const vus = new Map();
  for (const ligne of String(contenu || '').split(/\r?\n/)) {
    for (const p of developperLigne(ligne, types, typesParDefaut)) {
      if (!vus.has(p.raw)) vus.set(p.raw, p);
    }
  }
  return [...vus.values()];
}

function filtrerTexte(contenu, types = selection(), typesParDefaut = types) {
  const lignes = lireListe(contenu, types, typesParDefaut).map((p) => p.raw);
  return lignes.length ? lignes.join('\n') + '\n' : '';
}

function estSocks(p) { return !!p && (p.type === 'socks4' || p.type === 'socks5'); }
function estHttp(p) { return !!p && (p.type === 'http' || p.type === 'https'); }
function etiquette(types = selection()) { return types.map((t) => t.toUpperCase()).join(' + '); }

module.exports = { ALL, normaliserType, selection, autorise, lireLigne, developperLigne, lireListe, filtrerTexte, estSocks, estHttp, etiquette, SOCKS };
