'use strict';

const https = require('node:https');

const {
    validateURL,
    secureLookup
} = require('./secure-network');

const USER_AGENT =
    'MineOS-Node/25dev (https://hub.docker.com/r/damien91070/mineos-node)';

const MAX_REDIRECTS = 5;

function requestOnce(url, signal) {
    return new Promise((resolve, reject) => {
        const request = https.get(url, {
            agent: false,
            lookup: secureLookup,
            rejectUnauthorized: true,
            minVersion: 'TLSv1.2',
            signal,
            headers: {
                'User-Agent': USER_AGENT,
                'Accept-Encoding': 'identity'
            }
        }, resolve);

        request.on('error', reject);
    });
}

async function secureRequest(value, options = {}) {
    const {
        allowedHosts,
        timeout = 900000
    } = options;

    if (
        !Array.isArray(allowedHosts) ||
        !allowedHosts.length
    ) {
        throw new Error('Allowed hosts required');
    }

    if (
        !Number.isSafeInteger(timeout) ||
        timeout <= 0 ||
        timeout > 2147483647
    ) {
        throw new Error('Invalid timeout');
    }

    const signal = AbortSignal.timeout(timeout);

    let url = validateURL(value, allowedHosts);

    for (let count = 0; count <= MAX_REDIRECTS; count++) {
        const response = await requestOnce(url, signal);

        if (
            ![301, 302, 303, 307, 308]
                .includes(response.statusCode)
        ) {
            return {
                status: response.statusCode,
                url: url.href,
                headers: response.headers,
                body: response,
                signal
            };
        }

        const location = response.headers.location;

        response.destroy();

        if (!location) {
            throw new Error('Redirect without location');
        }

        if (count === MAX_REDIRECTS) {
            throw new Error('Too many redirects');
        }

        url = validateURL(
            new URL(location, url),
            allowedHosts
        );
    }

    throw new Error('Redirect limit exceeded');
}

module.exports = {
    secureRequest
};
