# syntax=docker/dockerfile:1
ARG NODE_BASE=node:24-trixie-slim

# ============================================================
# MineOS Node - Debian 13
# Maintainer: Damien91070
# Version: 25dev
# ============================================================

FROM eclipse-temurin:8-jdk AS java8
FROM eclipse-temurin:17-jdk AS java17
FROM eclipse-temurin:21-jdk AS java21
FROM eclipse-temurin:25-jdk AS java25

FROM ${NODE_BASE} AS validated

LABEL org.opencontainers.image.title="MineOS Node"
LABEL org.opencontainers.image.authors="Damien91070"
LABEL org.opencontainers.image.version="25dev-integrated-v2"
LABEL org.opencontainers.image.description="MineOS Debian 13 Multi-Java"

SHELL ["/bin/bash", "-o", "pipefail", "-c"]

# Default configuration
ENV TZ=Europe/Paris \
    LANG=fr_FR.UTF-8 \
    USER_NAME=pi \
    GROUP_NAME=pi \
    USER_UID=1000 \
    USER_GID=1000 \
    ENABLE_SSH=true \
    SSH_ROOT_LOGIN=no \
    SSH_PASSWORD_AUTH=yes \
    JAVA_VERSION=25 \
    ARCHIVE_THREADS=4 \
    BUILD_TIMEOUT=1800 \
    BUILD_ALLOW_LEGACY_UNVERIFIED=false

# System dependencies
RUN apt-get update && \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    git \
    nano \
    openssh-server \
    openssl \
    supervisor \
    tini \
    util-linux \
    screen \
    rsync \
    pigz \
    rdiff-backup \
    rlwrap \
    sudo \
    procps \
    locales \
    tzdata \
    libpam0g \
    libpam0g-dev \
    libpam-modules \
    libpam-runtime \
    libstdc++6 \
    zlib1g \
    libfreetype6 \
    libfontconfig1 \
    fontconfig \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# French locale
RUN sed -i '/fr_FR.UTF-8 UTF-8/s/^# //g' /etc/locale.gen \
    && locale-gen

# Java runtimes
COPY --from=java8 /opt/java/openjdk /usr/lib/jvm/java-8-temurin-amd64
COPY --from=java17 /opt/java/openjdk /usr/lib/jvm/java-17-temurin-amd64
COPY --from=java21 /opt/java/openjdk /usr/lib/jvm/java-21-temurin-amd64
COPY --from=java25 /opt/java/openjdk /usr/lib/jvm/java-25-temurin-amd64


# Register and validate Java runtimes and compilers
RUN for version in 8 17 21 25; do \
    update-alternatives --install /usr/bin/java java \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/java" \
    "$((version * 100))" || exit 1; \
    update-alternatives --install /usr/bin/javac javac \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/javac" \
    "$((version * 100))" || exit 1; \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/java" \
    -version || exit 1; \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/javac" \
    -version || exit 1; \
    done \
    && update-alternatives --set java \
    /usr/lib/jvm/java-25-temurin-amd64/bin/java \
    && update-alternatives --set javac \
    /usr/lib/jvm/java-25-temurin-amd64/bin/javac

# Prepare directories and remove build-time SSH keys
RUN mkdir -p \
    /usr/games/minecraft \
    /var/games/minecraft \
    /run/sshd \
    /var/log/supervisor \
    /etc/ssh/sshd_config.d \
    && rm -f /etc/ssh/ssh_host_*

# Remove default Node.js account if unused.
# This releases UID/GID 1000 for the MineOS account.
RUN userdel node && \
    if getent group node >/dev/null; then groupdel node; fi

# ============================================================
# Integrated startup script
# ============================================================

COPY --chmod=755 <<'EOF' /usr/local/bin/docker-entrypoint.sh
#!/bin/bash

set -euo pipefail

echo "[INIT] Initializing MineOS container"

# Validate account configuration
[[ "$USER_NAME" =~ ^[a-z_][a-z0-9_-]*$ ]]
[[ "$GROUP_NAME" =~ ^[a-z_][a-z0-9_-]*$ ]]
[[ "$USER_UID" =~ ^[0-9]+$ ]]
[[ "$USER_GID" =~ ^[0-9]+$ ]]

