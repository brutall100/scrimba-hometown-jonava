# Kaip paleisti svetainę Hostinger VPS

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

## 6. Kai nupirksite domeną

1. Domeno DNS nustatymuose sukurkite `A` įrašą, kuris rodo į serverio IP.
2. Faile `/etc/caddy/Caddyfile` pakeiskite `:80` į savo domeną, pvz. `jonavosgidas.lt`.
3. `systemctl reload caddy`. Caddy pats gaus HTTPS sertifikatą.
4. Cron eilutėje pakeiskite `SITE_URL=http://JŪSŲ_IP` į `SITE_URL=https://jonavosgidas.lt`.
5. Užregistruokite svetainę [Google Search Console](https://search.google.com/search-console) ir pateikite `https://jonavosgidas.lt/sitemap.xml`.

## Kiek resursų reikia

Labai mažai. Caddy naudoja ~20–40 MB atminties. Node veikia tik kelias sekundes kartą per valandą, kol atnaujina duomenis.
Svetainė – paprasti failai (~3 MB), todėl ji atlaiko ir daug lankytojų.

## Jei kas nors neveikia

- **Svetainė neatsidaro:** `systemctl status caddy` – ar Caddy veikia? Ar Hostinger ugniasienė leidžia 80 ir 443 prievadus?
- **Senas turinys:** pažiūrėkite `/home/jonava/atnaujinimas.log`. Paleiskite ranka: `cd /var/www/jonava && sudo -u jonava npm run update`.
- **Kavinių sąrašas tuščias:** OpenStreetMap serveris kartais neatsako. Sąrašas atnaujinamas kartą per parą, todėl kitą dieną turėtų pasitaisyti.
