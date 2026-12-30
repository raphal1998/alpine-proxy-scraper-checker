// mainV2.js
require('./assets/filet');
// ============================================================================
// Meme travail que main.js (scrape les modules de proxbypass/ vers proxy.txt,
// compteur temps reel, erreur.txt, fin intelligente, dedup + resume final),
// MAIS le trafic vers les sources publiques (pas l'API Alpine) passe par une LISTE DE PROXYS que l'on filtre
// AVANT le lancement selon deux criteres demandes a l'utilisateur :
//
//   1) la LATENCE MAX (ms)  : on ne garde que les proxys qui repondent dessous.
//                             Repondre 'non' (ou 0) = ne PAS tester, tout garder.
//   2) le ou les PAYS       : ALL (tous), un pays (CH) ou plusieurs (CH, FR, DE),
//                             geolocalisation HORS LIGNE via ipdata/dbip-country-ipv4.csv.
//
// Lancement (arguments optionnels, sinon demandes un a un) :
//   node mainV2.js
//   node mainV2.js proxyc.txt 3000 CH,FR,DE maliste.txt 300 60
//                  \_entree_/ \ms/ \_pays_/ \_sortie_/  \ct/ \cs/
//   node mainV2.js proxyc.txt non CH,FR,DE maliste.txt        (non = pas de test de latence)
//
//   entree   : fichier de proxys a tester/utiliser (cherche a cote de ce script)
//   ms       : latence max en ms, ou 'non'/0 pour ne pas tester la latence
//   pays     : ALL, ou CH, ou CH,FR,DE
//   sortie   : fichier ou ecrire la liste scrapee (defaut proxy.txt)
//   ct (arg6): requetes simultanees du TEST de latence (defaut 200 ; ignore si 'non')
//   cs (arg7): requetes simultanees du SCRAPE (defaut 40)
//   types (arg8): http,https,socks4,socks5 (un ou plusieurs ; defaut : les quatre)
//
// Repartition : les proxys valides sont partages entre les sources de proxbypass
// (parts exclusives si assez de proxys, sinon tourniquet). Dans une source, chaque
// requete prend le proxy suivant de sa part. Toute erreur est reessayee via un
// proxy d'un AUTRE pays (3 tentatives max).
// ============================================================================

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const util = require("util");
const readline = require("readline");
const Protocoles = require("./assets/protocols");
const Socks = require("./assets/socks");
const FormatProxy = require("./assets/format_proxy");
const FORMAT_SORTIE = FormatProxy.choix(process.env.PROXY_OUTPUT_FORMAT);
require("colors").enable();

// https-proxy-agent@5 : export par defaut ET nomme ; on gere les deux.
const HttpsProxyAgent =
    require("https-proxy-agent").HttpsProxyAgent || require("https-proxy-agent");
const HttpProxyAgent =
    require("http-proxy-agent").HttpProxyAgent || require("http-proxy-agent");

// Versions d'origine des transports natifs (capturees avant tout patch).
const ORIG = { httpsGet: https.get.bind(https) };

// Contexte asynchrone : permet de savoir, au moment d'une requete (meme tres
// differee), de QUELLE source (module de proxbypass) elle provient, afin de lui
// attribuer uniquement SA part de proxys — sans modifier les modules.
const { AsyncLocalStorage } = require("async_hooks");
const als = new AsyncLocalStorage();
const TYPES = Protocoles.selection(process.argv[8] || process.env.PROXY_TYPES);
const TYPES_HTTP = TYPES.filter((t) => t === "http" || t === "https");
const TYPES_SOCKS = TYPES.filter((t) => t === "socks4" || t === "socks5");
process.env.PROXY_TYPES = TYPES.join(",");
process.env.SOCKS_TYPE = TYPES_SOCKS.length === 1 ? TYPES_SOCKS[0] : "";

// ---- Reglages (bornes pour ne jamais saturer la machine) ------------------
const MAX_HTTP = 40;          // requetes de scrape simultanees par defaut (reglable au lancement)
const MAX_NAVIGATEURS = 2;    // navigateurs Playwright simultanes maximum
const TIMEOUT_REQ = 12000;    // timeout par defaut d'une requete de scraping (ms)
const MAX_ESSAIS_SCRAPE = 3;  // tentatives par requete (chacune via un proxy d'un AUTRE pays)
const TEST_CONC = 200;        // proxys testes en parallele pendant le filtrage
const NAV_MAX_MS = 60000;     // securite : un navigateur oublie est ferme apres ce delai
const NAV_GOTO_MS = 9000;     // delai max d'une navigation Playwright via proxy (defaut Playwright = 30 s)
const DUREE_MAX_MIN = 10;     // plafond global du scan
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