if [[ "$USER_UID" -eq 0 || "$USER_GID" -eq 0 ]]; then
    echo "[ERROR] UID/GID 0 is not allowed"
    exit 1
fi

if [[ "$USER_NAME" == "root" || "$GROUP_NAME" == "root" ]]; then
    echo "[ERROR] Invalid MineOS account"
    exit 1
fi

# Create group
if getent group "$GROUP_NAME" >/dev/null; then
    if [[ "$(getent group "$GROUP_NAME" | cut -d: -f3)" != "$USER_GID" ]]; then
        echo "[ERROR] Group GID mismatch"
        exit 1
    fi
else
    groupadd -g "$USER_GID" "$GROUP_NAME"
fi

# Create user
if id "$USER_NAME" >/dev/null 2>&1; then
    if [[ "$(id -u "$USER_NAME")" != "$USER_UID" ||
          "$(id -g "$USER_NAME")" != "$USER_GID" ]]; then
        echo "[ERROR] User UID/GID mismatch"
        exit 1
    fi
else
    useradd -m \
        -u "$USER_UID" \
        -g "$GROUP_NAME" \
        -s /bin/bash \
        "$USER_NAME"
fi

# Configure user password
if [[ -n "${USER_PASSWORD:-}" ]]; then
    printf '%s:%s\n' "$USER_NAME" "$USER_PASSWORD" | chpasswd -c SHA512
else
    echo "[ERROR] USER_PASSWORD must be configured"
    exit 1
fi

# Configure root password
if [[ -n "${ROOT_PASSWORD:-}" ]]; then
    printf 'root:%s\n' "$ROOT_PASSWORD" | chpasswd
else
    passwd -l root
fi


# Select Java
case "$JAVA_VERSION" in
    8|17|21|25)
        export JAVA_HOME="/usr/lib/jvm/java-${JAVA_VERSION}-temurin-amd64"
        update-alternatives --set java "$JAVA_HOME/bin/java"
        update-alternatives --set javac "$JAVA_HOME/bin/javac"
        ;;
    *)
        echo "[ERROR] Unsupported Java version: $JAVA_VERSION"
        exit 1
        ;;
esac

java -version
javac -version

# Validate SSH options
case "$SSH_ROOT_LOGIN" in
    yes|no|prohibit-password) ;;
    *) echo "[ERROR] Invalid SSH_ROOT_LOGIN"; exit 1 ;;
esac

case "$SSH_PASSWORD_AUTH" in
    yes|no) ;;
    *) echo "[ERROR] Invalid SSH_PASSWORD_AUTH"; exit 1 ;;
esac

# Configure SSH
mkdir -p /run/sshd

cat > /etc/ssh/sshd_config.d/00-mineos.conf <<SSH
PermitRootLogin ${SSH_ROOT_LOGIN}
PasswordAuthentication ${SSH_PASSWORD_AUTH}
PubkeyAuthentication yes
UsePAM yes
PermitEmptyPasswords no
KbdInteractiveAuthentication no
SSH

# Configure SSH service
rm -f /etc/supervisor/conf.d/sshd.conf

case "$ENABLE_SSH" in
    true)
        if [[ "$SSH_ROOT_LOGIN" == "yes" &&
              "$SSH_PASSWORD_AUTH" == "yes" &&
              -z "${ROOT_PASSWORD:-}" ]]; then
            echo "[ERROR] ROOT_PASSWORD is required"
            exit 1
        fi

        ssh-keygen -A
        /usr/sbin/sshd -t

        cat > /etc/supervisor/conf.d/sshd.conf <<SSH_SERVICE
[program:sshd]
command=/usr/sbin/sshd -D -e
autostart=true
autorestart=true
stdout_logfile=/dev/stdout
stdout_logfile_maxbytes=0
stderr_logfile=/dev/stderr
stderr_logfile_maxbytes=0
SSH_SERVICE
        ;;
    false)
        echo "[INIT] SSH disabled"
        ;;
    *)
        echo "[ERROR] Invalid ENABLE_SSH"
        exit 1
        ;;
