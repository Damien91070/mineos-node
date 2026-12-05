'use strict';

const dns = require('node:dns');
const ipaddr = require('ipaddr.js');

function isPublicAddress(address) {
    try {
        let ip = ipaddr.parse(address);

        if (
            ip.kind() === 'ipv6' &&
            ip.isIPv4MappedAddress()
        ) {
            ip = ip.toIPv4Address();
        }

        if (ip.range() !== 'unicast') {
            return false;
        }

        const blockedRanges = ip.kind() === 'ipv4'
            ? [
                '0.0.0.0/8',
                '192.0.0.0/24',
                '192.88.99.0/24',
                '198.18.0.0/15',
                '240.0.0.0/4'
            ]
            : [
                '2001::/23',
                '2001:db8::/32',
                '2002::/16',
                '3fff::/20'
            ];

        if (
            ip.kind() === 'ipv6' &&
            !ip.match(ipaddr.parseCIDR('2000::/3'))
        ) {
            return false;
        }

        return !blockedRanges.some(
            range => ip.match(ipaddr.parseCIDR(range))
        );

    } catch {
        return false;
    }
}

function validateURL(value, allowedHosts) {
    const url = new URL(value);

    if (url.protocol !== 'https:') {
        throw new Error('HTTPS required');
    }

    if (url.username || url.password) {
        throw new Error('URL credentials forbidden');
    }

    if (url.port && url.port !== '443') {
        throw new Error('Non-standard HTTPS port forbidden');
    }

    const hostname = url.hostname.toLowerCase();

    if (!allowedHosts.includes(hostname)) {
        throw new Error('Host not allowed: ' + hostname);
    }

    return url;
}

function secureLookup(hostname, options, callback) {
    dns.lookup(
        hostname,
        {
            all: true,
            family: options.family || 0,
            verbatim: true
        },
        (err, addresses) => {
            if (err) {
                return callback(err);
            }

            if (
                !addresses.length ||
                addresses.some(
                    item => !isPublicAddress(item.address)
                )
            ) {
                return callback(
                    new Error('Unsafe DNS resolution: ' + hostname)
                );
            }

            if (options.all) {
                return callback(null, addresses);
            }

            callback(
                null,
                addresses[0].address,
                addresses[0].family
            );
        }
    );
}

module.exports = {
    isPublicAddress,
    validateURL,
    secureLookup
};
