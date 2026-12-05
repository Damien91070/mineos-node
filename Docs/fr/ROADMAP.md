[English](../en/ROADMAP.md) | Français

# Feuille de route

Voir [PROJECT-STATE.md](PROJECT-STATE.md) pour la reprise détaillée.

| Phase | État |
|---|---|
| 1–7 Développement fonctionnel | 49/49 contrôles rapportés |
| 8A Audit | 67 résultats historiques à traiter |
| 8B Autorisations backend et Cron | En cours, lots de développement |
| 8C Authentification et sessions | À faire |
| 8D Extraction sécurisée | À faire |
| 8E Dépendances | À faire |
| 8F Durcissement Docker/SSH | À faire |
| 8G Recette sécurité | À faire |
| 9 Optimisation | RC1 locale 17/17 |
| 10 Documentation | Partielle |
| 11 GitHub/GHCR privé | 25alpha.1 publiée, recette distante complète restante |
| Publication publique | Autorisation explicite et revue sécurité/licences nécessaires |

Reprendre le lot 2, vérifier les checkpoints, terminer les commandes et Cron en isolation. Garder la version fonctionnelle inchangée. Épingler les bases et sources APT, tester l'image réellement publiée, revoir licences et secrets, persister clés SSH/certificats et ajouter un healthcheck.
