[English](../en/PROJECT-STATE.md) | Français

# État du projet — point de reprise

Dernière mise à jour : 2026-12-05. Ce document est un instantané de passation, fondé sur les résultats rapportés pendant le développement. Vérifier les fichiers et empreintes avant toute reprise. Ne contient aucun secret.

## Contraintes impératives

- Aucun impact sur OMV 8 / Debian 13, ni sur les conteneurs de production.
- Aucun APT, systemd, cron système, RAID, ACL ou changement de permissions sur l'hôte sans autorisation explicite.
- Développement isolé dans /root/mineos-node-dev ; sources de publication dans /root/mineos-node-release.
- Tests sur conteneurs et données indépendants, sans privilèges supplémentaires ni socket Docker monté.
- Préserver les checkpoints, utiliser des scripts groupés, vérifier les résultats avant de déclarer une phase terminée.
- Déploiement final par image et Compose autonome, sans .env ni scripts externes obligatoires.

## Versions et distribution

Dépôt privé Damien91070/mineos-node, branche main. Tag Git 25alpha.1 publié ; GHCR ghcr.io/damien91070/mineos-node:25alpha.1 téléchargé et déployé avec succès selon le mainteneur. GitHub Actions construit sur main et publie sur tags 25alpha.* avec SBOM et provenance. Le job de publication reconstruit l'image : le digest distant n'est pas celui de RC1 par hypothèse.

| Référence locale | ID image SHA256 | Octets |
|---|---|---:|
| 25dev-functional-validated / 25dev-integrated-v2 | 59226b363cb49e45f2aaee75744e3a19c1396220effd69f70ed0bbc5f488badc | 1817169751 |
| 25alpha-rc1 / 25alpha-rc1-validated | 0622b60bebbb645ab326157c9be0594501dfaed0e602f2bcb9ade267bbe30848 | 1493355363 |

Les références locales peuvent avoir été supprimées depuis. Deux tags de restauration confirmés dans le package privé mineos-node : archive-25alpha-rc1-validated et archive-25dev-functional-validated. Vérifier leur téléchargement et ID avant nettoyage. Séparation vers mineos-node-archive recommandée mais non confirmée. Ne pas rendre le package principal public avec les archives historiques présentes.

## Fonctionnalités validées

Debian 13 AMD64, Node 24.23.0, npm 11.21.3, Temurin JDK 8u514 / 17.0.21.1 / 21.0.13.1 / 25.0.5.1. Java 25 par défaut. Upstream hexparrot/mineos-node commit b6e0d1e3008232f23eb3f0cc9da5900c7ee6438a. Supervisor, Tini PID 1, SSH, SHA512 pour utilisateur WebUI, Pigz, rdiff-backup 2.2.6. Sept fournisseurs : Mojang, Paper, Folia, Velocity, Forge, BungeeCord, Spigot. Téléchargements HTTPS contrôlés, checksums, publication sans écrasement sous identité non-root, BuildTools multi-Java, tail 2.2.6 corrigé pour rotation. Pas de chown récursif des volumes.

49/49 contrôles fonctionnels Integrated V2 ; 17/17 RC1 ; runtime RC1 validé (quatre JDK, outils, modules natifs, absence GCC/G++/make, socket Supervisor 0700 root:root). Build GitHub Actions et publication confirmés par le mainteneur. Recette complète du digest GHCR exact non confirmée. Voir VALIDATION.md.

## Reprise sécurité — priorité 8B

Dernier audit historique : 67 vulnérabilités npm (7 low, 13 moderate, 35 high, 12 critical). Ne pas lancer npm audit fix --force. Les tests de développement sécurité ne prouvent pas leur intégration dans RC1 ou 25alpha.1.

636 contrôles cumulés rapportés dans les lots de développement (pas un nombre de tests CI indépendants). Derniers lots 8B : 6 puis 17 contrôles réussis, avec processus simulés pour le lot 2. Vérifier les sources locales avant de poursuivre.

