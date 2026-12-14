# Installatie

## Nodig

- Een Linux-VM of -container (Debian 12/13 of Ubuntu 24.04 aangeraden) met Docker Engine en de Docker Compose-plugin.
- 2 GB RAM en 10 GB schijf voor de server; meer schijf voor lang bewaarde metrics.
- Poort 8080 (web, achter je reverse proxy) en poort 4222 (NATS voor de agents) bereikbaar waar nodig.

## Installeren met één regel

```sh
curl -fsSL https://github.com/<org>/<repo>/releases/latest/download/install.sh | sudo CF_LANGUAGE=nl sh
```

Het script haalt het image van die release van GHCR, schrijft `/opt/clusterforge/docker-compose.yml` en een `.env` met een willekeurig databasewachtwoord en hoofdsleutel, en start alles. Opties (omgevingsvariabelen vóór `sh`):

| Variabele | Standaard | Betekenis |
| --- | --- | --- |
| `CF_DIR` | `/opt/clusterforge` | Installatiemap |
| `CF_BIND` | `127.0.0.1` | Adres van de webinterface; `0.0.0.0` voor je LAN |
| `CF_LANGUAGE` | `en` | Standaardtaal (`en` of `nl`) |
| `CF_VERSION` | de release van het script | Een andere release-tag |

Maak daarna het eerste beheerdersaccount:

```sh
cd /opt/clusterforge && sudo docker compose exec server clusterforge-server admin create
```

!!! warning "Bewaar je hoofdsleutel"
    `CF_MASTER_KEY` in `.env` versleutelt de opgeslagen geheimen (Proxmox-token, Git-tokens, ...). Bewaar een kopie buiten de machine. Zonder moet je die geheimen opnieuw invullen.

## Achter een reverse proxy

Laat je reverse proxy (Nginx, Nginx Proxy Manager, Caddy, Traefik) naar `http://<server>:8080` wijzen met TLS en WebSockets aan, en zet in `.env`:

```sh
CF_SECURE_COOKIES=true
CF_TRUST_PROXY_HEADERS=true   # alleen als de server enkel via de proxy bereikbaar is
```

en voer `docker compose up -d` uit.

## Zelf bouwen

```sh
git clone https://github.com/<org>/<repo>.git && cd <repo>/deploy
cp .env.example .env   # en pas aan
docker compose up -d --build
```

Bouwen vraagt ongeveer 3 GB geheugen. De volledige Nederlandse handleiding staat in `docs/handleiding.md` in de repository.

## Agents op je nodes

Zie [Agents](agents.md): installeren met een ondertekende, vastgezette `agent.sh`.
