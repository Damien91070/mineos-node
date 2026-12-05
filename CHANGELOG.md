English | [Français](CHANGELOG.fr.md)

# Changelog

## 25alpha.1 — 2026-12-05

First private GHCR publication.

- Debian 13, Node.js 24, Temurin JDK 8/17/21/25.
- Modernized profiles and BuildTools, parallel Pigz archives, log rotation fixes.
- Multi-stage build: local RC1 approximately 1.49 GB, 17.8% smaller than the functional baseline.
- Local RC1 runtime and 17/17 functional checks passed.
- GitHub Actions AMD64 builds and tag-triggered GHCR publication with SBOM and provenance.
- Private recovery archive tags published.

Full functional qualification of the separately rebuilt GHCR image, dependency remediation and advanced backend security integration remain pending.
