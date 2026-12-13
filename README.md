# ClusterForge

**One web interface to manage, monitor, deploy and maintain classic Linux high-availability clusters** — Proxmox, Debian/Ubuntu, Keepalived, shared databases (Galera, Patroni), Docker and cron clusters — without turning your homelab or small datacenter into Kubernetes.

[Nederlands](README.nl.md) · [Documentation](website/docs/index.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

> **Status:** pre-1.0. ClusterForge runs a real homelab every day, but APIs and templates can still change between minor versions. Read the [changelog](CHANGELOG.md) before you update.

![ClusterForge demo](website/docs/assets/screenshots/demo.gif)

| Overview | Clusters |
|---|---|
| ![Overview](website/docs/assets/screenshots/overview.en.png) | ![Clusters](website/docs/assets/screenshots/clusters.en.png) |
| **Nodes** | **About & updates** |
| ![Nodes](website/docs/assets/screenshots/nodes.en.png) | ![About & updates](website/docs/assets/screenshots/about-updates.en.png) |

<sub>Screenshots use made-up demo data (`web/demo`), not a real environment. Parts of the interface are still being translated from Dutch.</sub>

## Why ClusterForge

Most HA setups outside Kubernetes are a pile of hand-written keepalived configs, database replicas and cron jobs. ClusterForge gives them one place:

- **Inventory and health** — clusters, nodes, VIPs and services with a health score and the reason behind every warning.
- **Templates and deployment** — PostgreSQL (Patroni), MariaDB (Galera), Nginx, Docker, cron and your own applications, rolled out on Proxmox VMs or containers.
- **Drift detection and GitOps** — see what differs from the template, review a plan, apply it node by node with the VIP owner last.
- **Failover and backup testing** — kill keepalived, measure how long the VIP takes to move; restore a backup in a sandbox and verify it.
- **What broke** — a timeline of changes, symptoms and likely causes per incident.
- **Security** — CrowdSec, firewall per node, vulnerability scans, audit log.
- **A small agent** on every node (metrics, commands, status) instead of SSH everywhere.
- **Plugins** — every feature outside the core can be switched off; nothing of it runs when it is off.
- **Multilingual** — English and Dutch, per user, with translation files.

ClusterForge is a single Go binary with PostgreSQL, NATS (embedded) and VictoriaMetrics. The web interface is Next.js.

## Quick start

Requirements: a Linux VM or container with Docker and the Compose plugin, 2 GB RAM, 10 GB disk.

```sh
curl -fsSL https://github.com/Jonasz1996/ClusterForge/releases/latest/download/install.sh | sudo sh
```

Then create the first admin account and open `http://127.0.0.1:8080` (use `CF_BIND=0.0.0.0` before `sudo sh` to listen on your LAN):

```sh
cd /opt/clusterforge && sudo docker compose exec server clusterforge-server admin create
```

Put ClusterForge behind a reverse proxy with TLS and set `CF_SECURE_COOKIES=true` in `/opt/clusterforge/.env`. Keep a copy of `.env` outside the machine: it holds `CF_MASTER_KEY`, which encrypts stored secrets.

Prefer to do it by hand? See [Installation](website/docs/install.md) (Docker Compose, Proxmox LXC, building from source).

## Updating

- **In the web interface:** Settings → About & updates shows new releases with their notes and updates with one click: database and configuration backup first, then the new image, a health check, and an automatic rollback if the new version is not healthy.
- **From the command line:**
  ```sh
  curl -fsSL https://github.com/Jonasz1996/ClusterForge/releases/latest/download/install.sh | sudo sh -s -- update
  ```
- **ClusterForge as its own HA cluster:** the update rolls node by node from Settings → ClusterForge itself.

See [Updating](website/docs/update.md).

## Privacy

ClusterForge has **no telemetry**. It only connects out for what you configure (Proxmox, your Git repository, notifications, and — only if you set a release URL — an anonymous check for new releases). See [Privacy](website/docs/privacy.md).

## Documentation

- [Installation](website/docs/install.md) · [Configuration](website/docs/configuration.md) · [Backup and restore](website/docs/backup.md) · [Updating](website/docs/update.md) · [FAQ](website/docs/faq.md)
- The full Dutch handbook: [docs/handleiding.md](docs/handleiding.md)

## Contributing and support

Bug reports and feature requests are welcome through [issues](../../issues/new/choose). Please read [CONTRIBUTING.md](CONTRIBUTING.md) first, and report security problems privately as described in [SECURITY.md](SECURITY.md).

If ClusterForge saves you time and you want to keep receiving patches, new features and new projects, consider buying me a coffee (link in Settings → About & updates).

## License

ClusterForge is free software under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). You can use, change and share it; if you offer a changed version to others over a network, you must publish your changes under the same license.
