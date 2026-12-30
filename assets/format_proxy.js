'use strict';

function choix(valeur = process.env.PROXY_OUTPUT_FORMAT) {
  const v = String(valeur || '').trim().toLowerCase();
  if (/^(3|exact|strict|urllib3)$/.test(v)) return 'urllib3';
  return /^(2|url|uri|prefixe|préfixé|prefix|protocole|protocol)$/.test(v) ? 'protocole' : 'simple';
}
function typeNormalise(type, defaut = 'http') {
  const t = String(type || defaut || '').toLowerCase().replace(/:$/, '');
  if (t === 'http' || t === 'https') return t;
  if (t.startsWith('socks4')) return 'socks4';
  if (t === 'socks' || t.startsWith('socks5')) return 'socks5';
  return null;
}
function lire(ligne, typeDefaut = 'http') {
  let l = String(ligne || '').trim();
  if (!l || l.startsWith('#')) return null;
  l = l.split(/\s+[-|]\s+/)[0].trim().replace(/[,;|]+$/, '');
  const m = l.match(/^(?:(https?|socks4a?|socks5h?|socks):\/\/)?(?:([^:@\s/]+):([^@\s/]*)@)?([A-Za-z0-9.-]{1,253}):(\d{1,5})\/?$/i);
  if (!m) return null;
  const port = Number(m[5]);
  if (!(port > 0 && port <= 65535)) return null;
  const type = typeNormalise(m[1], typeDefaut);
  return type ? { type, host: m[4], port, user: m[2] || null, pass: m[2] ? (m[3] || '') : null } : null;
}
function formater(proxy, typeDefaut = 'http', format = choix()) {
  const p = typeof proxy === 'string' ? lire(proxy, typeDefaut) : proxy;
  if (!p || !p.host || !(Number(p.port) > 0)) return null;
  const base = `${p.host}:${Number(p.port)}`;
  const type = typeNormalise(p.type, typeDefaut);
  if (format === 'urllib3') {
    const schema = type === 'socks4' ? 'socks4a' : type === 'socks5' ? 'socks5h' : type;
    return schema ? `${schema}://${base}` : null;
  }
  if (format !== 'protocole') return base;
  const prefixe = type === 'socks4' ? 'socks4' : type === 'socks5' ? 'socks5' : 'http';
  return `${prefixe}://${base}`;
}
module.exports = { choix, typeNormalise, lire, formater };
