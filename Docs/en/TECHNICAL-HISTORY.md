English | [Français](../fr/TECHNICAL-HISTORY.md)

# Technical history (initial summary)

The previous Ubuntu 20.04 / Node 14 image was approximately 3.98 GB. Debian 13 and Node 24 required native module compatibility work (NAN override), SHA512 password hashing for legacy login, full JDKs for BuildTools, Pigz archive integration, and Tail 2.2.6 rotation fixes. Profiles were replaced or updated, downloads gained HTTPS host validation and checksum checks, and BuildTools gained Java selection and non-root publication. Shared-volume operations were adapted without recursive ownership changes. The functional reference passed 49 checks. Multi-stage optimization reduced its measured size from 1.82 GB to 1.49 GB. Security dispatcher and Cron work remain separate. This is a summary, not a complete engineering log.
