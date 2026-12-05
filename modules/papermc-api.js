'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { secureRequest } = require('./secure-transport');
const { validateURL } = require('./secure-network');

const API = 'https://fill.papermc.io/v3';

const ALLOWED_HOSTS = [
    'fill.papermc.io',
    'fill-data.papermc.io'
];

const PROJECTS = {
    paper: 'Paper',
    folia: 'Folia',
    velocity: 'Velocity'
};

const CONCURRENCY = 3;
const MAX_JSON_SIZE = 16 * 1024 ** 2;
const TIMEOUT = 15000;

async function getJSON(url) {
    const response = await secureRequest(url, {
        allowedHosts: ALLOWED_HOSTS,
        timeout: TIMEOUT
    });

    try {
        if (response.status !== 200) {
            throw new Error('HTTP ' + response.status);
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

        return JSON.parse(
            Buffer.concat(chunks).toString('utf8')
        );

    } finally {
        if (!response.body.destroyed) {
            response.body.destroy();
        }
    }
}

function validName(value) {
    return typeof value === 'string' &&
        /^[a-zA-Z0-9._+-]+$/.test(value) &&
        value !== '.' &&
        value !== '..';
}

function extractVersions(data) {
    if (
        !data.versions ||
        typeof data.versions !== 'object'
    ) {
        throw new Error('Invalid versions response');
    }

    const versions = Object.values(data.versions)
        .flat()
        .filter(validName);

    return [...new Set(versions)];
}

function selectBuild(builds) {
    if (!Array.isArray(builds)) {
        throw new Error('Invalid builds response');
    }

    const valid = builds.filter(build =>
        Number.isSafeInteger(build.id) &&
        build.id > 0 &&
        ['STABLE', 'RECOMMENDED', 'BETA', 'ALPHA'].includes(build.channel) &&
        build.downloads?.['server:default']
    );

    valid.sort((a, b) => b.id - a.id);

    return valid.find(build => ['STABLE', 'RECOMMENDED'].includes(build.channel))
        || valid[0]
        || null;
}

function createProfile(project, version, build, profileDir) {
    const artifact = build.downloads['server:default'];
    const title = PROJECTS[project];

    if (!validName(artifact.name)) {
        throw new Error('Invalid artifact filename');
    }

    if (
        typeof artifact.checksums?.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(artifact.checksums.sha256)
    ) {
        throw new Error('Invalid artifact SHA256');
    }

    if (
        !Number.isSafeInteger(artifact.size) ||
        artifact.size <= 0 ||
        artifact.size > 10 * 1024 ** 3
    ) {
        throw new Error('Invalid artifact size');
    }

    const url = validateURL(
        artifact.url,
        ALLOWED_HOSTS
    );

    const id = `${title}-${version}-${build.id}`;

    const timestamp = Date.parse(build.time);

    return {
        id,
        time: Number.isFinite(timestamp) ? timestamp : null,
        releaseTime: Number.isFinite(timestamp) ? timestamp : null,
        type: ['STABLE', 'RECOMMENDED'].includes(build.channel)
            ? 'release'
            : 'snapshot',
        group: project,
        webui_desc:
            `${title} ${version} — Build ${build.id} (${build.channel})`,
        weight: 0,
        downloaded: fs.existsSync(
            path.join(profileDir, id, artifact.name)
        ),
        filename: artifact.name,
        version,
        release_version: version,
        url: url.href,
        sha256: artifact.checksums.sha256.toLowerCase(),
        size: artifact.size,
        channel: build.channel,
        build: build.id
    };
}

async function getProfiles(project, profileDir) {
    if (!Object.hasOwn(PROJECTS, project)) {
        throw new Error('Unsupported PaperMC project');
    }

    const data = await getJSON(
        `${API}/projects/${project}`
    );

    const versions = extractVersions(data);

    if (!versions.length) {
        throw new Error('No versions returned');
    }

    const results = new Array(versions.length);
    const errors = [];

    let cursor = 0;

    async function worker() {
        while (cursor < versions.length) {
            const index = cursor++;
            const version = versions[index];

            try {
                const builds = await getJSON(
                    `${API}/projects/${project}/versions/` +
                    `${encodeURIComponent(version)}/builds`
                );

                const build = selectBuild(builds);

                if (build) {
                    results[index] = createProfile(
                        project,
                        version,
                        build,
                        profileDir
                    );
                }

            } catch (err) {
                errors.push({
                    version,
                    message: err.message
                });

                console.error(
                    `[PAPERMC] ${project}/${version}:`,
                    err.message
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
        throw new Error(
            `No usable profiles for ${project}`
        );
    }

    console.log(
        `[PAPERMC] ${project}: ` +
        `${profiles.length}/${versions.length} profiles, ` +
        `${errors.length} errors`
    );

    return profiles;
}

function createProvider(project) {
    if (!Object.hasOwn(PROJECTS, project)) {
        throw new Error('Unsupported PaperMC project');
    }

    return {
        name: PROJECTS[project],

        handler(profileDir, callback) {
            getProfiles(project, profileDir).then(
                profiles => callback(null, profiles),
                error => callback(error)
            );
        }
    };
}

module.exports = {
    createProvider,
    getProfiles,
    selectBuild,
    extractVersions
};
