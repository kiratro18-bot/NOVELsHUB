'use strict';

var SHELL_CACHE = 'aka-shell-v5';
var RUNTIME_CACHE = 'aka-runtime-v1';
var OFFLINE_PREFIX = 'aka-offline-story-v1-';
var SHELL_FILES = ['./index.html', './styles.css', './redesign.css', './script.js', './novels-data.js', './offline.js', './announcement-game.js'];

self.addEventListener('install', function (event) {
    event.waitUntil(caches.open(SHELL_CACHE).then(function (cache) {
        return cache.addAll(SHELL_FILES);
    }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
    event.waitUntil(caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (key) {
            return key.indexOf('aka-shell-') === 0 && key !== SHELL_CACHE ||
                key.indexOf('aka-runtime-') === 0 && key !== RUNTIME_CACHE ||
                key.indexOf('aka-offline-story-v') === 0 && key.indexOf(OFFLINE_PREFIX) !== 0;
        }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); }));
});

function cacheable(url, response) {
    return url.origin === self.location.origin && response && response.ok &&
        /\.(?:html|css|js|json|png|jpe?g|webp|gif|svg|woff2?)$/i.test(url.pathname) &&
        Number(response.headers.get('content-length') || 0) <= 20000000;
}

function matchOfflinePage(request) {
    return caches.keys().then(function (keys) {
        var storyCaches = keys.filter(function (key) { return key.indexOf(OFFLINE_PREFIX) === 0; });
        return storyCaches.reduce(function (previous, key) {
            return previous.then(function (match) {
                return match || caches.open(key).then(function (cache) { return cache.match(request); });
            });
        }, Promise.resolve(null));
    });
}

self.addEventListener('fetch', function (event) {
    var request = event.request;
    var url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).then(function (response) {
            if (cacheable(url, response)) {
                var copy = response.clone();
                return caches.open(RUNTIME_CACHE).then(function (cache) { return cache.put(request, copy).catch(function () {}); }).then(function () { return response; });
            }
            return response;
        }).catch(function () {
            return matchOfflinePage(request).then(function (offlinePage) {
                if (offlinePage) return offlinePage;
                return caches.match(request).then(function (cached) {
                    if (cached) return cached;
                    return caches.match(new URL('index.html', self.registration.scope).href);
                });
            });
        }));
        return;
    }

    if (!/\.(?:html|css|js|json|png|jpe?g|webp|gif|svg|woff2?)$/i.test(url.pathname)) return;
    event.respondWith(caches.match(request).then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (response) {
            if (cacheable(url, response)) {
                var copy = response.clone();
                return caches.open(RUNTIME_CACHE).then(function (cache) { return cache.put(request, copy).catch(function () {}); }).then(function () { return response; });
            }
            return response;
        });
    }));
});

self.addEventListener('message', function (event) {
    var message = event.data || {};
    var port = event.ports && event.ports[0];
    function reply(data) { if (port) port.postMessage(data); }

    if (message.type === 'LIST_OFFLINE_STORIES') {
        event.waitUntil(caches.keys().then(function (keys) {
            return Promise.all(keys.filter(function (key) { return key.indexOf(OFFLINE_PREFIX) === 0; }).map(function (key) {
                return caches.open(key).then(function (cache) {
                    return cache.keys().then(function (requests) {
                        return { order: Number(key.slice(OFFLINE_PREFIX.length)), urls: requests.map(function (request) { return request.url; }) };
                    });
                });
            }));
        }).then(function (stories) {
            reply({ stories: stories.filter(function (story) { return Number.isInteger(story.order); }) });
        }));
        return;
    }

    var order = Number(message.order);
    if (!Number.isInteger(order) || order < 1 || order > 100) { reply({ ok: false, error: 'Invalid story.' }); return; }
    var cacheName = OFFLINE_PREFIX + order;

    if (message.type === 'REMOVE_OFFLINE_STORY') {
        event.waitUntil(caches.delete(cacheName).then(function () { reply({ ok: true }); }));
        return;
    }
    if (message.type !== 'SAVE_OFFLINE_STORY') return;

    var pages = Array.isArray(message.urls) ? message.urls.slice(0, 20) : [];
    var urls = pages.map(function (item) {
        try {
            var url = new URL(item, self.registration.scope);
            return url.origin === self.location.origin && /\.html$/i.test(url.pathname) ? url.href : null;
        } catch (_) { return null; }
    });
    if (!urls.length || urls.some(function (url) { return !url; })) { reply({ ok: false, error: 'No valid chapter pages were supplied.' }); return; }

    event.waitUntil(caches.open(cacheName).then(function (cache) {
        var assets = {};
        return Promise.all(urls.map(function (url) {
            return fetch(url, { credentials: 'same-origin' }).then(function (response) {
                if (!response.ok || response.type === 'opaque' || !(response.headers.get('content-type') || '').toLowerCase().includes('text/html')) throw new Error('A chapter could not be downloaded.');
                return Promise.all([cache.put(url, response.clone()), response.text()]).then(function (values) {
                    var html = values[1];
                    var match;
                    var assetPattern = /(?:src|href|poster)=["']([^"']+)["']/gi;
                    while ((match = assetPattern.exec(html))) {
                        try {
                            var assetUrl = new URL(match[1], url);
                            if (assetUrl.origin === self.location.origin && /\.(?:css|js|png|jpe?g|webp|gif|svg|woff2?)$/i.test(assetUrl.pathname)) assets[assetUrl.href] = true;
                        } catch (_) { }
                    }
                });
            });
        })).then(function () {
            return Promise.all(Object.keys(assets).map(function (assetUrl) {
                return fetch(assetUrl, { credentials: 'same-origin' }).then(function (response) {
                    if (cacheable(new URL(assetUrl), response)) return cache.put(assetUrl, response);
                });
            }));
        });
    }).then(function () { reply({ ok: true }); }).catch(function () {
        reply({ ok: false, error: 'Could not save every chapter. Check your connection and try again; you can retry to finish the offline copy.' });
    }));
});
