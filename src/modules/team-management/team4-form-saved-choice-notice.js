// Team Management: Team4 form saved-choice notice
// UI-only patch. Stable cache keys: no storage/schema version changes.

const SLFTeam4FormSavedChoiceNotice = (() => {
    const NOTICE_ID = 'slf-team4-form-saved-choice-notice';
    const STYLE_ID = 'slf-team4-form-saved-choice-notice-style';
    const FORM_URL = '/team4.php?action=form';
    const FETCH_URL = '/team4.php?action=form&date=1';

    function isTeam4MainPage() {
        const params = new URLSearchParams(location.search || '');
        return /\/team4\.php$/i.test(location.pathname || '') && !params.get('action');
    }

    function getMountTarget() {
        return document.querySelector('.team_general_calendar')
            || document.querySelector('.team-body > .team-dash');
    }

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #${NOTICE_ID} { grid-column:1/-1; width:100%; margin:0 0 6px; padding:5px 8px; background:#202020; border:1px solid #4d4d4d; border-radius:5px; color:#ddd; font:11px Verdana,Arial,sans-serif; text-align:center; box-sizing:border-box; }
            #${NOTICE_ID} a { color:#9cff57; font-weight:700; text-decoration:underline; }
            #${NOTICE_ID} b { color:#fff; }
            #${NOTICE_ID} button.slf-form-fill-action { margin-left:6px; padding:1px 8px; cursor:pointer; font:11px Verdana,Arial,sans-serif; color:#111; background:#9cff57; border:1px solid #6fbf2f; border-radius:4px; }
            #${NOTICE_ID} button.slf-form-fill-action:disabled { opacity:.55; cursor:default; }
            #${NOTICE_ID} .slf-form-fill-status { display:block; margin-top:3px; color:#bbb; }
            #${NOTICE_ID} .slf-form-fill-status:empty { display:none; }
            html[data-slf-design="fm2026"] .team-body > .team-dash > #${NOTICE_ID} { order:-1; margin:0; }
        `;
        document.head.appendChild(style);
    }

    function readChoiceDocument(doc) {
        const expireBox = doc.querySelector('#player_form #coach_set .coach_expire');
        const expireNode = expireBox?.querySelector('span[data-expire]') || expireBox?.querySelector('span');
        const checked = [...doc.querySelectorAll('#player_form input.coachd:checked')];
        const sourceText = expireNode?.textContent?.replace(/\s+/g, ' ').trim() || expireBox?.textContent?.replace(/\s+/g, ' ').trim() || '';
        return {
            savedUntil: sourceText.match(/\b\d{2}[-./]\d{2}[-./]\d{4}\b/)?.[0] || '',
            checkedPids: checked.map(input => String(input.value || '').trim()).filter(Boolean)
        };
    }

    function parseSavedChoiceState(html) {
        const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
        const state = readChoiceDocument(doc);
        return { savedUntil: state.savedUntil, checkedCount: state.checkedPids.length };
    }

    // Bundle-local manual form-training symbol (#499): no window export.
    function manualApi() {
        try {
            if (typeof SLFManualFormTraining === 'undefined' || !SLFManualFormTraining) return null;
            return SLFManualFormTraining;
        } catch (_) {
            return null;
        }
    }

    function manualState() {
        const api = manualApi();
        try {
            const state = api && typeof api.describeState === 'function' ? api.describeState() : null;
            return {
                busy: Boolean(state && state.busy),
                pendingRecovery: Boolean(state && state.pendingRecovery),
                malformedMarker: Boolean(state && state.malformedMarker),
                storageUnavailable: Boolean(state && state.storageUnavailable)
            };
        } catch (_) {
            return { busy: false, pendingRecovery: false, malformedMarker: false, storageUnavailable: false };
        }
    }

    function applyActionState(button, state) {
        if (!button) return;
        if (state.malformedMarker) button.textContent = 'Сбросить маркер';
        else if (state.pendingRecovery) button.textContent = 'Вернуть исходный клуб';
        else button.textContent = 'Заполнить';
        button.disabled = Boolean(state.busy || state.storageUnavailable);
    }

    function bindNotice(notice) {
        const button = notice.querySelector('button.slf-form-fill-action');
        if (!button) return;
        const state = manualState();
        applyActionState(button, state);
        if (state.storageUnavailable) {
            const line = notice.querySelector('.slf-form-fill-status');
            if (line) line.textContent = 'Хранилище расширения недоступно.';
        }
        button.addEventListener('click', event => {
            event.preventDefault();
            const api = manualApi();
            if (!api) return;
            // Current state at click time, never a captured one.
            const state = manualState();
            if (state.busy || state.storageUnavailable) return;
            if (state.malformedMarker && typeof api.requestResetMarker === 'function') api.requestResetMarker(event);
            else if (state.pendingRecovery) api.requestRecovery(event);
            else api.requestFill(event);
        });
    }

    function render(state) {
        ensureStyle();
        document.getElementById(NOTICE_ID)?.remove();
        const target = getMountTarget();
        if (!target) return false;
        const notice = document.createElement('div');
        notice.id = NOTICE_ID;
        const label = state.savedUntil ? 'Форма сохранена до' : state.checkedCount > 0 ? 'Форма выбрана' : 'Форма не выбрана';
        const suffix = state.savedUntil ? `: <b>${state.savedUntil}</b>` : state.checkedCount > 0 ? ': <b>срок не найден</b>' : '';
        notice.innerHTML = `<a href="${FORM_URL}">${label}</a>${suffix} <button type="button" class="slf-form-fill-action">Заполнить</button><span class="slf-form-fill-status" role="status"></span>`;
        target.insertAdjacentElement('afterbegin', notice);
        bindNotice(notice);
        return true;
    }

    async function start() {
        if (!isTeam4MainPage()) return;
        try {
            const response = await fetch(FETCH_URL, { credentials: 'include', cache: 'no-store' });
            render(parseSavedChoiceState(await response.text()));
        } catch (error) {
            console.warn('[SLF Team4 Form Notice] failed', error);
        }
    }

    document.addEventListener('slf:manual-form-fill-status', event => {
        const detail = (event && event.detail) || {};
        const notice = document.getElementById(NOTICE_ID);
        if (!notice) return;
        const line = notice.querySelector('.slf-form-fill-status');
        if (line) line.textContent = String(detail.text || '');
        const button = notice.querySelector('button.slf-form-fill-action');
        if (!button) return;
        if (detail.busy) button.disabled = true;
        else applyActionState(button, manualState());
    });
    // A finished run re-reads the site form so the rendered date is fresh;
    // the terminal message survives the re-render.
    document.addEventListener('slf:manual-form-fill-done', event => {
        const text = String((event && event.detail && event.detail.text) || '');
        Promise.resolve(start()).finally(() => {
            if (!text) return;
            const notice = document.getElementById(NOTICE_ID);
            const line = notice && notice.querySelector('.slf-form-fill-status');
            if (line) line.textContent = text;
        });
    });

    const api = { FORM_URL, FETCH_URL, getMountTarget, readChoiceDocument, parseSavedChoiceState, render, start };
    window.SLFTeam4FormSavedChoiceNotice = api;
    return api;
})();

SLFTeam4FormSavedChoiceNotice.start();

(function installTeam4FullLineupNames() {
    const params = new URLSearchParams(location.search || '');
    if (!/\/team4\.php$/i.test(location.pathname || '') || params.get('action')) return;

    const root = document.documentElement;
    if (!root || root.dataset.slfTeamLineupFullNames === '1') return;
    root.dataset.slfTeamLineupFullNames = '1';

    const styleId = 'slf-team4-lineup-full-names';
    if (document.getElementById(styleId)) return;

    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
        html[data-slf-team-lineup-full-names="1"] .team-lineup .fcpitch.lineup__roster .position__wrapper {
            min-width: 0 !important;
            overflow: visible !important;
        }
        html[data-slf-team-lineup-full-names="1"] .team-lineup .fcpitch.lineup__roster .__player {
            flex: 1 1 0 !important;
            width: auto !important;
            min-width: 0 !important;
            max-width: 100% !important;
            overflow: visible !important;
        }
        html[data-slf-team-lineup-full-names="1"] .team-lineup .fcpitch.lineup__roster .__player_sign {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
            overflow: visible !important;
        }
        html[data-slf-team-lineup-full-names="1"] .team-lineup .fcpitch.lineup__roster .__fio {
            display: block !important;
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
            overflow: visible !important;
            text-overflow: clip !important;
            white-space: normal !important;
            overflow-wrap: anywhere !important;
            word-break: normal !important;
            hyphens: auto !important;
            line-height: 1.05 !important;
            text-align: center !important;
        }
    `;
    (document.head || document.documentElement).appendChild(style);
})();