- command-policy / command-validation / config-validation : liste de commandes et validation stricte.
- execution-identity / secure-process V3 : exécution non-root via setpriv, groupes et capacités supprimés, no-new-privs, environnement filtré.
- command-authorization : propriétaire autorisé sauf chown ; groupe autorisé pour opérations courantes (start, stop, restart, stop_and_backup, saveall_latest_log, backup, archive, stuff, logs) ; tiers refusé ; serveur root-owned réservé au compte principal ; pas de root WebUI ni override admin implicite.
- Cron : cron 4.4.2 / luxon 3.7.2, registre UUID lié à identité physique du serveur, migration des anciennes tâches désactivées jusqu'à approbation. Attention au changement de numérotation des mois. Stockage dédié /var/lib/mineos-security prévu, root 0700 / fichiers 0600 ; bind hôte à confirmer, non déployé.
- Dispatcher HTTP/WS : stuff, backup, archive, prune intégrés aux lots de développement ; chown interdit ; ancienne découverte avec chown supprimée, symlinks refusés, ancien cron/autostart désactivés dans ces lots. Nouveau Cron non actif.
- 14 commandes à intégrer : start, stop, restart, kill, stop_and_backup, saveall_latest_log, renice, copy_profile, restore, delete, delete_archive, accept_eula, modify_sc, modify_sp. run_installer exclu.
- Vérifier les chemins d'exécution réels, autorisations, verrouillage commun, échecs nonzero et restauration avant intégration image. Ne pas fusionner un dispatcher incomplet dans la version fonctionnelle.

## Checkpoints à rechercher sur le NAS

Les noms suivants sont issus des comptes rendus ; leur présence et leurs manifestes doivent être vérifiés. Ne pas supposer qu'ils sont tous dans GitHub.

- /root/mineos-node-dev/backend-integration-y66MfmfN
- /root/mineos-node-dev/backend-lot2-NS0vMVgM
- secure-process-v3-IbXWIAUi
- command-authorization-j3EBbi8S
- cron-final-sJ3p11iI
- checkpoints/integrated-v2-y8YgKGcf
- checkpoints/integration-shared-titnWVOE
- checkpoints/download-manager-v33
- checkpoints/profiles-validated-20261204-201524
- release-source-GnSIhF7n.tar.gz (export historique, vérifier contenu et SHA256)

Commencer par inventorier les fichiers, lire les rapports et vérifier les manifestes SHA256 disponibles. Les sources GitHub main représentent la version distribuée et la documentation, pas nécessairement les lots 8B.

## Étapes suivantes

1. Terminer 8B : intégrer les 14 commandes, activer Cron sécurisé après qualification, tests réels isolés et régressions.
2. 8C : authentification, sessions, Socket.IO et autorisations ; examiner dépendances Passport et mécanismes de session.
3. 8D : extraction ZIP/TAR, traversées de chemins, liens, limites de taille et staging.
4. 8E : mises à jour incrémentales des dépendances, audit après chaque lot ; retirer/remplacer les bibliothèques abandonnées.
5. 8F : durcissement entrypoint/SSH/Docker, validation des identités et mots de passe, persistance des clés/certificats, healthcheck, arrêt propre.
6. 8G : tests de sécurité et recette complète sur une image candidate séparée.
7. Reproductibilité : digests de bases, sources APT, CI testant l'image réellement publiée, licence et notices, contrôle des secrets.
8. Documentation technique complète, nouvelle version GHCR privée, puis décision explicite de publication publique.

## Risques connus

Dépendances historiques Angular/Socket.IO/Passport/request/tar etc. ; risques de courses filesystem et rotation tail non garantie sans perte ; processus descendants pouvant quitter le groupe ; compatibilité Java 16 non garantie ; BuildTools legacy sans checksum officiel désactivé par défaut ; clés SSH/certificats régénérés ; secrets Compose visibles via inspect ; ports publiés sur toutes interfaces ; tags de bases non épinglés ; pas de garantie d'arrêt Minecraft propre par stop_grace_period seul. Ne pas exposer les interfaces d'administration sur Internet.

## Message de reprise

Reprendre MineOS Node depuis Docs/PROJECT-STATE.md, ROADMAP.md, TECHNICAL-HISTORY.md et VALIDATION.md. Vérifier l'état réel du dépôt et les checkpoints NAS, puis poursuivre 8B à partir du lot 2. Ne pas refaire les étapes validées sans justification. Mettre à jour ce document après chaque lot et distinguer tests rapportés, tests réellement exécutés et tâches restantes.