esac

# Prepare HTTPS certificate
if [[ ! -s /etc/ssl/certs/mineos.key ||
      ! -s /etc/ssl/certs/mineos.crt ]]; then

    umask 077

    openssl req -x509 -nodes -days 365 \
        -newkey rsa:2048 \
        -keyout /etc/ssl/certs/mineos.key \
        -out /etc/ssl/certs/mineos.crt \
        -subj "/CN=mineos"

    chmod 600 /etc/ssl/certs/mineos.key
    chmod 644 /etc/ssl/certs/mineos.crt

    umask 022
fi

# Prepare Minecraft directory
mkdir -p /var/games/minecraft

# Do not recursively change existing Minecraft data ownership.

# Do not pass passwords to child services
unset ROOT_PASSWORD USER_PASSWORD

echo "[INIT] Initialization completed"

exec "$@"
EOF

# ============================================================
# Integrated MineOS configuration
# ============================================================

COPY <<'EOF' /etc/mineos.conf
use_https = true
socket_host = '0.0.0.0'
socket_port = 8443
base_directory = '/var/games/minecraft'

ssl_private_key = '/etc/ssl/certs/mineos.key'
ssl_certificate = '/etc/ssl/certs/mineos.crt'
ssl_cert_chain = ''

webui_locale = 'fr_FR'
additional_logfiles = ''
optional_columns = ''
EOF


# ==================================================
# MineOS Node installation
# ==================================================

ARG MINEOS_COMMIT=b6e0d1e3008232f23eb3f0cc9da5900c7ee6438a

COPY legacy/mineos-custom.patch /tmp/mineos-custom.patch

COPY legacy/package.json legacy/package-lock.json /tmp/locked/

RUN git clone https://github.com/hexparrot/mineos-node.git /usr/games/minecraft \
    && cd /usr/games/minecraft \
    && git checkout "${MINEOS_COMMIT}" \
    && git apply /tmp/mineos-custom.patch \
    && cp /tmp/locked/package*.json . \
    && npm ci --omit=dev --foreground-scripts \
    && node -e "require('posix'); require('userid'); require('sha512crypt-node')" \
    && npm cache clean --force \
    && rm -f /tmp/mineos-custom.patch

# ==================================================
# MineOS Supervisor service
# ==================================================

COPY <<'EOF' /etc/supervisor/conf.d/mineos.conf
[program:mineos]
command=/usr/local/bin/node webui.js
directory=/usr/games/minecraft
environment=HOME="/root"
user=root
autostart=true
autorestart=true
startsecs=5
stopasgroup=true
killasgroup=true
redirect_stderr=true
stdout_logfile=/dev/stdout
stdout_logfile_maxbytes=0
EOF

# Explicit Supervisor root configuration
RUN sed -i '/^\[supervisord\]$/a user=root' /etc/supervisor/supervisord.conf

# Enable parallel gzip compression for MineOS archives
COPY scripts/patch-archive.py /tmp/patch-archive.py

RUN python3 /tmp/patch-archive.py \
    && node --check /usr/games/minecraft/mineos.js \
    && pigz --version \
    && rm -f /tmp/patch-archive.py

# Harden MineOS log monitoring and rotation handling
COPY patches/tail-2.2.6.patch /tmp/tail-2.2.6.patch
COPY scripts/patch-tail.py /tmp/patch-tail.py

RUN cd /usr/games/minecraft \
    && git apply --check /tmp/tail-2.2.6.patch \
    && git apply /tmp/tail-2.2.6.patch \
    && python3 /tmp/patch-tail.py \
    && node --check node_modules/tail/lib/tail.js \
    && node --check mineos.js \
    && node --check server.js \
    && npm ls tail \
    && rm -f /tmp/tail-2.2.6.patch /tmp/patch-tail.py

