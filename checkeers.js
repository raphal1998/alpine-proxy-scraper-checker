// Checker local universel : HTTP, HTTPS (CONNECT), SOCKS4 et SOCKS5.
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

const MAX_TIMEOUT = 25000;
const MAX_CONCURRENT_REQUESTS = 500;
const INPUT_FILE = process.argv[2] || 'proxy.txt';
const GOOD_FILE = 'good.txt';
const TYPES = P.selection();
const stats = { total: 0, testes: 0, valides: 0, echecs: 0, actifs: 0, plusRapide: 0,
  http: 0, https: 0, socks4: 0, socks5: 0 };
const sortiesEcrites = new Set();

let HttpsProxyAgent;
const chargerAgent = () => import('https-proxy-agent').then((m) => {
  HttpsProxyAgent = m.HttpsProxyAgent || (m.default && (m.default.HttpsProxyAgent || m.default));
});

function uriProxy(p) {
  const auth = p.user ? `${encodeURIComponent(p.user)}:${encodeURIComponent(p.pass || '')}@` : '';
  const schema = p.type === 'https' ? 'https' : 'http';
  return `${schema}://${auth}${p.host}:${p.port}`;
}

async function tester(proxy) {
  const debut = Date.now();
  if (P.estSocks(proxy)) {
    const s = P.SOCKS.lireLigne(proxy.raw);
    const r = await P.SOCKS.requeteHttp(s, 'https://www.gstatic.com/generate_204', {
      timeout: MAX_TIMEOUT, enteteSeulement: true, entetes: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (r.statut !== 204 && r.statut !== 200) throw new Error(`réponse ${r.statut}`);
  } else if (proxy.type === 'https') {
    const agent = new HttpsProxyAgent(uriProxy(proxy));
    const r = await axios.get('https://www.gstatic.com/generate_204', {
      httpsAgent: agent, proxy: false, timeout: MAX_TIMEOUT, responseType: 'stream', maxRedirects: 1
    });
    if (r.data && r.data.destroy) r.data.destroy();
    if (r.status !== 204 && r.status !== 200) throw new Error(`réponse ${r.status}`);
  } else {
    const r = await axios.get('http://www.google.com/', {
      proxy: { protocol: 'http', host: proxy.host, port: proxy.port,
        auth: proxy.user ? { username: proxy.user, password: proxy.pass || '' } : undefined },
      timeout: MAX_TIMEOUT, responseType: 'stream', maxRedirects: 2
    });
    if (r.data && r.data.destroy) r.data.destroy();
    if (r.status !== 200) throw new Error(`réponse ${r.status}`);
  }
  return Date.now() - debut;
}

async function verifier(proxy) {
  const affiche = FormatProxy.formater(proxy, proxy.type, FORMAT_SORTIE);
  try {
    const ms = await tester(proxy);
    if (!stats.plusRapide || ms < stats.plusRapide) stats.plusRapide = ms;
    console.log(`${affiche} - ${ms}ms`.green);
    return true;
  } catch (e) {
    console.log(`${affiche} - ${String(e.code || e.message || e).replace(/\s+/g, ' ')}`.red);
    return false;
  }
}

async function main() {
  await chargerAgent();
  if (!fs.existsSync(INPUT_FILE)) throw new Error(`Fichier introuvable : ${INPUT_FILE}`);
  const liste = P.lireListe(fs.readFileSync(INPUT_FILE, 'utf8'), TYPES);
  stats.total = liste.length;
  const entete = Entete.demarrer({
    titre: `Local Checker ${P.etiquette(TYPES)}`,
    total: () => stats.total, faits: () => stats.testes,
    champs: () => [
      ['Valides', stats.valides, 'green'], ['HTTP', stats.http, 'cyan'], ['HTTPS', stats.https, 'cyan'],
      ['SOCKS4', stats.socks4, 'cyan'], ['SOCKS5', stats.socks5, 'cyan'], ['Échecs', stats.echecs, 'red'],
      ['En cours', `${stats.actifs}/${MAX_CONCURRENT_REQUESTS}`], ['Plus rapide', stats.plusRapide ? `${stats.plusRapide} ms` : '']
    ],
  });
  if (GOOD_FILE) fs.writeFileSync(GOOD_FILE, '');
  let suivant = 0;
  async function worker() {
    while (suivant < liste.length) {
      const proxy = liste[suivant++];
      stats.actifs++;
      const ok = await verifier(proxy);
      stats.actifs--; stats.testes++;
      if (ok) {
        stats.valides++; stats[proxy.type]++;
        const sortie = FormatProxy.formater(proxy, proxy.type, FORMAT_SORTIE);
        if (GOOD_FILE && !sortiesEcrites.has(sortie)) { sortiesEcrites.add(sortie); fs.appendFileSync(GOOD_FILE, sortie + '\n'); }
      } else stats.echecs++;
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_REQUESTS, liste.length) || 1 }, worker));
  entete.terminer();
  console.log(`\n${stats.valides}/${stats.total} proxys valides (${P.etiquette(TYPES)})${GOOD_FILE ? ` dans ${GOOD_FILE}` : ''}`.green);
}

main().then(() => process.exit(0)).catch((e) => { console.error(`Erreur : ${e.message}`.red); process.exit(1); });
