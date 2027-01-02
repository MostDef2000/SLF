// 13. SLF Alter Layer
// ============================================================

const SLFAlterLayer = {
    // Live-only: in-memory dedupe within the session, never persisted.
    memoryCache: new Map(),

    clearCache() {
        this.memoryCache.clear();
    },

    peekByPlayerId(playerId) {
        const id = String(playerId || '').trim();
        if (!id) return null;

        return this.memoryCache.get(`alter:${id}`) || null;
    },

    normalizeText(value) {
        return String(value || '')
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    },

    toNumber(value) {
        const m = String(value || '')
            .replace(',', '.')
            .match(/-?\d+(?:\.\d+)?/);

        if (!m) return null;

        const n = Number(m[0]);

        return Number.isFinite(n) ? n : null;
    },

    async fetchAlterHtml(playerId) {
        const id = String(playerId || '').trim();

        if (!id) throw new Error('empty_player_id');

        const url = buildSlfUrl(`/alter.php?id=${encodeURIComponent(id)}`);
        const response = await fetch(url, {
            credentials: 'include',
            cache: 'no-store'
        });

        if (!response.ok) {
            throw new Error(`alter_http_${response.status}`);
        }

        return {
            url,
            html: await response.text()
        };
    },

    async getByPlayerId(playerId) {
        const id = String(playerId || '').trim();

        if (!id) return null;

        const key = `alter:${id}`;
        const cached = this.peekByPlayerId(id);

        if (cached) return cached;

        const { url, html } = await this.fetchAlterHtml(id);
        const parsed = this.parse(html, id, url);

        this.memoryCache.set(key, parsed);

        return parsed;
    },

    parse(html, playerId, url) {
        const doc = new DOMParser().parseFromString(html || '', 'text/html');

        const meta = this.parseMeta(doc);
        const skillData = this.parseScoutCard(doc);
        const cards = this.parseSeasonCards(doc);

        return this.buildAnalysis({
            playerId: String(playerId || ''),
            url,
            age: meta.age,
            talent: meta.talent,
            currentSkill: skillData.currentSkill ?? meta.currentSkill,
            seasonSkills: cards.seasonSkills,
            seasonSkill: skillData.seasonSkill,
            talentSkill: skillData.talentSkill,
            classSkill: skillData.classSkill,
            finalSkill: skillData.finalSkill,
            rows: cards.rows
        });
    },

    textOf(el) {
        return this.normalizeText(el?.textContent || '');
    },

    // fm2026 layout: age/talent/skill live in labelled `.alt-meta > span`
    // items with the value in a nested `b`.
    parseMeta(doc) {
        let age = null;
        let talent = null;
        let currentSkill = null;

        [...doc.querySelectorAll('.alt-meta > span')].forEach(span => {
            const text = this.textOf(span).toLowerCase();
            const bold = span.querySelector('b');
            const value = this.toNumber(bold?.textContent || '');

            if (text.includes('талант')) {
                if (value != null) talent = value;
                return;
            }

            if (text.includes('скилл')) {
                const title = String(span.getAttribute?.('title') || '');
                const m = title.match(/скаут-скилл\s*([0-9]+(?:[.,][0-9]+)?)/i);
                currentSkill = m ? Number(m[1].replace(',', '.')) : value;
                return;
            }

            if (value != null && /(года|лет|год)/.test(text)) {
                age = value;
            }
        });

        return { age, talent, currentSkill };
    },

    // fm2026 scout card: current skill on top, season aggregate, then the
    // talent-influence pairs (скилл / класс) and the final total.
    parseScoutCard(doc) {
        const currentSkill = this.toNumber(
            this.textOf(doc.querySelector('.alt-scout .alt-scout__top .alt-scout__v'))
        );
        const seasonSkill = this.toNumber(
            this.textOf(doc.querySelector('.alt-scout__sum:not(.alt-scout__sum--total) b'))
        );
        const finalSkill = this.toNumber(
            this.textOf(doc.querySelector('.alt-scout__sum--total b'))
        );

        let talentSkill = null;
        let classSkill = null;

        doc.querySelectorAll('.alt-scout .alt-sk').forEach(block => {
            [...block.querySelectorAll('.alt-sk__s')].forEach(labelEl => {
                let valueEl = labelEl.nextElementSibling;
                while (valueEl && !valueEl.classList?.contains('alt-sk__v')) {
                    if (valueEl.classList?.contains('alt-sk__s')) { valueEl = null; break; }
                    valueEl = valueEl.nextElementSibling;
                }
                // Base-only bars (no season data) never feed the components.
                if (!valueEl || valueEl.classList?.contains('alt-sk__v--base')) return;

                const label = this.textOf(labelEl).toLowerCase();
                const value = this.toNumber(valueEl.textContent || '');

                if (value == null) return;
                if (label === 'скилл') talentSkill = value;
                else if (label.includes('класс')) classSkill = value;
            });
        });

        return { currentSkill, seasonSkill, talentSkill, classSkill, finalSkill };
    },

    parsePair(text) {
        const m = String(text || '').match(/(\d+)\s*\/\s*(\d+)/);

        return {
            first: m ? Number(m[1]) : null,
            second: m ? Number(m[2]) : null
        };
    },

    // Card headings: `2025`, `2023/24` (actual/end year 2024), full-year
    // ranges `2023/2024` or `2023-2024`, optionally prefixed with «Сезон».
    parseSeasonHeading(text) {
        const clean = this.normalizeText(text);
        const isCurrent = /текущ/i.test(clean);

        const finish = (label, startYear, endYear) => ({
            label,
            startYear,
            endYear,
            actualYear: endYear,
            seasonYear: endYear,
            isCurrent
        });

        let m = clean.match(/(\d{4})\s*(?:\/|-|\u2013|\u2014)\s*(\d{4})/);
        if (m) return finish(`Сезон ${m[1]}/${m[2]}`, Number(m[1]), Number(m[2]));

        m = clean.match(/(\d{4})\s*\/\s*(\d{2})(?!\d)/);
        if (m) {
            const startYear = Number(m[1]);
            let endYear = Math.floor(startYear / 100) * 100 + Number(m[2]);
            if (endYear <= startYear) endYear += 100;
            return finish(`Сезон ${m[1]}/${m[2]}`, startYear, endYear);
        }

        m = clean.match(/(\d{4})/);
        if (m) return finish(`Сезон ${m[1]}`, Number(m[1]), Number(m[1]));

        return null;
    },

    parseMinutesPct(pctEl) {
        if (!pctEl) return null;

        const title = String(pctEl.getAttribute?.('title') || '');
        const m = title.match(/доля минут сезона:\s*([0-9]+(?:[.,][0-9]+)?)\s*%/i);
        if (m) return Number(m[1].replace(',', '.'));

        // Fallback: displayed percentage only (never the 50% threshold
        // explained in the title).
        const shown = this.textOf(pctEl);
        return /%/.test(shown) ? this.toNumber(shown) : null;
    },

    parseSeasonRow(rowEl, season) {
        const cells = [...rowEl.children];
        const gamesIdx = cells.findIndex(el => el.classList?.contains('alt-g'));
        const pctIdx = cells.findIndex(el => el.classList?.contains('alt-pct'));
        const cellText = idx => (idx >= 0 && cells[idx]) ? this.textOf(cells[idx]) : '';

        const games = this.parsePair(cellText(gamesIdx));
        // VIP pair `2/152`: first = comparable base talent, second = league
        // skill. `.alt-lvl` is the literal division and must not replace it.
        const vip = this.parsePair(this.textOf(rowEl.querySelector('.alt-lg .alt-ts')));

        const leagueLink = [...rowEl.querySelectorAll('.alt-lg a')]
            .find(a => !a.classList?.contains('alt-tbl') && this.textOf(a));

        const row = {
            season: season?.actualYear ?? null,
            seasonLabel: season?.label || '',
            seasonActualYear: season?.actualYear ?? null,
            seasonStartYear: season?.startYear ?? null,
            seasonEndYear: season?.endYear ?? null,
            isCurrentSeason: season?.isCurrent === true,
            rawCells: cells.map(el => this.textOf(el)),
            rowText: cells.map(el => this.textOf(el)).join(' | '),

            leagueText: leagueLink ? this.textOf(leagueLink) : '',
            leagueLevel: vip.first,
            leagueSkill: vip.second,

            teamText: this.textOf(rowEl.querySelector('.alt-tm a')),

            gamesPlayed: games.first,
            gamesPossible: games.second,

            // Direct numeric cell after games; minutes is the numeric cell
            // before `.alt-pct` (the substitute-appearances column between
            // starts and minutes is skipped by anchoring on `.alt-pct`).
            starts: this.toNumber(cellText(gamesIdx + 1)),
            minutes: this.toNumber(cellText(pctIdx - 1)),
            minutesPct: this.parseMinutesPct(cells[pctIdx]),

            goals: this.toNumber(cellText(pctIdx + 1)),
            assists: this.toNumber(cellText(pctIdx + 2))
        };

        if (!row.leagueText && row.gamesPlayed == null && row.minutesPct == null) return null;

        return row;
    },

    // fm2026 season cards: heading chip carries the season skill when the
    // season is in the skill («в скилле N»); «не в скилле» cards and the
    // aggregate `.alt-sum` row are excluded from rows/skill lists.
    parseSeasonCards(doc) {
        const seasonSkills = [];
        const rows = [];

        doc.querySelectorAll('.alt-car').forEach(card => {
            const titleEl = card.querySelector('.alt-sh .mint-card__title');
            if (!titleEl) return;

            const headingClone = titleEl.cloneNode(true);
            headingClone.querySelectorAll('.mint-chip').forEach(chip => chip.remove());
            const headingText = this.textOf(headingClone);

            const season = this.parseSeasonHeading(
                /текущ/i.test(this.textOf(card.querySelector('.alt-sh')))
                    ? `${headingText} текущий`
                    : headingText
            );
            if (!season) return;

            const chipText = this.textOf(titleEl.querySelector('.mint-chip'));
            const chipMatch = !/не в скилле/i.test(chipText)
                ? chipText.match(/в скилле\s*([0-9]+(?:[.,][0-9]+)?)/i)
                : null;
            if (chipMatch) {
                seasonSkills.push({
                    season: headingText,
                    skill: Number(chipMatch[1].replace(',', '.'))
                });
            }

            card.querySelectorAll('.mint-table.alt-st-t > .mint-row:not(.alt-sum)')
                .forEach(rowEl => {
                    const row = this.parseSeasonRow(rowEl, season);
                    if (row) rows.push(row);
                });
        });

        return { seasonSkills, rows };
    },

    getPracticeStatus(age, minutes) {
        const ageNumber = Number(age || 0);
        const minuteNumber = Number(minutes || 0);

        if (minuteNumber <= 0) {
            return {
                label: 'Не играет',
                level: 'risk',
                score: -3
            };
        }

        if (ageNumber <= 18) {
            if (minuteNumber >= 500) return { label: 'Практика', level: 'good', score: 4 };
            if (minuteNumber >= 300) return { label: 'Эпизодически', level: 'watch', score: 1 };
            return { label: 'Не играет', level: 'risk', score: -2 };
        }

        if (ageNumber <= 20) {
            if (minuteNumber >= 1200) return { label: 'Практика', level: 'good', score: 4 };
            if (minuteNumber >= 500) return { label: 'Эпизодически', level: 'watch', score: 1 };
            return { label: 'Не играет', level: 'risk', score: -2 };
        }

        if (ageNumber <= 22) {
            if (minuteNumber >= 1800) return { label: 'Практика', level: 'good', score: 4 };
            if (minuteNumber >= 900) return { label: 'Ротация', level: 'normal', score: 2 };
            if (minuteNumber >= 300) return { label: 'Эпизодически', level: 'watch', score: 1 };
            return { label: 'Не играет', level: 'risk', score: -2 };
        }

        if (minuteNumber >= 2500) return { label: 'Основа', level: 'good', score: 4 };
        if (minuteNumber >= 900) return { label: 'Ротация', level: 'normal', score: 2 };
        if (minuteNumber >= 300) return { label: 'Эпизодически', level: 'watch', score: 1 };
        return { label: 'Не играет', level: 'risk', score: -2 };
    },

    sumMinutes(rows) {
        return (rows || []).reduce((sum, row) => sum + Number(row?.minutes || 0), 0);
    },

    buildAnalysis(data) {
        const eligiblePct = CONFIG.TRANSFER_ANALYZER?.slfAlter?.eligibleMinutesPct || 40;
        const rows = Array.isArray(data.rows) ? data.rows : [];
        const calendarYear = new Date().getFullYear();

        const statRows = rows.filter(row =>
            row &&
            row.seasonActualYear &&
            row.minutes != null
        );

        const validRows = rows.filter(row =>
            row &&
            row.season &&
            row.gamesPossible != null &&
            row.minutesPct != null
        );

        const leagueRows = validRows.filter(row =>
            row.leagueLevel != null &&
            row.leagueSkill != null
        );

        const markedCurrentAllRows = statRows.filter(row => row.isCurrentSeason === true);
        const fallbackCurrentAllRows = markedCurrentAllRows.length
            ? []
            : statRows.filter(row => Number(row.seasonActualYear || row.season || 0) === calendarYear);
        const currentSeasonRows = markedCurrentAllRows.length ? markedCurrentAllRows : fallbackCurrentAllRows;

        const currentSeasonYear = currentSeasonRows.length
            ? Number(currentSeasonRows[0].seasonActualYear || currentSeasonRows[0].season || 0)
            : null;

        const currentSeasonLabel = currentSeasonRows[0]?.seasonLabel || '';

        const markedCurrentLeagueRows = leagueRows.filter(row =>
            currentSeasonYear && Number(row.seasonActualYear || row.season || 0) === currentSeasonYear
        );

        const currentRow = this.pickBestRow(markedCurrentLeagueRows);
        const currentSeasonMinutes = currentSeasonRows.length ? this.sumMinutes(currentSeasonRows) : 0;
        const practiceStatus = this.getPracticeStatus(data.age, currentSeasonMinutes);

        const eligibleRows = leagueRows.filter(row => Number(row.minutesPct || 0) >= eligiblePct);
        const currentEligibleRows = eligibleRows.filter(row =>
            currentSeasonYear && Number(row.seasonActualYear || row.season || 0) === currentSeasonYear
        );
        const pastEligibleRows = eligibleRows.filter(row =>
            !currentSeasonYear || Number(row.seasonActualYear || row.season || 0) !== currentSeasonYear
        );

        const bestEligibleRow = this.pickBestRow(eligibleRows);
        const currentEligibleRow = this.pickBestRow(currentEligibleRows);
        const pastEligibleRow = this.pickBestRow(pastEligibleRows);

        const talent = Number(data.talent || 0);
        const currentSkill = Number(data.currentSkill || 0);
        const finalSkill = data.finalSkill != null ? Number(data.finalSkill) : null;

        const talentUpgradeRows = eligibleRows.filter(row =>
            talent &&
            row.leagueLevel != null &&
            Number(row.leagueLevel) > talent
        );

        const currentTalentUpgradeRow = this.pickBestRow(
            talentUpgradeRows.filter(row =>
                currentSeasonYear && Number(row.seasonActualYear || row.season || 0) === currentSeasonYear
            )
        );

        const pastTalentUpgradeRow = this.pickBestRow(
            talentUpgradeRows.filter(row =>
                !currentSeasonYear || Number(row.seasonActualYear || row.season || 0) !== currentSeasonYear
            )
        );

        const talentUpgradeRow = currentTalentUpgradeRow || pastTalentUpgradeRow || null;

        const lastSeasonYear = statRows.length
            ? Math.max(...statRows.map(row => Number(row.seasonActualYear || row.season || 0)))
            : null;

        const activeRows = statRows.filter(row => Number(row.minutes || 0) > 0);
        const lastActiveSeasonActualYear = activeRows.length
            ? Math.max(...activeRows.map(row => Number(row.seasonActualYear || row.season || 0)))
            : null;
        const lastActiveSeasonRows = lastActiveSeasonActualYear
            ? activeRows.filter(row => Number(row.seasonActualYear || row.season || 0) === lastActiveSeasonActualYear)
            : [];
        const lastActiveSeasonLabel = lastActiveSeasonRows[0]?.seasonLabel || '';
        const lastActiveSeasonMinutes = this.sumMinutes(lastActiveSeasonRows);

        const hasCurrentSeason = currentSeasonRows.length > 0;
        const isCurrentSeasonActive = currentSeasonMinutes > 0;

        const skillDelta = finalSkill != null && currentSkill
            ? finalSkill - currentSkill
            : null;

        return {
            playerId: data.playerId,
            url: data.url,

            currentSeasonYear,
            currentSeasonLabel,
            currentSeasonMinutes,
            practiceStatus,
            lastSeasonYear,
            lastActiveSeasonLabel,
            lastActiveSeasonActualYear,
            lastActiveSeasonMinutes,
            hasCurrentSeason,
            isCurrentSeasonActive,
            staleActivity: !hasCurrentSeason || currentSeasonMinutes <= 0,

            age: data.age,
            talent: data.talent,
            currentSkill: data.currentSkill,
            finalSkill,
            skillDelta,
            seasonSkill: data.seasonSkill,
            talentSkill: data.talentSkill,
            classSkill: data.classSkill,
            seasonSkills: data.seasonSkills || [],

            rows: validRows,
            leagueRows,
            currentRow,
            bestEligibleRow,
            currentEligibleRow,
            pastEligibleRow,

            hasCurrent40: !!currentEligibleRow,
            hasPast40: !!pastEligibleRow,

            talentUpgradeEligible: !!talentUpgradeRow,
            talentUpgradeRow,
            currentTalentUpgradeRow,
            pastTalentUpgradeRow,

            leagueAboveSkill: !!currentRow &&
                currentSkill &&
                Number(currentRow.leagueSkill || 0) > Number(currentSkill)
        };
    },

    pickBestRow(rows) {
        const list = Array.isArray(rows) ? rows.filter(Boolean) : [];

        if (!list.length) return null;

        return list.slice().sort((a, b) => {
            return Number(b.seasonActualYear || b.season || 0) - Number(a.seasonActualYear || a.season || 0) ||
                Number(b.minutesPct || 0) - Number(a.minutesPct || 0) ||
                Number(b.leagueSkill || 0) - Number(a.leagueSkill || 0) ||
                Number(b.gamesPlayed || 0) - Number(a.gamesPlayed || 0);
        })[0];
    },

    formatSkill(value) {
        if (value == null || !Number.isFinite(Number(value))) return '?';

        const n = Number(value);

        return Number.isInteger(n) ? String(n) : n.toFixed(2);
    },

    formatDelta(value) {
        if (value == null || !Number.isFinite(Number(value))) return '';

        const n = Number(value);
        const sign = n >= 0 ? '+' : '';

        return `${sign}${n.toFixed(2)}`;
    }
};

// ============================================================
