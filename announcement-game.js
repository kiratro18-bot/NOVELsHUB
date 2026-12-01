'use strict';

(function () {
    var ingredientsEl = document.getElementById('announcementPromptWords');
    var refreshButton = document.getElementById('announcementPromptRefresh');
    var input = document.getElementById('announcementStoryInput');
    var submitButton = document.getElementById('announcementStorySubmit');
    var status = document.getElementById('announcementStoryStatus');
    if (!ingredientsEl || !refreshButton || !input || !submitButton || !status) return;

    var ingredients = [];
    var complete = false;
    var wordSets = [
        ['station', 'rooftop', 'library', 'carnival', 'greenhouse', 'classroom', 'seaside', 'bookshop'],
        ['key', 'voicemail', 'photograph', 'umbrella', 'ticket', 'postcard', 'clock', 'ribbon'],
        ['twice', 'missing', 'tomorrow', 'stranger', 'backwards', 'secret', 'remember', 'return']
    ];

    function words(text) {
        return String(text).toLowerCase().match(/[a-z0-9]+(?:['’][a-z0-9]+)*/g) || [];
    }

    function updateChallenge() {
        var storyWords = words(input.value);
        var missing = ingredients.filter(function (word) { return storyWords.indexOf(word) === -1; });
        status.textContent = storyWords.length + ' / 12 words' + (missing.length ? ' · add: ' + missing.join(', ') : ' · all ingredients used');
        submitButton.disabled = storyWords.length !== 12 || missing.length !== 0 || complete;
    }

    function newChallenge(shouldFocus) {
        complete = false;
        ingredients = wordSets.map(function (set) { return set[Math.floor(Math.random() * set.length)]; });
        ingredientsEl.textContent = '';
        ingredients.forEach(function (word) {
            var chip = document.createElement('span');
            chip.className = 'announcement-prompt-word';
            chip.textContent = word;
            ingredientsEl.appendChild(chip);
        });
        input.value = '';
        input.readOnly = false;
        submitButton.textContent = 'Lock in story';
        updateChallenge();
        if (shouldFocus) input.focus();
    }

    input.addEventListener('input', updateChallenge);
    refreshButton.addEventListener('click', function () { newChallenge(true); });
    submitButton.addEventListener('click', function () {
        if (complete) {
            newChallenge(true);
            return;
        }
        var storyWords = words(input.value);
        if (storyWords.length !== 12 || ingredients.some(function (word) { return storyWords.indexOf(word) === -1; })) return;
        complete = true;
        input.readOnly = true;
        submitButton.disabled = false;
        submitButton.textContent = 'Try another';
        status.textContent = 'Challenge complete! Your 12-word twist used all three ingredients.';
    });

    newChallenge(false);
})();
