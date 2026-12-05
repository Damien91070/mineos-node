English | [Français](../fr/PROJECT-STATE.md)

# Project state — handover

Updated 2026-12-05. The French [handover](../fr/PROJECT-STATE.md) is authoritative and contains the full checkpoint inventory and image IDs. Verify local evidence before resuming.

## Constraints
No impact on OMV 8 / Debian 13 or production containers. No host APT, systemd, cron, RAID, ACL or permission changes without explicit approval. Isolated development under /root/mineos-node-dev; release sources under /root/mineos-node-release. Independent test data, no privileged containers or Docker socket. Preserve checkpoints and use grouped scripts. Final deployment uses image and standalone Compose, no mandatory external scripts or .env.

## Release
Private repository and GHCR 25alpha.1 published; download/deployment reported successful. CI builds main and publishes tags 25alpha.* with SBOM and provenance. The published image is rebuilt separately. Local baseline 1817169751 bytes, 49/49 checks; RC1 1493355363 bytes, 17/17 checks. See [VALIDATION.md](VALIDATION.md) for IDs. Private archive tags archive-25alpha-rc1-validated and archive-25dev-functional-validated exist in mineos-node. Separate private archive package is recommended, not confirmed. Verify pulls before cleanup.

Debian 13 AMD64, Node 24.23.0, npm 11.21.3, Temurin JDK 8u514/17.0.21.1/21.0.13.1/25.0.5.1, Java 25 default. Upstream b6e0d1e3008232f23eb3f0cc9da5900c7ee6438a. Supervisor, Tini, SSH, SHA512 WebUI password hashing, Pigz, rdiff-backup 2.2.6. Seven providers: Mojang, Paper, Folia, Velocity, Forge, BungeeCord, Spigot. HTTPS validation, checksums, non-root no-overwrite publication, multi-Java BuildTools and Tail 2.2.6 rotation patch. No recursive chown.

## Resume phase 8B
Historical npm audit: 67 findings (7 low, 13 moderate, 35 high, 12 critical). Do not run npm audit fix --force. Security development is not integrated in RC1. 636 cumulative reported development checks, not independent CI tests; last two lots passed 6 and 17 checks, with simulated processes in lot 2.

Command policy, validation and config validation; execution identity and secure-process V3 use setpriv, drop groups/capabilities, no-new-privs and filtered environment. Owner authorized except chown; group authorized for start, stop, restart, stop_and_backup, saveall_latest_log, backup, archive, stuff, logs; outsiders denied; root-owned server reserved for primary account; no root WebUI or implicit admin override.

Cron 4.4.2/luxon 3.7.2: UUID registry tied to physical server identity; migrated jobs disabled until approval; month numbering changed. Planned /var/lib/mineos-security root 0700/files 0600, host bind not confirmed or deployed.

HTTP/WS dispatcher integrates stuff, backup, archive, prune in development lots; chown forbidden, discovery chown removed, symlinks denied, old cron/autostart disabled; new Cron inactive. Remaining 14 commands: start, stop, restart, kill, stop_and_backup, saveall_latest_log, renice, copy_profile, restore, delete, delete_archive, accept_eula, modify_sc, modify_sp. run_installer excluded. Verify real execution, authorization, shared locks, nonzero failures and restore before integration.

## Checkpoints
Under /root/mineos-node-dev: backend-integration-y66MfmfN, backend-lot2-NS0vMVgM, secure-process-v3-IbXWIAUi, command-authorization-j3EBbi8S, cron-final-sJ3p11iI, checkpoints/integrated-v2-y8YgKGcf, checkpoints/integration-shared-titnWVOE, checkpoints/download-manager-v33, checkpoints/profiles-validated-20261204-201524, release-source-GnSIhF7n.tar.gz. Exact locations and manifests must be verified; not all are on GitHub.

## Next
Finish 8B and real isolated regression tests; 8C authentication/session/Socket.IO; 8D safe ZIP/TAR extraction; 8E incremental dependency upgrades; 8F entrypoint/SSH/Docker hardening; 8G security qualification; reproducibility, base digests/APT sources, CI validating actual published image, license and secret review; complete documentation, private candidate release, explicit public-release decision.

Known risks: legacy dependencies, filesystem races and non-lossless tail rotation, descendants escaping process groups, Java 16 compatibility unverified, legacy BuildTools without official checksum disabled by default, regenerated SSH/certificates, inspectable Compose secrets, all-interface port bindings, unpinned bases and no guaranteed clean Minecraft shutdown from grace period alone. Trusted LAN only.

Update both language versions after each lot; distinguish reported tests from executed tests and remaining tasks.
