'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { secureRequest } = require('../secure-transport');

const BASE =
    'https://maven.minecraftforge.net/net/minecraftforge/forge';

const PROMOTIONS =
    'https://files.minecraftforge.net/maven/net/minecraftforge/forge/promotions_slim.json';

const ALLOWED_HOSTS = [
    'files.minecraftforge.net',
    'maven.minecraftforge.net'
];

const CONCURRENCY = 4;
const TIMEOUT = 15000;
const MAX_RESPONSE_SIZE = 16 * 1024 ** 2;
const MAX_CACHE_ENTRIES = 2048;

const checksumCache = new Map();

let activeRefresh = null;

async function getTextOnce(url) {
    const response = await secureRequest(url, {
        allowedHosts: ALLOWED_HOSTS,
        timeout: TIMEOUT
    });

    try {
        if (response.status === 404) {
            return null;
        }

        if (response.status !== 200) {
            const error = new Error(
                'HTTP ' + response.status
            );

            error.status = response.status;
            throw error;
        }

        const chunks = [];
        let size = 0;

        for await (const chunk of response.body) {
            size += chunk.length;

            if (size > MAX_RESPONSE_SIZE) {
                throw new Error('Response too large');
            }

            chunks.push(chunk);
        }

        return Buffer.concat(chunks).toString('utf8');

    } finally {
        response.body.destroy();
    }
}

async function getText(url) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            return await getTextOnce(url);

        } catch (error) {
            const retryable =
                [408, 429, 500, 502, 503, 504]
                    .includes(error.status) ||
                [
                    'ETIMEDOUT',
                    'ECONNRESET',
                    'ECONNREFUSED',
                    'EAI_AGAIN',
                    'EPIPE',
                    'ABORT_ERR',
                    'ERR_STREAM_PREMATURE_CLOSE'
                ].includes(error.code) ||
                error.name === 'TimeoutError' ||
                error.name === 'AbortError';

            if (!retryable || attempt === 3) {
                throw error;
            }

            const delay = 500 * 2 ** (attempt - 1);

            console.warn(
                '[FORGE RETRY]',
                attempt,
                error.code || error.status || error.name,
                'retry in ' + delay + 'ms'
            );

            await new Promise(
                resolve => setTimeout(resolve, delay)
            );
        }
    }
}

function parseChecksum(value, length) {
    if (value === null) {
        return null;
    }

    const pattern = new RegExp(
        '^[a-f0-9]{' + length + '}$',
        'i'
    );

    const hash = value.trim();

    if (!pattern.test(hash)) {
        throw new Error('Invalid checksum response');
    }

    return hash.toLowerCase();
}

async function getChecksums(url) {
    if (checksumCache.has(url)) {
        return checksumCache.get(url);
    }

    const sha256 = parseChecksum(
        await getText(url + '.sha256'),
        64
    );

    const sha1 = parseChecksum(
        await getText(url + '.sha1'),
        40
    );

    if (!sha256 && !sha1) {
        return null;
    }

    const result = { sha256, sha1 };

    if (checksumCache.size >= MAX_CACHE_ENTRIES) {
        checksumCache.delete(
            checksumCache.keys().next().value
        );
    }

    checksumCache.set(url, result);

    return result;
}

function resolveVersions(mc, forge, versions) {
    const prefix = `${mc}-${forge}`;

    return versions
        .filter(version =>
            version === prefix ||
            version.startsWith(prefix + '-')
        )
        .sort((a, b) => {
            if (a === b) return 0;
            if (a === prefix) return -1;
            if (b === prefix) return 1;
            return a.localeCompare(b);
        });
}

async function createProfile(
    id,
    forge,
    versions
) {
    const match =
        /^(\d+(?:\.\d+)+)-(latest|recommended)$/
            .exec(id);

    if (!match) {
        return null;
    }

    if (
        typeof forge !== 'string' ||
        !/^\d+(?:\.\d+)+$/.test(forge)
    ) {
        return null;
    }

    const mc = match[1];
    const parts = mc.split('.').map(Number);

    if (parts[0] === 1 && parts[1] <= 5) {
        return null;
    }

    const candidates = resolveVersions(
        mc,
        forge,
        versions
    );

    for (const version of candidates) {
        const filename =
            `forge-${version}-installer.jar`;

        const url =
            `${BASE}/${version}/${filename}`;

        const checksums = await getChecksums(url);

        if (!checksums) {
            continue;
        }

        return {
            id,
            time: null,
            releaseTime: null,
            type: 'release',
            group: 'forge',
            webui_desc: `Forge Jar (build ${forge})`,
            weight: 0,
            filename,
            version: id,
            release_version: forge,
            minecraft_version: mc,
            maven_version: version,
            url,
            sha256: checksums.sha256,
            sha1: checksums.sha1
        };
    }

    return null;
}

async function refreshCatalog() {
    const promotionsText = await getText(PROMOTIONS);

    const metadataText = await getText(
        BASE + '/maven-metadata.xml'
    );

    if (!promotionsText || !metadataText) {
        throw new Error('Forge metadata unavailable');
    }

    const data = JSON.parse(promotionsText);

    if (!data.promos || typeof data.promos !== 'object') {
        throw new Error('Invalid Forge promotions');
    }

    const versions = [...metadataText.matchAll(
        /<version>([^<]+)<\/version>/g
    )]
        .map(match => match[1].trim())
        .filter(version =>
            /^[a-zA-Z0-9._+-]+$/.test(version) &&
            version !== '.' &&
            version !== '..'
        );

    if (!versions.length) {
        throw new Error('Empty Forge Maven metadata');
    }

    const promotions = Object.entries(data.promos);
    const results = new Array(promotions.length);

    let cursor = 0;
    let skipped = 0;
    let errors = 0;

    async function worker() {
        while (cursor < promotions.length) {
            const index = cursor++;
            const [id, forge] = promotions[index];

            try {
                const profile = await createProfile(
                    id,
                    forge,
                    versions
                );

                if (profile) {
                    results[index] = profile;
                } else {
                    skipped++;
                    console.log('[FORGE SKIPPED]', id);
                }

            } catch (error) {
                errors++;

                console.error(
                    '[FORGE ERROR]',
                    id,
                    error.name,
                    error.code || error.status || '',
                    error.message || '(no message)'
                );
            }
        }
    }

    await Promise.all(
        Array.from(
            {
                length: Math.min(
                    CONCURRENCY,
                    promotions.length
                )
            },
            () => worker()
        )
    );

    const profiles = results.filter(Boolean);

    if (!profiles.length) {
        throw new Error('No usable Forge profiles');
    }

    console.log(
        `[FORGE] ${profiles.length}/${promotions.length} profiles, ` +
        `${skipped} skipped, ${errors} errors, ` +
        `${checksumCache.size} cached artifacts`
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
    name: 'Forge Mod',

    handler(profileDir, callback) {
        getProfiles(profileDir).then(
            profiles => callback(null, profiles),
            error => callback(error)
        );
    }
};

exports.getProfiles = getProfiles;
exports.resolveVersions = resolveVersions;
