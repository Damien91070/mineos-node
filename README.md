# MineOS Node — Debian 13

Experimental modernization of [hexparrot/mineos-node](https://github.com/hexparrot/mineos-node), based on upstream commit `b6e0d1e3008232f23eb3f0cc9da5900c7ee6438a`.

AMD64, Node.js 24, Temurin JDK 8/17/21/25, updated Mojang, Paper, Folia, Velocity, Forge, BungeeCord and Spigot profiles, parallel Pigz archives, Rdiff-backup and SSH.

**Alpha: trusted local networks only.** Do not expose administration ports to the Internet. See [SECURITY.md](SECURITY.md). The GHCR tag in compose.yml is planned, not yet published.

## Build and run

`docker build -t mineos-node:local .`

Copy compose.yml outside the source tree, replace the image with `mineos-node:local`, replace both password placeholders and the storage path, and ensure the configured UID/GID has access. Run `docker compose up -d`. Web UI: HTTPS port 8443 (self-signed certificate). SSH: port 2222. Restrict access using your network firewall. Existing storage ownership is not recursively changed.

[French documentation](Docs/README.fr.md) · [Validation](Docs/VALIDATION.md) · [Migration](Docs/MIGRATION.md)
