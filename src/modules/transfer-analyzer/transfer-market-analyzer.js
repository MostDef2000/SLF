// 14. Transfer Market Analyzer — FMX market adapter (FS-525)
// ============================================================

const TransferMarketAnalyzer = {
    // Live-only parallel analysis run guard (dissolved from compact-MKT).
    slfLiveAnalysisRunning: false,
    slfLiveAnalysisRunId: 0,

    start() {
        if (!this.isPage()) return;

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.mount());
        } else {
            this.mount();
        }

        window.addEventListener('load', () => this.mount());
        setTimeout(() => this.mount(), 800);
        setTimeout(() => this.mount(), 2000);
        setTimeout(() => this.mount(), 4000);
    },


    mount() {
        if (!this.isPage()) return;

        debugLog('[SLF Transfer Analyzer] mount on transfers.php');

        this.addToolbar();
    },


    getCfg() {
        return CONFIG.TRANSFER_ANALYZER || {};
    },


    normalizeText(value) {
        return String(value || '')
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    },


    normalizeLower(value) {
        return this.normalizeText(value).toLowerCase();
    },


    addToolbar() {
        if (document.getElementById('slf-transfer-analyzer-toolbar')) return;

        const root = this.findTransferTable();

        if (!root || !root.parentNode) {
            console.warn('[SLF Transfer Analyzer] transfer table not found');
            return;
        }

        const toolbar = document.createElement('div');
        toolbar.id = 'slf-transfer-analyzer-toolbar';
        toolbar.style.cssText = `
            margin:8px 0;
            padding:8px;
            background:#181818;
            border:1px solid #444;
            border-radius:5px;
            color:#ddd;
            font-size:12px;
            display:flex;
            gap:8px;
            align-items:center;
            flex-wrap:wrap;
        `;

        toolbar.innerHTML = `
            <b style="color:#7cff7c;">SLF Transfer Analyzer</b> <span style="color:#888;">2-row compact</span>
            <button id="slf-transfer-analyze-visible" title="Live-анализ видимых строк: параллельно догружает TM/SLF данные без persistent cache.">Анализировать видимых</button>
            <button id="slf-transfer-sort-score" title="Сортировка по общей оценке анализатора: зелёные маркеры и сильные SLF/TM сигналы выше, красные риски ниже. Retired/skip всегда просаживают score.">★ score ↓</button>
            <button id="slf-transfer-sort-delta" title="Сортировка по разнице alter.php: ИТОГ минус текущий скилл. Чем больше плюс, тем выше игрок.">SLF Δ ↓</button>
            <button id="slf-transfer-sort-min" title="Сортировка по % минут в текущем сезоне SLF alter.php. Сначала игроки, которые реально играют сейчас.">min% ↓</button>
            <button id="slf-transfer-sort-tm-desc" title="Сортировка по актуальной TM-стоимости от дорогих к дешёвым. Для Retired берётся 0 как текущая ценность, старая цена остаётся только справкой.">TM € ↓</button>
            <button id="slf-transfer-reset-order" title="Вернуть исходный порядок строк на странице.">Сброс порядка</button>
            <button id="slf-transfer-clear-cache" title="Очистить TM + SLF alter cache. После этого анализ заново пройдёт игроков на странице.">Сброс cache</button>
            <span id="slf-transfer-status" style="color:#aaa;"></span>
        `;

        root.parentNode.insertBefore(toolbar, root);

        document.getElementById('slf-transfer-analyze-visible').onclick = () => this.analyzeVisibleRows();
        document.getElementById('slf-transfer-sort-score').onclick = () => this.sortByDataset('slfAnalyzerScore', 'desc', 'score');
        document.getElementById('slf-transfer-sort-delta').onclick = () => this.sortByDataset('slfSkillDelta', 'desc', 'SLF Δ');
        document.getElementById('slf-transfer-sort-min').onclick = () => this.sortByDataset('slfMinutesPct', 'desc', 'min%');
        document.getElementById('slf-transfer-sort-tm-desc').onclick = () => this.sortByTmValue('desc');
        document.getElementById('slf-transfer-reset-order').onclick = () => this.resetOrder();
        document.getElementById('slf-transfer-clear-cache').onclick = () => {
            TMEnrichmentLayer.clearCache();
            SLFAlterLayer.clearCache();
            try {
                localStorage.removeItem('slf_transfer_analysis_row_cache_v1');
            } catch (e) {
                // Legacy key removal is best-effort; live layers already cleared.
            }
            this.setStatus('TM/SLF/analysis cache очищен.');
        };

        this.setStatus('Готов к анализу.');
    },


    parseRow(rowEl, index) {
        if (!rowEl || typeof rowEl.querySelector !== 'function') return null;

        const text = this.normalizeText(rowEl.textContent || '');
        if (!text) return null;

        const col = name => rowEl.querySelector(`[data-col="${name}"]`);
        const colText = name => this.normalizeText(col(name)?.textContent || '');
        const buildUrl = path => typeof buildSlfUrl === 'function'
            ? buildSlfUrl(path)
            : path;

        const playerLink = typeof this.findPlayerLinkInRow === 'function'
            ? this.findPlayerLinkInRow(rowEl)
            : null;

        let playerId = playerLink
            ? this.playerIdFromHref(playerLink.getAttribute('href') || '')
            : '';

        if (!playerId) {
            const alterLink = col('real')?.querySelector('a[href*="alter.php"]');
            if (alterLink) playerId = this.playerIdFromHref(alterLink.getAttribute('href') || '');
        }

        if (!playerId) return null;

        const playerUrl = buildUrl(`/player.php?action=view&id=${encodeURIComponent(playerId)}`);

        // Transfer identity: row id `tl-<id>` cross-checked with the
        // actions-cell goto link (`transfer_id`).
        const rowTransferId = (/^tl-(\d+)$/.exec(String(rowEl.id || '')) || [])[1] || '';
        const detailAnchor = col('actions')?.querySelector('a.fmx-goto') || null;
        const hrefTransferId = detailAnchor
            ? this.transferIdFromHref(detailAnchor.getAttribute('href') || '')
            : '';
        const transferId = rowTransferId || hrefTransferId || '';
        if (rowTransferId && hrefTransferId && rowTransferId !== hrefTransferId &&
            typeof debugLog === 'function') {
            debugLog('[SLF Transfer Analyzer] transfer id mismatch, canonicalizing to row id', {
                rowTransferId,
                hrefTransferId
            });
        }
        // Canonical URL always from the verified id, never the raw anchor href.
        const transferDetailUrl = transferId
            ? buildUrl(`/transfers.php?action=view&transfer_id=${encodeURIComponent(transferId)}`)
            : '';

        // Name: anchor .wide_format, then .mobile_format, then anchor
        // text, then the [data-col="name"] cell text (minus .flags/img
        // and the .fmx-today/.fmx-pin decorations, which live in sibling
        // .wide_format spans on live rows).
        // Parsed independently of anchor presence so the alter-link
        // fallback ([data-col="real"]) still yields a name. NEVER the
        // anchor title (it is the club on FMX rows).
        let name = '';
        if (playerLink) {
            name = this.cleanPlayerName(
                this.normalizeText(playerLink.querySelector('.wide_format')?.textContent || '') ||
                this.normalizeText(playerLink.querySelector('.mobile_format')?.textContent || '') ||
                this.normalizeText(playerLink.textContent || '')
            );
        }
        if (!name) {
            const nameCell = col('name');
            let cellText = '';
            if (nameCell && typeof nameCell.cloneNode === 'function') {
                const clone = nameCell.cloneNode(true);
                clone.querySelectorAll?.('.flags, img, .fmx-pin, .fxm-pin, .fmx-today').forEach(el => el.remove?.());
                const wideText = this.normalizeText(clone.querySelector?.('.wide_format')?.textContent || '');
                if (wideText) {
                    cellText = wideText;
                } else {
                    const mobileText = this.normalizeText(clone.querySelector?.('.mobile_format')?.textContent || '');
                    clone.querySelectorAll?.('.mobile_format').forEach(el => el.remove?.());
                    cellText = this.normalizeText(clone.textContent || '') || mobileText;
                }
            } else if (nameCell) {
                cellText = nameCell.textContent || '';
            }
            name = this.cleanPlayerName(this.normalizeText(cellText));
        }

        // Original index: captured once, never redefined by a re-parse
        // after sorting has moved the row in the DOM.
        let storedOriginalIndex = null;
        if (rowEl.__slfOriginalIndexOnce != null &&
            Number.isFinite(Number(rowEl.__slfOriginalIndexOnce))) {
            storedOriginalIndex = Number(rowEl.__slfOriginalIndexOnce);
        } else if (rowEl.dataset && rowEl.dataset.slfOriginalIndex !== undefined &&
            rowEl.dataset.slfOriginalIndex !== '' &&
            Number.isFinite(Number(rowEl.dataset.slfOriginalIndex))) {
            storedOriginalIndex = Number(rowEl.dataset.slfOriginalIndex);
        }
        const originalIndex = storedOriginalIndex != null ? storedOriginalIndex : index;

        const posCell = col('pos');
        const positions = [];
        const addPositions = value => {
            for (const pos of this.parsePositions(value)) {
                if (!positions.includes(pos)) positions.push(pos);
            }
        };
        if (posCell) {
            posCell.querySelectorAll('b').forEach(el => addPositions(el.textContent || ''));
            posCell.querySelectorAll('.extra_position').forEach(el => addPositions(el.textContent || ''));
        } else {
            addPositions(colText('pos'));
        }

        const ageCell = col('age');
        const ageSpan = ageCell?.querySelector('span[title]');
        const age = this.parseNumber(ageSpan ? (ageSpan.textContent || '') : colText('age'));

        const talent = this.parseNumber(colText('talent'));

        const skillCell = col('skill');
        const scoutSkill = this.parseNumber(
            this.normalizeText(skillCell?.querySelector('.fmx-rating')?.textContent || '') ||
            colText('skill')
        );

        const potCell = col('pot');
        const potImg = potCell?.querySelector('img[src*="/potencial/"]') || null;
        const potLevelMatch = (potImg?.getAttribute('src') || '').match(/potencial\/(\d+)/);
        const potentialLevel = potLevelMatch ? Number(potLevelMatch[1]) : null;
        const potentialText = this.normalizeText(
            potCell?.querySelector('[title]')?.getAttribute('title') ||
            potImg?.getAttribute('title') ||
            ''
        );

        const club = this.normalizeText(
            col('club')?.querySelector('a')?.textContent || colText('club')
        );

        const priceInfo = this.parseTransferPriceCellInfo(rowEl);

        const betsCell = col('bets');
        const betsCountEl = betsCell?.querySelector('.fmx-bets__count') || null;
        const slfBids = this.parseNumber(
            betsCountEl ? (betsCountEl.textContent || '') : colText('bets')
        );

        const dateCell = col('date');
        const endDateText = this.normalizeText(
            dateCell?.querySelector('.wide_format')?.textContent || ''
        ) || this.normalizeText(dateCell?.textContent || '');

        const tmAnchor = col('tm')?.querySelector('a.fmx-tmv') ||
            col('tm')?.querySelector('a[href*="transfermarkt"]') || null;
        let tmUrl = '';
        if (tmAnchor) {
            try {
                const url = new URL(tmAnchor.getAttribute('href') || '', 'https://slf.fm');
                const host = url.hostname.toLowerCase();
                if ((host === 'transfermarkt.com' || host.endsWith('.transfermarkt.com')) &&
                    url.pathname.includes('/spieler/')) {
                    tmUrl = url.toString();
                }
            } catch (error) {
                tmUrl = '';
            }
        }
        const tmDisplayedValueEur = tmAnchor
            ? (this.parseMoney(tmAnchor.querySelector('.fmx-tmv__num')?.textContent || '') ||
               this.parseMoney(tmAnchor.getAttribute('title') || '') ||
               0)
            : 0;

        const row = {
            rowEl,
            originalIndex,
            playerId: String(playerId),
            playerUrl,
            transferId,
            transferDetailUrl,

            name,
            positions: positions.slice(0, 3),

            age,
            talent,
            potentialLevel,
            potentialText,
            scoutSkill,
            club,

            slfPriceText: priceInfo.priceText,
            slfPriceCellText: priceInfo.rawText,
            slfPrice: priceInfo.currentPrice,
            slfSecondaryPriceText: priceInfo.secondaryPriceText,
            slfSecondaryPrice: priceInfo.secondaryPrice,
            nominalRatio: priceInfo.nominalRatio,
            nominalBase: priceInfo.nominalBase,
            slfPriceSource: priceInfo.source,
            slfPriceCellIndex: priceInfo.cellIndex,
            slfBids,
            endDateText,

            tmUrl,
            tmDisplayedValueEur,
            tmProfile: null,
            tmValueEur: 0,
            slfAlter: null
        };

        rowEl.__slfOriginalIndexOnce = originalIndex;
        if (rowEl.dataset) {
            if (rowEl.dataset.slfOriginalIndex === undefined || rowEl.dataset.slfOriginalIndex === '') {
                rowEl.dataset.slfOriginalIndex = String(originalIndex);
            }
            rowEl.dataset.slfPlayerId = row.playerId;
        }

        return row;
    },


    parsePositions(value) {
        const text = this.normalizeText(value);
        const matches = text.match(/\b(GK|LD|CD|RD|DM|CM|AM|LM|RM|LW|RW|ST)\b/gi);

        if (!matches) return [];

        return [...new Set(matches.map(x => x.toUpperCase()))].slice(0, 3);
    },


    parseNumber(value) {
        const m = String(value || '').match(/-?\d+(?:[.,]\d+)?/);

        if (!m) return null;

        const n = Number(m[0].replace(',', '.'));

        return Number.isFinite(n) ? n : null;
    },


    setStatus(text) {
        const el = document.getElementById('slf-transfer-status');
        if (el) el.textContent = text || '';
    },


    async analyzeVisibleRows() {
        if (this.slfLiveAnalysisRunning) {
            this.setStatus('Live анализ уже выполняется. Дождись завершения текущего прохода.');
            return;
        }

        const runId = Number(this.slfLiveAnalysisRunId || 0) + 1;
        this.slfLiveAnalysisRunId = runId;
        this.slfLiveAnalysisRunning = true;
        const analyzeButton = document.getElementById('slf-transfer-analyze-visible');
        const originalAnalyzeButtonText = analyzeButton ? analyzeButton.textContent : '';
        if (analyzeButton) {
            analyzeButton.disabled = true;
            analyzeButton.textContent = 'Анализ идет...';
        }

        const isCurrentRun = () => this.slfLiveAnalysisRunId === runId;
        let analyzed = 0;
        let errors = 0;

        try {
            const rows = this.parseVisibleRows?.() || [];
            if (!rows.length) {
                this.setStatus('Игроки не найдены.');
                return;
            }

            const concurrency = 3;
            const runMemory = new Map();
            let done = 0;
            const total = rows.length;
            const loadPlayerData = row => {
                const playerId = String(row?.playerId || '').trim();
                if (!playerId) return Promise.resolve({ tmResult: null, slfAlter: null, tmError: null, slfError: null });
                if (!runMemory.has(playerId)) {
                    runMemory.set(playerId, Promise.allSettled([
                        TMEnrichmentLayer.getBySlfPlayerId(playerId),
                        SLFAlterLayer.getByPlayerId(playerId)
                    ]).then(([tmSettled, slfSettled]) => ({
                        tmResult: tmSettled.status === 'fulfilled' ? tmSettled.value : null,
                        slfAlter: slfSettled.status === 'fulfilled' ? slfSettled.value : null,
                        tmError: tmSettled.status === 'rejected' ? tmSettled.reason : null,
                        slfError: slfSettled.status === 'rejected' ? slfSettled.reason : null
                    })));
                }
                return runMemory.get(playerId);
            };

            const analyzeOne = async row => {
                if (!isCurrentRun()) return;
                this.renderLoadingBadge?.(row);
                try {
                    const result = await loadPlayerData(row);
                    if (!isCurrentRun()) return;
                    const tmResult = result.tmResult || { playerId: row.playerId, slfUrl: row.playerUrl, tmUrl: '', tmProfile: null, error: result.tmError ? 'tm_failed' : 'empty_enrichment' };
                    const slfAlter = result.slfAlter || null;
                    row.tmUrl = tmResult.tmUrl || row.tmUrl || '';
                    row.tmProfile = tmResult.tmProfile || null;
                    row.tmValueEur = row.tmProfile?.marketValueEur || row.tmProfile?.lastKnownMarketValueEur || 0;
                    row.slfAlter = slfAlter;
                    this.renderRowBadge?.(row, tmResult, slfAlter);
                    analyzed++;
                } catch (error) {
                    errors++;
                    console.error('[SLF Transfer Analyzer] row failed', row, error);
                    if (isCurrentRun()) this.renderErrorBadge?.(row, error);
                } finally {
                    done++;
                    if (isCurrentRun() && (done === total || done % 3 === 0)) this.setStatus(`Live ${done}/${total}: analyzed ${analyzed}, errors ${errors}`);
                }
            };

            const mapLimit = async (items, limit, worker) => {
                let cursor = 0;
                const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
                    while (cursor < items.length && isCurrentRun()) await worker(items[cursor++]);
                });
                await Promise.all(workers);
            };

            this.setStatus(`Live анализ: ${total} игроков, parallel ${concurrency}...`);
            await mapLimit(rows, concurrency, analyzeOne);

            if (isCurrentRun()) {
                if (typeof this.refreshVisibleRankBadges === 'function') this.refreshVisibleRankBadges();
                this.setStatus(`Готово live: ${total} игроков · analyzed ${analyzed} · errors ${errors}`);
            }
        } finally {
            this.slfLiveAnalysisRunning = false;
            if (analyzeButton) {
                analyzeButton.disabled = false;
                analyzeButton.textContent = originalAnalyzeButtonText || 'Анализировать видимых';
            }
        }
    },



    escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#039;');
    }
};

// ============================================================
