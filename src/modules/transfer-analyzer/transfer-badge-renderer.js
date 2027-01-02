// Transfer Badge Renderer
// Part of the TransferMarketAnalyzer badge rendering subsystem (issue #275).
// Assigned onto the TransferMarketAnalyzer facade; behaviour unchanged.

if (typeof TransferMarketAnalyzer !== 'undefined' && TransferMarketAnalyzer) {
    TransferMarketAnalyzer.stage1BadgeRendererApplied = true;

    Object.assign(TransferMarketAnalyzer, {
    getOrCreateBadgeCell(row) {
        const rowEl = row?.rowEl;

        if (!rowEl) return null;

        const nameCell = rowEl.querySelector(':scope > [data-col="name"]') ||
            rowEl.querySelector('[data-col="name"]');

        if (!nameCell) return null;

        let box = nameCell.querySelector(':scope > .slf-transfer-analysis-badge') ||
            nameCell.querySelector('.slf-transfer-analysis-badge');

        if (!box) {
            box = document.createElement('span');
            box.className = 'slf-transfer-analysis-badge';
            box.style.cssText = `
                box-sizing:border-box;
                min-width:0;
                max-width:100%;
                width:auto;
                flex:1 1 100%;
                font-size:11px;
                line-height:1.12;
                padding:3px 5px;
                white-space:normal;
                position:relative;
                overflow:visible;
                display:flex;
                flex-wrap:wrap;
                align-items:flex-start;
                gap:3px 4px;
            `;
            nameCell.appendChild(box);
        }

        if (rowEl.classList) rowEl.classList.add('slf-transfer-row-analyzed');

        return box;
    },

    visibleFmxRows() {
        const root = typeof this.findTransferTable === 'function' ? this.findTransferTable() : null;
        if (!root) return [];

        if (typeof this.marketRowElements === 'function') {
            return this.marketRowElements(root);
        }

        return [...root.children].filter(el => el.classList &&
            el.classList.contains('fmx-row') && el.classList.contains('fmx-tmarket'));
    },

    ensureOriginalIndex(rowEl, fallbackIndex) {
        if (!rowEl || !rowEl.dataset) return null;

        if (rowEl.__slfOriginalIndexOnce != null) {
            rowEl.dataset.slfOriginalIndex = String(rowEl.__slfOriginalIndexOnce);
            return rowEl.__slfOriginalIndexOnce;
        }

        const existing = rowEl.dataset.slfOriginalIndex;
        const candidate = existing !== undefined && existing !== ''
            ? Number(existing)
            : Number(fallbackIndex);

        if (Number.isFinite(candidate)) {
            rowEl.__slfOriginalIndexOnce = candidate;
            rowEl.dataset.slfOriginalIndex = String(candidate);
            return candidate;
        }

        return null;
    },

    renderLoadingBadge(row) {
        const box = this.getOrCreateBadgeCell(row);

        if (!box) return;

        box.innerHTML = `<span style="color:#aaa;">TM/SLF анализ...</span>`;
    },

    renderErrorBadge(row, error) {
        const box = this.getOrCreateBadgeCell(row);

        if (!box) return;

        box.innerHTML = `
            <span style="color:#ff9f9f;">Ошибка анализа</span>
            <span style="color:#777;margin-left:4px;">${this.escapeHtml(String(error?.message || error || 'unknown'))}</span>
        `;
    },

    renderRowBadge(row, enriched, slfAlter) {
        const box = this.getOrCreateBadgeCell(row);

        if (!box) return;

        const profile = enriched?.tmProfile || null;
        const safeEnriched = enriched || {
            playerId: row.playerId,
            slfUrl: row.playerUrl,
            tmUrl: '',
            tmProfile: null,
            error: 'empty_enrichment'
        };

        const fallbackProfile = {
            marketValueEur: 0,
            transferHistory: [],
            youthClubs: [],
            rumors: [],
            currentClub: '',
            playerAgent: '',
            contractExpires: '',
            age: row.age,
            tmUrl: ''
        };

        const markers = this.buildMarkers(row, profile || fallbackProfile, slfAlter);

        const verdict = profile
            ? this.buildTransferVerdict(markers, profile, slfAlter)
            : {
                label: '⚪ LOW DATA',
                level: 'neutral',
                score: markers.reduce((sum, m) => sum + Number(m.score || 0), 0),
                reason: 'TM-профиль не найден, показаны только SLF-сигналы из cache/alter.php.'
            };

        this.writeRowSortMetrics(row, markers, verdict, slfAlter, profile);
        verdict.rank = this.computeVisibleScoreRank(row, verdict.score);
        if (row?.rowEl) {
            row.rowEl.__slfBadgeRenderContext = {
                row,
                profile: profile || fallbackProfile,
                fallbackProfile,
                slfAlter,
                markers,
                verdict
            };
        }

        const detailsHtml = this.buildDecisionDetailsHtml(row, profile || fallbackProfile, slfAlter, markers, verdict);
        const linksHtml = profile?.tmUrl
            ? `
                <span style="
                    display:inline-flex;
                    gap:4px;
                    align-items:center;
                    white-space:nowrap;
                    font-size:11px;
                    line-height:16px;
                    margin-left:2px;
                ">
                    <a href="${this.escapeHtml(profile.tmUrl)}" target="_blank" style="color:#8cf;">TM</a>
                </span>
            `
            : '';

        box.innerHTML = `
            <div class="slf-transfer-analysis-compact ta-cell" style="
                display:inline-flex;
                flex-direction:column;
                align-items:flex-start;
                gap:3px;
                width:auto;
                max-width:100%;
                box-sizing:border-box;
                overflow:visible;
                white-space:normal;
            ">
                ${this.renderSemanticAnalysisGroups(markers, linksHtml, detailsHtml, verdict)}
            </div>
        `;

        this.bindDetailsAutoClose();
        this.bindHtmlTooltipPortal(box);
        this.refreshVisibleRankBadges();
    },

    writeRowSortMetrics(row, markers, verdict, slfAlter, profile) {
        const tr = row?.rowEl;

        if (!tr || !tr.dataset) return;

        this.ensureOriginalIndex(tr, row?.originalIndex);
        if (row?.playerId) tr.dataset.slfPlayerId = String(row.playerId);
        tr.dataset.slfAnalyzerScore = String(Number(verdict?.score || 0));
        tr.dataset.slfSkillDelta = String(slfAlter?.skillDelta != null ? Number(slfAlter.skillDelta) : -9999);
        tr.dataset.slfMinutesPct = String(slfAlter?.currentRow?.minutesPct != null ? Number(slfAlter.currentRow.minutesPct) : -1);
        tr.dataset.slfTmValue = String(Number(profile?.marketValueEur || profile?.lastKnownMarketValueEur || 0));
    },

    computeVisibleScoreRank(row, score) {
        const tr = row?.rowEl;
        if (!tr) return null;
        const rows = this.visibleFmxRows()
            .filter(item => item.dataset && item.dataset.slfPlayerId && item.dataset.slfAnalyzerScore !== undefined)
            .map(item => ({ item, score: Number(item.dataset.slfAnalyzerScore || -999999999) }))
            .sort((a, b) => b.score - a.score ||
                Number(a.item.__slfOriginalIndexOnce ?? a.item.dataset.slfOriginalIndex ?? 999999999) -
                Number(b.item.__slfOriginalIndexOnce ?? b.item.dataset.slfOriginalIndex ?? 999999999));
        const index = rows.findIndex(item => item.item === tr);
        if (index >= 0) return index + 1;
        const better = rows.filter(item => Number(item.score) > Number(score || 0)).length;
        return better + 1;
    },

    refreshVisibleRankBadges() {
        const rows = this.visibleFmxRows()
            .filter(tr => tr.dataset && tr.dataset.slfPlayerId && tr.dataset.slfAnalyzerScore !== undefined)
            .map(tr => ({ tr, score: Number(tr.dataset.slfAnalyzerScore || -999999999) }))
            .sort((a, b) => b.score - a.score ||
                Number(a.tr.__slfOriginalIndexOnce ?? a.tr.dataset.slfOriginalIndex ?? 999999999) -
                Number(b.tr.__slfOriginalIndexOnce ?? b.tr.dataset.slfOriginalIndex ?? 999999999));
        rows.forEach((entry, index) => {
            const rank = index + 1;
            const chip = entry.tr.querySelector('.slf-transfer-verdict-chip[data-verdict-base]');
            const ctx = entry.tr.__slfBadgeRenderContext;

            if (ctx && typeof this.renderRankVerdictChip === 'function') {
                const verdict = Object.assign({}, ctx.verdict, { rank });
                ctx.verdict = verdict;

                if (chip) {
                    const tmp = document.createElement('span');
                    tmp.innerHTML = this.renderRankVerdictChip(verdict);
                    const newChip = tmp.firstElementChild;
                    if (newChip) chip.replaceWith(newChip);
                }

                const trigger = entry.tr.querySelector('.slf-transfer-decision-details-trigger');
                if (trigger && typeof this.buildDecisionDetailsHtml === 'function') {
                    const html = this.buildDecisionDetailsHtml(
                        ctx.row, ctx.profile || ctx.fallbackProfile, ctx.slfAlter, ctx.markers, verdict);
                    const tmp = document.createElement('span');
                    tmp.innerHTML = html;
                    const newTrigger = tmp.firstElementChild;
                    if (newTrigger) trigger.replaceWith(newTrigger);
                }
                return;
            }

            if (!chip) return;
            const base = chip.dataset.verdictBase || 'WATCH';
            const labelEl = chip.querySelector('.slf-transfer-verdict-label');
            if (labelEl) labelEl.textContent = `${base} #${rank}`;
            else if (chip.childNodes[0]) chip.childNodes[0].textContent = `${base} #${rank}`;
        });
    },

    cleanupStandaloneMarketNominalControls() {
        // Deprecated: standalone nominal/market controls are no longer rendered.
    },

    bindDetailsAutoClose() {
        if (window.__slf_transfer_details_autoclose) return;
        window.__slf_transfer_details_autoclose = true;

        const positionOpenDetails = details => {
            if (!details || !details.open) return;
            const summary = details.querySelector('summary');
            const popup = details.querySelector(':scope > div');
            if (!summary || !popup) return;

            const rect = summary.getBoundingClientRect();
            popup.style.position = 'fixed';
            popup.style.zIndex = '2147483647';
            popup.style.background = '#181818';
            popup.style.opacity = '1';
            popup.style.pointerEvents = 'auto';
            popup.style.maxWidth = 'min(720px, calc(100vw - 24px))';
            popup.style.maxHeight = 'min(520px, calc(100vh - 24px))';
            popup.style.overflow = 'auto';
            popup.style.right = 'auto';
            popup.style.bottom = 'auto';

            const popupWidth = Math.min(popup.offsetWidth || 620, window.innerWidth - 24);
            let left = Math.min(Math.max(12, rect.left), window.innerWidth - popupWidth - 12);
            let top = rect.bottom + 8;

            const popupHeight = Math.min(popup.offsetHeight || 360, window.innerHeight - 24);
            if (top + popupHeight > window.innerHeight - 12) {
                top = Math.max(12, rect.top - popupHeight - 8);
            }

            popup.style.left = `${left}px`;
            popup.style.top = `${top}px`;
        };

        const positionAllOpenDetails = () => {
            document.querySelectorAll('.slf-transfer-details[open]').forEach(positionOpenDetails);
        };

        window.addEventListener('scroll', positionAllOpenDetails, true);
        window.addEventListener('resize', positionAllOpenDetails, true);

        document.addEventListener('click', e => {
            const clickedDetails = e.target.closest?.('.slf-transfer-details') || null;

            document.querySelectorAll('.slf-transfer-details[open]').forEach(details => {
                if (clickedDetails !== details) {
                    details.removeAttribute('open');
                }
            });
        }, true);

        document.addEventListener('toggle', e => {
            const details = e.target;

            if (!details || !details.matches || !details.matches('.slf-transfer-details')) return;
            if (!details.open) return;

            document.querySelectorAll('.slf-transfer-details[open]').forEach(other => {
                if (other !== details) {
                    other.removeAttribute('open');
                }
            });

            requestAnimationFrame(() => positionOpenDetails(details));
        }, true);

        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;

            document.querySelectorAll('.slf-transfer-details[open]').forEach(details => {
                details.removeAttribute('open');
            });
        }, true);
    },
    });
}