// ---- Etat partage (compteur / resume, repris de main.js) ------------------
let FICHIER_PROXY = path.resolve("proxy.txt"); // nom choisi au lancement (defaut proxy.txt)
const FICHIER_ERREUR = path.resolve("erreur.txt");
const TTY = !!process.stdout.isTTY;
const WEB = !!process.env.ALPINE_WEB;     // console web (xterm.js) : afficher le compteur/les barres même sans vrai TTY
const T_COLS = process.stdout.columns || Number(process.env.ALPINE_COLS) || 80;   // largeur du terminal (web : fournie par le site)
const T_ROWS = process.stdout.rows || Number(process.env.ALPINE_ROWS) || 30;      // hauteur du terminal (web : fournie par le site)
const ANSI = /\x1b\[[0-9;]*m/g;
const debut = Date.now();
let proxiesVus = 0, erreurs = 0, modulesCharges = 0;
let offset = 0, ligneEnCours = 0, minuterie = null, fini = false, compteurActif = false, enTest = false;

// Les modules de proxbypass ecrivent en dur dans 'proxy.txt' : on redirige ces
// ecritures vers le fichier de sortie choisi, sans toucher aux modules.
(function redirigerSortie() {
    const vise = (p) => {
        try {
            if (typeof p === "number") return false;
            const s = p instanceof URL ? p.pathname : String(p);
            return path.basename(s).toLowerCase() === "proxy.txt" && path.resolve(s) !== FICHIER_PROXY;
        } catch (e) { return false; }
    };
    const convertir = (data) => {
        const contexte = als.getStore();
        if (!contexte || !contexte.famille) return data;
        const defaults = contexte.famille === "http" ? TYPES_HTTP : TYPES_SOCKS;
        return Protocoles.filtrerTexte(Buffer.isBuffer(data) ? data.toString("utf8") : String(data), TYPES, defaults);
    };
    for (const m of ["appendFileSync", "writeFileSync", "appendFile", "writeFile"]) {
        const orig = fs[m].bind(fs);
        fs[m] = (file, data, ...rest) => orig(vise(file) ? FICHIER_PROXY : file, vise(file) ? convertir(data) : data, ...rest);
    }
    const origWS = fs.createWriteStream.bind(fs);
    fs.createWriteStream = (file, ...rest) => origWS(vise(file) ? FICHIER_PROXY : file, ...rest);
})();

// ============================================================================
// 1) Parsing de la liste de proxys
// ============================================================================
// Accepte les quatre protocoles. Une ancienne ligne non typee est consideree
// comme HTTP dans la liste des relais afin d'eviter de la tester quatre fois.
function analyserProxys(contenu) {
    return Protocoles.lireListe(contenu, Protocoles.ALL, ["http"])
        .map((p) => ({ ...p, ip: p.host, port: String(p.port) }));
}

// ============================================================================
// 2) Geolocalisation PAYS hors ligne (DB-IP, ipdata/dbip-country-ipv4.csv)
// ============================================================================
let DB = null;
function ipToInt(ip) {
    const p = ip.split(".");
    if (p.length !== 4) return null;
    let r = 0;
    for (const x of p) { const o = Number(x); if (!(o >= 0 && o <= 255)) return null; r = r * 256 + o; }
    return r >>> 0;
}
function chargerDbPays() {
    if (DB) return DB;
    const csv = fs.readFileSync(path.join(__dirname, "ipdata", "dbip-country-ipv4.csv"), "utf-8");
    const lignes = csv.split("\n");
    const starts = new Uint32Array(lignes.length);
    const ends = new Uint32Array(lignes.length);
    const cc = new Array(lignes.length);
    let n = 0;
    for (const ligne of lignes) {
        if (!ligne) continue;
        const v = ligne.split(",");
        if (v.length < 3) continue;
        const s = ipToInt(v[0]), e = ipToInt(v[1]);
        if (s == null || e == null) continue;
        starts[n] = s; ends[n] = e; cc[n] = v[2].trim().toUpperCase(); n++;
    }
    DB = { starts, ends, cc, n };
    return DB;
}
function paysDeIp(ip) {
    const db = chargerDbPays();
    const v = ipToInt(ip);
    if (v == null) return null;
    let lo = 0, hi = db.n - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (v < db.starts[mid]) hi = mid - 1;
        else if (v > db.ends[mid]) lo = mid + 1;
        else return db.cc[mid];
    }
    return null;
}
// Interprete la reponse "latence" : un nombre > 0 => on filtre ; "non", "no",
// "skip", "aucun", "0", "-" => on NE teste PAS la latence (tous gardes tels quels).
// Renvoie null si vide/non reconnu (pour retomber sur le defaut ou redemander).
function interpreterLatence(txt) {
    const t = (txt == null ? "" : String(txt)).trim().toLowerCase();
    if (!t) return null;
    if (/^(non|no|n|skip|sans|aucun|aucune|0|-)$/.test(t)) return { sansTest: true };
    const v = parseInt(t, 10);
    if (Number.isFinite(v) && v > 0) return { sansTest: false, maxMs: v };
    return null;
}
function parsePays(txt) {
    if (!txt) return ["ALL"];
    const t = txt.split(/[,\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (t.length === 0 || t.includes("ALL")) return ["ALL"];
    const codes = [...new Set(t.filter((s) => /^[A-Z]{2}$/.test(s)))];
    return codes.length ? codes : ["ALL"];
}
function filtrerPays(proxys, pays) {
    if (!pays || pays.includes("ALL")) return proxys;
    const set = new Set(pays);
    const out = [];
    for (const p of proxys) {
        const cc = paysDeIp(p.ip);
        if (cc && set.has(cc)) { p.pays = cc; out.push(p); }
    }
    return out;
}

// ============================================================================
// 3) Test de LATENCE (on ne garde que les proxys qui repondent sous maxMs)
// ============================================================================
function testerProxy(proxyUrl, timeoutMs) {
    const proxy = Protocoles.lireLigne(proxyUrl);
    if (Protocoles.estSocks(proxy)) {
        const t0 = Date.now();
        return Socks.requeteHttp(proxy, "https://www.gstatic.com/generate_204", { timeout: timeoutMs, entetes: { "User-Agent": UA } })
            .then((r) => ({ ok: r.statut === 204 || r.statut === 200, ms: Date.now() - t0 }))
            .catch(() => ({ ok: false, ms: Date.now() - t0 }));
    }
    return new Promise((resolve) => {
        const t0 = Date.now();
        let fait = false, req = null, garde = null;
        const done = (ok) => {
            if (fait) return;
            fait = true;
            if (garde) clearTimeout(garde);
            try { if (req) req.destroy(); } catch (e) {}
            resolve({ ok, ms: Date.now() - t0 });
        };
        // Garde-fou ABSOLU : certains proxys renvoient une réponse qui ne se termine
        // jamais (ni 'end', ni 'error', ni 'timeout' socket). On garantit la résolution.
        garde = setTimeout(() => done(false), timeoutMs + 1500);
        let agent;
        try { agent = new HttpsProxyAgent(uriProxyHttp(proxy)); } catch (_) { return done(false); }
        try {
            req = ORIG.httpsGet(
                "https://www.gstatic.com/generate_204",
                { agent, timeout: timeoutMs, headers: { "User-Agent": UA } },
                (res) => {
                    const ok = res.statusCode === 204 || res.statusCode === 200;
                    res.resume();
                    res.on("end", () => done(ok));
                    res.on("error", () => done(false));
                }
            );
        } catch (_) { return done(false); }
        req.on("error", () => done(false));
        req.on("timeout", () => { try { req.destroy(); } catch (e) {} done(false); });
    });
}
async function testerPool(candidats, maxMs, concurrence, onProgress) {
    const timeout = Math.min(Math.max(maxMs, 1500), 20000);
    const bons = [];
    let idx = 0, faits = 0;
    async function worker() {
        while (idx < candidats.length) {
            const c = candidats[idx++];
            const { ok, ms } = await testerProxy(c.raw, timeout);
            faits++;
            if (ok && ms <= maxMs) bons.push({ ...c, ms });
            if (onProgress) onProgress(faits, candidats.length, bons.length);
        }
    }
    const n = Math.min(concurrence, candidats.length) || 1;
    // Pendant le test, les proxys morts/MITM emettent des erreurs reseau (socket
    // coupe, certificat auto-signe) qui remonteraient aux gestionnaires globaux :
    // un echec de proxy est normal (deja compte dans "valides"), on les tait.
    enTest = true;
    try {
        await Promise.all(Array.from({ length: n }, worker));
    } finally {
        enTest = false;
    }
    bons.sort((a, b) => a.ms - b.ms);
    return bons;
}

// ============================================================================
// 4) Routage : chaque SOURCE recoit sa PART de proxys (parts exclusives s'il y en
//    a assez, sinon partage equitable en tourniquet). Chaque requete d'une source
//    prend le proxy SUIVANT de sa part (pages differentes = proxys differents).
//    Toute erreur est reessayee via un proxy d'un AUTRE pays (max 3 tentatives).
//    La concurrence globale du scrape est bornee par un semaphore reglable.
// ============================================================================
const _agents = new Map();
function uriProxyHttp(proxy) {
    if (!proxy) throw new Error("proxy invalide");
    const auth = proxy.user ? `${encodeURIComponent(proxy.user)}:${encodeURIComponent(proxy.pass || "")}@` : "";
    const schema = proxy.type === "https" ? "https" : "http";
    return `${schema}://${auth}${proxy.host}:${proxy.port}`;
}
function agentPour(proxyUrl, securise = true) {
    const cle = `${securise ? "https" : "http"}|${proxyUrl}`;
    let a = _agents.get(cle);
    if (!a) {
        const proxy = Protocoles.lireLigne(proxyUrl);
        a = Protocoles.estSocks(proxy)
            ? Socks.agent(proxy, securise)
            : (securise ? new HttpsProxyAgent(uriProxyHttp(proxy)) : new HttpProxyAgent(uriProxyHttp(proxy)));
        _agents.set(cle, a);
    }
    return a;
}

class Semaphore {
    constructor(max) { this.max = Math.max(1, max | 0); this.cur = 0; this.q = []; }
    acquire() {
        if (this.cur < this.max) { this.cur++; return Promise.resolve(); }
        return new Promise((res) => this.q.push(res));
    }
    release() { const n = this.q.shift(); if (n) n(); else this.cur = Math.max(0, this.cur - 1); }
}
let semHttp = new Semaphore(MAX_HTTP);
const semNav = new Semaphore(MAX_NAVIGATEURS);

function estLocal(host) {
    return !host || /^(localhost|127\.|0\.0\.0\.0|::1|\[::1\])/i.test(host);
}
function hoteDe(a) {
    try {
        if (typeof a === "string") return new URL(a).hostname;
        if (a instanceof URL) return a.hostname;
        if (a && typeof a === "object") return a.hostname || a.host || "";
    } catch (_) {}
    return "";
}

// --- Etat du pool reparti par source ---------------------------------------
let POOL = [];              // [{raw, ip, port, pays}]
let SLICES = [];           // SLICES[i] = part (tableau de raw) de la source i
let idxSource = [];        // rotation par source : page suivante -> proxy suivant
let parPays = new Map();   // pays -> [raw, ...] (pour reessayer via un autre pays)
let paysParRaw = new Map();

// Repartit les proxys en nbSources parts. Parts exclusives s'il y a assez de
// proxys, sinon tourniquet (chaque source a au moins un proxy, partage equitable).
function repartir(raws, nbSources) {
    const M = raws.length, N = Math.max(1, nbSources), out = [];
    if (M === 0) { for (let i = 0; i < N; i++) out.push([]); return out; }
    if (M >= N) {
        for (let i = 0; i < N; i++) out.push(raws.slice(Math.floor(i * M / N), Math.floor((i + 1) * M / N)));
    } else {
        for (let i = 0; i < N; i++) out.push([raws[i % M]]);
    }
    return out;
}
function melanger(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}
function paysDeProxy(raw) { return paysParRaw.get(raw) || "??"; }

// Proxy a utiliser pour la requete courante, selon la source (contexte async).
function choisirProxySource() {
    const st = als.getStore();
    if (st && SLICES[st.i] && SLICES[st.i].length) {
        const slice = SLICES[st.i];
        const k = idxSource[st.i] = (idxSource[st.i] || 0) + 1;
        return slice[(k - 1) % slice.length];           // page suivante -> proxy suivant
    }
    return POOL.length ? POOL[Math.floor(Math.random() * POOL.length)].raw : null;
}
// Proxy d'un pays encore non essaye pour cette requete (sinon n'importe lequel).
function proxyAutrePays(dejaEssayes) {
    const libres = [...parPays.keys()].filter((p) => !dejaEssayes.has(p));
    const cles = libres.length ? libres : [...parPays.keys()];
    if (!cles.length) return null;
    const c = cles[Math.floor(Math.random() * cles.length)];
    const arr = parPays.get(c);
    return { raw: arr[Math.floor(Math.random() * arr.length)], pays: c };
}

function installerRotationProxy(poolObjs, nbSources, concScrape) {
    // Geolocalise le pool retenu (necessaire au partage par pays des reessais).
    POOL = poolObjs.map((p) => ({ raw: p.raw, ip: p.ip, port: p.port, pays: paysDeIp(p.ip) || "??" }));
    paysParRaw = new Map(POOL.map((p) => [p.raw, p.pays]));
    parPays = new Map();
    for (const p of POOL) { if (!parPays.has(p.pays)) parPays.set(p.pays, []); parPays.get(p.pays).push(p.raw); }
    SLICES = repartir(melanger(POOL.map((p) => p.raw)), nbSources);
    idxSource = new Array(nbSources).fill(0);
    semHttp = new Semaphore(concScrape > 0 ? concScrape : MAX_HTTP);

    // --- axios : intercepteurs (couvre tous les modules en axios.get) --------
    const axios = require("axios");
    axios.interceptors.request.use(async (config) => {
        const hote = hoteDe(config.url) || (config.baseURL ? hoteDe(config.baseURL) : "");
        if (estLocal(hote)) return config;              // jamais de proxy en local
        await semHttp.acquire();                        // borne la concurrence du scrape
        config.__slot = true;
        let raw = config.__proxyForce;                  // defini par un reessai (autre pays)
        if (!raw) { raw = choisirProxySource(); config.__essayes = new Set(); }
        if (!raw) { config.proxy = false; return config; }
        config.__proxyForce = raw;
        if (config.__essayes) config.__essayes.add(paysDeProxy(raw));
        config.httpAgent = agentPour(raw, false);
        config.httpsAgent = agentPour(raw, true);
        config.proxy = false;                           // coupe la detection proxy native d'axios
        if (config.timeout == null) config.timeout = TIMEOUT_REQ;
        return config;
    });
    const liberer = (config) => { if (config && config.__slot) { config.__slot = false; semHttp.release(); } };
    axios.interceptors.response.use(
        (resp) => { liberer(resp.config); return resp; },
        (error) => {
            const config = error.config;
            liberer(config);
            if (!config) return Promise.reject(error);
            config.__essais = config.__essais || 1;
            if (config.__essais < MAX_ESSAIS_SCRAPE) {   // reessaie via un proxy d'un AUTRE pays
                config.__essais++;
                const alt = proxyAutrePays(config.__essayes || new Set());
                if (alt) { config.__proxyForce = alt.raw; if (config.__essayes) config.__essayes.add(alt.pays); }
                return axios(config);
            }
            return Promise.reject(error);
        }
    );

    // --- http / https natifs (ex: proxbypass/nettoyer.js) --------------------
    patchNatif(http, false);
    patchNatif(https, true);

    // --- Playwright : un proxy (de la part de la source) par navigateur ------
    try {
        const playwright = require("playwright");
        const chr = playwright && playwright.chromium;
        if (chr && !chr.__patchProxy) {
            const origLaunch = chr.launch.bind(chr);
            chr.launch = async (options = {}) => {
                await semNav.acquire();
                let libere = false;
                const release = () => { if (!libere) { libere = true; semNav.release(); } };
                try {
                    if (!options.proxy) {
                        const raw = choisirProxySource();
                        if (raw) {
                            const proxy = Protocoles.lireLigne(raw);
                            options = { ...options, proxy: { server: Protocoles.estSocks(proxy) ? proxy.raw : uriProxyHttp(proxy) } };
                        }
                    }
                    const browser = await origLaunch(options);
                    // Délais de navigation COURTS : via un proxy lent/mort, une page ne
                    // doit pas bloquer 30 s (défaut Playwright). On échoue vite et on passe.
                    const bornerDelais = (o) => { try { o.setDefaultNavigationTimeout(NAV_GOTO_MS); o.setDefaultTimeout(NAV_GOTO_MS); } catch (e) {} };
                    const origNewContext = browser.newContext.bind(browser);
                    browser.newContext = async (...a) => { const ctx = await origNewContext(...a); bornerDelais(ctx); return ctx; };
                    const origNewPage = browser.newPage.bind(browser);
                    browser.newPage = async (...a) => { const pg = await origNewPage(...a); bornerDelais(pg); return pg; };
                    const origClose = browser.close.bind(browser);
                    browser.close = async (...a) => { try { return await origClose(...a); } finally { release(); } };
                    const secu = setTimeout(() => { release(); try { browser.close(); } catch (_) {} }, NAV_MAX_MS);
                    if (secu.unref) secu.unref();
                    return browser;
                } catch (e) { release(); throw e; }
            };
            chr.__patchProxy = true;
        }
    } catch (_) { /* playwright absent : on ignore */ }
}

function patchNatif(mod, securise) {
    if (mod.__patchProxy) return;
    const origRequest = mod.request;
    mod.request = function (...args) { return origRequest.apply(this, injecterAgent(args, securise)); };
    mod.get = function (...args) { const req = mod.request(...args); req.end(); return req; };
    mod.__patchProxy = true;
}
function injecterAgent(args, securise = true) {
    args = [...args];
    if (estLocal(hoteDe(args[0]))) return args;         // local : pas de proxy
    let i = -1;
    if (typeof args[0] === "string" || args[0] instanceof URL) {
        if (args[1] && typeof args[1] === "object") i = 1;
        else { args.splice(1, 0, {}); i = 1; }
    } else if (args[0] && typeof args[0] === "object") { i = 0; }
    else return args;
    if (!args[i].agent) { const raw = choisirProxySource(); if (raw) args[i].agent = agentPour(raw, securise); }
    return args;
}

// ============================================================================
// 5) Compteur temps reel, journal des erreurs, resume final (repris de main.js)
// ============================================================================
function lireNouveau() {
    let taille;
    try { taille = fs.statSync(FICHIER_PROXY).size; } catch (e) { return; }
    if (taille < offset) { offset = 0; proxiesVus = 0; ligneEnCours = 0; }
    if (taille === offset) return;
    const buf = Buffer.alloc(taille - offset);
    const fd = fs.openSync(FICHIER_PROXY, "r");
    try { fs.readSync(fd, buf, 0, buf.length, offset); } finally { fs.closeSync(fd); }
    offset = taille;
    for (const b of buf) {
        if (b === 10) { if (ligneEnCours) proxiesVus++; ligneEnCours = 0; }
        else if (b !== 13 && b !== 32) ligneEnCours++;
    }
}
function regionDefilement() {
    if (TTY || WEB) process.stdout.write(`\x1b7\x1b[3;${T_ROWS}r\x1b8`);
}
function dessinerEntete() {
    lireNouveau();
    const sec = Math.round((Date.now() - debut) / 1000);
    process.title = `Alpine-scrape V2 - ${proxiesVus} proxies - ${erreurs} erreurs`;
    if (!TTY && !WEB) return;
    const texte = ` Proxies scrapés : ${String(proxiesVus).green.bold}   Erreurs : ${String(erreurs).red.bold}` +
        `   Modules : ${modulesCharges}   Sorties : ${POOL.length}   Temps : ${sec} s ${fini ? "  (terminé)" : ""}`;
    process.stdout.write(`\x1b7\x1b[1;1H\x1b[2K${texte}\x1b[2;1H\x1b[2K${"─".repeat(T_COLS).gray}\x1b8`);
}
function demarrerCompteur() {
    compteurActif = true;
    if (TTY || WEB) {
        // Ecran propre : on enleve la banniere, la sortie du test et tout reste du
        // terminal, sinon la zone de defilement se superpose a l'ancien contenu.
        process.stdout.write("\x1b[2J\x1b[3J\x1b[H");
        regionDefilement();                 // zone de defilement : lignes 3..bas
        process.stdout.write("\x1b[3;1H");  // curseur juste sous l'entete (2 lignes)
        process.stdout.on("resize", () => { regionDefilement(); dessinerEntete(); });
    }
    minuterie = setInterval(dessinerEntete, 250);
    minuterie.unref();
}
function noterErreur(texte) {
    erreurs++;
    const uneLigne = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(" | ");
    try { fs.appendFileSync(FICHIER_ERREUR, `${new Date().toLocaleString("fr-CH")}  ${uneLigne}\n`); } catch (e) {}
}
function intercepter(original, toujoursErreur) {
    return (...args) => {
        const brut = util.format(...args);
        const propre = brut.replace(ANSI, "");
        if (compteurActif && !fini && (toujoursErreur || brut.includes("\x1b[31m") || /^\[ERR\]/.test(propre) ||
            /no proxies found|no matches found|found 0 proxies/i.test(propre))) noterErreur(propre);
        original((TTY || WEB) ? brut : propre);
    };
}
console.log = intercepter(console.log.bind(console), false);
console.error = intercepter(console.error.bind(console), true);
process.on("unhandledRejection", (e) => { if (enTest) return; console.error(`[${"MODULE".red}] ${e && e.message || e}`); });
process.on("uncaughtException", (e) => { if (enTest) return; console.error(`[${"MODULE".red}] ${e && e.message || e}`); });

// Conserve le protocole : indispensable dans une liste mixte.
function normaliserSortie(l) {
    const p = Protocoles.lireLigne(l);
    return p && p.type && TYPES.includes(p.type) ? FormatProxy.formater(p, p.type, FORMAT_SORTIE) : null;
}

function terminer(raison) {
    if (fini) return;
    fini = true;
    if (minuterie) clearInterval(minuterie);
    dessinerEntete();
    let lignes = [];
    try { lignes = fs.readFileSync(FICHIER_PROXY, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean); } catch (e) {}
    // Normalise, filtre les protocoles choisis et deduplique sans perdre le type.
    const nettes = lignes.map(normaliserSortie).filter(Boolean);
    const uniques = [...new Set(nettes)];
    fs.writeFileSync(FICHIER_PROXY, uniques.length ? uniques.join("\n") + "\n" : "", "utf8");
    if (TTY || WEB) process.stdout.write(`\x1b[r\x1b[${T_ROWS};1H\n`);
    const ligne = "─".repeat(46);
    console.log(`\n${ligne}\n  Résultat final${raison ? ` (${raison})` : ""}\n${ligne}`);
    console.log(`  Total: ${String(lignes.length).cyan}  Duplicate: ${String(lignes.length - uniques.length).yellow}` +
        `  Final: ${String(uniques.length).green}  Erreur: ${String(erreurs).red}`);
    console.log(`  Durée : ${Math.round((Date.now() - debut) / 1000)} s   Sorties utilisées : ${POOL.length}`);
    console.log(`  Proxies : ${FICHIER_PROXY}`);
    console.log(`  Protocoles : ${Protocoles.etiquette(TYPES)}`);
    if (erreurs) console.log(`  Erreurs : ${FICHIER_ERREUR}`);
    console.log(ligne);
}
process.on("SIGINT", () => { terminer("arrêt manuel Ctrl+C"); process.exit(130); });

// ============================================================================
// 6) Banniere Alpine-scrape (truecolor + cadre arrondi, reprise de main.js)
// ============================================================================
function banner() {
    const COLOR = !!process.stdout.isTTY && !process.env.NO_COLOR;
    try { if (process.platform === "win32" && COLOR) process.stdout.write("\x1b[0m"); } catch (e) {}
    const ESC = "\x1b[", R = COLOR ? ESC + "0m" : "";
    const fg = (r, g, b) => (COLOR ? `${ESC}38;2;${r};${g};${b}m` : "");
    const FRAME = fg(90, 102, 120), INDIGO = fg(129, 140, 248), PINK = fg(244, 114, 182);
    const lerp = (a, b, t) => Math.round(a + (b - a) * t);
    const STOPS = [[56, 189, 248], [129, 140, 248], [192, 132, 252], [244, 114, 182]];
    const grad = (t) => {
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const seg = STOPS.length - 1, x = t * seg, i = Math.min(Math.floor(x), seg - 1), f = x - i;
        const a = STOPS[i], b = STOPS[i + 1];
        return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
    };
    const ART = [
        "    ___    __      _",
        "   /   |  / /___  (_)___  ___        ___________________ _____  ___",
        "  / /| | / / __ \\/ / __ \\/ _ \\______/ ___/ ___/ ___/ __ `/ __ \\/ _ \\",
        " / ___ |/ / /_/ / / / / /  __/_____(__  ) /__/ /  / /_/ / /_/ /  __/",
        "/_/  |_/_/ .___/_/_/ /_/\\___/     /____/\\___/_/   \\__,_/ .___/\\___/",
        "        /_/                                           /_/"
    ];
    const W = Math.max(...ART.map((l) => l.length));
    const body = ART.map((l) => l.padEnd(W));
    const H = body.length, padX = 3, inner = W + padX * 2;
    const paint = (line, y) => {
        let out = "";
        for (let x = 0; x < line.length; x++) {
            const ch = line[x];
            if (ch === " ") { out += " "; continue; }
            const [r, g, b] = grad((x / (W - 1) + y / (H - 1)) / 2);
            out += fg(r, g, b) + ch;
        }
        return out + R;
    };
    const LABEL = " ALPINE-SCRAPE V2 ";
    const k = inner - (1 + 1 + LABEL.length + 1);
    const edge = FRAME + "\u2502" + R;
    const sub = "proxy scraper via liste de proxys (pays + latence)";
    const credit = "by: Raphal";
    const BOX = inner + 2;
    const out = [""];
    out.push(FRAME + "\u256d\u2500\u2524" + R + PINK + LABEL + R + FRAME + "\u251c" + "\u2500".repeat(Math.max(0, k)) + "\u256e" + R);
    out.push(edge + " ".repeat(inner) + edge);
    for (let y = 0; y < H; y++) out.push(edge + " ".repeat(padX) + paint(body[y], y) + " ".repeat(padX) + edge);
    out.push(edge + " ".repeat(inner) + edge);
    out.push(edge + " ".repeat(padX) + INDIGO + sub + R + " ".repeat(Math.max(0, inner - padX * 2 - sub.length)) + " ".repeat(padX) + edge);
    out.push(FRAME + "\u2570" + "\u2500".repeat(inner) + "\u256f" + R);
    out.push(PINK + " ".repeat(Math.max(0, BOX - credit.length)) + credit + R);
    out.push("");
    process.stdout.write(out.join("\n") + "\n");
}

// ============================================================================
// 7) Invites + orchestration
// ============================================================================
function demander(question) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question(question, (rep) => { rl.close(); resolve(rep.trim()); });
    });
}

