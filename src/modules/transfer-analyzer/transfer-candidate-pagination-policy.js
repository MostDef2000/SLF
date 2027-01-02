// Transfer Candidate Scanner pagination, URL, session and FMX row policy
// ======================================================================
// Storage key/schema are declared once in the scanner base (v10); this
// policy must not re-point them or overwrite an active session at load.

if (typeof TransferCandidateScanner !== 'undefined' && TransferCandidateScanner && !TransferCandidateScanner.paginationPolicyApplied) {
    TransferCandidateScanner.paginationPolicyApplied = true;

    TransferCandidateScanner.errorText = function errorText(error) {
        if (error == null) return 'unknown_error';
        if (typeof error === 'string') return error;
        if (error.message) return String(error.message);
        try {
            return JSON.stringify(error);
        } catch (jsonError) {
            return String(error);
        }
    };

    ['readCollection', 'appendCollection', 'clearCollection'].forEach(methodName => {
        const original = TransferCandidateScanner[methodName];
        if (typeof original !== 'function') return;
        TransferCandidateScanner[`${methodName}WithReadableErrorsOriginal`] = original;
        TransferCandidateScanner[methodName] = async function methodWithReadableErrors(...args) {
            try {
                return await original.apply(this, args);
            } catch (error) {
                throw new Error(this.errorText(error));
            }
        };
    });

    TransferCandidateScanner.browserFetch = function browserFetch(url, options) {
        const pageFetch = typeof unsafeWindow !== 'undefined' && typeof unsafeWindow.fetch === 'function'
            ? unsafeWindow.fetch.bind(unsafeWindow)
            : fetch.bind(window);
        return pageFetch(url, options);
    };

    TransferCandidateScanner.fetchDocumentUrl = async function fetchDocumentUrl(url) {
        const response = await this.browserFetch(url, { credentials: 'include', cache: 'no-store' });
        if (!response.ok) throw new Error(`transfer_page_http_${response.status}`);
        return new DOMParser().parseFromString(await response.text(), 'text/html');
    };

    TransferCandidateScanner.playerIdFromHref = function playerIdFromHref(value) {
        if (!value) return '';
        try {
            const url = new URL(value, location.origin);
            const path = url.pathname.toLowerCase();
            if (!/(?:player|alter)\.php$/.test(path) && !/\/player\/\d+/.test(path)) return '';
            for (const key of ['id', 'player_id', 'playerId', 'player']) {
                const candidate = url.searchParams.get(key);
                if (/^\d+$/.test(candidate || '')) return candidate;
            }
            return (path.match(/\/player\/(\d+)/) || [])[1] || '';
        } catch (error) {
            return '';
        }
    };

    TransferCandidateScanner.transferIdFromHref = function transferIdFromHref(value) {
        if (!value) return '';
        try {
            const url = new URL(value, location.origin);
            if (url.pathname !== '/transfers.php') return '';
            for (const key of ['transfer_id', 'transfer', 'tl']) {
                const candidate = url.searchParams.get(key);
                if (/^\d+$/.test(candidate || '')) return candidate;
            }
            const id = url.searchParams.get('id') || '';
            return url.searchParams.get('action') === 'view' && /^\d+$/.test(id) ? id : '';
        } catch (error) {
            return '';
        }
    };

    TransferCandidateScanner.findDirectPlayerAnchor = function findDirectPlayerAnchor(root) {
        return [...(root?.querySelectorAll?.('a[href]') || [])]
            .map(anchor => ({ anchor, playerId: this.playerIdFromHref(anchor.getAttribute('href') || '') }))
            .filter(entry => entry.playerId)
            .sort((a, b) => {
                const aText = this.text(a.anchor.getAttribute('title') || a.anchor.textContent || '');
                const bText = this.text(b.anchor.getAttribute('title') || b.anchor.textContent || '');
                return Number(/[A-Za-zА-Яа-яЁё]/.test(bText)) - Number(/[A-Za-zА-Яа-яЁё]/.test(aText));
            })[0] || null;
    };

    TransferCandidateScanner.findTransferDetailAnchor = function findTransferDetailAnchor(root) {
        return [...(root?.querySelectorAll?.('a[href]') || [])]
            .map(anchor => ({ anchor, transferId: this.transferIdFromHref(anchor.getAttribute('href') || '') }))
            .find(entry => entry.transferId) || null;
    };

    TransferCandidateScanner.resolvePlayerIdentityFromDocument = function resolvePlayerIdentityFromDocument(doc, preferredName) {
        const expectedName = this.text(preferredName).toLowerCase();
        const candidates = [...doc.querySelectorAll('a[href]')]
            .map(anchor => {
                const href = anchor.getAttribute('href') || '';
                const playerId = this.playerIdFromHref(href);
                if (!playerId) return null;
                const label = this.text(anchor.getAttribute('title') || anchor.textContent || '');
                let score = 10;
                if (label && /[A-Za-zА-Яа-яЁё]/.test(label)) score += 5;
                if (expectedName && label.toLowerCase().includes(expectedName)) score += 30;
                if (/player\.php/i.test(href)) score += 5;
                return {
                    playerId,
                    playerUrl: new URL(href, location.origin).toString(),
                    name: label,
                    score
                };
            })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score);
        if (candidates[0]) return candidates[0];

        const html = doc.documentElement?.innerHTML || '';
        const match = html.match(/(?:player|alter)\.php[^"'<>]{0,180}?(?:[?&](?:id|player_id|playerId|player)=)(\d+)/i);
        if (!match) return null;
        const playerId = match[1];
        return {
            playerId,
            playerUrl: new URL(`/player.php?action=view&id=${encodeURIComponent(playerId)}`, location.origin).toString(),
            name: '',
            score: 1
        };
    };

    TransferCandidateScanner.resolvePlayerIdentity = async function resolvePlayerIdentity(row) {
        if (/^\d+$/.test(String(row?.playerId || ''))) return row;
        if (!row) throw new Error('candidate_row_missing');

        let detailUrl = row.transferDetailUrl || '';
        if (!detailUrl && row.transferId) {
            detailUrl = new URL(`/transfers.php?action=view&transfer_id=${encodeURIComponent(row.transferId)}`, location.origin).toString();
        }
        if (!detailUrl) throw new Error(`player_identity_missing_${row.key || 'unknown'}`);

        const doc = await this.fetchDocumentUrl(detailUrl);
        // Bounded detail fallback: prefer the transfer-detail player name.
        const detailName = this.text(doc.querySelector('.trv__player-name')?.textContent || '');
        const identity = this.resolvePlayerIdentityFromDocument(doc, detailName || row.name);
        if (!identity?.playerId) throw new Error(`player_identity_not_found_${row.transferId || row.key || 'unknown'}`);

        row.playerId = String(identity.playerId);
        row.playerUrl = identity.playerUrl || new URL(`/player.php?action=view&id=${encodeURIComponent(identity.playerId)}`, location.origin).toString();
        if (identity.name && /[A-Za-zА-Яа-яЁё]/.test(identity.name)) row.name = identity.name;
        return row;
    };

    // --- FMX page parsing (single shared extraction via CO1 parser) ---
    TransferCandidateScanner.extractRowFlags = function extractRowFlags(rowEl) {
        const nameCell = rowEl?.querySelector?.('[data-col="name"]') || null;
        if (!nameCell) return [];
        return [...nameCell.querySelectorAll('.flags')].map(el => {
            const tokens = el.classList ? [...el.classList].filter(token => token !== 'flags') : [];
            const title = this.text(el.getAttribute('title') || '');
            return { tokens, title, alt: title };
        });
    };

    TransferCandidateScanner.parsePage = function parsePageFmx(doc, page, pageUrl) {
        const analyzer = typeof TransferMarketAnalyzer !== 'undefined' ? TransferMarketAnalyzer : null;
        if (!analyzer || typeof analyzer.findTransferTable !== 'function' ||
            typeof analyzer.marketRowElements !== 'function' || typeof analyzer.parseRow !== 'function') {
            throw new Error('fmx_parser_unavailable');
        }
        const root = analyzer.findTransferTable(doc);
        if (!root) return [];
        const rowEls = analyzer.marketRowElements(root);
        return rowEls.map((rowEl, index) => {
            const parsed = analyzer.parseRow(rowEl, index);
            if (!parsed) {
                // Transfer-only fallback: analyzer.parseRow drops rows
                // without a player link, but a transfer id alone is enough
                // to represent the row so resolvePlayerIdentity can use
                // its bounded detail-page fallback.
                const rowTransferId = (/^tl-(\d+)$/.exec(String(rowEl?.id || '')) || [])[1] || '';
                const gotoAnchor = rowEl?.querySelector?.('[data-col="actions"]')?.querySelector?.('a.fmx-goto')
                    || rowEl?.querySelector?.('a.fmx-goto') || null;
                const hrefTransferId = gotoAnchor
                    ? this.transferIdFromHref(gotoAnchor.getAttribute('href') || '')
                    : '';
                const fallbackTransferId = rowTransferId || hrefTransferId || '';
                if (!fallbackTransferId) return null;
                const nameCell = rowEl?.querySelector?.('[data-col="name"]') || null;
                const nameAnchor = nameCell?.querySelector?.('a') || null;
                // Strip non-name decorations (.flags/img/.fmx-pin and the
                // .fmx-today badge in a sibling .wide_format span) before
                // reading text, so the fallback never yields "Name сегодня".
                const cleanNameText = root => {
                    if (!root) return '';
                    if (typeof root.cloneNode !== 'function') return this.text(root.textContent || '');
                    const clone = root.cloneNode(true);
                    clone.querySelectorAll?.('.flags, img, .fmx-pin, .fxm-pin, .fmx-today').forEach(el => el.remove?.());
                    const wideText = this.text(clone.querySelector?.('.wide_format')?.textContent || '');
                    if (wideText) return wideText;
                    const mobileText = this.text(clone.querySelector?.('.mobile_format')?.textContent || '');
                    clone.querySelectorAll?.('.mobile_format').forEach(el => el.remove?.());
                    return this.text(clone.textContent || '') || mobileText;
                };
                const fallbackName = cleanNameText(nameAnchor) || cleanNameText(nameCell);
                const fallbackRow = {
                    key: `transfer:${fallbackTransferId}`,
                    transferId: fallbackTransferId,
                    transferDetailUrl: new URL(`/transfers.php?action=view&transfer_id=${encodeURIComponent(fallbackTransferId)}`, location.origin).toString(),
                    playerId: '',
                    playerUrl: '',
                    page,
                    pageUrl,
                    originalIndex: index,
                    name: fallbackName,
                    positions: [],
                    club: '',
                    age: null,
                    talent: null,
                    potentialLevel: null,
                    potentialText: '',
                    scoutSkill: null,
                    price: null,
                    bids: null,
                    endDateText: '',
                    tmUrl: '',
                    tmDisplayedValueEur: null,
                    flags: this.extractRowFlags(rowEl)
                };
                fallbackRow.preScore = this.preScore(fallbackRow);
                return fallbackRow;
            }
            const transferId = String(parsed.transferId || '');
            const playerId = String(parsed.playerId || '');
            if (!transferId && !playerId) return null;
            // Canonicalize URLs: never serialize incidental query params
            // (e.g. live `adv=...` tracking) from the FMX anchors.
            const transferDetailUrl = transferId
                ? new URL(`/transfers.php?action=view&transfer_id=${encodeURIComponent(transferId)}`, location.origin).toString()
                : '';
            const playerUrl = playerId
                ? new URL(`/player.php?action=view&id=${encodeURIComponent(playerId)}`, location.origin).toString()
                : '';
            const row = {
                key: transferId ? `transfer:${transferId}` : `player:${playerId}`,
                transferId,
                transferDetailUrl,
                playerId,
                playerUrl,
                page,
                pageUrl,
                originalIndex: index,
                name: parsed.name || '',
                positions: parsed.positions || [],
                club: parsed.club || '',
                age: parsed.age ?? null,
                talent: parsed.talent ?? null,
                potentialLevel: parsed.potentialLevel ?? null,
                potentialText: parsed.potentialText || '',
                scoutSkill: parsed.scoutSkill ?? null,
                price: parsed.slfPrice ?? null,
                bids: parsed.slfBids ?? null,
                endDateText: parsed.endDateText || '',
                tmUrl: parsed.tmUrl || '',
                tmDisplayedValueEur: parsed.tmDisplayedValueEur ?? null,
                flags: this.extractRowFlags(rowEl)
            };
            row.preScore = this.preScore(row);
            return row;
        }).filter(Boolean);
    };

    // --- Native mint-pager ---
    TransferCandidateScanner.normalizePagerNumber = function normalizePagerNumber(value) {
        const digits = String(value || '').replace(/[\s\u00a0\u202f\u2009]/g, '');
        const n = Number(digits);
        return Number.isFinite(n) ? n : null;
    };

    TransferCandidateScanner.parsePagerInfo = function parsePagerInfo(doc) {
        const pager = doc?.querySelector?.('nav.mint.mint-pager') || null;
        if (!pager) return null;
        const infoEl = pager.querySelector('.mint-pages__info');
        if (!infoEl) throw new Error('mint_pager_info_missing');
        const raw = String(infoEl.textContent || '')
            .replace(/[\u00a0\u202f\u2009]/g, ' ')
            .replace(/[–—−]/g, '-');
        const match = raw.match(/(\d[\d\s]*)\s*-\s*(\d[\d\s]*)\s*из\s*(\d[\d\s]*)/i);
        if (!match) throw new Error(`mint_pager_info_malformed:${this.text(raw)}`);
        const start = this.normalizePagerNumber(match[1]);
        const end = this.normalizePagerNumber(match[2]);
        const total = this.normalizePagerNumber(match[3]);
        if (!(start >= 1) || !(end >= start) || !(total >= end)) {
            throw new Error(`mint_pager_info_malformed:${this.text(raw)}`);
        }
        const capacity = end - start + 1;
        const totalPages = Math.ceil(total / capacity);
        const currentEl = pager.querySelector('.mint-page--current, [aria-current="page"]');
        const currentDisplay = currentEl ? Number(this.text(currentEl.textContent)) : null;
        const terminalLinkMax = [...pager.querySelectorAll('a.mint-page[href*="page="]')]
            .map(a => Number((a.getAttribute('href') || '').match(/[?&]page=(\d+)/)?.[1]))
            .filter(Number.isFinite);
        return {
            start, end, total, capacity, totalPages,
            currentDisplay: Number.isInteger(currentDisplay) && currentDisplay >= 1 ? currentDisplay : null,
            terminalLinkMax: terminalLinkMax.length ? Math.max(...terminalLinkMax) : null
        };
    };

    TransferCandidateScanner.currentPageIndexFromDoc = function currentPageIndexFromDoc(doc) {
        const info = this.parsePagerInfo(doc);
        if (info?.currentDisplay != null) return info.currentDisplay - 1;
        return null;
    };

    TransferCandidateScanner.currentPageIndexFromLocation = function currentPageIndexFromLocation() {
        const raw = Number(new URLSearchParams(location.search).get('page'));
        return Number.isInteger(raw) && raw >= 2 ? raw - 1 : 0;
    };

    TransferCandidateScanner.canonicalMarketUrl = function canonicalMarketUrl() {
        const url = new URL(location.href);
        url.searchParams.delete('page');
        url.hash = '';
        return url.toString();
    };

    TransferCandidateScanner.baseUrl = function baseUrlWithCurrentMarketQuery() {
        return this.canonicalMarketUrl();
    };

    TransferCandidateScanner.normalizeMarketBaseUrl = function normalizeMarketBaseUrl(value) {
        if (!value) return '';
        try {
            const url = new URL(value, location.origin);
            url.searchParams.delete('page');
            url.hash = '';
            return url.toString();
        } catch (error) {
            return '';
        }
    };

    TransferCandidateScanner.pageUrl = function pageUrlSingleValidated(pageIndex, baseUrlOverride) {
        const index = Math.max(0, Number(pageIndex || 0));
        const url = new URL(baseUrlOverride || this.state?.baseUrl || this.canonicalMarketUrl(), location.origin);
        url.searchParams.delete('page');
        url.hash = '';
        if (index > 0) url.searchParams.set('page', String(index + 1));
        return url.toString();
    };

    TransferCandidateScanner.pageSignature = function pageSignature(rows) {
        const keys = [...new Set((rows || []).map(row => row?.key).filter(Boolean))].sort();
        return keys.length ? `${keys.length}:${keys.join('|')}` : '';
    };

    TransferCandidateScanner.pageRequestLabel = function pageRequestLabel(value) {
        try {
            const url = new URL(value, location.origin);
            return `${url.pathname}${url.search}`;
        } catch (error) {
            return String(value || 'unknown_url');
        }
    };

    TransferCandidateScanner.validateFetchedPage = function validateFetchedPage(doc, pageIndex, pageUrl) {
        const analyzer = typeof TransferMarketAnalyzer !== 'undefined' ? TransferMarketAnalyzer : null;
        const root = analyzer && typeof analyzer.findTransferTable === 'function'
            ? analyzer.findTransferTable(doc) : doc?.querySelector?.('.fmx-rows.fmx-market');
        if (!root) throw new Error(`market_root_missing_page_${pageIndex + 1}`);
        const pager = doc.querySelector?.('nav.mint.mint-pager') || null;
        if (pager) {
            const info = this.parsePagerInfo(doc);
            if (info?.currentDisplay != null && info.currentDisplay !== pageIndex + 1) {
                throw new Error(`wrong_page_expected_${pageIndex + 1}_got_${info.currentDisplay}`);
            }
            if (info?.currentDisplay == null) {
                throw new Error(`current_page_indicator_missing_page_${pageIndex + 1}`);
            }
        } else if (pageIndex > 0) {
            throw new Error(`pager_missing_page_${pageIndex + 1}`);
        }
        return root;
    };

    TransferCandidateScanner.fetchLogicalPage = async function fetchLogicalPage(pageIndex, seenSignatures, baseUrlOverride) {
        const pageUrl = this.pageUrl(pageIndex, baseUrlOverride);
        const doc = await this.fetchDocumentUrl(pageUrl);
        this.validateFetchedPage(doc, pageIndex, pageUrl);
        const pageRows = this.parsePage(doc, pageIndex, pageUrl);
        if (!pageRows.length) throw new Error(`empty_market_page_${pageIndex + 1}`);
        const signature = this.pageSignature(pageRows);
        if (signature && seenSignatures?.has(signature)) {
            throw new Error(`duplicate_market_page_${pageIndex + 1}`);
        }
        return { doc, pageUrl, pageRows, signature, baseUrl: this.normalizeMarketBaseUrl(pageUrl) };
    };

    TransferCandidateScanner.detectInitialTotalPages = function detectInitialTotalPages(doc, pageRows) {
        const info = this.parsePagerInfo(doc);
        if (!info) return 1;
        // Capacity from the native range (end-start+1), NOT DOM row count
        // (pinned ads add rows). Terminal link only confirms; a truncated
        // pager max is never treated as terminal over the range total.
        if (!this.state) this.state = this.defaults();
        this.state.totalPlayers = info.total;
        this.state.pageSize = info.capacity;
        return info.totalPages;
    };

    TransferCandidateScanner.detectTotalPages = function detectStableTotalPages() {
        return Math.max(1, Number(this.fixedTotalPages || this.state.totalPages || 1));
    };

    TransferCandidateScanner.runOriginal = TransferCandidateScanner.run;
    TransferCandidateScanner.run = async function runWithStablePagination(resume) {
        const launchIndex = this.currentPageIndexFromLocation();
        let initDoc = document;
        let pagerInfo;
        this._initialFirstPage = null;
        const canonicalBaseUrl = this.canonicalMarketUrl();
        this.expectedCanonicalBaseUrl = canonicalBaseUrl;

        // Resolve the effective base BEFORE any page-1 fetch: a fresh run
        // must never build URLs from a stale saved session, and a resume
        // may use the saved base only after it verifies against the
        // current canonical market URL.
        let effectiveBaseUrl = canonicalBaseUrl;
        if (resume && this.state?.baseUrl) {
            const savedNormalized = this.normalizeMarketBaseUrl(this.state.baseUrl);
            const canonicalNormalized = this.normalizeMarketBaseUrl(canonicalBaseUrl);
            if (!savedNormalized || savedNormalized !== canonicalNormalized) {
                this._initialFirstPage = null;
                this.status('Выдача рынка изменилась. Нажми «Сбросить» и запусти новый поиск.');
                return;
            }
            effectiveBaseUrl = this.state.baseUrl;
        } else if (!resume) {
            if (!this.state) this.state = this.defaults();
            this.state.baseUrl = canonicalBaseUrl;
            effectiveBaseUrl = canonicalBaseUrl;
        }

        try {
            if (launchIndex !== 0) {
                // Launched on a non-first page: fetch canonical page 1 for
                // initialization and reuse that fetch for the scan.
                this._initialFirstPage = await this.fetchLogicalPage(0, new Set(), effectiveBaseUrl);
                initDoc = this._initialFirstPage.doc;
            }
            pagerInfo = this.parsePagerInfo(initDoc);
        } catch (error) {
            this._initialFirstPage = null;
            this.status(`Ошибка инициализации пагинации: ${this.errorText(error)}`);
            return;
        }
        const uiTotalPages = pagerInfo ? pagerInfo.totalPages : 1;

        if (resume && this.state?.baseUrl) {
            // Freeze page count for a run: resume tolerates fluctuating
            // player count, so a changed uiTotalPages does not abort.
            this.fixedTotalPages = Number(this.state.totalPages || 0) || uiTotalPages;
        } else {
            this.fixedTotalPages = uiTotalPages;
        }

        // Fresh defaults are applied inside runOriginal BEFORE these
        // initialized totals are restored (see scanner base run()).
        if (!this.state) this.state = this.defaults();
        this.state.totalPages = this.fixedTotalPages;
        this.state.totalPlayers = pagerInfo ? pagerInfo.total : (this.state.totalPlayers || 0);
        this.state.pageSize = pagerInfo ? pagerInfo.capacity : (this.state.pageSize || 0);
        this.saveMeta();
        return this.runOriginal(resume);
    };

    TransferCandidateScanner.scanAllPages = async function scanAllPagesWithStableLimit(resume) {
        this.state.phase = 'scan';
        const totalPages = Math.max(1, Number(this.fixedTotalPages || this.state.totalPages || 1));
        this.state.totalPages = totalPages;
        let page = resume ? Number(this.state.nextPage || 0) : 0;
        const seenSignatures = new Set();

        if (resume && page > 0) {
            // Resume reconstructs prior page signatures/keys from the VPS
            // index collection (never starts empty).
            const priorRows = await this.readCollection(this.indexCollection);
            if (!Array.isArray(priorRows) || !priorRows.length) {
                throw new Error('candidate_index_missing_on_resume');
            }
            const byPage = new Map();
            priorRows.forEach(row => {
                const p = Number(row?.page || 0);
                if (!byPage.has(p)) byPage.set(p, []);
                byPage.get(p).push(row);
            });
            byPage.forEach(rows => {
                const sig = this.pageSignature(rows);
                if (sig) seenSignatures.add(sig);
            });
            this.state.scannedPages = Math.max(Number(this.state.scannedPages || 0), page);
        }

        if (page >= totalPages) {
            this.state.phase = 'enrich';
            this.status('Все страницы уже собраны. Загружаю временный индекс с VPS...');
            this.saveMeta();
            this.renderProgress();
            return;
        }

        for (; !this.stopRequested && page < totalPages; page++) {
            let pageRows;
            let signature;
            let pageUrl;
            if (page === 0 && this._initialFirstPage) {
                // Never reuse the init fetch across differing bases.
                const cachedBase = this.normalizeMarketBaseUrl(
                    this._initialFirstPage.baseUrl || this._initialFirstPage.pageUrl || '');
                const expectedBase = this.normalizeMarketBaseUrl(
                    this.state?.baseUrl || this.canonicalMarketUrl());
                if (cachedBase && expectedBase && cachedBase !== expectedBase) {
                    this._initialFirstPage = null;
                }
            }
            if (page === 0 && this._initialFirstPage) {
                pageRows = this._initialFirstPage.pageRows;
                signature = this._initialFirstPage.signature;
                pageUrl = this._initialFirstPage.pageUrl;
                this._initialFirstPage = null;
            } else if (page === 0 && this.currentPageIndexFromLocation() === 0) {
                pageUrl = this.canonicalMarketUrl();
                this.validateFetchedPage(document, 0, pageUrl);
                pageRows = this.parsePage(document, 0, pageUrl);
                signature = this.pageSignature(pageRows);
            } else {
                const fetched = await this.fetchLogicalPage(page, seenSignatures);
                pageRows = fetched.pageRows;
                signature = fetched.signature;
                pageUrl = fetched.pageUrl;
            }

            if (!pageRows.length) {
                throw new Error(`Пустая страница рынка ${page + 1}/${totalPages}. Запрос: ${this.pageRequestLabel(pageUrl)}. Нажми «Сбросить».`);
            }
            if (signature && seenSignatures.has(signature)) {
                throw new Error(`Повторная страница рынка ${page + 1}/${totalPages}. Запрос: ${this.pageRequestLabel(pageUrl)}. Нажми «Сбросить».`);
            }

            this.status(`Сканирование страницы ${page + 1}/${totalPages}: найдено ${pageRows.length}...`);
            await this.appendCollection(this.indexCollection, pageRows, `candidate page ${page + 1}`);
            // Checkpoint nextPage only after successful append.
            this.state.scannedPages = Math.max(this.state.scannedPages, page + 1);
            this.state.nextPage = page + 1;
            this.state.indexedPlayers += pageRows.length;
            this.saveMeta();
            this.renderProgress();
            if (signature) seenSignatures.add(signature);
            await this.delay(250);
        }

        if (this.stopRequested) {
            this.status('Сканирование остановлено. Прогресс сохранён на VPS.');
            return;
        }
        if (Number(this.state.scannedPages || 0) !== totalPages) {
            throw new Error(`Неполный обход рынка: ${this.state.scannedPages}/${totalPages}. Нажми «Продолжить» или «Сбросить».`);
        }
        this.state.phase = 'enrich';
        this.status('Все страницы собраны. Загружаю временный индекс с VPS...');
        this.saveMeta();
        this.renderProgress();
    };
}
