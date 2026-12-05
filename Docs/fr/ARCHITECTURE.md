[English](../en/ARCHITECTURE.md) | Français

# Architecture

Construction Docker multi-étapes : sources JDK Temurin, étape Debian/Node avec compilation native, runtime sans compilateur C/C++. Tini lance Supervisor qui gère MineOS et SSH facultatif. L'entrypoint crée le compte configuré, définit les mots de passe, sélectionne Java et génère les certificats. Les données résident dans `/var/games/minecraft`. Les modules de téléchargement et compilation vérifient les métadonnées et publient les artefacts sous identité non-root. MineOS historique reste le cœur applicatif.