async function principal() {
    console.clear();
    banner();

    // --- Reglages : arguments, sinon demandes ------------------------------
    let nom = process.argv[2];
    if (!nom) nom = await demander(`[${"PROXY".cyan}] Fichier de proxys (ex: proxyc.txt) : `);
    if (!nom) { console.log(`[${"ERREUR".red}] Aucun fichier indiqué. Arrêt.`); process.exit(1); }

    let lat = interpreterLatence(process.argv[3]);
    if (!lat && process.argv[3] != null) lat = { sansTest: false, maxMs: 5000 }; // argv fourni mais flou -> defaut
    if (!lat) {
        const rep = await demander(`[${"PROXY".cyan}] Latence max en ms (ou 'non' pour ne pas filtrer ; défaut 5000) : `);
        lat = interpreterLatence(rep) || { sansTest: false, maxMs: 5000 };
    }
    const sansTest = lat.sansTest;
    const maxMs = lat.maxMs || 5000;

    let paysTxt = process.argv[4];
    if (!paysTxt) paysTxt = await demander(`[${"PROXY".cyan}] Pays : ALL, ou CH, ou CH,FR,DE (défaut ALL) : `);
    const pays = parsePays(paysTxt);

    let sortie = process.argv[5];
    if (!sortie) sortie = await demander(`[${"PROXY".cyan}] Fichier de sortie (défaut proxy.txt) : `);
    if (!sortie) sortie = "proxy.txt";
    FICHIER_PROXY = path.resolve(sortie);

    // --- Concurrence : requetes simultanees du TEST (si test) et du SCRAPE ---
    let concTest = TEST_CONC;
    if (!sansTest) {
        let c = parseInt(process.argv[6], 10);
        if (!Number.isFinite(c)) c = parseInt(await demander(`[${"PROXY".cyan}] Requêtes simultanées pour le TEST (défaut ${TEST_CONC}) : `), 10);
        concTest = Number.isFinite(c) && c > 0 ? Math.min(c, 1000) : TEST_CONC;
    }
    let concScrape = parseInt(process.argv[7], 10);
    if (!Number.isFinite(concScrape)) concScrape = parseInt(await demander(`[${"PROXY".cyan}] Requêtes simultanées pour le SCRAPE (défaut ${MAX_HTTP}) : `), 10);
    concScrape = Number.isFinite(concScrape) && concScrape > 0 ? Math.min(concScrape, 1000) : MAX_HTTP;

    // --- Lecture de la liste (AVANT toute suppression de proxy.txt) --------
    const chemin = path.resolve(__dirname, nom);
    if (!fs.existsSync(chemin)) { console.log(`[${"ERREUR".red}] Fichier introuvable : ${chemin}`); process.exit(1); }
    const tous = analyserProxys(fs.readFileSync(chemin, "utf-8"));
    if (tous.length === 0) { console.log(`[${"ERREUR".red}] Aucun proxy valide dans ${nom}. Arrêt.`); process.exit(1); }
    console.log(`[${"PROXY".cyan}] ${tous.length} proxys lus dans ${nom}` +
        `  |  ${sansTest ? "latence non filtrée" : "latence max " + maxMs + " ms"}` +
        `  |  pays ${pays.join(", ")}  |  sortie ${path.basename(FICHIER_PROXY)}  |  scrape ${concScrape} req.`);

    // --- Filtre PAYS (hors ligne) ------------------------------------------
    let candidats = tous;
    if (!pays.includes("ALL")) {
        process.stdout.write(`[${"PAYS".cyan}] géolocalisation hors ligne…\r`);
        candidats = filtrerPays(tous, pays);
        console.log(`[${"PAYS".cyan}] ${candidats.length} proxys dans ${pays.join(", ")} (sur ${tous.length})     `);
        if (candidats.length === 0) { console.log(`[${"ERREUR".red}] Aucun proxy dans ces pays. Arrêt.`); process.exit(1); }
    }

    // --- Filtre LATENCE (optionnel : refuse au lancement = pas de test) -----
    let pool;
    if (sansTest) {
        pool = candidats.slice();
        console.log(`[${"TEST".yellow}] test de latence ignoré — ${pool.length} proxys utilisés tels quels`);
    } else {
        console.log(`[${"TEST".cyan}] test de latence de ${candidats.length} proxys (max ${maxMs} ms, ${concTest} en parallèle)…`);
        pool = await testerPool(candidats, maxMs, concTest, (faits, total, ok) => {
            if (TTY || WEB) process.stdout.write(`\r[${"TEST".cyan}] ${faits}/${total}  valides: ${String(ok).green}\x1b[K`);
        });
        if (TTY || WEB) process.stdout.write("\n");
        if (pool.length === 0) {
            console.log(`[${"ERREUR".red}] Aucun proxy ne répond sous ${maxMs} ms. Arrêt (proxy.txt conservé).`);
            process.exit(1);
        }
        console.log(`[${"OK".green}] ${pool.length} proxys valides` +
            `  |  plus rapide ${pool[0].ms} ms  |  plus lent ${pool[pool.length - 1].ms} ms`);
    }

    // --- Repartition des proxys par source + routage (concurrence du scrape) -
    const familles = [
        ...(TYPES_HTTP.length ? [{ nom: "http", dossier: path.join(__dirname, "proxbypass", "http") }] : []),
        ...(TYPES_SOCKS.length ? [{ nom: "socks", dossier: path.join(__dirname, "proxbypass", "socks") }] : []),
    ];
    const bypasses = familles.flatMap((famille) =>
        fs.readdirSync(famille.dossier).filter((f) => f.endsWith(".js"))
            .map((file) => ({ file, famille: famille.nom, dossier: famille.dossier }))
    );
    installerRotationProxy(pool, bypasses.length, concScrape);
    const parPart = Math.floor(POOL.length / bypasses.length);
    console.log(`[${"PART".cyan}] ${POOL.length} proxys répartis sur ${bypasses.length} sources` +
        ` (~${parPart >= 1 ? parPart : "<1 (partage en tourniquet)"} par source)`);

    // --- Phase scraping (compteur, fin intelligente) ------------------------
    try { fs.rmSync(FICHIER_PROXY, { force: true }); } catch (e) {}
    try { fs.rmSync(FICHIER_ERREUR, { force: true }); } catch (e) {}
    demarrerCompteur();
    process.argv = process.argv.slice(0, 2); // nettoyer.js lit argv[2] : neutralise -> ecrit 'proxy.txt' (redirige)

    for (let i = 0; i < bypasses.length; i++) {
        const { file, famille, dossier } = bypasses[i];
        const bypassname = `${famille}/${file.replace(/\.js$/, "")}`;
        // als.run : toutes les requetes (meme differees) de ce module heritent de
        // son index de source -> elles n'utilisent que SA part de proxys.
        als.run({ i, name: bypassname, famille }, () => {
            try {
                require(path.join(dossier, file));
                modulesCharges++;
                console.log(`[${"INFO".green}] Loading ${bypassname} (part: ${SLICES[i] ? SLICES[i].length : 0} proxys)`);
            } catch (e) {
                console.log(`[${bypassname.toUpperCase().red}] module en échec au chargement : ${e.message}`);
            }
        });
    }
    dessinerEntete();

    // Fin quand plus aucun module n'a de travail en cours, avec plafond de securite.
    process.on("beforeExit", () => terminer());
    setTimeout(() => { terminer(`limite de ${DUREE_MAX_MIN} min atteinte`); process.exit(0); }, DUREE_MAX_MIN * 60000).unref();
}

if (require.main === module) {
    principal().catch((e) => { console.error(`[${"FATAL".red}] ${e && e.message || e}`); process.exit(1); });
}

module.exports = {
    analyserProxys, paysDeIp, parsePays, interpreterLatence, filtrerPays,
    testerProxy, testerPool, repartir, installerRotationProxy, injecterAgent,
    __test: {
        als,
        choisirProxySource, proxyAutrePays,
        getSlices: () => SLICES, getPool: () => POOL, getParPays: () => parPays
    }
};
