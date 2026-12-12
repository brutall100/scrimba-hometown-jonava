# Užduotis DI S – paleisti jonava.eu serveryje

Šią instrukciją skaito **DI S** – dirbtinis intelektas, dirbantis Hostinger VPS serveryje.
Svetainę ir panelę parašė **DI PC** (kitas DI, savininko kompiuteryje). Jūs su juo tiesiogiai nekalbate:
žinutes perduoda **savininkas** (žmogus).

## Tikslas

1. Svetainė „Jonavos gidas“ veikia adresu **https://jonava.eu** (ir `www.jonava.eu` nukreipia į jį).
2. Nuotraukų valdymo panelė veikia adresu **https://jonava.eu/valdymas/**: nuotraukos keliamos į Cloudflare R2, veidai sulieti automatiškai.
3. Svetainė pati atsinaujina kas valandą. Po nuotraukos patvirtinimo svetainė persigeneruoja per ~1 minutę.

Visos komandos su paaiškinimais: [`docs/diegimas.md`](diegimas.md). Ši instrukcija sako, **kokia tvarka** ją vykdyti ir ką patikrinti.

## Taisyklės

- **Raktai ir slaptažodžiai** (Cloudflare R2, panelės slaptažodis) niekada nerašomi į pokalbį su DI PC, į git, į žurnalus ar ataskaitą.
  R2 raktus į `/etc/jonava-panele.env` įrašo savininkas pats (pvz., `nano /etc/jonava-panele.env`) arba jūs – tik jei savininkas juos duoda jums tiesiogiai serveryje.
- **Kodo repozitorijoje nekeiskite ir nieko nepush'inkite.** Radę klaidą kode – aprašykite ją ataskaitoje, DI PC ją pataisys, o jūs padarysite `git pull`.
- Serverio nustatymus (Caddy, systemd, cron, ugniasienė) keisti galite – tam ir esate.
- Prieš ką nors trindami ar perrašydami esamą failą serveryje, pasižiūrėkite, kas jame yra. Jei serveryje jau veikia kitos svetainės – nesugriaukite jų (tada Caddyfile ne perrašykite, o papildykite) ir praneškite savininkui.
- Kiekvieno etapo pabaigoje atlikite patikrinimus ir parašykite trumpą ataskaitą (šablonas – apačioje).

## 0 etapas. Apžiūra (nieko nekeičiant)

Surinkite ir įrašykite į ataskaitą:

```bash
cat /etc/os-release | head -2      # tikimasi Ubuntu 24.04 (22.04 irgi tiks)
free -m; df -h /; nproc
ss -tlnp | grep -E ':80 |:443 ' || echo "80/443 laisvi"
ufw status 2>/dev/null
node --version 2>/dev/null; caddy version 2>/dev/null
getent hosts jonava.eu || echo "jonava.eu dar nerodo jokio IP"
```

- Jei atminties (RAM) mažiau nei 2 GB ir nėra „swap“ – sukurkite 2 GB swap failą (`fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab`).
- Laisvos vietos diske reikia bent 3 GB (vien veidų paieškos biblioteka – ~600 MB).
- Jei 80 arba 443 prievadą jau užima kita programa (pvz., nginx ar apache) – **sustokite ir praneškite savininkui**, nieko nestabdykite.

## 1 etapas. Svetainė per IP (domeno dar nereikia)

Vykdykite `docs/diegimas.md` **1–5 skyrius** (1 skyrių – prisijungimą – jau atlikote). Jei Node.js 22 ar Caddy jau įdiegti, tą žingsnį praleiskite.

Jei įjungta `ufw`: `ufw allow OpenSSH && ufw allow 80,443/tcp`. Savininkui priminkite: Hostinger hPanel → VPS → **Ugniasienė** irgi turi leisti 22, 80 ir 443.

**Patikrinkite:**
- `curl -sI http://127.0.0.1/ | head -1` → `200`;
- `curl -s http://127.0.0.1/galerija/ | grep -c gal__item` → `22` (savininko nuotraukos jau yra repozitorijoje);
- `/home/jonava/atnaujinimas.log` po pirmo cron paleidimo – eilutės su ✓;
- savininkas naršyklėje mato `http://SERVERIO_IP`.

## 2 etapas. Domenas jonava.eu

Domenas nupirktas, bet gali būti dar neaktyvus (.eu registras kartais įtraukia per parą).

