// Team Management: championship table form column (issue #507)
// UI-only patch. Reads the public tour results from the page's CHAMP_TABLE_CFG and
// appends a read-only «Форма» column (last five W/D/L per team) to the champ.php
// league table. The table is re-rendered by the site on mode/slider changes, so a
// scoped observer re-applies the column without touching tablesorter internals.
// Stable cache keys: no storage/schema version changes.

const SLFChampTableFormColumn = (() => {
    'use strict';

    const LOG_PREFIX = '[SLF Champ Form Column]';
    const STYLE_ID = 'slf-champ-form-column-style';
    const HEADER_TEXT = 'Форма';
    const EMPTY_TEXT = '—';
    const LAST_FORM_LENGTH = 5;
    const OWN_ATTR = 'data-slf-form';

    function pageWindow() {
        try { if (typeof unsafeWindow !== 'undefined' && unsafeWindow) return unsafeWindow; } catch (_) {}
        return window;
    }

    function readChampConfig() {
        const candidates = [];
        try {
            const page = pageWindow();
            if (page) candidates.push(page.CHAMP_TABLE_CFG);
        } catch (_) {}
        try {
            if (typeof window !== 'undefined' && window && window.CHAMP_TABLE_CFG) candidates.push(window.CHAMP_TABLE_CFG);
        } catch (_) {}
        for (const config of candidates) {
            const tours = config && config.league_table && config.league_table.tours;
            if (tours && typeof tours === 'object') return tours;
        }
        return null;
    }

    function isChampView() {
        try {
            if (!/\/champ\.php$/i.test(location.pathname || '')) return false;
            const params = new URLSearchParams(location.search || '');
            return params.get('action') === 'view';
        } catch (_) {
            return false;
        }
    }

    function isFm2026Design() {
        return document.documentElement.dataset.slfDesign === 'fm2026'
            || Boolean(document.querySelector('.fm-stage .content-ui__wrapper'));
    }

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            .ct-form .slf-form-result { display:inline-block; min-width:1.1em; text-align:center; font-weight:700; }
            .ct-form .slf-form-w { color:#2bd97c; }
            .ct-form .slf-form-d { color:#b9bdc9; }
            .ct-form .slf-form-l { color:#e05555; }
        `;
        document.head.appendChild(style);
    }

    function numericTourKeys(tours) {
        return Object.keys(tours)
            .map(key => Number(key))
            .filter(key => Number.isFinite(key))
            .sort((left, right) => left - right);
    }

    function resolveTourBound(tours) {
        const keys = numericTourKeys(tours);
        if (!keys.length) return null;
        const slider = document.getElementById('ct_tour');
        if (slider && String(slider.value).trim() !== '') {
            const value = Number(slider.value);
            // Slider value is a 0-based index: its window covers tours 1..value+1.
            if (Number.isFinite(value)) return value + 1;
        }
        return keys[keys.length - 1];
    }

    function outcome(goalsFor, goalsAgainst) {
        if (goalsFor > goalsAgainst) return 'W';
        if (goalsFor < goalsAgainst) return 'L';
        return 'D';
    }

    function computeFormByTeam(tours, bound) {
        const history = new Map();
        const remember = (teamId, letter) => {
            const key = String(teamId);
            if (!history.has(key)) history.set(key, []);
            history.get(key).push(letter);
        };
        for (const tour of numericTourKeys(tours)) {
            if (tour > bound) break;
            const games = tours[tour];
            if (!Array.isArray(games)) continue;
            for (const game of games) {
                if (!Array.isArray(game) || game.length < 4) continue;
                const [homeId, awayId, homeGoals, awayGoals] = game;
                const fields = [homeId, awayId, homeGoals, awayGoals];
                // Malformed or unplayed entries carry non-numeric scores: skip them.
                if (!fields.every(field => typeof field === 'number' && Number.isFinite(field))) continue;
                remember(homeId, outcome(homeGoals, awayGoals));
                remember(awayId, outcome(awayGoals, homeGoals));
            }
        }
        const form = new Map();
        for (const [teamId, letters] of history) form.set(teamId, letters.slice(-LAST_FORM_LENGTH));
        return form;
    }

    function desiredFormText(teamId, form) {
        const letters = form.get(String(teamId || ''));
        return letters && letters.length ? letters.join('') : EMPTY_TEXT;
    }

    function buildHeaderInner() {
        const inner = document.createElement('div');
        inner.className = 'tablesorter-header-inner';
        inner.textContent = HEADER_TEXT;
        return inner;
    }

    function reconcileHeader(table) {
        const headRow = table.querySelector('thead tr');
        if (!headRow) return;
        const own = headRow.querySelector(`th[${OWN_ATTR}="1"]`);
        if (own) {
            const inner = own.querySelector('.tablesorter-header-inner');
            if (!inner) own.replaceChildren(buildHeaderInner());
            else if (inner.textContent !== HEADER_TEXT) inner.textContent = HEADER_TEXT;
            return;
        }
        // A site-native form column is not ours: leave it untouched.
        if (headRow.querySelector('th.ct-c-form')) return;
        const th = document.createElement('th');
        th.className = 'ct-c-form';
        th.setAttribute(OWN_ATTR, '1');
        th.appendChild(buildHeaderInner());
        headRow.appendChild(th);
    }

    function fillCell(cell, value) {
        const fragment = document.createDocumentFragment();
        if (value === EMPTY_TEXT) {
            fragment.appendChild(document.createTextNode(EMPTY_TEXT));
        } else {
            for (const letter of value) {
                const span = document.createElement('span');
                span.className = `slf-form-result slf-form-${letter.toLowerCase()}`;
                span.textContent = letter;
                fragment.appendChild(span);
            }
        }
        cell.replaceChildren(fragment);
        cell.dataset.slfFormValue = value;
    }

    function reconcileRow(row, form) {
        const desired = desiredFormText(row.getAttribute('data-team'), form);
        const own = row.querySelector(`td[${OWN_ATTR}="1"]`);
        if (!own) {
            // A site-native form cell is not ours: leave the row untouched.
            if (row.querySelector('td.ct-form')) return;
            const cell = document.createElement('td');
            cell.className = 'ct-form';
            cell.setAttribute(OWN_ATTR, '1');
            fillCell(cell, desired);
            row.appendChild(cell);
            return;
        }
        // Write-free reconciliation: identical content means no DOM writes.
        if (own.dataset.slfFormValue === desired && own.textContent === desired) return;
        fillCell(own, desired);
    }

    function reconcile(table) {
        const tours = readChampConfig();
        if (!tours) return;
        const bound = resolveTourBound(tours);
        if (bound === null) return;
        const form = computeFormByTeam(tours, bound);
        reconcileHeader(table);
        // The tablesorter header clone in tbody has no data-team and is skipped.
        table.querySelectorAll('tbody tr[data-team]').forEach(row => reconcileRow(row, form));
    }

    let observer = null;
    let frameId = 0;

    function observe(table) {
        if (observer) return;
        const body = table.querySelector('tbody');
        if (!body) return;
        observer = new MutationObserver(() => {
            if (frameId) return;
            frameId = requestAnimationFrame(() => {
                frameId = 0;
                try { reconcile(table); } catch (error) { console.warn(LOG_PREFIX, 'reconcile failed:', error); }
            });
        });
        observer.observe(body, { childList: true, subtree: true });
    }

    function run() {
        try {
            if (!isChampView() || !isFm2026Design()) return;
            const table = document.querySelector('table.tourney_table');
            if (!table) return;
            const tours = readChampConfig();
            if (!tours || !numericTourKeys(tours).length) return;
            ensureStyle();
            reconcile(table);
            observe(table);
        } catch (error) {
            console.warn(LOG_PREFIX, 'start failed, page left untouched:', error);
        }
    }

    let started = false;

    function start() {
        if (started) return;
        started = true;
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', run, { once: true });
            return;
        }
        run();
    }

    const api = {
        isChampView,
        isFm2026Design,
        readChampConfig,
        resolveTourBound,
        computeFormByTeam,
        reconcile,
        start
    };
    return api;
})();

SLFChampTableFormColumn.start();
