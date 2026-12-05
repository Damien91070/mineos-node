English | [Français](../fr/VALIDATION.md)

# Validation

## Reference images

| Image | Size (bytes) | Evidence |
|---|---:|---|
| 25dev-functional-validated | 1817169751 | 49/49 functional checks reported by maintainer |
| 25alpha-rc1 | 1493355363 | Runtime checks and 17/17 functional checks reported by maintainer |

Reference image IDs: functional baseline sha256:59226b363cb49e45f2aaee75744e3a19c1396220effd69f70ed0bbc5f488badc; local RC1 sha256:0622b60bebbb645ab326157c9be0594501dfaed0e602f2bcb9ade267bbe30848.

## RC1 — 2026-12-05

Startup: MineOS and SSH running under Supervisor; Tini PID 1; Supervisor socket mode 0700 root:root. Node 24.23.0, npm 11.21.3; Java and javac 8/17/21/25; ten runtime tools present; posix, userid and sha512crypt-node load successfully; gcc, g++ and make absent.

Maintainer-reported functional checks (all PASS):

- WebUI login, root SSH login in test configuration, SURVIE discovery.
- Seven profile providers, profile download.
- Minecraft startup, client connection, live console, save-all.
- Incremental backup, six-thread Pigz archive.
- Spigot BuildTools compilation and JAR copy.
- Test backup restoration, stop/restart, console after log rotation, persistence after container recreation.

## Distribution

GitHub Actions build and tag publication succeeded according to the maintainer. Private GHCR download/deployment succeeded after registry authentication. The published image is rebuilt separately from local RC1; full functional qualification of that exact remote digest has not been reported.

## Limits

These are maintainer-reported tests, not a comprehensive automated CI suite. The last historical npm audit reported 67 vulnerabilities. Separate security-development tests do not establish integration of those changes in this release. No claim of Internet-facing security is made.