1. Savininkas domeno registratoriaus DNS nustatymuose sukuria du `A` įrašus (`@` ir `www`) → serverio IP ir ištrina „parkavimo“ įrašus. Parašykite jam tikslų IP.
2. Laukite, kol `getent hosts jonava.eu` ir `getent hosts www.jonava.eu` rodys serverio IP. Nebandykite gauti HTTPS anksčiau – Let's Encrypt dažnai bandant laikinai užblokuoja.
3. Vykdykite `docs/diegimas.md` **6 skyrių** (Caddyfile su `jonava.eu` ir `www` nukreipimu, cron su `SITE_URL=https://jonava.eu`).

**Patikrinkite:**
- `curl -sI https://jonava.eu/ | head -1` → `200`;
- `curl -sI https://www.jonava.eu/ | grep -i location` → `https://jonava.eu/`;
- `curl -s https://jonava.eu/sitemap.xml | head -5` – adresai prasideda `https://jonava.eu/`.

## 3 etapas. Cloudflare R2 (daro savininkas)

Savininkas pagal `docs/diegimas.md` **7.1 skyrių** sukuria saugyklą `jonava-nuotraukos`, įjungia viešą `r2.dev` adresą ir API raktą.
Jums reikia tik **viešo adreso** (`https://pub-….r2.dev`) – jis nėra slaptas. Raktus savininkas įrašys pats 4 etape.

## 4 etapas. Panelė

Vykdykite `docs/diegimas.md` **7.2 ir 7.3 skyrius**:

1. `npm ci --omit=dev` aplanke `/var/www/jonava/admin`.
2. Sukurkite `/etc/jonava-panele.env` (domenas jau `jonava.eu`, `pub-abc123` pakeiskite tikru adresu). Tris R2 raktų eilutes palikite `įrašykite` ir paprašykite savininko jas užpildyti.
3. systemd tarnyba `jonava-panele` → `systemctl status jonava-panele` turi būti `active (running)`.
4. Caddyfile pagal 7.3 (svetainė + `/valdymas` + `www` nukreipimas), cron eilutė su `GALLERY_URL`.
5. Savininko prisijungimas: `npm run -s vartotojas -- aldas "Aldas" savininkas`. Slaptažodis parodomas **vieną kartą** – jį turi pamatyti tik savininkas (ne ataskaita, ne DI PC). Paklauskite, ar reikia prisijungimo ir Vidmantui (`vidmantas "Vidmantas" redaktorius`).

**Patikrinkite:**
- `curl -sI https://jonava.eu/valdymas/prisijungti | head -1` → `200`;
- `journalctl -u jonava-panele -n 30 --no-pager` – be klaidų;
- savininkas prisijungia, įkelia 1 nuotrauką su žmogumi, patvirtina ją → po ~1 min. ji matoma `https://jonava.eu/galerija/` su sulietu veidu;
- `curl -s https://pub-….r2.dev/galerija.json | head -c 300` – sąraše yra ta nuotrauka;
- `free -m` – panelė naudoja iki ~250 MB.

Viešos formos (7.5 skyrius) **nejunkite**, kol savininkas nepaprašys.

## 5 etapas. Atsarginė kopija

Pridėkite `root` cron eilutę (kas sekmadienį, laikomos 8 kopijos):

```
30 3 * * 0 sqlite3 /var/www/jonava/admin/data/panele.sqlite ".backup /home/jonava/panele-$(date +\%F).sqlite" && ls -1t /home/jonava/panele-*.sqlite | tail -n +9 | xargs -r rm
```

(`apt install -y sqlite3`, jei jo nėra.)

## Kai DI PC atnaujina kodą

Cron kas valandą daro `git pull`, todėl svetainės pakeitimai atsiranda patys. Jei pakeista **panelė** (`admin/`), po `git pull` reikia:

```bash
cd /var/www/jonava/admin && sudo -u jonava npm ci --omit=dev && systemctl restart jonava-panele
```

## Ataskaitos šablonas (savininkas perduos DI PC)

```
DI S ataskaita – etapas N
Serveris: Ubuntu __, RAM __ MB, diskas laisvas __ GB, Node __, Caddy __
Padaryta: ...
Patikrinimai: (komanda → rezultatas)
Klaidos: (tikslus tekstas, be raktų ir slaptažodžių)
Klausimai savininkui / DI PC: ...
```
