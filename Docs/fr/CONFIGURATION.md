[English](../en/CONFIGURATION.md) | Français

# Configuration

Voir [compose.yml](../../compose.yml). USER_NAME/GROUP_NAME et USER_UID/USER_GID définissent le compte de stockage. USER_PASSWORD est obligatoire ; ROOT_PASSWORD facultatif sauf SSH root par mot de passe. ENABLE_SSH active SSH ; SSH_ROOT_LOGIN et SSH_PASSWORD_AUTH contrôlent l'accès. JAVA_VERSION accepte 8,17,21,25. ARCHIVE_THREADS règle Pigz ; BUILD_TIMEOUT est en secondes ; BUILD_ALLOW_LEGACY_UNVERIFIED autorise les compilations historiques sans checksum officiel. TZ et LANG règlent la locale. Ne jamais commiter de véritables mots de passe.
