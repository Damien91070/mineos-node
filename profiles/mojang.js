'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { secureRequest } = require('../secure-transport');
const { validateURL } = require('../secure-network');

const MANIFEST =
    'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';

const METADATA_HOSTS = [
    'piston-meta.mojang.com'
];

const DOWNLOAD_HOSTS = [
    'piston-data.mojang.com',
    'launcher.mojang.com'
];

const CONCURRENCY = 4;
const TIMEOUT = 15000;
const MAX_JSON_SIZE = 16 * 1024 ** 2;
const MAX_CACHE_ENTRIES = 2048;

const metadataCache = new Map();

let activeRefresh = null;

function validName(value) {
    return typeof value === 'string' &&
        /^[a-zA-Z0-9._+-]+$/.test(value) &&
        value !== '.' &&
        value !== '..';
}

function validSHA1(value) {
    return typeof value === 'string' &&
        /^[a-f0-9]{40}$/i.test(value);
}

async function getJSONOnce(url, expectedSHA1 = null) {
    const response = await secureRequest(url, {
        allowedHosts: METADATA_HOSTS,
        timeout: TIMEOUT
    });

    try {
        if (response.status !== 200) {
            const error = new Error('HTTP ' + response.status);
            error.status = response.status;
            throw error;
        }

        const chunks = [];
        let size = 0;

        for await (const chunk of response.body) {
            size += chunk.length;

            if (size > MAX_JSON_SIZE) {
                throw new Error('JSON response too large');
            }

            chunks.push(chunk);
        }

        const buffer = Buffer.concat(chunks);

        if (expectedSHA1) {
            const actualSHA1 = crypto
                .createHash('sha1')
                .update(buffer)
                .digest('hex');

            if (
                actualSHA1 !== expectedSHA1.toLowerCase()
            ) {
                throw new Error('Metadata SHA1 mismatch');
            }
        }

        return JSON.parse(buffer.toString('utf8'));

    } finally {
        response.body.destroy();
    }
}

function isRetryable(error) {
    const codes = [
        'ECONNRESET',
        'ECONNREFUSED',
        'ETIMEDOUT',
        'EAI_AGAIN',
        'EPIPE',
        'ECONNABORTED',
        'ERR_STREAM_PREMATURE_CLOSE',
        'ABORT_ERR'
    ];

    return (
        [408, 429, 500, 502, 503, 504].includes(error.status) ||
        codes.includes(error.code) ||
        codes.includes(error.cause?.code) ||
        error.name === 'TimeoutError' ||
        error.name === 'AbortError'
    );
}

async function getJSON(url, expectedSHA1 = null) {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await getJSONOnce(url, expectedSHA1);

        } catch (error) {
            if (
                attempt === maxAttempts ||
                !isRetryable(error)
            ) {
                throw error;
            }

            const delay = 500 * 2 ** (attempt - 1);

            console.warn(
                '[MOJANG RETRY]',
                attempt + '/' + maxAttempts,
                error.name,
                error.code || error.status || '',
                error.message || '(no message)',
                'retry in ' + delay + 'ms'
            );

            await new Promise(
                resolve => setTimeout(resolve, delay)
            );
        }
    }
}

async function getMetadata(version) {
    if (!validSHA1(version.sha1)) {
        throw new Error('Invalid metadata SHA1');
    }

    const key = version.sha1.toLowerCase();

    if (metadataCache.has(key)) {
        return {
            metadata: metadataCache.get(key),
            cached: true
        };
    }

    const metadata = await getJSON(
        version.url,
        key
    );

    if (metadata.id !== version.id) {
        throw new Error('Metadata version mismatch');
    }

    // Only retain information required by MineOS.
    const compact = {
        id: metadata.id,
        server: metadata.downloads?.server || null,
        javaMajor: metadata.javaVersion?.majorVersion
            || null
    };

    if (metadataCache.size >= MAX_CACHE_ENTRIES) {
        metadataCache.delete(
            metadataCache.keys().next().value
        );
    }

    metadataCache.set(key, compact);

    return {
        metadata: compact,
        cached: false
    };
}

function createProfile(version, metadata) {
    const server = metadata.server;

    if (!server) {
        return null;
    }

    if (!validSHA1(server.sha1)) {
        throw new Error('Invalid server SHA1');
    }

    if (
        !Number.isSafeInteger(server.size) ||
        server.size <= 0 ||
        server.size > 10 * 1024 ** 3
    ) {
        throw new Error('Invalid server size');
    }

    const url = validateURL(
        server.url,
        DOWNLOAD_HOSTS
    );

    return {
        id: version.id,
        time: version.time,
        releaseTime: version.releaseTime,
        group: 'mojang',
        type: version.type,
        webui_desc: 'Official Mojang Jar',
        weight: 0,
        filename: `minecraft_server.${version.id}.jar`,
        version: version.id,
        release_version: version.id,
        url: url.href,
        size: server.size,
        sha1: server.sha1.toLowerCase(),
        java_major: metadata.javaMajor
    };
}

async function refreshCatalog() {
    const manifest = await getJSON(MANIFEST);

    if (!Array.isArray(manifest.versions)) {
        throw new Error('Invalid Mojang manifest');
    }

    const versions = manifest.versions.filter(
        version =>
            validName(version.id) &&
            ['release', 'snapshot'].includes(version.type)
    );

    const results = new Array(versions.length);

    let cursor = 0;
    let cacheHits = 0;
    let fetched = 0;
    let skipped = 0;
    let errors = 0;

    async function worker() {
        while (cursor < versions.length) {
            const index = cursor++;
            const version = versions[index];

            try {
                const { metadata, cached } =
                    await getMetadata(version);

                if (cached) {
                    cacheHits++;
                } else {
                    fetched++;
                }

                const profile = createProfile(
                    version,
                    metadata
                );

                if (profile) {
                    results[index] = profile;
                } else {
                    skipped++;
                }

            } catch (err) {
                errors++;

                console.error(
                    `[MOJANG] ${version.id}:`,
                    err.name,
                    err.code || err.status || '',
                    err.message || '(no message)',
                    err.cause || ''
                );
            }
        }
    }

    await Promise.all(
        Array.from(
            {
                length: Math.min(
                    CONCURRENCY,
                    versions.length
                )
            },
            () => worker()
        )
    );

    const profiles = results.filter(Boolean);

    if (!profiles.length) {
        throw new Error('No usable Mojang profiles');
    }

    console.log(
        `[MOJANG] ${profiles.length}/${versions.length} profiles, ` +
        `${fetched} fetched, ` +
        `${cacheHits} cached, ` +
        `${skipped} skipped, ` +
        `${errors} errors`
    );

    return profiles;
}

async function getProfiles(profileDir) {
    if (!activeRefresh) {
        activeRefresh = refreshCatalog().finally(() => {
            activeRefresh = null;
        });
    }

    const profiles = await activeRefresh;

    return profiles.map(profile => ({
        ...profile,
        downloaded: fs.existsSync(
            path.join(
                profileDir,
                profile.id,
                profile.filename
            )
        )
    }));
}

exports.profile = {
    name: 'Mojang Official Minecraft Jars',

    handler(profileDir, callback) {
        getProfiles(profileDir).then(
            profiles => callback(null, profiles),
            error => callback(error)
        );
    },

    postdownload(profileDir, filepath, callback) {
        callback();
    }
};

exports.getProfiles = getProfiles;
