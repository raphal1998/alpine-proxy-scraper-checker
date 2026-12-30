# Alpine-scrape

Un outil **gratuit** pour récupérer des listes de proxys publics (HTTP, HTTPS, SOCKS4, SOCKS5), les tester, les
filtrer et les classer. Il s'utilise dans une fenêtre de commande ou dans un navigateur, et tourne sur ton PC (Windows).

*A **free** tool to fetch, check, filter and rank public proxy lists, from a command window or your browser, on your
own PC (Windows). [English summary below](#english-summary).*

![Le site Alpine Proxy](docs/img/site-accueil.jpg)

## Sommaire

- [Comment ça marche](#comment-ça-marche)
- [Essayer sans clé](#essayer-sans-clé)
- [Obtenir une clé gratuite](#-obtenir-une-clé-gratuite)
- [Installation pas à pas](#installation-pas-à-pas)
- [Combien de proxys ?](#combien-de-proxys-) · [Offres](#offres) · [Les méthodes](#les-méthodes)
- [Le menu](#ce-que-fait-le-menu) · [Aperçu](#aperçu--screenshots) · [L'API](#lapi)
- [Dépannage](#dépannage) · [Vie privée et sécurité](#vie-privée-et-sécurité)
- [Avertissement légal](#️-avertissement-légal--legal-notice)

## Comment ça marche

1. Les serveurs d'**Alpine Proxy** ([proxy.alpine-makers.ch](https://proxy.alpine-makers.ch)) reçoivent en continu des
   listes collectées, fusionnées et débarrassées des doublons.
2. Ce programme **télécharge ces listes toutes prêtes** par l'API, avec ta clé : un scrape complet prend quelques
   minutes, sans visiter toi-même des dizaines de sites.
3. Tu testes ensuite les proxys avec les checkers, tu filtres par pays ou réputation, tu retires les doublons.

```
sources publiques → collecte Alpine Proxy → API (ta clé) → proxy.txt → checkers et filtres sur ton PC
```

## Essayer sans clé

Sans clé, le programme lit quand même **10 listes publiques** par famille (`proxbypass/http/regular.js` et
`proxbypass/socks/regular.js`) : de quoi obtenir quelques centaines à quelques milliers de proxys et voir le
fonctionnement. Le message « Clé manquante » est alors normal. Les listes complètes demandent une clé.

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

| Offre | Requêtes par heure | Méthodes | Lignes par liste | Proxys vérifiés | Prix |
|---|---|---|---|---|---|
| Free | 10 | 45 | 150'000 | non | gratuit |
| Premium | 60 | 96 | 350'000 | non | 10 CHF / mois |
| VIP | 120 | 96 | 500'000 | non | 15 CHF / mois |
| VIP+ | 300 | 96 | 700'000 | non | 25 CHF / mois |
| Titan | 600 | 96 | sans limite | oui (3, 5, 10 et 15 s) | 40 CHF / mois |

Les offres payantes durent 30 jours, sans renouvellement automatique, et se règlent en crypto depuis ton compte. En
offre gratuite, `nexus` est servie en version réduite. Les « proxys vérifiés » sont des listes testées par nos serveurs,
disponibles sur le site. Les conditions à jour sont sur <https://proxy.alpine-makers.ch>.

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
| 5 | API Checker [own computer] | Teste via l'API publique ipcheckerapi.com : IP de sortie, pays, type, listes noires |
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
Chaque type demandé compte une requête. Quand tu lances toutes les méthodes, les scripts les regroupent en une seule
demande `all` par type : trois requêtes pour un scrape complet. Consulter l'état de ta clé (`/api/status`) ne coûte rien.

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
  demande.
- Les checkers contactent les proxys testés : ceux-ci voient ton adresse IP (sauf en mode « via proxy »). Ne fais
  jamais passer de mots de passe ou de données personnelles par un proxy public.
- Certains outils contactent des services tiers (ipcheckerapi.com, ip-api.com, AbuseIPDB, proxycheck.io, ipapi.is).
- Le site local n'écoute que sur ton PC (`127.0.0.1`) : il n'est pas accessible depuis le réseau et ne demande aucun
  compte. Autre port : variable d'environnement `PROXY_SITE_PORT`.

## Filtres par pays et réputation

- **Pays** : base locale DB-IP Lite ([db-ip.com](https://db-ip.com), CC BY 4.0), ip-api.com en secours.
- **Réputation** : listes noires publiques (IPsum, FireHOL, blocklist.de, StopForumSpam, Tor, hébergeurs), puis
  ip-api.com, AbuseIPDB, proxycheck.io et ipapi.is selon les quotas. L'offre gratuite d'ip-api.com est réservée
  à un usage non commercial.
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

## ⚠️ Avertissement légal / Legal notice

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

### Legal notice (English summary)

Free software, provided **as is, without warranty**. Use the "via proxy" tools only with proxies you own, rent or are
authorised to use: **checking proxies through other people's proxies without permission may be illegal**. Do not access
or alter systems or data without authorisation, bypass site protections, overload services, send spam or attack
anyone. Swiss Criminal Code articles 143, 143bis and 144bis apply among others, as do the laws of your own country.
**You alone are responsible for your use.** To the extent permitted by law, the author accepts no liability.

## Licence

Logiciel **propriétaire, tous droits réservés** : utilisation gratuite sans modification, à des fins licites uniquement. La
modification, la redistribution et la vente sont interdites sans autorisation écrite. Voir [LICENSE](LICENSE).

## English summary

Alpine-scrape downloads ready-made public proxy lists (HTTP/HTTPS, SOCKS4, SOCKS5) from the Alpine Proxy API
(<https://proxy.alpine-makers.ch>, 96 collection methods), removes duplicates, checks which proxies answer, filters
them by country or IP reputation and ranks ports. Without a key it only reads 10 public lists per family, as a sample.
**For a free key, add me on Discord: `raphal1998`.**

Copy `.env.example` to `.env`, set `ALPINE_USER` and `ALPINE_KEY` (lines must not start with `#`), then run
`start-proxy-app.bat` (command window) or `start-proxy-website.bat` (browser, <http://127.0.0.1:8765>, local only).
Requirements: Windows, Node.js 18+, plus Python 3.10+ for the website. Menus and API documentation are in French.
Please read the legal notice above.

Si le projet te plaît, une étoile sur GitHub fait plaisir. Elle n'est jamais demandée en échange d'une clé.
