// Qualification universelle de proxys HTTP/HTTPS/SOCKS4/SOCKS5.
const fs = require('fs');
require('./assets/filet');
const axios = require('axios');
const P = require('./assets/protocols');
const FormatProxy = require('./assets/format_proxy');
const FORMAT_SORTIE = FormatProxy.choix(process.env.PROXY_OUTPUT_FORMAT);
require('colors');

const Entete = (() => {
  try { return require('./assets/entete_console'); }
  catch (e) { return { demarrer: () => ({ terminer() {} }) }; }
})();

const MAX_TIMEOUT = 60000;
const MAX_CONCURRENT_REQUESTS = 50;
const INPUT_FILE = process.argv[2] || 'proxy.txt';
const GOOD_FILE = 'good_ipapi.txt';
const DETAILS_FILE = 'good_ipapi_details.txt';
const TYPES = P.selection();
let HttpsProxyAgent;
const sortiesEcrites = new Set();

function uriProxy(p) {
  const auth = p.user ? `${encodeURIComponent(p.user)}:${encodeURIComponent(p.pass || '')}@` : '';
  const schema = p.type === 'https' ? 'https' : 'http';
  return `${schema}://${auth}${p.host}:${p.port}`;
}

function infos(data, ms) {
  return {
    exit: data.query || '', country: data.countryCode || data.country || '',
    proxy: data.proxy === true ? 'proxy' : 'clean',
    hosting: data.hosting === true ? 'hosting' : 'residentiel',
    blacklists: Array.isArray(data.blacklists) ? data.blacklists.length : 0, ms
  };
}

async function requete(proxy) {
  const debut = Date.now();
  let data;
  if (P.estSocks(proxy)) {
    const r = await P.SOCKS.requeteHttp(P.SOCKS.lireLigne(proxy.raw), 'https://ipcheckerapi.com/', {
      timeout: MAX_TIMEOUT, entetes: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }
    });
    try { data = JSON.parse(r.corps); } catch (e) { throw new Error(`réponse ${r.statut} non JSON`); }
  } else if (proxy.type === 'https') {
    const r = await axios.get('https://ipcheckerapi.com/', {
      httpsAgent: new HttpsProxyAgent(uriProxy(proxy)), proxy: false, timeout: MAX_TIMEOUT,
      headers: { 'User-Agent': 'Mozilla/5.0' }, responseType: 'json', maxRedirects: 2
    });
    data = r.data;
  } else {
    const r = await axios.get('http://ip-api.com/json/?fields=status,query,countryCode,country,proxy,hosting', {
      proxy: { protocol: 'http', host: proxy.host, port: proxy.port,
        auth: proxy.user ? { username: proxy.user, password: proxy.pass || '' } : undefined },
      timeout: MAX_TIMEOUT, headers: { 'User-Agent': 'Mozilla/5.0' }, responseType: 'json'
    });
    data = r.data;
  }
  if (!data || data.status !== 'success') throw new Error('réponse API invalide');
  return infos(data, Date.now() - debut);
}

async function main() {
  const mod = await import('https-proxy-agent');
  HttpsProxyAgent = mod.HttpsProxyAgent || (mod.default && (mod.default.HttpsProxyAgent || mod.default));
  if (!fs.existsSync(INPUT_FILE)) throw new Error(`Fichier introuvable : ${INPUT_FILE}`);
  const liste = P.lireListe(fs.readFileSync(INPUT_FILE, 'utf8'), TYPES);
  const stats = { total: liste.length, faits: 0, valides: 0, echecs: 0, actifs: 0, residentiels: 0, listeNoire: 0 };
  const entete = Entete.demarrer({
    titre: `API Checker ${P.etiquette(TYPES)}`, total: () => stats.total, faits: () => stats.faits,
    champs: () => [['Valides', stats.valides, 'green'], ['Échecs', stats.echecs, 'red'],
      ['Résidentiels', stats.residentiels, 'cyan'], ['Liste noire', stats.listeNoire, 'yellow'],
      ['En cours', `${stats.actifs}/${MAX_CONCURRENT_REQUESTS}`]]
  });
  fs.writeFileSync(GOOD_FILE, '');
  fs.writeFileSync(DETAILS_FILE, '');
  let suivant = 0;
  async function worker() {
    while (suivant < liste.length) {
      const proxy = liste[suivant++]; stats.actifs++;
      try {
        const i = await requete(proxy);
        const sortie = FormatProxy.formater(proxy, proxy.type, FORMAT_SORTIE);
        console.log(`${sortie} - ${i.ms}ms`.green);
        if (!sortiesEcrites.has(sortie)) {
          sortiesEcrites.add(sortie);
          fs.appendFileSync(GOOD_FILE, sortie + '\n');
          fs.appendFileSync(DETAILS_FILE, `${sortie} | ${i.exit} | ${i.country} | ${i.proxy} | ${i.hosting} | bl:${i.blacklists} | ${i.ms}ms\n`);
        }
        stats.valides++; if (i.hosting === 'residentiel') stats.residentiels++; if (i.blacklists) stats.listeNoire++;
      } catch (e) {
        stats.echecs++;
        const sortie = FormatProxy.formater(proxy, proxy.type, FORMAT_SORTIE);
        console.log(`${sortie} - ${String(e.code || e.message || e).replace(/\s+/g, ' ')}`.red);
      } finally { stats.actifs--; stats.faits++; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_REQUESTS, liste.length) || 1 }, worker));
  entete.terminer();
  console.log(`\n${stats.valides}/${stats.total} proxys valides via API dans ${GOOD_FILE}`.green);
}

main().then(() => process.exit(0)).catch((e) => { console.error(`Erreur : ${e.message}`.red); process.exit(1); });
