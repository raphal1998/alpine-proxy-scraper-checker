'use strict';
// Échantillon gratuit : 10 listes publiques lues directement, sans clé, pour essayer le programme.
// Quelques centaines de proxys HTTP / HTTPS, non testés. Les listes complètes passent par l'API (clé gratuite).
const fs = require('fs');
const axios = require('axios');

const SOURCES = [
  ['http', 'https://raw.githubusercontent.com/Thordata/awesome-free-proxy-list/main/proxies/http.txt'],
  ['http', 'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/http.txt'],
  ['http', 'https://raw.githubusercontent.com/prxchk/proxy-list/main/http.txt'],
  ['http', 'https://raw.githubusercontent.com/zloi-user/hideip.me/main/http.txt'],
  ['http', 'https://raw.githubusercontent.com/mmpx12/proxy-list/master/http.txt'],
  ['http', 'https://raw.githubusercontent.com/Zaeem20/FREE_PROXIES_LIST/master/http.txt'],
  ['http', 'https://raw.githubusercontent.com/roosterkid/openproxylist/main/HTTPS_RAW.txt'],
  ['http', 'https://raw.githubusercontent.com/mmpx12/proxy-list/master/https.txt'],
  ['http', 'https://proxy-scraper.de/http.txt'],
  ['http', 'https://proxywing.com/api/free-proxy-list?format=txt&proxy_format=ipport&protocol=http'],
];

for (const [type, url] of SOURCES) {
  axios.get(url, { timeout: 30000, responseType: 'text', transformResponse: (x) => x }).then(({ data }) => {
    const adresses = String(data).match(/(?<![\d.@])(?:\d{1,3}\.){3}\d{1,3}:\d{2,5}(?!\d)/g) || [];
    const lignes = [...new Set(adresses)].map((a) => (type === 'http' ? a : `${type}://${a}`));
    if (lignes.length) fs.appendFileSync('proxy.txt', lignes.join('\n') + '\n');
    console.log(`[regular] ${url} : ${lignes.length} proxys`);
  }).catch((e) => console.log(`[regular] ${url} : ${e.message}`));
}
