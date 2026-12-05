# MineOS Node

Version expérimentale AMD64 pour réseau local de confiance. Debian 13, Node.js 24, Java 8/17/21/25, profils actualisés, archives Pigz et sauvegardes Rdiff-backup. Construire avec `docker build -t mineos-node:local .`, adapter le Compose (image, mots de passe, chemin, UID/GID), puis `docker compose up -d`. Le port HTTPS est 8443 et SSH 2222. Ne pas exposer les interfaces d'administration sur Internet. Le tag GHCR reste à publier.
