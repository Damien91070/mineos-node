[English](README.md) | Français

# MineOS Node — Guide français

La version 25alpha.1 est publiée sur GHCR, actuellement en accès privé. Version expérimentale AMD64 pour réseau local de confiance uniquement.

## Installation

Debian 13, Node.js 24 LTS, JDK Temurin 8/17/21/25, profils actualisés, BuildTools, archives Pigz et sauvegardes Rdiff-backup.

Copier le [Compose](compose.yml), remplacer les deux mots de passe et le chemin du volume Minecraft, adapter UID/GID aux permissions existantes. Ne pas modifier récursivement les ACL ou propriétaires.

```sh
docker login ghcr.io -u VOTRE_IDENTIFIANT_GITHUB
docker pull ghcr.io/damien91070/mineos-node:25alpha.1
docker compose config --quiet
docker compose up -d
```

Utiliser un token GitHub classic read:packages comme mot de passe du registre. Dans Portainer, ajouter ghcr.io comme registre personnalisé authentifié. Le login SSH du client Docker ne configure pas automatiquement Portainer.

WebUI HTTPS : 8443 ; SSH : 2222. Certificat autosigné. SSH root désactivé par défaut. Ne pas exposer les interfaces d'administration sur Internet. Les mots de passe Compose sont accessibles aux administrateurs Docker.

## Exploitation

```sh
docker compose logs --tail 100
docker compose exec mineos supervisorctl status
```

Arrêter proprement Minecraft avant de recréer le conteneur. Le délai d'arrêt ne garantit pas à lui seul un arrêt propre. Les clés SSH et le certificat peuvent être régénérés à la recréation.

## Documentation

- [Migration, archives et retour arrière](Docs/fr/MIGRATION.md)
- [Résultats de validation](Docs/fr/VALIDATION.md)
- [Sécurité](SECURITY.fr.md)
- [Historique des versions](CHANGELOG.fr.md)

La recette locale RC1 est validée (17/17). La publication et le téléchargement GHCR ont réussi selon le mainteneur. La recette complète de l'image distante et la sécurisation avancée restent à terminer.

[Reprise du projet](Docs/fr/PROJECT-STATE.md) · [Feuille de route](Docs/fr/ROADMAP.md)
