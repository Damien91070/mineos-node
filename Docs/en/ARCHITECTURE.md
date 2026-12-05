English | [Français](../fr/ARCHITECTURE.md)

# Architecture

Multi-stage Docker build: Temurin JDK sources, Debian/Node builder with native compilation, clean runtime without C/C++ toolchain. Tini launches Supervisor, which manages MineOS and optional SSH. The entrypoint creates the configured user, sets passwords, selects Java and generates certificates. Data lives at /var/games/minecraft. Download and build helpers validate metadata and publish artifacts using non-root workers. Legacy MineOS remains the application core.
