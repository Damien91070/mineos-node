'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { secureRequest } = require('../secure-transport');
const { validateURL } = require('../secure-network');

const API =
    'https://api.github.com/repos/SpigotMC/BungeeCord/releases?per_page=100';

const ALLOWED_HOSTS = [
    'api.github.com',
    'github.com',
    'release-assets.githubusercontent.com',
    'objects.githubusercontent.com'
];

async function getProfiles(profileDir) {
    const response = await secureRequest(API, {
        allowedHosts: ALLOWED_HOSTS,
        timeout: 15000
    });

    let releases;

    try {
        if (response.status !== 200) {
            throw new Error('GitHub HTTP ' + response.status);
        }

        const chunks = [];
        let size = 0;

        for await (const chunk of response.body) {
            size += chunk.length;

            if (size > 16 * 1024 ** 2) {
                throw new Error('GitHub response too large');
            }

            chunks.push(chunk);
        }

        releases = JSON.parse(
            Buffer.concat(chunks).toString('utf8')
        );

    } finally {
        response.body.destroy();
    }

    if (!Array.isArray(releases)) {
        throw new Error('Invalid GitHub releases response');
    }

    const profiles = [];
    const ids = new Set();

    for (const release of releases) {
        if (release.draft) {
            continue;
        }

        const match = /^build\/b(\d+)$/.exec(
            release.tag_name || ''
        );

        if (!match) {
            continue;
        }

        const version = match[1];

        const artifact = (release.assets || []).find(
            asset => asset.name === 'BungeeCord.jar'
        );

        if (!artifact) {
            continue;
        }

        if (
            !Number.isSafeInteger(artifact.size) ||
            artifact.size <= 0 ||
            artifact.size > 10 * 1024 ** 3
        ) {
            continue;
        }

        const url = validateURL(
            artifact.browser_download_url,
            ALLOWED_HOSTS
        );

        const id = `BungeeCord-${version}`;
        const filename = `${id}.jar`;

        if (ids.has(id)) {
            continue;
        }

        const digest = /^sha256:([a-f0-9]{64})$/i.exec(
            artifact.digest || ''
        );

        const timestamp = Date.parse(
            release.published_at
        );

        profiles.push({
            id,
            time: Number.isFinite(timestamp)
                ? timestamp : null,
            releaseTime: Number.isFinite(timestamp)
                ? timestamp : null,
            type: release.prerelease
                ? 'snapshot' : 'release',
            group: 'bungeecord',
            webui_desc: `BungeeCord build ${version}`,
            weight: 5,
            downloaded: fs.existsSync(
                path.join(profileDir, id, filename)
            ),
            filename,
            version,
            release_version: version,
            url: url.href,
            size: artifact.size,
            sha256: digest
                ? digest[1].toLowerCase() : null
        });

        ids.add(id);
    }

    profiles.sort(
        (a, b) => Number(b.version) - Number(a.version)
    );

    if (!profiles.length) {
        throw new Error('No usable BungeeCord releases');
    }

    console.log(
        `[BUNGEECORD] ${profiles.length} profiles`
    );

    return profiles;
}

exports.profile = {
    name: 'BungeeCord',

    handler(profileDir, callback) {
        getProfiles(profileDir).then(
            profiles => callback(null, profiles),
            error => callback(error)
        );
    }
};

exports.getProfiles = getProfiles;
