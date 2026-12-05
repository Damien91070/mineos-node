# Migration

Back up existing data and verify restoration. Stop the old container before allowing a new container to write to the same volume. Test first on an independent copy with distinct ports. Preserve UID/GID and ACLs. Verify login, SSH, Minecraft start/stop, console, BuildTools, backup, archive, restore and recreation. Keep the old image and an untouched backup for rollback; do not assume upgraded data is backward compatible.
