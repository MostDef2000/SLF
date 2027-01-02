// Transfer Table Sorter — FMX market rows (FS-525).
// Sorts real `.fmx-row.fmx-tmarket` nodes inside `.fmx-rows.fmx-market`
// slot-preservingly: participating rows keep their own slots among the
// root's direct children, non-participating children (hidden/unparsed
// rows, `.mint-empty`, other non-row nodes) keep their positions.
// Assigned onto the TransferMarketAnalyzer facade.

if (typeof TransferMarketAnalyzer !== 'undefined' && TransferMarketAnalyzer) {
    TransferMarketAnalyzer.stage1TableSorterApplied = true;

    Object.assign(TransferMarketAnalyzer, {
    fmxMarketRows(root) {
        if (!root) return [];

        if (typeof this.marketRowElements === 'function') {
            return this.marketRowElements(root);
        }

        return [...root.children].filter(el => el.classList &&
            el.classList.contains('fmx-row') && el.classList.contains('fmx-tmarket'));
    },

    originalIndexOf(el) {
        if (el.__slfOriginalIndexOnce != null) return el.__slfOriginalIndexOnce;

        const raw = el.dataset?.slfOriginalIndex;
        if (raw !== undefined && raw !== '') {
            const n = Number(raw);
            if (Number.isFinite(n)) {
                el.__slfOriginalIndexOnce = n;
                return n;
            }
        }

        return 999999999;
    },

    captureOriginalIndexes(rows) {
        rows.forEach(el => { this.originalIndexOf(el); });
    },

    // Slot-preserving placement (name kept for call-site compatibility):
    // sorted participating rows are assigned to the slots they already
    // occupy among root's direct element children; every other child
    // stays exactly where it was and is never moved.
    insertRowsAfterHead(root, rows) {
        if (!root || !rows || !rows.length) return;

        const children = root.children ? [...root.children] : [];
        const participating = new Set(rows);
        const slots = children.filter(el => participating.has(el));

        // Fallback for rows that are not direct children yet: legacy
        // contiguous insertion after `.fmx-rows__head`.
        if (slots.length !== rows.length) {
            const head = children.find(el => el.classList &&
                el.classList.contains('fmx-rows__head')) || null;
            let anchor = head;

            rows.forEach(rowEl => {
                if (anchor && anchor.nextSibling && typeof root.insertBefore === 'function') {
                    root.insertBefore(rowEl, anchor.nextSibling);
                } else {
                    root.appendChild(rowEl);
                }
                anchor = rowEl;
            });
            return;
        }

        // For each slot, the first following non-participating sibling
        // is its insertion anchor (null = append at the end).
        const anchors = slots.map(slot => {
            const at = children.indexOf(slot);
            for (let i = at + 1; i < children.length; i++) {
                if (!participating.has(children[i])) return children[i];
            }
            return null;
        });

        // Detach only the participating rows, then re-insert them in
        // sorted order before their slot anchors. Non-participants are
        // never removed or re-inserted.
        slots.forEach(rowEl => {
            if (typeof rowEl.remove === 'function') rowEl.remove();
            else if (rowEl.parentNode && typeof rowEl.parentNode.removeChild === 'function') {
                rowEl.parentNode.removeChild(rowEl);
            }
        });

        if (typeof root.insertBefore !== 'function') {
            // Shim fallback (no insertBefore): rebuild element order via
            // appendChild, which detaches from the previous position.
            const sorted = new Set(rows);
            const desired = [];
            let slotAt = 0;
            children.forEach(el => {
                desired.push(sorted.has(el) ? rows[slotAt++] : el);
            });
            desired.forEach(el => root.appendChild(el));
            return;
        }

        rows.forEach((rowEl, i) => {
            const anchor = anchors[i];
            if (anchor) root.insertBefore(rowEl, anchor);
            else root.appendChild(rowEl);
        });
    },

    sortByDataset(datasetKey, direction = 'desc', label = datasetKey) {
        const table = this.findTransferTable();
        if (!table) return;

        this.sortRowsInTableByDataset(table, datasetKey, direction);
        this.setStatus(`Сортировка ${label} ${direction === 'asc' ? '↑' : '↓'}`);
    },

    sortRowsInTableByDataset(table, datasetKey, direction = 'desc') {
        const root = table && table.classList && table.classList.contains('fmx-rows')
            ? table
            : (typeof this.findTransferTable === 'function' ? this.findTransferTable() : null) || table;
        if (!root) return;

        const rows = this.fmxMarketRows(root)
            .filter(el => el.dataset && el.dataset.slfPlayerId);

        this.captureOriginalIndexes(rows);

        rows.sort((a, b) => {
            const avRaw = a.dataset[datasetKey];
            const bvRaw = b.dataset[datasetKey];
            const av = avRaw == null || avRaw === '' ? NaN : Number(avRaw);
            const bv = bvRaw == null || bvRaw === '' ? NaN : Number(bvRaw);
            const aMissing = Number.isNaN(av);
            const bMissing = Number.isNaN(bv);

            if (aMissing && bMissing) return this.originalIndexOf(a) - this.originalIndexOf(b);
            if (aMissing) return 1;
            if (bMissing) return -1;

            const diff = direction === 'asc' ? av - bv : bv - av;
            return diff !== 0 ? diff : this.originalIndexOf(a) - this.originalIndexOf(b);
        });

        this.insertRowsAfterHead(root, rows);
    },

    sortByTmValue(direction = 'desc') {
        const table = this.findTransferTable();
        if (!table) return;

        this.sortRowsInTableByDataset(table, 'slfTmValue', direction);
        this.setStatus(direction === 'asc' ? 'Сортировка TM € ↑' : 'Сортировка TM € ↓');
    },

    resetOrder() {
        const table = this.findTransferTable();
        if (!table) return;

        const rows = this.fmxMarketRows(table)
            .filter(el => el.__slfOriginalIndexOnce != null ||
                (el.dataset && el.dataset.slfOriginalIndex !== undefined && el.dataset.slfOriginalIndex !== ''));

        this.captureOriginalIndexes(rows);
        rows.forEach(el => {
            if (el.dataset) el.dataset.slfOriginalIndex = String(this.originalIndexOf(el));
        });

        rows.sort((a, b) => this.originalIndexOf(a) - this.originalIndexOf(b));

        this.insertRowsAfterHead(table, rows);

        this.setStatus('Порядок строк восстановлен.');
    },

    });
}