(() => {
    const PANEL_ID = 'slf-team4-championship-table';
    const STYLE_ID = 'slf-team4-championship-table-style';
    const EXTERNAL_CLASS = 'slf-team4-championship-external';
    const OVERFLOW_CLASS = 'slf-team4-championship-overflow';
    const EXTERNAL_GAP = 14;
    const EXTERNAL_WIDTH = 290;
    const norm = value => String(value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const positiveId = value => /^\d+$/.test(String(value || '')) && Number(value) > 0 ? String(value) : '';

    function isTeam4MainPage() {
        const params = new URLSearchParams(location.search || '');
        return /\/team4\.php$/i.test(location.pathname || '') && !params.get('action');
    }

    function resolvePageLayout() {
        const teamBody = document.querySelector('.team-body');
        const dashboard = teamBody?.querySelector(':scope > .team-dash');
        const teamContent = teamBody?.querySelector(':scope > .team-content');
        const currentGeneral = teamContent?.querySelector('#general');
        if (teamBody && dashboard && teamContent && currentGeneral && currentGeneral.querySelector('#generallist')) {
            return {
                mode: 'fm2026-roster-side',
                host: teamBody,
                dashboard,
                teamContent,
                general: currentGeneral
            };
        }

        const legacyContent = document.querySelector('.team_general_content');
        const legacyGeneral = legacyContent?.querySelector(':scope > #general') || document.getElementById('general');
        if (legacyContent && legacyGeneral && legacyGeneral.parentElement === legacyContent) {
            return { mode: 'legacy-content', host: legacyContent, general: legacyGeneral };
        }
        return null;
    }

    // Issue #363: team4 sub-tabs (squad switch .tpanel-a/.tpanel-b and column-set switch
    // .sub-panel-a/.sub-panel-b) keep #generallist in the DOM, so resolvePageLayout() alone
    // cannot tell the roster view from the other sub-tabs. The championship roster-side
    // layout must exist only while the roster view is active; every non-roster sub-tab
    // (финансы, в реале, скиллы, номера, Резерв, Академия, …) gets the site's own full-width
    // flow back by having the layout classes removed. Pages without the switcher (mocks,
    // other site states) default to the roster layout.
    function activeTabLabel(kind) {
        const tab = document.querySelector(`.${kind}-a`);
        if (!tab) return '';
        const wide = tab.querySelector('.wide_format');
        if (wide) return norm(wide.textContent);
        // Whole-tab fallback (repo fixtures, older states): strip counter badges
        // («Основная команда 19», «Аренды 2») so only the label classifies the tab.
        const clone = tab.cloneNode(true);
        clone.querySelectorAll('.tpanel__count').forEach(node => node.remove());
        return norm(clone.textContent);
    }

    function isRosterSubtabActive() {
        const squadLabel = activeTabLabel('tpanel');
        const subLabel = activeTabLabel('sub-panel');
        if (!squadLabel && !subLabel) return true;
        // Prefix anchors (start-anchored only): the live site uses short labels
        // («Основная команда», «основные») while repo fixtures use long ones
        // («Основная команда 19», «основные показатели») — both classify as roster.
        // «Аренды…», «финансы…», «в реале», «скиллы», «номера» classify non-roster.
        if (squadLabel && !/^основная\s+команда/i.test(squadLabel)) return false;
        if (subLabel && !/^основные/i.test(subLabel)) return false;
        return true;
    }

    function applyLayoutState(panel) {
        if (!panel) return;
        const layout = resolvePageLayout();
        if (!layout || layout.mode !== 'fm2026-roster-side' || panel.parentElement !== layout.host) return;
        const active = isRosterSubtabActive();
        if ((panel.dataset.slfRosterSideActive || '') === (active ? '1' : '0')) {
            if (active) syncPanelPlacement(panel, layout);
            return;
        }
        panel.dataset.slfRosterSideActive = active ? '1' : '0';
        const { host } = layout;
        if (active) {
            panel.style.removeProperty('display');
            panel.dataset.slfTeamPlacement = '';
            host.classList.add('slf-team4-championship-layout', 'slf-team4-championship-roster-side');
            if (host.dataset.slfChampGenericContent === '1') host.classList.add('team_general_content');
            syncPanelPlacement(panel, layout);
        } else {
            host.classList.remove('slf-team4-championship-layout', 'slf-team4-championship-roster-side', EXTERNAL_CLASS);
            if (host.dataset.slfChampGenericContent === '1') host.classList.remove('team_general_content');
            host.closest('.content-ui__wrapper')?.classList.remove(OVERFLOW_CLASS);
            panel.dataset.slfTeamPlacement = '';
            panel.style.setProperty('display', 'none');
        }
    }

    function installSubtabObserver(panel, layout) {
        if (!panel || panel.dataset.slfSubtabObserver === '1') return;
        panel.dataset.slfSubtabObserver = '1';
        // Deferred re-checks catch late switcher state changes (tablesorter init, redraws).
        [300, 1000, 2500].forEach(delay => setTimeout(() => applyLayoutState(panel), delay));
        if (typeof MutationObserver !== 'function' || !layout?.general) return;
        let timer = 0;
        const schedule = () => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
                timer = 0;
                applyLayoutState(panel);
            }, 150);
        };
        const observer = new MutationObserver(schedule);
        observer.observe(layout.general, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    }

    function getActiveTeam() {
        const rosterLink = document.querySelector('.tf3 a[href*="/roster.php"][href*="id="]')
            || document.querySelector('.team .t_name a[href*="/roster.php"][href*="id="]');
        let rosterId = '';
        try { rosterId = positiveId(new URL(rosterLink?.getAttribute('href') || '', location.origin).searchParams.get('id')); } catch (_) {}
        const classId = [...(document.querySelector('#globalcontent')?.classList || [])].map(name => name.match(/^user-custom__team-(\d+)$/)?.[1] || '').find(Boolean) || '';
        return {
            teamId: rosterId || classId,
            teamName: norm(document.querySelector('.tf3 .team-name')?.textContent
                || document.querySelector('.team .t_name')?.textContent
                || document.querySelector('.team_general_name')?.textContent
                || rosterLink?.textContent
                || '')
        };
    }

    function getChampionshipContext() {
        const link = document.querySelector('.tf3 .champ-url a[href*="/champ.php"]')
            || document.querySelector('.tf3 a[href*="/champ.php?action=view"]')
            || document.querySelector('.team-head__links a[href*="/champ.php?action=view"]');
        if (!link) return null;
        const url = new URL(link.getAttribute('href'), location.origin);
        const id = positiveId(url.searchParams.get('id'));
        if (url.origin !== location.origin || !/\/champ\.php$/i.test(url.pathname) || url.searchParams.get('action') !== 'view' || !id) return null;
        return { url, title: norm(link.textContent) || 'Таблица чемпионата' };
    }

    function headerIndex(headers, patterns, fallback) {
        const index = headers.findIndex(text => patterns.some(pattern => pattern.test(text)));
        return index >= 0 ? index : fallback;
    }

    function parseTableDocument(doc, activeTeam) {
        const tables = [...doc.querySelectorAll('table.tourney_table')];
        if (tables.length !== 1) throw new Error(`expected one tourney table, found ${tables.length}`);
        const sourceRows = [...tables[0].querySelectorAll('tr')];
        const headerRow = sourceRows.find(row => row.querySelectorAll('th,td').length >= 4 && /команд|team|и\b|игр|очк|points/i.test(norm(row.textContent)));
        if (!headerRow) throw new Error('table header not found');
        const headers = [...headerRow.children].map(cell => norm(cell.textContent).toLowerCase());
        const positionIndex = headerIndex(headers, [/^поз\.?$/, /^позиц/, /^№$/, /^#$/, /мест/], 0);
        const teamIndex = headerIndex(headers, [/команд/, /team/], 1);
        const playedIndex = headerIndex(headers, [/^и$/, /игр/, /played/, /^p$/], 2);
        const pointsIndex = headerIndex(headers, [/очк/, /points?/, /^о$/], headers.length - 1);
        const rows = sourceRows.slice(sourceRows.indexOf(headerRow) + 1).map(row => {
            const cells = [...row.children];
            if (cells.length <= Math.max(teamIndex, playedIndex, pointsIndex)) return null;
            const teamLink = cells[teamIndex]?.querySelector('a[href*="team.php"],a[href*="roster.php"],a[href*="id="]');
            let teamId = '';
            try { teamId = positiveId(new URL(teamLink?.getAttribute('href') || '', location.origin).searchParams.get('id')); } catch (_) {}
            const teamName = norm(teamLink?.textContent || cells[teamIndex]?.textContent || '');
            if (!teamName) return null;
            return {
                position: norm(cells[positionIndex]?.textContent || ''), teamName, teamId,
                played: norm(cells[playedIndex]?.textContent || ''), points: norm(cells[pointsIndex]?.textContent || ''),
                active: !!((activeTeam.teamId && teamId && activeTeam.teamId === teamId) || (!teamId && activeTeam.teamName && activeTeam.teamName.toLowerCase() === teamName.toLowerCase()))
            };
        }).filter(Boolean);
        if (!rows.length) throw new Error('no championship rows parsed');
        const season = norm(doc.body?.textContent || '').match(/(?:сезон\s*)?(\d{4}\s*[\/]\s*\d{1,4}|\d{4}\s*[-–]\s*\d{2,4})/i)?.[1] || '';
        return { season, rows };
    }

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            .team_general_content.slf-team4-championship-layout:not(.team-body) { display:flex; align-items:flex-start; gap:12px; width:max-content; max-width:none; overflow:visible; }
            .team_general_content.slf-team4-championship-layout:not(.team-body) > #general { flex:0 0 auto; min-width:700px; }
            html[data-slf-design="fm2026"] .content-ui__wrapper.${OVERFLOW_CLASS} { overflow:visible!important; }
            html[data-slf-design="fm2026"] #globalcontent .team-body.team_general_content.slf-team4-championship-layout { position:relative!important; display:grid!important; grid-template-columns:366px minmax(0,1fr)!important; align-items:start!important; gap:16px!important; width:100%!important; max-width:100%!important; min-width:0!important; overflow:visible!important; }
            html[data-slf-design="fm2026"] #globalcontent .team-body.team_general_content.slf-team4-championship-layout > .team-dash { grid-column:1!important; grid-row:1!important; width:366px!important; min-width:366px!important; max-width:366px!important; }
            html[data-slf-design="fm2026"] #globalcontent .team-body.team_general_content.slf-team4-championship-layout > .team-content { grid-column:2!important; grid-row:1!important; min-width:0!important; }
            html[data-slf-design="fm2026"] #globalcontent .team-body.team_general_content.slf-team4-championship-layout > #${PANEL_ID} { position:static!important; grid-column:1 / -1!important; grid-row:2!important; justify-self:end!important; width:min(320px,100%)!important; max-width:320px!important; min-width:0!important; margin:0!important; }
            html[data-slf-design="fm2026"] #globalcontent .team-body.team_general_content.slf-team4-championship-layout.${EXTERNAL_CLASS} > #${PANEL_ID} { position:absolute!important; top:0!important; left:calc(100% + ${EXTERNAL_GAP}px)!important; grid-column:auto!important; grid-row:auto!important; justify-self:auto!important; width:${EXTERNAL_WIDTH}px!important; max-width:${EXTERNAL_WIDTH}px!important; min-width:${EXTERNAL_WIDTH}px!important; }
            #${PANEL_ID} { flex:0 0 300px; width:300px; box-sizing:border-box; padding:8px; border:1px solid #555; border-radius:6px; background:#181818; color:#ddd; box-shadow:0 2px 10px rgba(0,0,0,.35); font:11px Verdana,Arial,sans-serif; }
            #${PANEL_ID} .slf-champ-title { margin-bottom:7px; text-align:center; line-height:1.35; }
            #${PANEL_ID} .slf-champ-title a { color:#9cff57; font-weight:700; text-decoration:none; }
            #${PANEL_ID} .slf-champ-season { color:#aaa; font-size:10px; }
            #${PANEL_ID} table { width:100%; border-collapse:collapse; table-layout:fixed; }
            #${PANEL_ID} th, #${PANEL_ID} td { padding:3px 2px; border-bottom:1px solid #383838; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
            #${PANEL_ID} th:nth-child(2), #${PANEL_ID} td:nth-child(2) { text-align:left; width:58%; }
            #${PANEL_ID} tr.slf-active-team { background:#34451f; color:#fff; font-weight:700; }
            #${PANEL_ID} .slf-champ-state { padding:12px 5px; text-align:center; color:#aaa; line-height:1.4; }
        `;
        document.head.appendChild(style);
    }

    function syncPanelPlacement(panel, layout) {
        if (!panel || layout?.mode !== 'fm2026-roster-side' || panel.dataset.slfRosterSideActive === '0') return;
        const contentRoot = layout.host.closest('.content-ui__wrapper');
        const hostRect = layout.host.getBoundingClientRect();
        const viewportRight = document.documentElement.clientWidth || window.innerWidth || 0;
        const availableRight = Math.max(0, viewportRight - hostRect.right);
        const external = matchMedia('(min-width: 1280px)').matches
            && availableRight >= EXTERNAL_WIDTH + EXTERNAL_GAP + 8;
        layout.host.classList.toggle(EXTERNAL_CLASS, external);
        contentRoot?.classList.toggle(OVERFLOW_CLASS, external);
        panel.dataset.slfTeamPlacement = external ? 'external-right' : 'below-content';
    }

    function installPlacementController(panel, layout) {
        if (!panel || layout?.mode !== 'fm2026-roster-side' || panel.dataset.slfPlacementController === '1') return;
        panel.dataset.slfPlacementController = '1';
        let frame = 0;
        const schedule = () => {
            if (frame) cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                frame = 0;
                syncPanelPlacement(panel, layout);
            });
        };
        window.addEventListener('resize', schedule, { passive:true });
        if (typeof ResizeObserver === 'function') {
            const observer = new ResizeObserver(schedule);
            observer.observe(layout.host);
            panel._slfPlacementObserver = observer;
        }
        schedule();
    }

    function escapeHtml(value) {
        return String(value || '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
    }

    function ensurePanel(context) {
        ensureStyle();
        const layout = resolvePageLayout();
        if (!layout) return null;

        let panel = document.getElementById(PANEL_ID);

        if (layout.mode === 'fm2026-roster-side') {
            if (!panel) {
                panel = document.createElement('aside');
                panel.id = PANEL_ID;
            }
            if (panel.parentElement !== layout.host) layout.host.appendChild(panel);
            // team_general_content is plugin-added on .team-body in this mode; remember that
            // so deactivation can drop it again without touching site-native classes.
            if (!layout.host.classList.contains('team_general_content')) layout.host.dataset.slfChampGenericContent = '1';
            installPlacementController(panel, layout);
            installSubtabObserver(panel, layout);
            applyLayoutState(panel);
        } else {
            layout.host.classList.add('slf-team4-championship-layout');
            if (!panel) {
                panel = document.createElement('aside');
                panel.id = PANEL_ID;
                layout.general.insertAdjacentElement('afterend', panel);
            }
        }

        panel.dataset.slfTeamLayout = layout.mode;
        panel.innerHTML = `<div class="slf-champ-title"><a href="${escapeHtml(context.url.pathname + context.url.search)}">${escapeHtml(context.title)}</a></div><div class="slf-champ-state">Загрузка…</div>`;
        return panel;
    }

    function render(panel, context, data) {
        const rows = data.rows.map(row => `<tr class="${row.active ? 'slf-active-team' : ''}"><td>${escapeHtml(row.position)}</td><td title="${escapeHtml(row.teamName)}">${escapeHtml(row.teamName)}</td><td>${escapeHtml(row.played)}</td><td>${escapeHtml(row.points)}</td></tr>`).join('');
        panel.innerHTML = `<div class="slf-champ-title"><a href="${escapeHtml(context.url.pathname + context.url.search)}">${escapeHtml(context.title)}</a>${data.season ? `<div class="slf-champ-season">${escapeHtml(data.season)}</div>` : ''}</div><table><thead><tr><th>№</th><th>Команда</th><th>И</th><th>О</th></tr></thead><tbody>${rows}</tbody></table>`;
    }

    async function start() {
        if (!isTeam4MainPage() || !matchMedia('(min-width: 1280px)').matches || document.getElementById(PANEL_ID)) return;
        // #385 (team4-championship-table-swap) уже переделал страницу под новую вёрстку:
        // championship карточка под составом, сервисные карточки в правой колонке,
        // legacy-панель удалена. Не пересоздаём её повторно.
        if (document.documentElement.dataset.slfTeam4ChampionshipSwap === '1') return;
        const context = getChampionshipContext();
        if (!context) return;
        const panel = ensurePanel(context);
        if (!panel) return;
        try {
            const response = await fetch(context.url.href, { credentials:'include', cache:'no-store' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
            render(panel, context, parseTableDocument(doc, getActiveTeam()));
        } catch (error) {
            console.warn('[SLF Team4 Championship Table] failed', error);
            panel.innerHTML = `<div class="slf-champ-title"><a href="${escapeHtml(context.url.pathname + context.url.search)}">${escapeHtml(context.title)}</a></div><div class="slf-champ-state">Таблица чемпионата недоступна.</div>`;
        }
    }

    start();
})();
