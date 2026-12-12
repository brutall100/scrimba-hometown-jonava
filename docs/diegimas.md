# Kaip paleisti svetainę Hostinger VPS

> Ši instrukcija – tuščiam serveriui su Caddy. Savininko serveriui su HestiaCP (kur jau veikia kitos svetainės) – [docs/DI-S.md](DI-S.md).

Instrukcija skirta Ubuntu 24.04 serveriui (Hostinger VPS šabloną galite pasirinkti hPanel'yje).
Viską darykite iš eilės. Komandas kopijuokite į terminalą.

## 1. Prisijunkite prie serverio

IP adresą ir root slaptažodį rasite Hostinger hPanel → VPS → Apžvalga.

```bash
ssh root@JŪSŲ_IP
```

## 2. Įdiekite Node.js 22, git ir Caddy

```bash
apt update && apt install -y git curl debian-keyring debian-archive-keyring apt-transport-https
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs

# Caddy – serveris, kuris rodo svetainę ir pats sutvarko HTTPS
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy

node --version   # turi rodyti v22...
```

## 3. Parsisiųskite svetainę

Svetainė veiks atskiro naudotojo `jonava` vardu, ne root, nes taip saugiau.

```bash
adduser --disabled-password --gecos "" jonava
mkdir -p /var/www && chown jonava:jonava /var/www
sudo -u jonava git clone https://github.com/brutall100/scrimba-hometown-jonava.git /var/www/jonava
cd /var/www/jonava
sudo -u jonava SITE_URL=http://JŪSŲ_IP npm run update
```

Paskutinė komanda parsineša renginius, naujienas, orus ir kavines, tada sugeneruoja svetainę į `/var/www/jonava/dist`.

## 4. Nustatykite Caddy

```bash
cat > /etc/caddy/Caddyfile <<'EOF'
:80 {
	root * /var/www/jonava/dist
	encode zstd gzip
	file_server
	header /fonts/* Cache-Control "public, max-age=31536000, immutable"
	header /img/* Cache-Control "public, max-age=604800"
	handle_errors {
		rewrite * /404.html
		file_server
	}
}
EOF
systemctl reload caddy
```

Atidarykite naršyklėje `http://JŪSŲ_IP` ir svetainė turėtų būti matoma.

## 5. Automatinis atnaujinimas kas valandą

```bash
sudo -u jonava crontab -e
```

Failo apačioje įrašykite eilutę (pakeiskite IP) ir išsaugokite:

```
7 * * * * cd /var/www/jonava && git pull -q && SITE_URL=http://JŪSŲ_IP npm run -s update >> /home/jonava/atnaujinimas.log 2>&1
```

Ką ji daro: kiekvienos valandos 7-ą minutę parsineša naujausią kodą iš GitHub, atnaujina duomenis ir sugeneruoja svetainę iš naujo.
Ar viskas veikia, matysite faile `/home/jonava/atnaujinimas.log`: ✓ reiškia gerai, ✗ – šaltinis neatsakė (tada rodomi seni duomenys).

## 6. Domenas jonava.eu

1. Domeno registratoriaus DNS nustatymuose:
   - `A` įrašas, vardas `@` (arba tuščias) → serverio IP;
   - `A` įrašas, vardas `www` → serverio IP;
   - jei ten jau yra registratoriaus „parkavimo“ `A`, `AAAA` ar `CNAME` įrašų `@` ir `www` vardams – ištrinkite juos.
2. Palaukite, kol domenas ims rodyti į serverį (dažniausiai 5–60 min.). Patikrinti: `getent hosts jonava.eu` turi parodyti serverio IP.
3. Faile `/etc/caddy/Caddyfile` pakeiskite `:80` į `jonava.eu`, o failo gale pridėkite:
   ```
   www.jonava.eu {
   	redir https://jonava.eu{uri} permanent
   }
   ```
4. `systemctl reload caddy`. Caddy pats gaus HTTPS sertifikatą.
5. Cron eilutėje pakeiskite `SITE_URL=http://JŪSŲ_IP` į `SITE_URL=https://jonava.eu`.
6. Užregistruokite svetainę [Google Search Console](https://search.google.com/search-console) ir pateikite `https://jonava.eu/sitemap.xml`.

## 7. Nuotraukų panelė ir Cloudflare R2

Panelei reikia domeno (žr. 6 skyrių). Be jo nebus saugaus ryšio (HTTPS), o be HTTPS panelė prisijungti neleis.

### 7.1. Cloudflare R2 (nuotraukų saugykla, nemokama iki 10 GB)

1. Susikurkite paskyrą [dash.cloudflare.com](https://dash.cloudflare.com). R2 įjungti Cloudflare prašo banko kortelės,
   bet iki 10 GB ir milijono įkėlimų per mėnesį mokėti nereikia.
2. **R2 → Create bucket**, pavadinimas `jonava-nuotraukos`.
3. Saugyklos **Settings → Public access → R2.dev subdomain → Allow**. Gausite adresą, pvz. `https://pub-abc123.r2.dev`.
4. **R2 → Manage R2 API Tokens → Create API token**: teisės *Object Read & Write*, tik saugyklai `jonava-nuotraukos`.
   Užsirašykite *Access Key ID* ir *Secret Access Key*. *Account ID* matysite R2 puslapio dešinėje.

### 7.2. Panelės diegimas serveryje

```bash
cd /var/www/jonava/admin
sudo -u jonava npm ci --omit=dev
```

Veidų paieškos biblioteka užima apie 600 MB disko. Veikdama panelė naudoja apie 150–250 MB atminties.

Raktai laikomi atskirame faile, kurį gali skaityti tik root ir programa:

```bash
cat > /etc/jonava-panele.env <<'EOF'
NODE_ENV=production
PORT=3100
DATA_DIR=/var/www/jonava/admin/data
PANEL_URL=https://jonava.eu
SITE_URL=https://jonava.eu
R2_ACCOUNT_ID=įrašykite
R2_ACCESS_KEY_ID=įrašykite
R2_SECRET_ACCESS_KEY=įrašykite
R2_BUCKET=jonava-nuotraukos
R2_PUBLIC_URL=https://pub-abc123.r2.dev
GALLERY_URL=https://pub-abc123.r2.dev/galerija.json
REBUILD_CMD="npm run -s update"
MALLOC_ARENA_MAX=2
EOF
chown root:jonava /etc/jonava-panele.env && chmod 640 /etc/jonava-panele.env
```

`REBUILD_CMD` reiškia, kad po kiekvieno įkėlimo svetainė perkepama iš karto, o ne po valandos.

Kad panelė pasileistų pati ir po serverio perkrovimo:

```bash
cat > /etc/systemd/system/jonava-panele.service <<'EOF'
[Unit]
Description=Jonavos gido nuotraukų panelė
After=network.target

[Service]
User=jonava
WorkingDirectory=/var/www/jonava/admin
EnvironmentFile=/etc/jonava-panele.env
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server.js
Restart=on-failure
MemoryMax=600M

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable --now jonava-panele
systemctl status jonava-panele   # turi rodyti „active (running)“
```

Sukurkite savo prisijungimą. Slaptažodis bus parodytas vieną kartą, užsirašykite jį:

```bash
cd /var/www/jonava/admin
sudo -u jonava sh -c 'set -a; . /etc/jonava-panele.env; npm run -s vartotojas -- aldas "Aldas" savininkas'
```

Pagalbininkus vėliau pridėsite pačioje panelėje, skiltyje „Vartotojai“.

### 7.3. Caddy: panelė ir svetainė viename adrese

Pakeiskite `/etc/caddy/Caddyfile` (vietoj `:80` dabar – adresas, todėl Caddy pats gaus HTTPS):

```bash
cat > /etc/caddy/Caddyfile <<'EOF'
jonava.eu {
	encode zstd gzip
	@panele path /valdymas /valdymas/* /siusti /siusti/*
	handle @panele {
		request_body {
			max_size 160MB
		}
		reverse_proxy 127.0.0.1:3100
	}
	handle {
		root * /var/www/jonava/dist
		file_server
		header /fonts/* Cache-Control "public, max-age=31536000, immutable"
		header /img/* Cache-Control "public, max-age=604800"
		handle_errors {
			rewrite * /404.html
			file_server
		}
	}
}

www.jonava.eu {
	redir https://jonava.eu{uri} permanent
}
EOF
systemctl reload caddy
```

Cron eilutėje (5 skyrius) pridėkite galerijos adresą:

```
7 * * * * cd /var/www/jonava && git pull -q && SITE_URL=https://jonava.eu GALLERY_URL=https://pub-abc123.r2.dev/galerija.json npm run -s update >> /home/jonava/atnaujinimas.log 2>&1
```

Valdymo skydas: `https://jonava.eu/valdymas/`.

### 7.4. Galerija GitHub Pages peržiūroje

GitHub → repozitorija → **Settings → Secrets and variables → Actions → Variables → New repository variable**:
`GALLERY_URL` = `https://pub-abc123.r2.dev/galerija.json`.

Kitą kartą sugeneruojant peržiūrą, joje atsiras galerija.

### 7.5. Nebūtina: vieša forma „Atsiųskite nuotrauką“

Numatytai forma išjungta: nuotraukas kelia tik prisijungę žmonės. Jei norėsite, kad jonaviečiai galėtų siųsti savo nuotraukas:

1. Cloudflare → **Turnstile → Add widget**: pavadinimas „Jonavos gidas“, domenas `jonava.eu`, režimas *Managed*.
   Gausite *Site Key* ir *Secret Key*. Tai robotų patikra, kad forma nebūtų užversta šlamštu.
2. Faile `/etc/jonava-panele.env` pridėkite:
   ```
   PUBLIC_FORM=1
   TURNSTILE_SITE_KEY=įrašykite
   TURNSTILE_SECRET=įrašykite
   ```
3. Cron eilutėje prieš `npm run` pridėkite `PUBLIC_FORM=1 PANEL_URL=https://jonava.eu`.
   Tada svetainės galerijoje atsiras mygtukas „Atsiųskite savo nuotrauką“.
4. `systemctl restart jonava-panele`.

Forma: `https://jonava.eu/siusti/`. Atsiųstos nuotraukos laukia jūsų patvirtinimo panelėje.

### Panelės atsarginė kopija

Svarbiausias failas – `/var/www/jonava/admin/data/panele.sqlite` (vartotojai, temos, nuotraukų sąrašas).
Pačios nuotraukos jau saugomos Cloudflare. Kopiją pasidarykite, pvz., kartą per savaitę:

```bash
apt install -y sqlite3   # tik pirmą kartą
sqlite3 /var/www/jonava/admin/data/panele.sqlite ".backup /home/jonava/panele-$(date +%F).sqlite"
```

## Kiek resursų reikia

Labai mažai. Caddy naudoja ~20–40 MB atminties. Node veikia tik kelias sekundes kartą per valandą, kol atnaujina duomenis.
Svetainė – paprasti failai (~3 MB), todėl ji atlaiko ir daug lankytojų.

## Jei kas nors neveikia

- **Svetainė neatsidaro:** `systemctl status caddy` – ar Caddy veikia? Ar Hostinger ugniasienė leidžia 80 ir 443 prievadus?
- **Senas turinys:** pažiūrėkite `/home/jonava/atnaujinimas.log`. Paleiskite ranka: `cd /var/www/jonava && sudo -u jonava npm run update`.
- **Kavinių sąrašas tuščias:** OpenStreetMap serveris kartais neatsako. Sąrašas atnaujinamas kartą per parą, todėl kitą dieną turėtų pasitaisyti.
