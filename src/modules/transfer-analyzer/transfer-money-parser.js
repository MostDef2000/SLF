// Transfer Money Parser — FMX price extraction (FS-525).
// Assigned onto the TransferMarketAnalyzer facade.

if (typeof TransferMarketAnalyzer !== 'undefined' && TransferMarketAnalyzer) {
    TransferMarketAnalyzer.stage1MoneyParserApplied = true;

    Object.assign(TransferMarketAnalyzer, {
    parseMoney(value) {
        const raw = String(value || '')
            .replace(/\u00a0/g, ' ')
            .replace(/,/g, '.')
            .trim();

        if (!raw) return null;

        const lower = raw.toLowerCase();
        const numberMatch = lower.match(/(\d+(?:\s\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)/);

        if (!numberMatch) return null;

        const numeric = Number(String(numberMatch[1]).replace(/\s/g, ''));
        if (!Number.isFinite(numeric)) return null;

        let multiplier = 1;

        if (/[0-9]\s*[bб](?=$|[^a-zа-яё0-9])|\b(bn|billion)\b|млрд|миллиард/.test(lower)) {
            multiplier = 1000000000;
        } else if (/[0-9]\s*[mм](?=$|[^a-zа-яё0-9])|\b(mln|million)\b|млн|миллион/.test(lower)) {
            multiplier = 1000000;
        } else if (/[0-9]\s*[kк](?=$|[^a-zа-яё0-9])|\b(тыс|thousand)\b/.test(lower)) {
            multiplier = 1000;
        }

        const valueNumber = Math.round(numeric * multiplier);
        return Number.isFinite(valueNumber) && valueNumber > 0 ? valueNumber : null;
    },

    formatSlfMoneyShort(value) {
        const n = Number(value || 0);
        if (!Number.isFinite(n) || n <= 0) return '?';

        if (n >= 1000000) {
            const v = n / 1000000;
            return `${v >= 10 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}M`;
        }

        if (n >= 1000) {
            const v = n / 1000;
            return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')}k`;
        }

        return String(Math.round(n));
    },

    parseNominalRatio(text) {
        const raw = this.normalizeText(text);
        const m = raw.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*[HН](?=\s|$)/i);
        if (!m) return null;

        const n = Number(String(m[1]).replace(',', '.'));
        return Number.isFinite(n) && n > 0 ? n : null;
    },

    parseSlfMoneyToken(token) {
        return this.parseMoney(String(token || '').trim());
    },

    // Direct FMX extraction: price from `[data-col="price"] > span[title]`
    // (e.g. title="20.20M"), then cell text; nominal ratio from the
    // separate `[data-col="nom"]` cell. Loan/TM values are never used.
    parseTransferPriceCellInfo(rowEl) {
        const empty = {
            rawText: '',
            priceText: '',
            currentPrice: null,
            secondaryPriceText: '',
            secondaryPrice: null,
            nominalRatio: null,
            nominalBase: null,
            source: 'not_found',
            cellIndex: null
        };

        if (!rowEl || typeof rowEl.querySelector !== 'function') return empty;

        const priceCell = rowEl.querySelector('[data-col="price"]');
        const rawText = this.normalizeText(priceCell?.textContent || '');

        let titleSpan = null;
        if (priceCell) {
            titleSpan = priceCell.querySelector(':scope > span[title]') ||
                [...priceCell.children || []].find(el =>
                    String(el.tagName || '').toLowerCase() === 'span' && el.getAttribute('title')) ||
                priceCell.querySelector('span[title]');
        }

        const titleText = this.normalizeText(titleSpan?.getAttribute('title') || '');
        const titlePrice = titleText ? this.parseMoney(titleText) : null;
        const cellPrice = rawText ? this.parseMoney(rawText) : null;
        const currentPrice = titlePrice || cellPrice || null;

        const nominalCell = rowEl.querySelector('[data-col="nom"]');
        const nominalRatio = this.parseNominalRatio(nominalCell?.textContent || '');
        const nominalBase = currentPrice && nominalRatio
            ? Math.round(currentPrice / nominalRatio)
            : null;

        return {
            rawText,
            priceText: titlePrice ? titleText : (currentPrice ? rawText : ''),
            currentPrice,
            secondaryPriceText: '',
            secondaryPrice: null,
            nominalRatio,
            nominalBase,
            source: titlePrice ? 'fmx_price_title' : (cellPrice ? 'fmx_price_cell_text' : 'not_found'),
            cellIndex: null
        };
    },

    getCurrentSlfMarketPrice(row) {
        const fromPageText = row?.slfPriceText || '';
        const fromPageCellText = row?.slfPriceCellText || fromPageText;
        const fromPageParsed = row?.slfPrice != null ? Number(row.slfPrice) : this.parseMoney(fromPageText);

        if (Number.isFinite(fromPageParsed) && fromPageParsed > 0) {
            return {
                value: fromPageParsed,
                text: fromPageText || this.formatSlfMoneyShort(fromPageParsed),
                source: row?.slfPriceSource || 'fmx_price_title',
                sourceLabel: 'текущая цена на странице',
                parsedDomCellValue: fromPageCellText || '',
                nominalRatio: row?.nominalRatio ?? null,
                nominalBase: row?.nominalBase ?? null,
                secondaryPriceText: row?.slfSecondaryPriceText || ''
            };
        }

        return {
            value: 0,
            text: '',
            source: 'not_found',
            sourceLabel: 'цена не распознана',
            parsedDomCellValue: fromPageText || ''
        };
    },

    });
}
