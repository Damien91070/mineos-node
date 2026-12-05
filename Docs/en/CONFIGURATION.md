English | [Français](../fr/CONFIGURATION.md)

# Configuration

See compose.yml for all supported environment settings. USER_NAME/GROUP_NAME and USER_UID/USER_GID identify the storage account; USER_PASSWORD is required, ROOT_PASSWORD is optional unless root password SSH is enabled. ENABLE_SSH toggles SSH, SSH_ROOT_LOGIN and SSH_PASSWORD_AUTH control access. JAVA_VERSION accepts 8,17,21,25. ARCHIVE_THREADS controls Pigz; BUILD_TIMEOUT is seconds; BUILD_ALLOW_LEGACY_UNVERIFIED permits legacy builds without official checksum. TZ and LANG configure locale. Never commit actual passwords.
