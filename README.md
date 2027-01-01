# Alpine-scrape

> ## 🎁 The first 100 subscribers keep their price
>
> **Your subscription price will not go up**, even as the service keeps growing. Every day we work on it: new sources are
> added, more proxies of every type are scraped, and more verified proxies are made available. To thank the first 100
> customers for backing the project early, their price stays the same, even when the scraped and verified lists become
> much bigger.

> ## 🎁 Les 100 premiers abonnés gardent leur prix
>
> **Le prix de ton abonnement n'augmentera pas**, même quand le service grandira. Nous y travaillons chaque jour : de
> nouvelles sources sont ajoutées, davantage de proxys de tous types sont collectés, et de plus en plus de proxys
> vérifiés sont mis à disposition. Pour remercier les 100 premiers clients d'avoir contribué dès le début, leur prix ne
> bougera pas, même quand les listes (scrapées et vérifiées) seront bien plus grandes.

**[English](#english)** · **[Français](#français)**

# English

A **free** tool to fetch public proxy lists (HTTP, HTTPS, SOCKS4, SOCKS5), check, filter and rank them. It runs in a
command window or in a browser, on your own PC (Windows). The website and the API documentation are available in English and French; the program's own menus are in French.

![The Alpine Proxy website](docs/img/site-accueil.jpg)

<!-- chiffres:en -->
**Right now on [proxy.alpine-makers.ch](https://proxy.alpine-makers.ch)**

| | |
|---|---:|
| Unique addresses, all types | 1,112,015 (+526,970 today, +526,970 this week) |
| Scraped HTTP/S proxies | 1,022,432 (+507,496 today, +507,496 this week) |
| Scraped SOCKS4 proxies | 480,914 (+52,880 today, +52,880 this week) |
| Scraped SOCKS5 proxies | 564,018 (+84,123 today, +84,123 this week) |
| Sources scraped | 297 (+13 today, +13 this week) |
| Sources checked | 221 today, 221 this week |
| Sources rejected | 212 today, 212 this week |
| Excellent reputation | 55.6% |
| Good reputation | 44.2% |
| Different networks (ASN) | 24,435 |
| Different countries | 226 |
| Output formats | 3 |
| Last scrape | 2027-01-01 18:44 UTC |
| Last check | 2027-01-01 18:35 UTC |
<!-- chiffres:en -->

## Contents

- [How it works](#how-it-works)
- [Try it without a key](#try-it-without-a-key) · [Add your own sources](#add-your-own-sources)
- [Get a free key](#-get-a-free-key)
- [Step-by-step installation](#step-by-step-installation)
- [How many proxies?](#how-many-proxies) · [Plans](#plans) · [The methods](#the-methods)
- [The menu](#what-the-menu-does) · [Screenshots](#screenshots) · [The API](#the-api)
- [Troubleshooting](#troubleshooting) · [Privacy and security](#privacy-and-security)
- [Legal notice](#️-legal-notice)

## How it works

1. The **Alpine Proxy** servers ([proxy.alpine-makers.ch](https://proxy.alpine-makers.ch)) continuously receive lists
   that are collected, merged and stripped of duplicates.
2. This program **downloads these ready-made lists** through the API, with your key: this is where the bulk of the
   proxies comes from, and a full scrape takes a few minutes. It also reads a small number of public lists directly from
   your PC (10 per family, HTTP and SOCKS).
3. You then check the proxies with the checkers, filter by country or reputation and remove duplicates: all of this runs
   on your PC.

```
sources publiques → collecte Alpine Proxy → API (ta clé) → proxy.txt → checkers et filtres sur ton PC
```

That is: public sources → Alpine Proxy collection → API (your key) → `proxy.txt` → checkers and filters on your PC.

## Try it without a key

Without a key, the program still reads the **10 public lists** per family (`proxbypass/http/regular.js` and
`proxbypass/socks/regular.js`), which it also reads when you have a key: enough to get a few hundred to a few thousand
proxies and see how it works. The message `Clé manquante` ("Key missing") is then expected. The full lists require a key.

### Add your own sources

You can enrich the scrape run from your own PC with your own proxy sources. Open one of the two files below and add one
line per address inside the `const SOURCES = [ ... ];` array, then save and run the scrape again:

```js
  ['http', 'https://example.com/my-list.txt'],     // proxbypass/http/regular.js
  ['socks4', 'https://example.com/socks4.txt'],    // proxbypass/socks/regular.js
  ['socks5', 'https://example.com/socks5.txt'],    // proxbypass/socks/regular.js
```

- The first value is the type: `http` in the HTTP file, `socks4` or `socks5` in the SOCKS file.
- The address must return plain text (or a page) in which the proxies are written as IPv4 `ip:port`. Domain names and
  proxies with `user:password@` are ignored.
- Each address is read once (no pagination), with a 30-second timeout. The result appears as `[regular] address : N proxys`.

## 🔑 Get a free key

**Add me on Discord: `raphal1998`**, then send me a message. The free key is given on request, with no conditions.

- API documentation: <https://proxy.alpine-makers.ch/doc>
- Your account (quota, new key, support): <https://proxy.alpine-makers.ch>

![The API documentation](docs/img/site-doc.jpg)

## Step-by-step installation

1. Install [Node.js](https://nodejs.org) 18 or newer. For the browser version, also install
   [Python](https://www.python.org) 3.10 or newer.
2. Download the project (**Code > Download ZIP** button) and unzip it.
3. Copy the `.env.example` file, name the copy `.env`, and replace both values (your Discord username and your key):
   ```
   ALPINE_USER=ton_pseudo_discord
   ALPINE_KEY=ta_cle
   ```
   These lines must **not** start with `#` (a line with `#` is ignored). Check that the file is really named `.env` and
   not `.env.txt`.
4. Run `start-proxy-app.bat` (command window) or `start-proxy-website.bat` (browser). On first launch, the dependencies
   are installed automatically.
5. Choose **1 · Proxy Scraper [own computer]**, then the type or types.
6. The proxies are saved to `proxy.txt`, in the project folder.

| File | Effect |
|---|---|
| `start-proxy-app.bat` | Menu in a command window |
| `start-proxy-website.bat` | The same menu in the browser: <http://127.0.0.1:8765> |
| `stop-proxy-website.bat` | Stops the local website |

From the command line: `npm install`, then `node index.js` (menu) or `node main.js` (direct scrape).

## How many proxies?

Figures from 30.12.2026, **275 sources** collected, **without duplicates**, all methods combined:

| Type | Proxies |
|---|---|
| HTTP / HTTPS | **509'614** |
| SOCKS4 | **427'842** |
| SOCKS5 | **478'869** |
| Distinct addresses, all types combined | **585'045** |

These numbers change with every collection; today's figures are on the website's home page. The same address can be in
several lists, so the three types do not add up. These proxies are **collected, not checked**: many do not answer. Run a
checker to keep the ones that work. Each list you receive is limited by your plan's number of lines.

## Plans

![The plans](docs/img/site-offres.jpg)

| Plan | Requests per hour (all methods) | Methods | Lines per list | Verified proxies (check) | Price |
|---|---|---|---|---|---|
| Free | 10 | 45 | 50'000 | no | free |
| Premium | 60 | 96 | 150'000 | no | €5 / month |
| VIP | 120 | 96 | 300'000 | no | €10 / month |
| VIP+ | 300 | 96 | 600'000 | no | €20 / month |
| Titan | 600 | 96 | unlimited | **yes** (3, 5, 10 and 15 s) | €30 / month |

**New on the website: the check.** Our servers now test the proxies. Titan includes the verified lists (HTTP, HTTPS,
SOCKS4, SOCKS5, sorted by response time) in the API Panel, and the home page offers up to 50 verified proxies per type for
free, also copied to the [free-proxy](free-proxy) folder of this repository after each check.

Paid plans last 30 days, do not renew automatically and are paid in crypto from your account. On the free plan, `nexus`
is served in a reduced version. The current terms are on <https://proxy.alpine-makers.ch>.

## The methods

96 collection methods, identified by a code name:

- `cipher-alpha` · `cipher-bravo` · `cipher-charlie` · `cipher-delta` · `cipher-echo` · `cipher-foxtrot` · `cipher-golf` · `cipher-hotel`
- `crawler-alpha` · `crawler-bravo` · `crawler-charlie` · `crawler-delta` · `crawler-echo` · `crawler-foxtrot` · `crawler-golf` · `crawler-hotel`
- `daemon-alpha` · `daemon-bravo` · `daemon-charlie` · `daemon-delta` · `daemon-echo` · `daemon-foxtrot` · `daemon-golf` · `daemon-hotel`
- `dumper-alpha` · `dumper-bravo` · `dumper-charlie` · `dumper-delta` · `dumper-echo`
- `ghost-alpha` · `ghost-bravo` · `ghost-charlie`
- `harvester-alpha` · `harvester-bravo` · `harvester-charlie` · `harvester-delta` · `harvester-echo` · `harvester-foxtrot` · `harvester-golf` · `harvester-hotel`
- `nexus`
- `nomad-alpha` · `nomad-bravo` · `nomad-charlie` · `nomad-delta` · `nomad-echo`
- `packet-alpha` · `packet-bravo` · `packet-charlie`
- `parser-alpha` · `parser-bravo` · `parser-charlie` · `parser-delta` · `parser-echo` · `parser-foxtrot`
- `pulsar`
- `radar-alpha` · `radar-bravo` · `radar-charlie` · `radar-delta` · `radar-echo` · `radar-foxtrot` · `radar-golf` · `radar-hotel`
- `sniffer-alpha` · `sniffer-bravo` · `sniffer-charlie` · `sniffer-delta` · `sniffer-echo` · `sniffer-foxtrot` · `sniffer-golf` · `sniffer-hotel`
- `spider-alpha` · `spider-bravo` · `spider-charlie` · `spider-delta` · `spider-echo` · `spider-foxtrot` · `spider-golf` · `spider-hotel`
- `vector-alpha` · `vector-bravo` · `vector-charlie` · `vector-delta` · `vector-echo` · `vector-foxtrot` · `vector-golf` · `vector-hotel`
- `wraith-alpha` · `wraith-bravo` · `wraith-charlie` · `wraith-delta` · `wraith-echo` · `wraith-foxtrot` · `wraith-golf` · `wraith-hotel`

Telegram, dedicated websites, GitHub lists: new sources are added on the server side, and the lists benefit from them
without you changing anything.

## What the menu does

| No. | Tool | What it does |
|---|---|---|
| 1 | Proxy Scraper [own computer] | Requests the lists of all the methods in your plan, then removes duplicates |
| 2 | Proxy Scraper [via proxy] ⚠️ | The same scrape; direct reads of public lists go through your proxies (requests to the Alpine API stay direct) |
| 3 | Local Checker [own computer] | Checks which proxies answer, from your PC |
| 4 | Local Checker [via proxy] ⚠️ | The same check through relay proxies |
| 5 | API Checker [own computer] | Checks through public APIs: exit IP, country, proxy or hosting. HTTPS and SOCKS proxies: ipcheckerapi.com (with blacklists). HTTP proxies: ip-api.com, over unencrypted HTTP (no blacklists) |
| 6 | API Checker [via proxy] ⚠️ | The same qualification through relay proxies |
| 7 | Country Filter | Keeps the proxies from the chosen countries |
| 8 | Reputation Filter | Keeps the proxies whose IP has a good reputation |
| 9 | Duplicate Cleaner | Counts and removes the duplicates in a list |
| 10 | Port Ranking | Ranks the most used ports |

⚠️: see the legal notice below.

Each tool has a settings screen: proxy types (one, several or all four), input and output files, timeouts, number of
simultaneous connections, countries. The settings are remembered.

### List formats

| Choice | Example |
|---|---|
| `ip:port` (default) | `1.2.3.4:8080` |
| `protocole://ip:port` (protocol://ip:port) | `socks5://1.2.3.4:1080` — HTTP and HTTPS proxies are all written `http://` |
| `urllib3` | `http://1.2.3.4:8080` and `https://1.2.3.4:8080` |

The checkers can read all three formats.

## Screenshots

### Website and API Panel

**50 free verified proxies per type** on the home page:

![Free proxies](docs/img/site-gratuits.jpg)

**Panel API** :

![Panel API](docs/img/panel-api.jpg)

**Map of unverified proxies**, country by country:

![Map of unverified proxies](docs/img/panel-carte.jpg)

### Application (command window)

![The application menu](docs/img/app-menu.jpg)

During a scrape, each method reports what it received (sample output; `proxys` means "proxies"):

```
[all/http] 150000 proxys
[all/socks4] 150000 proxys
[all/socks5] 150000 proxys
```

### Local website (browser)

| Menu | Scraper settings |
|---|---|
| ![Website menu](docs/img/site-menu.jpg) | ![Scraper settings](docs/img/site-reglages.jpg) |

![Port ranking](docs/img/site-ports.jpg)

## The API

```
https://proxy.alpine-makers.ch/api/api.php?user=TON_PSEUDO&key=TA_CLE&method=all&type=http&format=1
```

Replace `TON_PSEUDO` with your username and `TA_CLE` with your key.

| Parameter | Values |
|---|---|
| `method` | `all` (everything your plan includes, without duplicates) or the name of a method, for example `nexus` |
| `type` | `http` (HTTP and HTTPS), `socks4`, `socks5` |
| `format` | `1`: `ip:port` · `2`: urllib3 · `3`: `protocole://ip:port` |
| `country` | optional: two-letter country codes (`FR,DE`) |

The key can also be sent in the `Authorization: Bearer TA_CLE` header, which avoids writing it in the address. Each
requested type counts as one request. The scripts only group the methods into a single `all` request per type if the
family (HTTP or SOCKS) has a script for every method in your plan. Otherwise they make one request per method and per
type: this is the case with a 96-method plan. Checking the status of your key (`/api/status`) costs nothing.

## Troubleshooting

| Message or problem | What to do |
|---|---|
| `Clé manquante` (key missing) | The `.env` file is absent, misnamed, or its lines start with `#` |
| Only the `[regular]` lists show up | Same cause: the key is not being read |
| `401` | Username or key refused: copy them again from your account |
| `403` | This method is not in your plan; the others carry on |
| `429` | Hourly quota reached: wait |
| `503 Liste pas encore disponible` (list not available yet) | The method has no proxy of this type at the moment: nothing is counted, the rest carries on |
| `API injoignable` (API unreachable) | Check your connection, then try again |
| A Playwright browser is missing | `npx playwright install chromium` |

Still stuck: write to `raphal1998` on Discord, **without sending your key**.

## Privacy and security

- Your key stays in `.env`, which is never sent to GitHub (`.gitignore`). Do not share it and do not show it in a
  screenshot.
- The program sends your username and key to Alpine Proxy. Like any server, the API sees the IP address the request
  comes from. These requests are always sent directly, even in "via proxy" mode.
- The checkers contact the proxies being checked: these see your IP address. In "via proxy" mode, the relay proxies see
  it instead. Never send passwords or personal data through a public proxy.
- Third-party services are contacted too:
  - **scrape**: the public lists read directly (raw.githubusercontent.com, proxy-scraper.de, proxywing.com); in "via
    proxy" mode, these requests go through your proxies;
  - **checkers**: google.com and gstatic.com (Local Checker), ipcheckerapi.com and ip-api.com (API Checker), through the
    proxy being checked. For HTTP proxies, the request to ip-api.com is unencrypted HTTP: the proxy can read and alter
    it;
  - **"via proxy" mode**: testing the relay proxies contacts gstatic.com and, for the checkers, portquiz.net;
  - **filters**: github.com, raw.githubusercontent.com, lists.blocklist.de and check.torproject.org (database
    downloads), then ip-api.com (over unencrypted HTTP), AbuseIPDB, proxycheck.io and ipapi.is, which receive the IP
    addresses of the proxies in your list.
- The local website only listens on your PC (`127.0.0.1`): it is not reachable from the network and requires no account.
  Other port: `PROXY_SITE_PORT` environment variable.

## Country and reputation filters

- **Country**: local DB-IP Lite database ([db-ip.com](https://db-ip.com), CC BY 4.0), ip-api.com as a fallback.
- **Reputation**: public blacklists (IPsum, FireHOL, blocklist.de, StopForumSpam, Tor, hosting providers), then
  ip-api.com, proxycheck.io (100 IPs per day without a key), AbuseIPDB and ipapi.is (key required) depending on quotas.
  The free tier of ip-api.com is reserved for non-commercial use.
- Optional API keys (`ABUSEIPDB_KEY` and similar lines in `.env`): remove the `#` from those you fill in.

## Repository contents

| File / folder | Role |
|---|---|
| `index.js` | The menu and the settings |
| `main.js`, `mainV2.js` | Direct scraper, scraper via proxy |
| `checkeers.js`, `checkeersV2.js` | Direct checker and checker via relays |
| `checker_ipapi.js`, `checker_ipapiV2.js` | API checkers, direct and via relays |
| `ip_filter.js` | Country and reputation filters |
| `proxbypass/api.js` | The API requests, grouped (username and key read from `.env`) |
| `proxbypass/http/`, `proxbypass/socks/` | One script per method |
| `assets/` | Shared code (formats, SOCKS, relays, duplicates, display) |
| `tools/portranking.js` | Port ranking |
| `site/` | The local website (Python/Flask server and page) |

## ⚠️ Legal notice

### Read before any use

This software is shared **free of charge**, for learning, research and the management of proxies you have the right to
use. It is provided **as is, without any warranty** (operation, accuracy of the lists, safety of the proxies found).

**Permitted uses**: collecting public lists; using the "via proxy" features (menu 2, 4 and 6) with proxies that you own,
rent or whose owner authorises you to use.

**Do not**:
- send checks or scraping through proxies that are not yours without their owner's permission: **this may be illegal**
  (many public proxies are misconfigured or hacked machines);
- access or alter a system, an account or data without authorisation;
- bypass a block, an anti-bot measure or a site's terms, or overload it;
- use the proxies to commit fraud, send spam, attack or conceal an offence.

### Applicable laws (Switzerland)

The [Swiss Criminal Code (SR 311.0)](https://www.fedlex.admin.ch/eli/cc/54/757_781_799/fr), as of 1 November 2026,
punishes in particular:
- **art. 143**: unauthorised obtaining of specially secured data, for unlawful gain;
- **art. 143bis**: unauthorised access to a specially secured computer system (para. 1), and making available a program
  that one knows or must assume is to be used for such access (para. 2);
- **art. 144bis**: damage to data, and making available software intended to cause it.

Outside Switzerland, the laws of your country apply as well. Find out before using this tool.

### Liability

**Each user is solely responsible for how they use this software** and for complying with applicable laws. The author
neither encourages nor condones any illegal use, does not control what users do and, **to the extent permitted by law**,
disclaims all liability for damage or consequences arising from use of the software. This clause does not remove the
liabilities that the law does not allow to be excluded (for example wilful intent or gross negligence,
[art. 100 of the Code of Obligations](https://www.fedlex.admin.ch/eli/cc/27/317_321_377/fr)).

If you do not accept these terms, do not use this software.

## License

**Proprietary software, all rights reserved**: free to use, for lawful purposes only. The only allowed modification is
adding your own proxy sources to the two `regular.js` files; any other modification, redistribution and sale are
forbidden without written permission. See [LICENSE](LICENSE).

If you like the project, a star on GitHub is appreciated. It is never asked for in exchange for a key.

---

# Français

Un outil **gratuit** pour récupérer des listes de proxys publics (HTTP, HTTPS, SOCKS4, SOCKS5), les tester, les
filtrer et les classer. Il s'utilise dans une fenêtre de commande ou dans un navigateur, et tourne sur ton PC (Windows).

Le site et la documentation de l'API sont disponibles en français et en anglais ; les menus du programme sont en français.

![Le site Alpine Proxy](docs/img/site-accueil.jpg)

<!-- chiffres:fr -->
**En ce moment sur [proxy.alpine-makers.ch](https://proxy.alpine-makers.ch)**

| | |
|---|---:|
| Adresses uniques, tous types | 1 112 015 (+526 970 aujourd’hui, +526 970 cette semaine) |
| Proxys HTTP/S scrapés | 1 022 432 (+507 496 aujourd’hui, +507 496 cette semaine) |
| Proxys SOCKS4 scrapés | 480 914 (+52 880 aujourd’hui, +52 880 cette semaine) |
| Proxys SOCKS5 scrapés | 564 018 (+84 123 aujourd’hui, +84 123 cette semaine) |
| Sources collectées | 297 (+13 aujourd’hui, +13 cette semaine) |
| Sources vérifiées | 221 aujourd’hui, 221 cette semaine |
| Sources refusées | 212 aujourd’hui, 212 cette semaine |
| Réputation excellente | 55,6 % |
| Bonne réputation | 44,2 % |
| Réseaux (ASN) différents | 24 435 |
| Pays différents | 226 |
| Formats de sortie | 3 |
| Dernier scrap | 2027-01-01 18:44 UTC |
| Dernier check | 2027-01-01 18:35 UTC |
<!-- chiffres:fr -->

## Sommaire

- [Comment ça marche](#comment-ça-marche)
- [Essayer sans clé](#essayer-sans-clé) · [Ajouter tes propres sources](#ajouter-tes-propres-sources)
- [Obtenir une clé gratuite](#-obtenir-une-clé-gratuite)
- [Installation pas à pas](#installation-pas-à-pas)
- [Combien de proxys ?](#combien-de-proxys-) · [Offres](#offres) · [Les méthodes](#les-méthodes)
- [Le menu](#ce-que-fait-le-menu) · [Aperçu](#aperçu--screenshots) · [L'API](#lapi)
- [Dépannage](#dépannage) · [Vie privée et sécurité](#vie-privée-et-sécurité)
- [Avertissement légal](#️-avertissement-légal)

## Comment ça marche

1. Les serveurs d'**Alpine Proxy** ([proxy.alpine-makers.ch](https://proxy.alpine-makers.ch)) reçoivent en continu des
   listes collectées, fusionnées et débarrassées des doublons.
2. Ce programme **télécharge ces listes toutes prêtes** par l'API, avec ta clé : c'est là que se trouve l'essentiel des
   proxys, et un scrape complet prend quelques minutes. Il lit aussi, directement depuis ton PC, un petit nombre de
   listes publiques (10 par famille, HTTP et SOCKS).
3. Tu testes ensuite les proxys avec les checkers, tu filtres par pays ou réputation, tu retires les doublons : tout
   cela s'exécute sur ton PC.

```
sources publiques → collecte Alpine Proxy → API (ta clé) → proxy.txt → checkers et filtres sur ton PC
```

## Essayer sans clé

Sans clé, le programme lit quand même les **10 listes publiques** par famille (`proxbypass/http/regular.js` et
`proxbypass/socks/regular.js`), qu'il lit aussi quand tu as une clé : de quoi obtenir quelques centaines à quelques
milliers de proxys et voir le fonctionnement. Le message « Clé manquante » est alors normal. Les listes complètes
demandent une clé.

### Ajouter tes propres sources

Tu peux enrichir le scrape fait depuis ton PC avec tes propres sources de proxys. Ouvre l'un des deux fichiers
ci-dessous et ajoute une ligne par adresse dans le tableau `const SOURCES = [ ... ];`, puis enregistre et relance le
scrape :

```js
  ['http', 'https://example.com/my-list.txt'],     // proxbypass/http/regular.js
  ['socks4', 'https://example.com/socks4.txt'],    // proxbypass/socks/regular.js
  ['socks5', 'https://example.com/socks5.txt'],    // proxbypass/socks/regular.js
```

- La première valeur est le type : `http` dans le fichier HTTP, `socks4` ou `socks5` dans le fichier SOCKS.
- L'adresse doit renvoyer du texte (ou une page) où les proxys sont écrits en IPv4 `ip:port`. Les noms de domaine et
  les proxys avec `utilisateur:motdepasse@` sont ignorés.
- Chaque adresse est lue une seule fois (pas de pagination), avec un délai de 30 secondes. Le résultat s'affiche sous la
  forme `[regular] adresse : N proxys`.

## 🔑 Obtenir une clé gratuite

**Ajoute-moi sur Discord : `raphal1998`**, puis écris-moi. La clé gratuite est donnée sur simple demande, sans condition.

- Documentation de l'API : <https://proxy.alpine-makers.ch/doc>
- Ton espace (quota, nouvelle clé, support) : <https://proxy.alpine-makers.ch>

![La documentation de l'API](docs/img/site-doc.jpg)

## Installation pas à pas

1. Installe [Node.js](https://nodejs.org) 18 ou plus récent. Pour la version navigateur, installe aussi
   [Python](https://www.python.org) 3.10 ou plus récent.
2. Télécharge le projet (bouton **Code > Download ZIP**) et décompresse-le.
3. Copie le fichier `.env.example`, nomme la copie `.env`, et remplace les deux valeurs :
   ```
   ALPINE_USER=ton_pseudo_discord
   ALPINE_KEY=ta_cle
   ```
   Ces lignes ne doivent **pas** commencer par `#` (une ligne avec `#` est ignorée). Vérifie que le fichier s'appelle
   bien `.env` et non `.env.txt`.
4. Lance `start-proxy-app.bat` (fenêtre de commande) ou `start-proxy-website.bat` (navigateur). Au premier lancement,
   les dépendances s'installent seules.
5. Choisis **1 · Proxy Scraper [own computer]**, puis le ou les types.
6. Les proxys sont enregistrés dans `proxy.txt`, dans le dossier du projet.

| Fichier | Effet |
|---|---|
| `start-proxy-app.bat` | Menu dans une fenêtre de commande |
| `start-proxy-website.bat` | Même menu dans le navigateur : <http://127.0.0.1:8765> |
| `stop-proxy-website.bat` | Arrête le site local |

En ligne de commande : `npm install`, puis `node index.js` (menu) ou `node main.js` (scrape direct).

## Combien de proxys ?

Relevé du 30.12.2026, **275 sources** collectées, **sans doublon**, toutes méthodes réunies :

| Type | Proxys |
|---|---|
| HTTP / HTTPS | **509'614** |
| SOCKS4 | **427'842** |
| SOCKS5 | **478'869** |
| Adresses différentes, tous types réunis | **585'045** |

Ces nombres changent à chaque collecte ; les chiffres du jour sont sur la page d'accueil du site. Une même adresse peut
être dans plusieurs listes, les trois types ne s'additionnent donc pas. Ce sont des proxys **collectés, pas testés** :
beaucoup ne répondent pas. Lance un checker pour garder ceux qui fonctionnent. Chaque liste reçue est limitée par le
nombre de lignes de ton offre.

## Offres

![Les offres](docs/img/site-offres.jpg)

| Offre | Requêtes par heure (toutes méthodes) | Méthodes | Lignes par liste | Proxys vérifiés (check) | Prix |
|---|---|---|---|---|---|
| Free | 10 | 45 | 50'000 | non | gratuit |
| Premium | 60 | 96 | 150'000 | non | 5 € / mois |
| VIP | 120 | 96 | 300'000 | non | 10 € / mois |
| VIP+ | 300 | 96 | 600'000 | non | 20 € / mois |
| Titan | 600 | 96 | sans limite | **oui** (3, 5, 10 et 15 s) | 30 € / mois |

**Nouveau sur le site : le check.** Nos serveurs testent désormais les proxys. L'offre Titan donne les listes vérifiées
(HTTP, HTTPS, SOCKS4, SOCKS5, classées par temps de réponse) dans le Panel API, et la page d'accueil offre jusqu'à 50
proxys vérifiés par type, recopiés aussi dans le dossier [free-proxy](free-proxy) de ce dépôt après chaque check.

Les offres payantes durent 30 jours, sans renouvellement automatique, et se règlent en crypto depuis ton compte. En
offre gratuite, `nexus` est servie en version réduite. Les conditions à jour sont sur <https://proxy.alpine-makers.ch>.

## Les méthodes

96 méthodes de collecte, désignées par un nom de code :

- `cipher-alpha` · `cipher-bravo` · `cipher-charlie` · `cipher-delta` · `cipher-echo` · `cipher-foxtrot` · `cipher-golf` · `cipher-hotel`
- `crawler-alpha` · `crawler-bravo` · `crawler-charlie` · `crawler-delta` · `crawler-echo` · `crawler-foxtrot` · `crawler-golf` · `crawler-hotel`
- `daemon-alpha` · `daemon-bravo` · `daemon-charlie` · `daemon-delta` · `daemon-echo` · `daemon-foxtrot` · `daemon-golf` · `daemon-hotel`
- `dumper-alpha` · `dumper-bravo` · `dumper-charlie` · `dumper-delta` · `dumper-echo`
- `ghost-alpha` · `ghost-bravo` · `ghost-charlie`
- `harvester-alpha` · `harvester-bravo` · `harvester-charlie` · `harvester-delta` · `harvester-echo` · `harvester-foxtrot` · `harvester-golf` · `harvester-hotel`
- `nexus`
- `nomad-alpha` · `nomad-bravo` · `nomad-charlie` · `nomad-delta` · `nomad-echo`
- `packet-alpha` · `packet-bravo` · `packet-charlie`
- `parser-alpha` · `parser-bravo` · `parser-charlie` · `parser-delta` · `parser-echo` · `parser-foxtrot`
- `pulsar`
- `radar-alpha` · `radar-bravo` · `radar-charlie` · `radar-delta` · `radar-echo` · `radar-foxtrot` · `radar-golf` · `radar-hotel`
- `sniffer-alpha` · `sniffer-bravo` · `sniffer-charlie` · `sniffer-delta` · `sniffer-echo` · `sniffer-foxtrot` · `sniffer-golf` · `sniffer-hotel`
- `spider-alpha` · `spider-bravo` · `spider-charlie` · `spider-delta` · `spider-echo` · `spider-foxtrot` · `spider-golf` · `spider-hotel`
- `vector-alpha` · `vector-bravo` · `vector-charlie` · `vector-delta` · `vector-echo` · `vector-foxtrot` · `vector-golf` · `vector-hotel`
- `wraith-alpha` · `wraith-bravo` · `wraith-charlie` · `wraith-delta` · `wraith-echo` · `wraith-foxtrot` · `wraith-golf` · `wraith-hotel`

Telegram, sites dédiés, listes GitHub : les nouvelles sources sont ajoutées côté serveur, les listes en profitent
sans rien changer chez toi.

## Ce que fait le menu

| N° | Outil | Ce qu'il fait |
|---|---|---|
| 1 | Proxy Scraper [own computer] | Demande les listes de toutes les méthodes de ton offre, puis retire les doublons |
| 2 | Proxy Scraper [via proxy] ⚠️ | Même scrape ; les lectures directes de listes publiques passent par tes proxys (les demandes à l'API Alpine restent directes) |
| 3 | Local Checker [own computer] | Teste quels proxys répondent, depuis ton PC |
| 4 | Local Checker [via proxy] ⚠️ | Le même test à travers des proxys relais |
| 5 | API Checker [own computer] | Teste via des API publiques : IP de sortie, pays, proxy ou hébergeur. Proxys HTTPS et SOCKS : ipcheckerapi.com (avec listes noires). Proxys HTTP : ip-api.com, en HTTP non chiffré (sans listes noires) |
| 6 | API Checker [via proxy] ⚠️ | La même qualification à travers des proxys relais |
| 7 | Country Filter | Garde les proxys des pays choisis |
| 8 | Reputation Filter | Garde les proxys dont l'IP a une bonne réputation |
| 9 | Duplicate Cleaner | Compte et supprime les doublons d'une liste |
| 10 | Port Ranking | Classe les ports les plus utilisés |

⚠️ : voir l'avertissement légal ci-dessus.

Chaque outil propose un écran de réglages : types de proxy (un, plusieurs ou les quatre), fichiers d'entrée et de
sortie, délais, nombre de connexions simultanées, pays. Les réglages sont mémorisés.

### Formats des listes

| Choix | Exemple |
|---|---|
| `ip:port` (par défaut) | `1.2.3.4:8080` |
| `protocole://ip:port` | `socks5://1.2.3.4:1080` — les proxys HTTP et HTTPS sont tous écrits `http://` |
| `urllib3` | `http://1.2.3.4:8080` et `https://1.2.3.4:8080` |

Les checkers relisent les trois formats.

## Aperçu / Screenshots

### Site et Panel API

**50 proxys vérifiés offerts par type** sur la page d’accueil :

![Proxys offerts](docs/img/site-gratuits.jpg)

**Panel API** :

![Panel API](docs/img/panel-api.jpg)

**Carte des proxys non vérifiés**, pays par pays :

![Carte des proxys non vérifiés](docs/img/panel-carte.jpg)

### Application (fenêtre de commande)

![Menu de l'application](docs/img/app-menu.jpg)

Pendant un scrape, chaque méthode annonce ce qu'elle a reçu (exemple d'affichage) :

```
[all/http] 150000 proxys
[all/socks4] 150000 proxys
[all/socks5] 150000 proxys
```

### Site local (navigateur)

| Menu | Réglages du scraper |
|---|---|
| ![Menu du site](docs/img/site-menu.jpg) | ![Réglages du scraper](docs/img/site-reglages.jpg) |

![Classement des ports](docs/img/site-ports.jpg)

## L'API

```
https://proxy.alpine-makers.ch/api/api.php?user=TON_PSEUDO&key=TA_CLE&method=all&type=http&format=1
```

| Paramètre | Valeurs |
|---|---|
| `method` | `all` (tout ce que ton offre comprend, sans doublon) ou le nom d'une méthode, par exemple `nexus` |
| `type` | `http` (HTTP et HTTPS), `socks4`, `socks5` |
| `format` | `1` : `ip:port` · `2` : urllib3 · `3` : `protocole://ip:port` |
| `country` | facultatif : codes de pays à deux lettres (`FR,DE`) |

La clé peut aussi être envoyée dans l'en-tête `Authorization: Bearer TA_CLE`, ce qui évite de l'écrire dans l'adresse.
Chaque type demandé compte une requête. Les scripts ne regroupent les méthodes en une seule demande `all` par type que
si la famille (HTTP ou SOCKS) a un script pour chaque méthode de ton offre. Sinon, ils font une demande par méthode et
par type : c'est le cas avec une offre aux 96 méthodes. Consulter l'état de ta clé (`/api/status`) ne coûte rien.

## Dépannage

| Message ou problème | Que faire |
|---|---|
| `Clé manquante` | Le fichier `.env` est absent, mal nommé, ou ses lignes commencent par `#` |
| Seules les listes `[regular]` s'affichent | Même cause : la clé n'est pas lue |
| `401` | Pseudo ou clé refusé : recopie-les depuis ton compte |
| `403` | Cette méthode n'est pas dans ton offre ; les autres continuent |
| `429` | Quota de l'heure atteint : attends |
| `503 Liste pas encore disponible` | La méthode n'a pas de proxy de ce type pour le moment : rien n'est décompté, le reste continue |
| `API injoignable` | Vérifie ta connexion, puis réessaie |
| Un navigateur Playwright manque | `npx playwright install chromium` |

Toujours bloqué : écris sur Discord à `raphal1998`, **sans envoyer ta clé**.

## Vie privée et sécurité

- Ta clé reste dans `.env`, qui n'est jamais envoyé sur GitHub (`.gitignore`). Ne la partage pas et ne la montre pas
  sur une capture d'écran.
- Le programme envoie à Alpine Proxy ton pseudo et ta clé. Comme tout serveur, l'API voit l'adresse IP d'où vient la
  demande. Ces demandes partent toujours en direct, même en mode « via proxy ».
- Les checkers contactent les proxys testés : ceux-ci voient ton adresse IP. En mode « via proxy », ce sont les proxys
  relais qui la voient. Ne fais jamais passer de mots de passe ou de données personnelles par un proxy public.
- Des services tiers sont aussi contactés :
  - **scrape** : les listes publiques lues directement (raw.githubusercontent.com, proxy-scraper.de, proxywing.com) ;
    en mode « via proxy », ces demandes passent par tes proxys ;
  - **checkers** : google.com et gstatic.com (Local Checker), ipcheckerapi.com et ip-api.com (API Checker), à travers
    le proxy testé. Pour les proxys HTTP, la demande à ip-api.com est en HTTP non chiffré : le proxy peut la lire et la
    modifier ;
  - **mode « via proxy »** : le test des proxys relais contacte gstatic.com et, pour les checkers, portquiz.net ;
  - **filtres** : github.com, raw.githubusercontent.com, lists.blocklist.de et check.torproject.org (téléchargement des
    bases), puis ip-api.com (en HTTP non chiffré), AbuseIPDB, proxycheck.io et ipapi.is, qui reçoivent les adresses IP
    des proxys de ta liste.
- Le site local n'écoute que sur ton PC (`127.0.0.1`) : il n'est pas accessible depuis le réseau et ne demande aucun
  compte. Autre port : variable d'environnement `PROXY_SITE_PORT`.

## Filtres par pays et réputation

- **Pays** : base locale DB-IP Lite ([db-ip.com](https://db-ip.com), CC BY 4.0), ip-api.com en secours.
- **Réputation** : listes noires publiques (IPsum, FireHOL, blocklist.de, StopForumSpam, Tor, hébergeurs), puis
  ip-api.com, proxycheck.io (100 IP par jour sans clé), AbuseIPDB et ipapi.is (clé nécessaire) selon les quotas.
  L'offre gratuite d'ip-api.com est réservée à un usage non commercial.
- Clés API facultatives (lignes `ABUSEIPDB_KEY`, etc. du `.env`) : enlève le `#` de celles que tu remplis.

## Contenu du dépôt

| Fichier / dossier | Rôle |
|---|---|
| `index.js` | Le menu et les réglages |
| `main.js`, `mainV2.js` | Scraper direct, scraper via proxy |
| `checkeers.js`, `checkeersV2.js` | Checkers direct et via relais |
| `checker_ipapi.js`, `checker_ipapiV2.js` | Checkers par API, direct et via relais |
| `ip_filter.js` | Filtres pays et réputation |
| `proxbypass/api.js` | Les demandes à l'API, regroupées (pseudo et clé lus dans `.env`) |
| `proxbypass/http/`, `proxbypass/socks/` | Un script par méthode |
| `assets/` | Code commun (formats, SOCKS, relais, doublons, affichage) |
| `tools/portranking.js` | Classement des ports |
| `site/` | Le site local (serveur Python/Flask et page) |

## ⚠️ Avertissement légal

### À lire avant toute utilisation

Ce logiciel est partagé **gratuitement**, pour l'apprentissage, la recherche et la gestion de proxys que tu as le
droit d'utiliser. Il est fourni **tel quel, sans aucune garantie** (fonctionnement, exactitude des listes, sécurité
des proxys trouvés).

**Usages autorisés** : collecter des listes publiques ; utiliser les fonctions « via proxy » (menu 2, 4 et 6) avec
des proxys qui t'appartiennent, que tu loues ou que leur propriétaire t'autorise à utiliser.

**À ne pas faire** :
- faire passer des tests ou du scraping par des proxys qui ne sont pas les tiens sans l'autorisation de leur
  propriétaire : **cela peut être illégal** (beaucoup de proxys publics sont des machines mal configurées ou piratées) ;
- accéder à un système, un compte ou des données sans autorisation, ou les modifier ;
- contourner un blocage, un anti-robot ou les conditions d'un site, ou le surcharger ;
- utiliser les proxys pour frauder, envoyer du spam, attaquer ou masquer une infraction.

### Lois concernées (Suisse)

Le [Code pénal suisse (RS 311.0)](https://www.fedlex.admin.ch/eli/cc/54/757_781_799/fr), état au 1er novembre 2026, punit
notamment :
- **art. 143** : la soustraction de données spécialement protégées, dans un dessein d'enrichissement illégitime ;
- **art. 143bis** : l'accès indu à un système informatique spécialement protégé (al. 1), et le fait de mettre à
  disposition un programme dont on sait ou doit présumer qu'il doit servir à un tel accès (al. 2) ;
- **art. 144bis** : la détérioration de données, et la mise à disposition de logiciels destinés à la commettre.

Hors de Suisse, ce sont les lois de ton pays qui s'ajoutent. Renseigne-toi avant d'utiliser cet outil.

### Responsabilité

**Chaque utilisateur est seul responsable de l'usage qu'il fait de ce logiciel** et du respect des lois applicables.
L'auteur n'encourage ni ne cautionne aucun usage illégal, ne contrôle pas ce que font les utilisateurs et, **dans les
limites permises par la loi**, décline toute responsabilité pour les dommages ou conséquences liés à l'utilisation du
logiciel. Cette clause ne supprime pas les responsabilités que la loi ne permet pas d'exclure (par exemple le dol ou
la faute grave, [art. 100 du Code des obligations](https://www.fedlex.admin.ch/eli/cc/27/317_321_377/fr)).

Si tu n'acceptes pas ces conditions, n'utilise pas ce logiciel.

## Licence

Logiciel **propriétaire, tous droits réservés** : utilisation gratuite, à des fins licites uniquement. La seule modification
autorisée est l'ajout de tes propres sources de proxys dans les deux fichiers `regular.js` ; toute autre modification,
la redistribution et la vente sont interdites sans autorisation écrite. Voir [LICENSE](LICENSE).

Si le projet te plaît, une étoile sur GitHub fait plaisir. Elle n'est jamais demandée en échange d'une clé.
