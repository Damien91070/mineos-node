English | [Français](../fr/MIGRATION.md)

# Migration and recovery

## Migration

Back up existing data and verify restoration. Test first on an independent copy with distinct ports. Preserve UID/GID and ACLs. Stop Minecraft cleanly and stop the old container before allowing a new container to write to the same volume.

Authenticate to private GHCR with a classic PAT (read:packages), then:

```sh
docker pull ghcr.io/damien91070/mineos-node:25alpha.1
```

Update only the image reference in your existing Compose, preserve the volume mapping and credentials, and recreate the intended container. Use pull_policy: missing, or never after a manual pull. Verify login, SSH, Minecraft start/stop, console, BuildTools, backup, archive, restore and recreation.

## Recovery images

The following private archive tags were confirmed in the package UI on 2026-12-05:

- ghcr.io/damien91070/mineos-node:archive-25alpha-rc1-validated
- ghcr.io/damien91070/mineos-node:archive-25dev-functional-validated

Pull the chosen tag, verify its image ID against the local reference in [VALIDATION.md](VALIDATION.md), then update Compose. Stop Minecraft before recreating. Image rollback does not roll back data: restore an untouched backup if needed.

## Archive procedure

Use a short-lived classic PAT with write:packages for uploads. Prefer a separate private package, mineos-node-archive, before making the official package public. Example:

```sh
docker login ghcr.io -u YOUR_GITHUB_USERNAME
docker tag damien91070/mineos-node:25alpha-rc1-validated ghcr.io/damien91070/mineos-node-archive:archive-25alpha-rc1-validated
docker push ghcr.io/damien91070/mineos-node-archive:archive-25alpha-rc1-validated
```

The separate package is a recommended future layout, not a confirmed migration. Verify remote pulls and image IDs before deleting local tags or old package versions. Package visibility applies to all tags. Audit historical images for secrets before any public distribution.

## Cleanup

Use docker image rm with exact unused tags only, without --force. Keep the current image and validated recovery references until remote recovery is verified. Do not use global Docker prune commands on a shared NAS. Never remove Minecraft volumes as part of image cleanup. Preserve source and development checkpoints.
