English | [Français](../fr/ROADMAP.md)

# Roadmap

See [PROJECT-STATE.md](PROJECT-STATE.md) for the detailed handover and checkpoints.

| Phase | Status |
|---|---|
| 1–7 Functional development | Validated baseline, 49/49 reported checks |
| 8A Dependency audit | Completed historical audit; 67 findings remain to address |
| 8B Backend authorization and Cron | In progress, development lots only |
| 8C Authentication and sessions | Pending |
| 8D Secure archive extraction | Pending |
| 8E Dependency modernization | Pending |
| 8F Docker/SSH hardening | Pending |
| 8G Security and regression qualification | Pending |
| 9 Image optimization | Local RC1 validated, 17/17 functional checks |
| 10 Technical documentation | Partial |
| 11 GitHub and private GHCR | Published 25alpha.1; full remote-image qualification pending |
| Public release | Pending explicit approval and security/licensing review |

Next: recover and verify the backend lot 2 checkpoint, complete remaining dispatcher commands and Cron integration in isolation. Keep the functional release unchanged until the security candidate passes qualification. Pin base digests and package sources, validate the exact published image, review licensing and secrets, persist SSH and HTTPS identities and add healthcheck before public release.
