# Installation

## Requirements

- A Linux VM or container (Debian 12/13 or Ubuntu 24.04 recommended) with Docker Engine and the Docker Compose plugin.
- 2 GB RAM and 10 GB disk for the server; more disk for long metric retention.
- Port 8080 (web, behind your reverse proxy) and port 4222 (NATS for the agents) reachable from where they are needed.

## One-line install

```sh
curl -fsSL https://github.com/<org>/<repo>/releases/latest/download/install.sh | sudo sh
```

The script downloads the image of that release from GHCR, writes `/opt/clusterforge/docker-compose.yml` and a `.env` with a random database password and master key, and starts everything. Options (environment variables before `sh`):

| Variable | Default | Meaning |
| --- | --- | --- |
| `CF_DIR` | `/opt/clusterforge` | Install directory |
| `CF_BIND` | `127.0.0.1` | Address of the web interface; `0.0.0.0` for your LAN |
| `CF_LANGUAGE` | `en` | Default language (`en` or `nl`) |
| `CF_VERSION` | the release of the script | Another release tag |

Then create the first admin account:

```sh
cd /opt/clusterforge && sudo docker compose exec server clusterforge-server admin create
```

!!! warning "Keep your master key"
    `CF_MASTER_KEY` in `.env` encrypts stored secrets (Proxmox token, Git tokens, ...). Keep a copy outside the machine. Without it, you have to enter those secrets again.

## Behind a reverse proxy

Point your reverse proxy (Nginx, Nginx Proxy Manager, Caddy, Traefik) at `http://<server>:8080` with TLS and WebSockets enabled, then set in `.env`:

```sh
CF_SECURE_COOKIES=true
CF_TRUST_PROXY_HEADERS=true   # only if the server is reachable through the proxy alone
```

and run `docker compose up -d`.

## Manual install with Docker Compose

```sh
mkdir -p /opt/clusterforge && cd /opt/clusterforge
docker run --rm --entrypoint sh ghcr.io/<org>/clusterforge-server:<version> -c true  # check the image exists
cid=$(docker create ghcr.io/<org>/clusterforge-server:<version>)
docker cp $cid:/usr/share/clusterforge/deploy/docker-compose.yml .
docker cp $cid:/usr/share/clusterforge/deploy/.env.example .env
docker rm $cid
# edit .env: POSTGRES_PASSWORD, CF_MASTER_KEY (openssl rand -hex 32), CF_IMAGE=ghcr.io/<org>/clusterforge-server:<version>
docker compose up -d
```

## Build from source

```sh
git clone https://github.com/<org>/<repo>.git && cd <repo>/deploy
cp .env.example .env   # and edit it
docker compose up -d --build
```

Building needs about 3 GB of memory.

## Agents on your nodes

See [Agents](agents.md): install with a signed, pinned `agent.sh`.
