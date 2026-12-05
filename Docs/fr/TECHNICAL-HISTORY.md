[English](../en/TECHNICAL-HISTORY.md) | Français

# Historique technique (résumé initial)

L'ancienne image Ubuntu 20.04 / Node 14 pesait environ 3,98 Go. Debian 13 et Node 24 ont nécessité une adaptation des modules natifs (NAN), le hachage SHA512 pour la connexion historique, des JDK complets pour BuildTools, Pigz et la correction de rotation Tail 2.2.6. Les profils ont été remplacés ou actualisés, les téléchargements contrôlent les hôtes HTTPS et checksums, BuildTools sélectionne Java et publie sous identité non-root. Les opérations sur volumes partagés préservent les propriétaires. La référence fonctionnelle a passé 49 contrôles. L'optimisation multi-étapes a réduit la taille de 1,82 à 1,49 Go. Le dispatcher sécurisé et Cron restent séparés. Ce résumé n'est pas un journal d'ingénierie exhaustif.
