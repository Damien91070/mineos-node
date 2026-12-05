'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform, Writable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const { secureRequest } = require('./secure-transport');
const { validateURL } = require('./secure-network');

const USER_AGENT =
    'MineOS-Node/25dev (https://hub.docker.com/r/damien91070/mineos-node)';

const MAX_DOWNLOAD_SIZE = 10 * 1024 ** 3;
const activeDownloads = new Set();

function validateName(value, label) {
    if (
        typeof value !== 'string' ||
        !value.length ||
        value === '.' ||
        value === '..' ||
        /[\/\\\x00-\x1f\x7f]/.test(value)
    ) {
        throw new Error('Invalid ' + label);
    }

    return value;
}

async function ensureSafeDirectory(directory) {
    await fsp.mkdir(directory, {
        recursive: true,
        mode: 0o755
    });

    const stat = await fsp.lstat(directory);

    if (!stat.isDirectory() || stat.isSymbolicLink()) {
        throw new Error('Unsafe directory: ' + directory);
    }

    if (stat.uid !== process.getuid()) {
        throw new Error('Unsafe directory owner: ' + directory);
    }

    if (
        (stat.mode & 0o002) ||
        ((stat.mode & 0o020) && stat.gid !== process.getgid())
    ) {
        throw new Error('Unsafe directory permissions: ' + directory);
    }

    const real = await fsp.realpath(directory);

    if (real !== path.resolve(directory)) {
        throw new Error('Unsafe directory path: ' + directory);
    }

    return {
        path: real,
        dev: stat.dev,
        ino: stat.ino
    };
}

async function verifyDirectory(directory) {
    const current = await ensureSafeDirectory(directory.path);

    if (
        current.dev !== directory.dev ||
        current.ino !== directory.ino
    ) {
        throw new Error('Directory changed during download');
    }
}

async function verifyDestination(destination) {
    try {
        const stat = await fsp.lstat(destination);

        if (!stat.isFile() || stat.isSymbolicLink()) {
            throw new Error('Unsafe destination file');
        }

    } catch (err) {
        if (err.code !== 'ENOENT') {
            throw err;
        }
    }
}