# Integrated modules from validated development container
COPY modules/*.js /usr/games/minecraft/
COPY profiles/*.js /usr/games/minecraft/profiles.d/
RUN cd /usr/games/minecraft \
    && rm -f profiles.d/{cuberite,ftb,ftb_legacy,ftb_thirdparty_legacy,imagicalmine,mianite,nukkit,paperspigot,spongevanilla,travertine,waterfall}.js \
    && for f in *.js profiles.d/*.js; do node --check "$f" || exit 1; done \
    && node -e "require('./build-integration'); require('./build-dispatch'); require('./secure-network'); require('./profile-integration'); const a=Object.keys(require('./profiles').profile_manifests).sort(); const b=['bungeecord','folia','forge','mojang','paper','spigot','velocity']; require('node:assert/strict').deepEqual(a,b)" \
    && command -v tini && command -v setpriv

# ============================================================

FROM validated AS application
RUN rm -rf /usr/games/minecraft/.git

FROM ${NODE_BASE}

LABEL org.opencontainers.image.source="https://github.com/Damien91070/mineos-node"
LABEL org.opencontainers.image.title="MineOS Node"
LABEL org.opencontainers.image.authors="Damien91070"
LABEL org.opencontainers.image.version="25alpha.1"
LABEL org.opencontainers.image.description="MineOS Debian 13 Multi-Java"

SHELL ["/bin/bash", "-o", "pipefail", "-c"]

# Default configuration
ENV TZ=Europe/Paris \
    LANG=fr_FR.UTF-8 \
    USER_NAME=pi \
    GROUP_NAME=pi \
    USER_UID=1000 \
    USER_GID=1000 \
    ENABLE_SSH=true \
    SSH_ROOT_LOGIN=no \
    SSH_PASSWORD_AUTH=yes \
    JAVA_VERSION=25 \
    ARCHIVE_THREADS=4 \
    BUILD_TIMEOUT=1800 \
    BUILD_ALLOW_LEGACY_UNVERIFIED=false

# System dependencies
RUN apt-get update && \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    git \
    nano \
    openssh-server \
    openssl \
    supervisor \
    tini \
    util-linux \
    screen \
    rsync \
    pigz \
    rdiff-backup \
    rlwrap \
    sudo \
    procps \
    locales \
    tzdata \
    libpam0g \
    libpam-modules \
    libpam-runtime \
    libstdc++6 \
    zlib1g \
    libfreetype6 \
    libfontconfig1 \
    fontconfig \
    python3 \
    libatomic1 \
    libgcc-s1 \
    && rm -rf /var/lib/apt/lists/*

# French locale
RUN sed -i '/fr_FR.UTF-8 UTF-8/s/^# //g' /etc/locale.gen \
    && locale-gen

# Java runtimes
COPY --from=validated /usr/lib/jvm/java-8-temurin-amd64 /usr/lib/jvm/java-8-temurin-amd64
COPY --from=validated /usr/lib/jvm/java-17-temurin-amd64 /usr/lib/jvm/java-17-temurin-amd64
COPY --from=validated /usr/lib/jvm/java-21-temurin-amd64 /usr/lib/jvm/java-21-temurin-amd64
COPY --from=validated /usr/lib/jvm/java-25-temurin-amd64 /usr/lib/jvm/java-25-temurin-amd64


# Register and validate Java runtimes and compilers
RUN for version in 8 17 21 25; do \
    update-alternatives --install /usr/bin/java java \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/java" \
    "$((version * 100))" || exit 1; \
    update-alternatives --install /usr/bin/javac javac \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/javac" \
    "$((version * 100))" || exit 1; \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/java" \
    -version || exit 1; \
    "/usr/lib/jvm/java-${version}-temurin-amd64/bin/javac" \
    -version || exit 1; \
    done \
    && update-alternatives --set java \
    /usr/lib/jvm/java-25-temurin-amd64/bin/java \
    && update-alternatives --set javac \
    /usr/lib/jvm/java-25-temurin-amd64/bin/javac

# Prepare directories and remove build-time SSH keys
RUN mkdir -p \
    /usr/games/minecraft \
    /var/games/minecraft \
    /run/sshd \
    /var/log/supervisor \
    /etc/ssh/sshd_config.d \
    && rm -f /etc/ssh/ssh_host_*

# Remove default Node.js account if unused.
# This releases UID/GID 1000 for the MineOS account.
RUN userdel node && \
    if getent group node >/dev/null; then groupdel node; fi

# ============================================================
# Integrated startup script
# ============================================================

COPY --chmod=755 <<'EOF' /usr/local/bin/docker-entrypoint.sh
#!/bin/bash

set -euo pipefail

echo "[INIT] Initializing MineOS container"

# Validate account configuration
[[ "$USER_NAME" =~ ^[a-z_][a-z0-9_-]*$ ]]
[[ "$GROUP_NAME" =~ ^[a-z_][a-z0-9_-]*$ ]]
[[ "$USER_UID" =~ ^[0-9]+$ ]]
[[ "$USER_GID" =~ ^[0-9]+$ ]]

if [[ "$USER_UID" -eq 0 || "$USER_GID" -eq 0 ]]; then
    echo "[ERROR] UID/GID 0 is not allowed"
    exit 1
fi

if [[ "$USER_NAME" == "root" || "$GROUP_NAME" == "root" ]]; then
    echo "[ERROR] Invalid MineOS account"
    exit 1
fi

# Create group
if getent group "$GROUP_NAME" >/dev/null; then
    if [[ "$(getent group "$GROUP_NAME" | cut -d: -f3)" != "$USER_GID" ]]; then
        echo "[ERROR] Group GID mismatch"
        exit 1
    fi
else
    groupadd -g "$USER_GID" "$GROUP_NAME"
fi

# Create user
if id "$USER_NAME" >/dev/null 2>&1; then
    if [[ "$(id -u "$USER_NAME")" != "$USER_UID" ||
          "$(id -g "$USER_NAME")" != "$USER_GID" ]]; then
        echo "[ERROR] User UID/GID mismatch"
        exit 1
    fi
else
    useradd -m \
        -u "$USER_UID" \
        -g "$GROUP_NAME" \
        -s /bin/bash \
        "$USER_NAME"
fi

# Configure user password
if [[ -n "${USER_PASSWORD:-}" ]]; then
    printf '%s:%s\n' "$USER_NAME" "$USER_PASSWORD" | chpasswd -c SHA512
else
    echo "[ERROR] USER_PASSWORD must be configured"
    exit 1
fi

# Configure root password
if [[ -n "${ROOT_PASSWORD:-}" ]]; then
    printf 'root:%s\n' "$ROOT_PASSWORD" | chpasswd
else
    passwd -l root
fi


# Select Java
case "$JAVA_VERSION" in
    8|17|21|25)
        export JAVA_HOME="/usr/lib/jvm/java-${JAVA_VERSION}-temurin-amd64"
        update-alternatives --set java "$JAVA_HOME/bin/java"
        update-alternatives --set javac "$JAVA_HOME/bin/javac"
        ;;
    *)
        echo "[ERROR] Unsupported Java version: $JAVA_VERSION"
        exit 1
        ;;
esac

java -version
javac -version

# Validate SSH options
case "$SSH_ROOT_LOGIN" in
    yes|no|prohibit-password) ;;
    *) echo "[ERROR] Invalid SSH_ROOT_LOGIN"; exit 1 ;;
esac

case "$SSH_PASSWORD_AUTH" in
    yes|no) ;;
    *) echo "[ERROR] Invalid SSH_PASSWORD_AUTH"; exit 1 ;;
esac

# Configure SSH
mkdir -p /run/sshd

cat > /etc/ssh/sshd_config.d/00-mineos.conf <<SSH
PermitRootLogin ${SSH_ROOT_LOGIN}
PasswordAuthentication ${SSH_PASSWORD_AUTH}
PubkeyAuthentication yes
UsePAM yes
PermitEmptyPasswords no
KbdInteractiveAuthentication no
SSH

# Configure SSH service
rm -f /etc/supervisor/conf.d/sshd.conf

case "$ENABLE_SSH" in
    true)
        if [[ "$SSH_ROOT_LOGIN" == "yes" &&
              "$SSH_PASSWORD_AUTH" == "yes" &&
              -z "${ROOT_PASSWORD:-}" ]]; then
            echo "[ERROR] ROOT_PASSWORD is required"
            exit 1
        fi

        ssh-keygen -A
        /usr/sbin/sshd -t

        cat > /etc/supervisor/conf.d/sshd.conf <<SSH_SERVICE
[program:sshd]
command=/usr/sbin/sshd -D -e
autostart=true
autorestart=true
stdout_logfile=/dev/stdout
stdout_logfile_maxbytes=0
stderr_logfile=/dev/stderr
stderr_logfile_maxbytes=0
SSH_SERVICE
        ;;
    false)
        echo "[INIT] SSH disabled"
        ;;
    *)
        echo "[ERROR] Invalid ENABLE_SSH"
        exit 1
        ;;
esac

# Prepare HTTPS certificate
if [[ ! -s /etc/ssl/certs/mineos.key ||
      ! -s /etc/ssl/certs/mineos.crt ]]; then

    umask 077

    openssl req -x509 -nodes -days 365 \
        -newkey rsa:2048 \
        -keyout /etc/ssl/certs/mineos.key \
        -out /etc/ssl/certs/mineos.crt \
        -subj "/CN=mineos"

    chmod 600 /etc/ssl/certs/mineos.key
    chmod 644 /etc/ssl/certs/mineos.crt

    umask 022
fi

# Prepare Minecraft directory
mkdir -p /var/games/minecraft

# Do not recursively change existing Minecraft data ownership.

# Do not pass passwords to child services
unset ROOT_PASSWORD USER_PASSWORD

echo "[INIT] Initialization completed"

exec "$@"
EOF

# ============================================================
# Integrated MineOS configuration
# ============================================================

COPY <<'EOF' /etc/mineos.conf
use_https = true
socket_host = '0.0.0.0'
socket_port = 8443
base_directory = '/var/games/minecraft'

ssl_private_key = '/etc/ssl/certs/mineos.key'
ssl_certificate = '/etc/ssl/certs/mineos.crt'
ssl_cert_chain = ''

webui_locale = 'fr_FR'
additional_logfiles = ''
optional_columns = ''
EOF


# ==================================================
# MineOS Node installation
# ==================================================

COPY <<'EOF' /etc/supervisor/conf.d/mineos.conf
[program:mineos]
command=/usr/local/bin/node webui.js
directory=/usr/games/minecraft
environment=HOME="/root"
user=root
autostart=true
autorestart=true
startsecs=5
stopasgroup=true
killasgroup=true
redirect_stderr=true
stdout_logfile=/dev/stdout
stdout_logfile_maxbytes=0
EOF

# Explicit Supervisor root configuration
RUN sed -i '/^\[supervisord\]$/a user=root' /etc/supervisor/supervisord.conf

COPY --from=application /usr/games/minecraft/ /usr/games/minecraft/
RUN cd /usr/games/minecraft \
    && test "$(node --version)" = v24.23.0 \
    && node -e "require('posix'); require('userid'); require('sha512crypt-node'); require('./build-integration'); require('./build-dispatch'); require('./secure-network'); require('./profile-integration'); require('node:assert/strict').deepEqual(Object.keys(require('./profiles').profile_manifests).sort(),['bungeecord','folia','forge','mojang','paper','spigot','velocity'])" \
    && for f in *.js profiles.d/*.js; do node --check "$f" || exit 1; done \
    && for f in /usr/local/bin/node $(find node_modules -type f -name '*.node'); do ldd "$f" > /tmp/ldd-check && ! grep -q 'not found' /tmp/ldd-check || exit 1; done \
    && rm -f /tmp/ldd-check \
    && rdiff-backup --version && supervisord --version && pigz --version \
    && ! command -v gcc && ! command -v g++ && ! command -v make \
    && test ! -e /root/.cache/node-gyp \
    && rm -rf /tmp/node-compile-cache

RUN echo 'PS1="\[\e[1;31m\]\u\[\e[1;32m\]@\h:\w# \[\e[0m\]"' >> /root/.bashrc

EXPOSE 22 8443 25565 25566 25567 25568 8100

WORKDIR /usr/games/minecraft

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/docker-entrypoint.sh"]

CMD ["/usr/bin/supervisord", "-n", "-c", "/etc/supervisor/supervisord.conf"]
