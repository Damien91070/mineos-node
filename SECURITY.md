English | [Français](SECURITY.fr.md)

# Security status

Experimental software for trusted LAN use. The reference npm audit reported 67 findings (7 low, 13 moderate, 35 high, 12 critical); these are not necessarily distinct CVEs or demonstrated exploits. Legacy authentication, command dispatch and archive extraction require further review. MineOS runs as root inside the container. Do not mount the Docker socket or use privileged mode. Replace password placeholders; Docker administrators can inspect environment variables. SSH host keys and HTTPS certificates are regenerated on container recreation. Report suspected vulnerabilities privately to the maintainer rather than posting exploit details publicly.