async function download(options) {
    const {
        profilesDir,
        profile,
        allowedHosts,
        onProgress = () => {},
        timeout = 900000
    } = options;

    const id = validateName(profile.id, 'profile ID');
    const filename = validateName(profile.filename, 'filename');

    if (!Array.isArray(allowedHosts) || !allowedHosts.length) {
        throw new Error('Allowed hosts required');
    }

    const url = validateURL(profile.url, allowedHosts);

    const expectedHash = profile.sha256 ?? null;
    const expectedSHA1 = profile.sha1 ?? null;

    if (
        expectedSHA1 !== null &&
        (
            typeof expectedSHA1 !== 'string' ||
            !/^[a-f0-9]{40}$/i.test(expectedSHA1)
        )
    ) {
        throw new Error('Invalid SHA1 checksum');
    }
    const expectedSize = profile.size ?? null;

    if (
        expectedHash !== null &&
        (
            typeof expectedHash !== 'string' ||
            !/^[a-f0-9]{64}$/i.test(expectedHash)
        )
    ) {
        throw new Error('Invalid SHA256 checksum');
    }

    if (
        expectedSize !== null &&
        (
            !Number.isSafeInteger(expectedSize) ||
            expectedSize <= 0
        )
    ) {
        throw new Error('Invalid expected file size');
    }

    if (expectedSize > MAX_DOWNLOAD_SIZE) {
        throw new Error('Maximum download size exceeded');
    }

    const root = await ensureSafeDirectory(profilesDir);

    const directory = await ensureSafeDirectory(
        path.join(root.path, id)
    );

    const destination = path.join(directory.path, filename);

    if (activeDownloads.has(destination)) {
        throw new Error('Download already in progress');
    }

    activeDownloads.add(destination);

    const temporary = path.join(
        directory.path,
        '.download-' + crypto.randomUUID() + '.part'
    );

    let response;
    let handle;
    let temporaryCreated = false;

    try {
        await verifyDestination(destination);

        response = await secureRequest(url, {
            allowedHosts,
            timeout
        });

        if (response.status !== 200 || !response.body) {
            throw new Error(
                'Download failed: HTTP ' + response.status
            );
        }

        const encoding = response.headers['content-encoding'];

        if (encoding && encoding.toLowerCase() !== 'identity') {
            throw new Error('Unexpected content encoding');
        }

        const rawLength = response.headers['content-length'];
        const contentLength = rawLength === undefined
            ? 0
            : Number(rawLength);

        if (
            !Number.isSafeInteger(contentLength) ||
            contentLength < 0
        ) {
            throw new Error('Invalid content length');
        }

        if (contentLength > MAX_DOWNLOAD_SIZE) {
            throw new Error('Maximum download size exceeded');
        }

        if (
            expectedSize &&
            contentLength &&
            expectedSize !== contentLength
        ) {
            throw new Error('Content length mismatch');
        }

        const total = expectedSize || contentLength;
        const hash = crypto.createHash('sha256');
        const hashSHA1 = crypto.createHash('sha1');

        let received = 0;
        let lastUpdate = 0;

        const started = Date.now();

        function reportProgress(completed = false) {
            const elapsed = Math.max(
                (Date.now() - started) / 1000,
                0.001
            );

            const speed = received / elapsed;

            const percentage = completed
                ? 1
                : total
                    ? Math.min(received / total, 0.99)
                    : 0;

            try {
                onProgress({
                    // MineOS legacy compatibility
                    percent: completed
                        ? 100
                        : total
                            ? Math.round(percentage * 100)
                            : null,

                    received,
                    total: total || null,

                    // Extended progress information
                    percentage,
                    speed,

                    size: {
                        total,
                        transferred: received
                    },

                    time: {
                        elapsed,
                        remaining: completed
                            ? 0
                            : total && speed
                                ? Math.max(
                                    (total - received) / speed,
                                    0
                                )
                                : null
                    }
                });

            } catch (err) {
                console.error(
                    '[DOWNLOAD] Progress error:',
                    err.message
                );
            }
        }

        const meter = new Transform({
            transform(chunk, encoding, callback) {
                received += chunk.length;

                if (received > MAX_DOWNLOAD_SIZE) {
                    return callback(
                        new Error('Maximum download size exceeded')
                    );
                }

                if (total && received > total) {
                    return callback(
                        new Error('Downloaded file exceeds expected size')
                    );
                }

                hash.update(chunk);
                hashSHA1.update(chunk);

                if (Date.now() - lastUpdate >= 250) {
                    lastUpdate = Date.now();
                    reportProgress();
                }

                callback(null, chunk);
            }
        });

        await verifyDirectory(root);
        await verifyDirectory(directory);

        handle = await fsp.open(
            temporary,
            fs.constants.O_WRONLY |
            fs.constants.O_CREAT |
            fs.constants.O_EXCL |
            fs.constants.O_NOFOLLOW,
            0o644
        );

        temporaryCreated = true;

        let pendingWrite = Promise.resolve();

        const writer = new Writable({
            write(chunk, encoding, callback) {
                pendingWrite = (async () => {
                    let offset = 0;

                    while (offset < chunk.length) {
                        const { bytesWritten } =
                            await handle.write(
                                chunk,
                                offset,
                                chunk.length - offset,
                                null
                            );

                        if (bytesWritten <= 0) {
                            throw new Error(
                                'Incomplete file write'
                            );
                        }

                        offset += bytesWritten;
                    }
                })();

                pendingWrite.then(
                    () => callback(),
                    callback
                );
            }
        });

        try {
            await pipeline(
                response.body,
                meter,
                writer,
                { signal: response.signal }
            );
        } finally {
            // Wait for any pending disk write before closing.
            await pendingWrite.catch(() => {});
        }

        if (received === 0) {
            throw new Error('Empty download');
        }

        if (total && received !== total) {
            throw new Error('Downloaded file size mismatch');
        }

        const actualHash = hash.digest('hex');
        const actualSHA1 = hashSHA1.digest('hex');

        if (
            expectedSHA1 &&
            actualSHA1 !== expectedSHA1.toLowerCase()
        ) {
            throw new Error('SHA1 checksum mismatch');
        }

        if (
            expectedHash &&
            actualHash !== expectedHash.toLowerCase()
        ) {
            throw new Error('SHA256 checksum mismatch');
        }

        await handle.sync();

        const openedStat = await handle.stat();
        const currentStat = await fsp.lstat(temporary);

        if (
            openedStat.dev !== currentStat.dev ||
            openedStat.ino !== currentStat.ino ||
            !currentStat.isFile()
        ) {
            throw new Error('Temporary file changed during download');
        }

        await handle.close();
        handle = null;

        await verifyDirectory(root);
        await verifyDirectory(directory);
        await verifyDestination(destination);

        response.signal.throwIfAborted();

        await fsp.rename(temporary, destination);

        temporaryCreated = false;

        reportProgress(true);

        return {
            filepath: destination,
            size: received,
            sha256: actualHash,
            sha1: actualSHA1
        };

    } finally {
        try {
            if (response?.body && !response.body.destroyed) {
                response.body.destroy();
            }

            try {
                if (handle) {
                    await handle.close();
                }
            } finally {
                if (temporaryCreated) {
                    await verifyDirectory(root);
                    await verifyDirectory(directory);
                    await fsp.rm(temporary, { force: true });
                }
            }

        } finally {
            activeDownloads.delete(destination);
        }
    }
}

module.exports = {
    download,
    validateName,
    USER_AGENT
};
