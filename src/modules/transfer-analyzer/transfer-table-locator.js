// Transfer Table Locator — FMX market adapter (FS-525).
// Single FMX path for the live fm2026 v2 layout: `.fmx-rows.fmx-market`
// root with direct `.fmx-row.fmx-tmarket` children and `span[data-col]`
// cells. Legacy table scoring/header detection removed.
// Assigned onto the TransferMarketAnalyzer facade.

if (typeof TransferMarketAnalyzer !== 'undefined' && TransferMarketAnalyzer) {
    TransferMarketAnalyzer.stage1TableLocatorApplied = true;

    Object.assign(TransferMarketAnalyzer, {
    isTransferDetailPage() {
        if (!location.pathname.includes('/transfers.php')) return false;

        const params = new URLSearchParams(location.search);
        return params.get('action') === 'view' && !!params.get('transfer_id');
    },

    isPage() {
        // Exact market route only. Detail pages (action=view) and the
        // removed history surface (action=history) are not market pages.
        // Other transfers subpages (offers/requests, .mint-table) are
        // additionally excluded by requiring the FMX market root in
        // findTransferTable()/mount().
        if (!location.pathname.endsWith('/transfers.php')) return false;
        if (this.isTransferDetailPage()) return false;
        if (new URLSearchParams(location.search).get('action') === 'history') return false;
        return true;
    },

    findTransferTable(doc = document) {
        if (!doc || typeof doc.querySelector !== 'function') return null;
        return doc.querySelector('.fmx-rows.fmx-market') || null;
    },

    marketRowElements(root) {
        if (!root) return [];

        const isMarketRow = el => !!el && !!el.classList &&
            el.classList.contains('fmx-row') && el.classList.contains('fmx-tmarket');

        if (root.children) {
            return [...root.children].filter(isMarketRow);
        }

        return [...root.querySelectorAll('.fmx-row.fmx-tmarket')]
            .filter(el => el.parentNode === root);
    },

    isHiddenMarketRow(rowEl) {
        if (!rowEl) return true;
        if (rowEl.hidden) return true;
        if (typeof rowEl.hasAttribute === 'function' && rowEl.hasAttribute('hidden')) return true;

        const style = rowEl.style || null;
        if (style && style.display === 'none') return true;

        const styleAttr = typeof rowEl.getAttribute === 'function'
            ? String(rowEl.getAttribute('style') || '')
            : '';
        return /display\s*:\s*none/i.test(styleAttr);
    },

    parseVisibleRows(doc = document) {
        const root = this.findTransferTable(doc);

        if (!root) return [];

        const parsed = this.marketRowElements(root)
            .map((rowEl, index) => ({ rowEl, index }))
            .filter(({ rowEl }) => !this.isHiddenMarketRow(rowEl))
            .map(({ rowEl, index }) => this.parseRow(rowEl, index))
            .filter(Boolean);

        if (typeof debugLog === 'function') {
            debugLog('[SLF Transfer Analyzer] parseVisibleRows', parsed);
        }

        return parsed;
    },

    playerIdFromHref(value) {
        const href = String(value || '');
        if (!href) return '';

        try {
            const url = new URL(href, 'https://slf.fm');
            if (!/(?:player|alter)\.php$/i.test(url.pathname)) return '';
            for (const key of ['id', 'player_id', 'playerId', 'player']) {
                const candidate = url.searchParams.get(key);
                if (/^\d+$/.test(candidate || '')) return candidate;
            }
            return '';
        } catch (error) {
            const m = href.match(/[?&](?:id|player_id|playerId|player)=(\d+)/i);
            return m ? m[1] : '';
        }
    },

    transferIdFromHref(value) {
        const href = String(value || '');
        if (!href) return '';

        try {
            const url = new URL(href, 'https://slf.fm');
            if (url.pathname !== '/transfers.php') return '';
            for (const key of ['transfer_id', 'transfer', 'tl']) {
                const candidate = url.searchParams.get(key);
                if (/^\d+$/.test(candidate || '')) return candidate;
            }
            const id = url.searchParams.get('id') || '';
            return url.searchParams.get('action') === 'view' && /^\d+$/.test(id) ? id : '';
        } catch (error) {
            const m = href.match(/[?&](?:transfer_id|transfer|tl)=(\d+)/i);
            return m ? m[1] : '';
        }
    },

    findPlayerLinkInRow(rowEl) {
        if (!rowEl || typeof rowEl.querySelector !== 'function') return null;

        const nameCell = rowEl.querySelector('[data-col="name"]');
        const inNameCell = nameCell
            ? nameCell.querySelector('a[href*="player.php"]')
            : null;
        if (inNameCell) return inNameCell;

        const links = [...rowEl.querySelectorAll('a[href]')]
            .filter(a => this.playerIdFromHref(a.getAttribute('href') || '') &&
                /player\.php/i.test(a.getAttribute('href') || ''));

        return links[0] || null;
    },

    cleanPlayerName(raw) {
        let name = this.normalizeText(raw);

        if (!name) return '';

        const parts = name.split(' ').filter(Boolean);

        if (parts.length >= 2) {
            const first = parts[0];
            const lastIndex = parts.length - 1;
            const last = parts[lastIndex];

            if (
                first.length >= 2 &&
                last.endsWith(first) &&
                last.length > first.length
            ) {
                parts[lastIndex] = last.slice(0, -first.length);
                name = parts.join(' ').trim();
            }
        }

        const firstWord = name.split(' ')[0];

        if (
            firstWord &&
            firstWord.length >= 2 &&
            name.endsWith(firstWord) &&
            name.length > firstWord.length * 2
        ) {
            const cut = name.slice(0, -firstWord.length).trim();

            if (cut.includes(' ')) {
                name = cut;
            }
        }

        return name.trim();
    },

    });
}
