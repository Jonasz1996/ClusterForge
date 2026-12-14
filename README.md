# ClusterForge

ClusterForge is one web interface to manage, monitor, deploy and maintain classic Linux high-availability clusters (Proxmox, Keepalived, Galera, Patroni, Docker and cron) without turning them into Kubernetes.

**[Documentation](https://docs.jbogaert.be/clusterforge/)** · [💬 Questions & ideas](https://github.com/orgs/jbogaert-labs/discussions) · [☕ Buy me a coffee](BMC_LINK)

## Install

**Linux:**

```sh
curl -fsSL https://docs.jbogaert.be/clusterforge/install.sh | bash
```

**Windows** (PowerShell, Docker Desktop):

```powershell
irm https://docs.jbogaert.be/clusterforge/install.ps1 | iex
```

The installer checks your machine, offers to install Docker when it is missing, writes `compose.yaml` and a `.env` with random secrets, starts ClusterForge and shows its address. Run the same line again to update: your `.env` is never overwritten. Details and options: [Installation](https://docs.jbogaert.be/clusterforge/install/).

## Requirements

Measured on a fresh install (Debian 13 LXC, at rest after setting up): ClusterForge uses about **410 MB RAM** and **1.1 GB disk** plus the container images.

**Core only** (server, PostgreSQL, VictoriaMetrics, NATS; optional parts off):

|  | Minimum | Recommended |
| --- | --- | --- |
| CPU | 2 cores, x86-64 (amd64) or ARM64 | 2–4 cores |
| RAM | 1 GB | 2 GB |
| Disk | 10 GB free | 20 GB on SSD |

**With everything** (network scanner container, all plugins on, many nodes, 90 days of metrics):

|  | Minimum | Recommended |
| --- | --- | --- |
| CPU | 2 cores | 4 cores |
| RAM | 2 GB | 4 GB |
| Disk | 20 GB free | 40 GB on SSD (more if you keep metrics longer than 90 days) |

| Software and network | |
| --- | --- |
| Operating system | 64-bit Linux (Debian 12/13 or Ubuntu 24.04 LTS recommended), or Windows 10/11 with Docker Desktop (WSL 2) |
| Docker | Docker Engine with Docker Compose v2 (the Linux installer offers to install Docker) |
| Ports | 8080 (web interface, behind a reverse proxy with TLS) and 4222 (agents) |

- **Windows:** Docker Desktop needs memory of its own: count on at least **4 GB** RAM in the PC (8 GB recommended).
- **ClusterForge as its own HA cluster** (3 nodes): per node about the same as above, plus 150–250 MB for PostgreSQL/Patroni.
- **AI plugins:** the model runs on your own Ollama machine, not on ClusterForge; its RAM/VRAM depends on the model (about 0.5 GB for qwen3:0.6b, 5–6 GB for 8B models).

> **Status:** pre-1.0. ClusterForge runs a real homelab every day, but APIs and templates can still change between minor versions. Read the [changelog](CHANGELOG.md) before you update.

![ClusterForge demo](docs/assets/screenshots/demo.gif)

| Overview | Clusters |
|---|---|
| ![Overview](docs/assets/screenshots/overview.en.png) | ![Clusters](docs/assets/screenshots/clusters.en.png) |
| **Nodes** | **About & updates** |
| ![Nodes](docs/assets/screenshots/nodes.en.png) | ![About & updates](docs/assets/screenshots/about-updates.en.png) |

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

## After installing

Sign in with the admin account the installer created and set up two-factor authentication (asked at the first sign-in), then install the agent on a node (Nodes → Install agent) and connect Proxmox (Settings → Proxmox connection).

Put ClusterForge behind a reverse proxy with TLS and set `CF_SECURE_COOKIES=true` in `/opt/clusterforge/.env`. Keep a copy of `.env` outside the machine: it holds `CF_MASTER_KEY`, which encrypts stored secrets. Prefer to do it by hand, or build from source? See [Installation](docs/install.md).

## Updating

- **In the web interface:** Settings → About & updates shows new releases with their notes and updates with one click: database and configuration backup first, then the new image, a health check, and an automatic rollback if the new version is not healthy.
- **From the command line:** run the install line again (it backs up the database first).
- **ClusterForge as its own HA cluster:** the update rolls node by node from Settings → ClusterForge itself.

See [Updating](docs/updating.md).

## Privacy

ClusterForge has **no telemetry**. It only connects out for what you configure (Proxmox, your Git repository, notifications, and — only if you set a release URL — an anonymous check for new releases). See [Privacy](docs/privacy.md).

## Documentation

- Online: **https://docs.jbogaert.be/clusterforge/** (English and Dutch)
- In this repository: [Installation](docs/install.md) · [Configuration](docs/configuration.md) · [Backup and restore](docs/backup.md) · [Updating](docs/updating.md) · [Security](docs/security.md) · [FAQ](docs/faq.md)
- [Nederlands](README.nl.md) · [Changelog](CHANGELOG.md) · [Security policy](SECURITY.md)
- The full Dutch handbook: [docs/handleiding.md](docs/handleiding.md)

## Contributing and support

Bug reports and feature requests are welcome through [issues](../../issues/new/choose). Please read [CONTRIBUTING.md](CONTRIBUTING.md) first, and report security problems privately as described in [SECURITY.md](SECURITY.md).

If ClusterForge saves you time and you want to keep receiving patches, new features and new projects, consider buying me a coffee (link in Settings → About & updates).

## License

ClusterForge is free software under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). You can use, change and share it; if you offer a changed version to others over a network, you must publish your changes under the same license.

## About this project

Built by a sysadmin as a homelab hobby, developed with the help of AI (Claude) and tested daily on a multi-node Proxmox cluster.
