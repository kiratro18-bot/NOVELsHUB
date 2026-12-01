'use strict';

(function () {
    var supported = 'serviceWorker' in navigator && window.isSecureContext;
    var registrationPromise = supported ? navigator.serviceWorker.register('./sw.js').then(function () {
        return navigator.serviceWorker.ready;
    }).catch(function () { return null; }) : Promise.resolve(null);

    function workerMessage(message) {
        return registrationPromise.then(function (registration) {
            var worker = navigator.serviceWorker.controller || (registration && (registration.active || registration.waiting));
            if (!worker) throw new Error('Offline storage is not ready yet. Open this page while online and try again.');
            return new Promise(function (resolve, reject) {
                var channel = new MessageChannel();
                var timeout = setTimeout(function () { channel.port1.close(); reject(new Error('Offline storage did not respond.')); }, 30000);
                channel.port1.onmessage = function (event) {
                    clearTimeout(timeout);
                    channel.port1.close();
                    resolve(event.data || {});
                };
                worker.postMessage(message, [channel.port2]);
            });
        });
    }

    function updateButton(order, saved, status) {
        var button = document.getElementById('spOfflineBtn');
        var note = document.getElementById('spOfflineStatus');
        if (!button || Number(button.dataset.order) !== Number(order)) return;
        button.disabled = !supported;
        button.textContent = saved ? 'Remove offline copy' : 'Save for offline reading';
        button.classList.toggle('active', saved);
        if (note) note.textContent = status || (saved ? 'Saved on this device for offline reading.' : 'Save the chapters while online to read them later without a connection.');
    }

    window.refreshOfflineButton = function (order) {
        var button = document.getElementById('spOfflineBtn');
        if (!button) return;
        var targetOrder = Number(order || button.dataset.order);
        button.dataset.order = String(targetOrder || '');
        if (!targetOrder) return;
        button.disabled = true;
        workerMessage({ type: 'LIST_OFFLINE_STORIES' }).then(function (result) {
            updateButton(targetOrder, (result.stories || []).indexOf(targetOrder) !== -1);
        }).catch(function () {
            var status = supported ? 'Open the site online once to enable offline reading.' :
                ('serviceWorker' in navigator ? 'Offline reading needs a secure HTTPS connection.' : 'Offline reading is not supported in this browser.');
            updateButton(targetOrder, false, status);
        });
    };

    window.toggleOfflineStory = function () {
        var button = document.getElementById('spOfflineBtn');
        var order = Number(button && button.dataset.order);
        var novel = window.novels && window.novels.find(function (item) { return item.order === order; });
        if (!button || !novel || !novel.ch) return;
        var saved = button.classList.contains('active');
        button.disabled = true;
        button.textContent = saved ? 'Removing…' : 'Saving chapters…';
        var note = document.getElementById('spOfflineStatus');
        if (note) note.textContent = saved ? 'Removing the saved chapters from this device…' : 'Downloading chapter pages for offline reading…';
        var operation = saved
            ? workerMessage({ type: 'REMOVE_OFFLINE_STORY', order: order })
            : workerMessage({ type: 'SAVE_OFFLINE_STORY', order: order, urls: novel.chapterLinks || [novel.link] });
        operation.then(function (result) {
            if (!result.ok) throw new Error(result.error || 'Could not update offline chapters.');
            updateButton(order, !saved);
        }).catch(function (error) {
            updateButton(order, saved, error.message || 'Could not update offline chapters.');
        });
    };

    window.addEventListener('online', function () {
        var button = document.getElementById('spOfflineBtn');
        if (button) window.refreshOfflineButton(button.dataset.order);
    });
})();
