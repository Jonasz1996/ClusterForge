# Changelog

All notable changes to ClusterForge are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/):

- **MAJOR** — a change that needs manual steps or breaks the API or templates,
- **MINOR** — new features and new templates, with automatic migrations,
- **PATCH** — fixes only.

A release is a tag `vX.Y.Z` on `main`. The release workflow takes the notes for that version from this file (the `## [X.Y.Z]` section), so add the section before you tag.

## [Unreleased]

## [0.9.0] - unreleased

First public release. ClusterForge manages clusters of Proxmox containers and VMs (Keepalived, Patroni, Galera, Docker and more) from one web interface with a small agent on each node.

### Added
- Settings → About & updates (plugin `over-updates`): version, commit and build date, new releases with their notes, one-click update with backup, health check and automatic rollback, links to the documentation and an optional "buy me a coffee" link. Installations managed by ClusterForge show the exact steps instead of the button.
- Multilingual web interface (English and Dutch) with translation files, a language per user and a default language per installation.
- `install.sh` for a one-line installation and update with Docker Compose, and `clusterforge-server update-script`.
- Release workflow: semver tags, images for amd64 and arm64 on GHCR, GitHub Release with notes from this file.
- Documentation site (`website/`, English and Dutch), SECURITY.md, CONTRIBUTING.md and issue templates.
- Demo data and a Playwright script (`web/demo`) for screenshots and the demo GIF without a real environment.

### Fixed
- About & updates: the documentation, coffee and release links were never shown (only internal links were accepted).

### Legal
- Licensed under the GNU Affero General Public License v3.0 (`LICENSE`).

### Privacy
- No telemetry. The only outgoing call is the optional release check to the configured GitHub Releases URL.

## [0.5.0]

First tagged version (internal).
