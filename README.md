English | [Français](README.fr.md)

# MineOS Node — Debian 13

Experimental modernization of [hexparrot/mineos-node](https://github.com/hexparrot/mineos-node), based on upstream commit `b6e0d1e3008232f23eb3f0cc9da5900c7ee6438a`.

**25alpha.1 is published on GHCR (currently private). Trusted local networks only.** See [SECURITY.md](SECURITY.md).

## Features

- Linux AMD64, Debian 13, Node.js 24 LTS.
- Temurin JDK 8, 17, 21 and 25 (default).
- Mojang, Paper, Folia, Velocity, Forge, BungeeCord and Spigot/BuildTools profiles.
- Parallel Pigz archives, Rdiff-backup, SSH, Supervisor and Tini.
- Multi-stage image, approximately 1.49 GB for the validated local RC1.

## Install

1. Copy [compose.yml](compose.yml) into your deployment directory.
2. Replace both password placeholders and the Minecraft storage path. Set UID/GID to match existing permissions.
3. For the private package, authenticate with a GitHub classic PAT with read:packages:

```sh
docker login ghcr.io -u YOUR_GITHUB_USERNAME
docker pull ghcr.io/damien91070/mineos-node:25alpha.1
docker compose config --quiet
docker compose up -d
```

For Portainer, configure ghcr.io as an authenticated custom registry using your GitHub username and token. CLI credentials are not automatically shared with Portainer.

WebUI: HTTPS port 8443 (self-signed certificate). SSH: port 2222; root SSH disabled by default. Restrict administrative ports to trusted clients. Passwords in Compose are visible to Docker administrators. Existing storage ownership is not recursively changed.

## Build locally

```sh
docker build -t mineos-node:local .
```

Set the Compose image to mineos-node:local and pull_policy to never for a local-only deployment.

## Releases and recovery

The main branch triggers CI builds; tags matching 25alpha.* trigger GHCR publication with SBOM and provenance. The publish job rebuilds the image, so its digest may differ from the locally tested RC1.

See [Migration and recovery](Docs/MIGRATION.md) for rollback and private archive tags, [Validation](Docs/VALIDATION.md) for test results, and [French documentation](Docs/README.fr.md).

## License

GPL v3; see [LICENSE](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.md).

[Project handover](Docs/en/PROJECT-STATE.md) · [Roadmap](Docs/en/ROADMAP.md)
