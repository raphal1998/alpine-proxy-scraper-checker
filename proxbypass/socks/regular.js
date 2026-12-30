'use strict';
// Échantillon gratuit : 10 listes publiques lues directement, sans clé, pour essayer le programme.
// Quelques centaines de proxys SOCKS4 / SOCKS5, non testés. Les listes complètes passent par l'API (clé gratuite).
const fs = require('fs');
const axios = require('axios');

const SOURCES = [
  ['socks4', 'https://raw.githubusercontent.com/prxchk/proxy-list/main/socks4.txt'],
  ['socks4', 'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/socks4.txt'],
  ['socks4', 'https://raw.githubusercontent.com/mmpx12/proxy-list/master/socks4.txt'],
  ['socks4', 'https://proxy-scraper.de/socks4.txt'],
  ['socks4', 'https://proxywing.com/api/free-proxy-list?format=txt&proxy_format=ipport&protocol=socks4'],
  ['socks5', 'https://raw.githubusercontent.com/prxchk/proxy-list/main/socks5.txt'],
  ['socks5', 'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/socks5.txt'],
  ['socks5', 'https://raw.githubusercontent.com/mmpx12/proxy-list/master/socks5.txt'],
  ['socks5', 'https://proxy-scraper.de/socks5.txt'],
  ['socks5', 'https://proxywing.com/api/free-proxy-list?format=txt&proxy_format=ipport&protocol=socks5'],
];

for (const [type, url] of SOURCES) {
  axios.get(url, { timeout: 30000, responseType: 'text', transformResponse: (x) => x }).then(({ data }) => {
    const adresses = String(data).match(/(?<![\d.@])(?:\d{1,3}\.){3}\d{1,3}:\d{2,5}(?!\d)/g) || [];
    const lignes = [...new Set(adresses)].map((a) => (type === 'http' ? a : `${type}://${a}`));
    if (lignes.length) fs.appendFileSync('proxy.txt', lignes.join('\n') + '\n');
    console.log(`[regular] ${url} : ${lignes.length} proxys`);
  }).catch((e) => console.log(`[regular] ${url} : ${e.message}`));
}
