[English](../en/MIGRATION.md) | Français

# Migration et restauration

Sauvegarder les données et vérifier la restauration. Tester sur une copie indépendante avec des ports distincts. Préserver UID/GID et ACL. Arrêter Minecraft proprement puis l'ancien conteneur avant toute écriture sur le même volume.

Authentification GHCR privée : token classic read:packages.

```sh
docker pull ghcr.io/damien91070/mineos-node:25alpha.1
```

Modifier uniquement l'image du Compose, conserver volume et identifiants. Utiliser pull_policy: missing ou never après téléchargement manuel. Vérifier connexion, SSH, démarrage/arrêt, console, BuildTools, sauvegarde, archive, restauration et recréation.

## Images de restauration

Tags confirmés dans l'interface du package privé le 2026-12-05 :
- ghcr.io/damien91070/mineos-node:archive-25alpha-rc1-validated
- ghcr.io/damien91070/mineos-node:archive-25dev-functional-validated

Télécharger et vérifier l'ID selon [VALIDATION.md](VALIDATION.md), puis adapter le Compose. Un retour arrière d'image ne restaure pas les données : conserver une sauvegarde intacte.

## Archivage

Token classic temporaire write:packages. Préférer un package privé distinct avant publication publique :

```sh
docker login ghcr.io -u VOTRE_IDENTIFIANT_GITHUB
docker tag damien91070/mineos-node:25alpha-rc1-validated ghcr.io/damien91070/mineos-node-archive:archive-25alpha-rc1-validated
docker push ghcr.io/damien91070/mineos-node-archive:archive-25alpha-rc1-validated
```

Cette séparation reste à confirmer. Vérifier téléchargement et ID avant suppression. La visibilité concerne tous les tags du package. Auditer les secrets avant publication.

## Nettoyage

Utiliser docker image rm sur les tags inutilisés exacts, sans --force. Conserver les références validées jusqu'à vérification distante. Aucun prune global ni suppression de volume. Préserver sources et checkpoints.
