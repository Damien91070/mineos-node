[English](../en/VALIDATION.md) | Français

# Validation

| Image | Octets | Résultat rapporté |
|---|---:|---|
| 25dev-functional-validated | 1817169751 | 49/49 |
| 25alpha-rc1 | 1493355363 | Runtime et 17/17 |

ID de référence : sha256:59226b363cb49e45f2aaee75744e3a19c1396220effd69f70ed0bbc5f488badc (baseline) ; sha256:0622b60bebbb645ab326157c9be0594501dfaed0e602f2bcb9ade267bbe30848 (RC1).

## RC1 — 2026-12-05

MineOS et SSH sous Supervisor, Tini PID 1, socket 0700 root:root. Node 24.23.0, npm 11.21.3, Java et javac 8/17/21/25, dix outils runtime présents, posix/userid/sha512crypt-node chargés, gcc/g++/make absents.

Contrôles fonctionnels rapportés PASS : connexion WebUI et SSH root en test, découverte SURVIE, sept fournisseurs et téléchargement, démarrage Minecraft et connexion client, console et save-all, sauvegarde incrémentale et archive Pigz six threads, compilation Spigot et copie JAR, restauration de test, arrêt/redémarrage, console après rotation, persistance après recréation.

## Distribution et limites

Build Actions, publication et téléchargement/déploiement privé GHCR réussis selon le mainteneur. Recette complète du digest distant reconstruit non rapportée. Tests manuels rapportés, pas une suite CI exhaustive. Dernier audit historique : 67 vulnérabilités npm. Les tests de sécurité séparés ne prouvent pas leur intégration. Pas de garantie de sécurité Internet.
