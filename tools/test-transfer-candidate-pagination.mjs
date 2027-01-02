#!/usr/bin/env node
// #525 — candidate scanner native-pagination, session and ranking contracts.
// The real scanner and all three policies are evaluated in a vm sandbox.  DOM,
// network and VPS boundaries are stubbed; the HTML shim is shared with the FMX
// parser suite and is entirely repo-local.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parseHtml, MiniDOMParser, FMX_FIXTURE, FIRST_ROW } from './test-transfer-fmx-parsing.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const V10_KEY = 'slf_transfer_candidate_scanner_v10_meta';

function savedMeta(baseUrl) {
    return {
        schema: V10_KEY,
        baseUrl,
        totalPlayers: 4106,
        pageSize: 50,
        totalPages: 83,
        nextPage: 4,
        scannedPages: 4,
        indexedPlayers: 200,
        enrichedPlayers: 0,
        maxPrice: 0,
        phase: 'scan',
        updatedAt: 1
    };
}

function rowFor(transferId, playerId = transferId) {
    return FIRST_ROW
        .replaceAll('6479476', String(transferId))
        .replaceAll('6763971', String(playerId));
}

function marketDoc(rows = [rowFor(6479476)], {
    pager = true,
    current = 1,
    start = 1,
    end = 50,
    total = 4106,
    terminal = 83
} = {}) {
    const info = pager ? `<nav class="mint mint-pager">
      <span class="mint-page mint-page--current">${current}</span>
      <a class="mint-page" href="/transfers.php?page=${terminal}">${terminal}</a>
      <span class="mint-pages__info">${start}–${end} из ${String(total).replace(/\B(?=(\d{3})+(?!\d))/g, '&nbsp;')}</span>
    </nav>` : '';
    return parseHtml(`<div class="fmx-rows fmx-market fmx-market--tight">${rows.join('')}</div>${info}`);
}

function setLocation(sandbox, href) {
    const url = new URL(href);
    sandbox.location.href = url.toString();
    sandbox.location.origin = url.origin;
    sandbox.location.pathname = url.pathname;
    sandbox.location.search = url.search;
}

function makeScannerSandbox({ preseed = null, href = 'https://slf.fm/transfers.php' } = {}) {
    const storage = new Map();
    const storageWrites = [];
    const removed = [];
    if (preseed) storage.set(V10_KEY, JSON.stringify(preseed));
    const initialDocument = marketDoc();
    const sandbox = {
        console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
        URL, URLSearchParams, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error, TypeError,
        Node: { TEXT_NODE: 3 },
        location: { href, origin: 'https://slf.fm', pathname: '/transfers.php', search: '' },
        document: initialDocument,
        CONFIG: { TRANSFER_ANALYZER: { slfAlter: { eligibleMinutesPct: 40 } } },
        buildSlfUrl: value => `https://slf.fm${value}`,
        debugLog() {}, debugWarn() {},
        setTimeout: () => 0,
        clearTimeout() {},
        addEventListener() {},
        localStorage: {
            getItem: key => storage.has(key) ? storage.get(key) : null,
            setItem: (key, value) => { storageWrites.push({ key, value: String(value) }); storage.set(key, String(value)); },
            removeItem: key => { removed.push(key); storage.delete(key); }
        },
        DOMParser: MiniDOMParser,
        fetch: async () => { throw new Error('network disabled in pagination tests'); }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    for (const file of [
        'src/modules/transfer-analyzer/transfer-market-analyzer.js',
        'src/modules/transfer-analyzer/transfer-table-locator.js',
        'src/modules/transfer-analyzer/transfer-money-parser.js',
        'src/modules/transfer-analyzer/transfer-candidate-scanner.js',
        'src/modules/transfer-analyzer/transfer-candidate-pagination-policy.js',
        'src/modules/transfer-analyzer/transfer-candidate-full-market-policy.js',
        'src/modules/transfer-analyzer/transfer-candidate-four-ranking-policy.js'
    ]) vm.runInContext(read(file), sandbox, { filename: file });
    vm.runInContext('globalThis.__Scanner = TransferCandidateScanner;', sandbox);
    const scanner = sandbox.__Scanner;
    scanner.delay = async () => {};
    scanner.render = () => {};
    scanner.renderProgress = () => {};
    scanner.status = () => {};
    return { sandbox, scanner, document: initialDocument, storage, storageWrites, removed };
}

const failures = [];
async function test(name, fn) {
    try {
        await fn();
        console.log(`ok — ${name}`);
    } catch (error) {
        failures.push({ name, error });
        console.error(`not ok — ${name}: ${error.message}`);
    }
}

async function runPaginationTests() {
    await test('native mint pager uses the range, not DOM rows or terminal-link guesses', async () => {
        const { scanner } = makeScannerSandbox();
        assert.equal(typeof scanner.parsePagerInfo, 'function', 'parsePagerInfo must be installed before pager assertions');
        assert.equal(typeof scanner.detectInitialTotalPages, 'function', 'detectInitialTotalPages must be installed');
        const doc = marketDoc([rowFor(6479476)], { current: 1, start: 1, end: 50, total: 4106, terminal: 83 });
        const info = scanner.parsePagerInfo(doc);
        assert.equal(info.start, 1);
        assert.equal(info.end, 50);
        assert.equal(info.total, 4106, 'NBSP thousands separator is normalized');
        assert.equal(info.capacity, 50, 'capacity is end-start+1');
        assert.equal(info.totalPages, 83, '4106/50 rounds up to 83');
        assert.equal(info.currentDisplay, 1);
        assert.equal(info.terminalLinkMax, 83, 'terminal link confirms the range');
        assert.equal(scanner.detectInitialTotalPages(doc, [rowFor(6479476)]), 83);
        assert.equal(scanner.state.pageSize, 50);
        assert.equal(scanner.state.totalPlayers, 4106);
    });

    await test('pager without a range is a valid single-page market; malformed pager fails explicitly', async () => {
        const { scanner } = makeScannerSandbox();
        assert.equal(typeof scanner.parsePagerInfo, 'function', 'parsePagerInfo must be installed before pager assertions');
        assert.equal(typeof scanner.detectInitialTotalPages, 'function', 'detectInitialTotalPages must be installed');
        const single = marketDoc([rowFor(6479476)], { pager: false });
        assert.equal(scanner.parsePagerInfo(single), null);
        assert.equal(scanner.detectInitialTotalPages(single, [rowFor(6479476)]), 1);
        const malformed = parseHtml('<nav class="mint mint-pager"><span class="mint-pages__info">not a range</span></nav>');
        assert.throws(() => scanner.parsePagerInfo(malformed), /mint_pager_info_malformed/);
        const missing = parseHtml('<nav class="mint mint-pager"></nav>');
        assert.throws(() => scanner.parsePagerInfo(missing), /mint_pager_info_missing/);
    });

    await test('zero-based internal indexes map to one canonical URL per logical page', async () => {
        const { scanner, sandbox } = makeScannerSandbox({ href: 'https://slf.fm/transfers.php?sort=2&orderby=1&ucs=abc&page=7#fragment' });
        assert.equal(typeof scanner.pageUrl, 'function', 'pageUrl must be installed');
        assert.equal(typeof scanner.canonicalMarketUrl, 'function', 'canonicalMarketUrl must be installed');
        scanner.state = scanner.defaults();
        const first = scanner.pageUrl(0);
        const second = scanner.pageUrl(1);
        assert.equal(first, 'https://slf.fm/transfers.php?sort=2&orderby=1&ucs=abc');
        assert.equal(second, 'https://slf.fm/transfers.php?sort=2&orderby=1&ucs=abc&page=2');
        assert.equal(new URL(first).searchParams.has('page'), false);
        assert.equal(new URL(second).searchParams.get('page'), '2');
        assert.equal(second.includes('page=1'), false, 'no ±1 candidate is returned');
        assert.equal(second.includes('page=3'), false, 'no ±1 candidate is returned');
        assert.equal(typeof scanner.pageUrlCandidates, 'undefined', 'legacy ±1 candidate API is removed');
        setLocation(sandbox, 'https://slf.fm/transfers.php?sort=2&orderby=1&ucs=abc&page=7#fragment');
        assert.equal(scanner.canonicalMarketUrl(), first);
    });

    await test('non-first-page launch fetches canonical page 1 and freezes native totals', async () => {
        const { scanner, sandbox } = makeScannerSandbox({ href: 'https://slf.fm/transfers.php?sort=2&page=3#fragment' });
        assert.equal(typeof scanner.currentPageIndexFromLocation, 'function', 'currentPageIndexFromLocation must be installed');
        assert.equal(typeof scanner.canonicalMarketUrl, 'function', 'canonicalMarketUrl must be installed');
        assert.equal(typeof scanner.fetchLogicalPage, 'function', 'fetchLogicalPage must be installed');
        assert.equal(typeof scanner.parsePagerInfo, 'function', 'parsePagerInfo must be installed');
        assert.equal(typeof scanner.runOriginal, 'function', 'pagination run wrapper must preserve runOriginal');
        setLocation(sandbox, 'https://slf.fm/transfers.php?sort=2&page=3#fragment');
        scanner.state = scanner.defaults();
        const firstDoc = marketDoc([rowFor(6479476)], { current: 1, start: 1, end: 50, total: 4106 });
        const firstHtml = firstDoc.innerHTML;
        const fetched = [];
        scanner.browserFetch = async url => {
            fetched.push(url);
            return { ok: true, status: 200, text: async () => firstHtml };
        };
        let originalCalled = 0;
        scanner.runOriginal = async function () { originalCalled++; };
        await scanner.run(false);
        assert.equal(originalCalled, 1);
        assert.equal(fetched.length, 1, 'only canonical page 1 is fetched for initialization');
        assert.equal(fetched[0], 'https://slf.fm/transfers.php?sort=2');
        assert.equal(fetched[0].includes('page='), false);
        assert.equal(scanner.state.totalPages, 83);
        assert.equal(scanner.state.pageSize, 50);
        assert.equal(scanner.state.totalPlayers, 4106);
        assert.equal(scanner.fixedTotalPages, 83);
    });

    await test('M5 fresh run ignores stale saved base and fetches canonical page 1', async () => {
        const href = 'https://slf.fm/transfers.php?sort=2&page=3';
        const { scanner, sandbox } = makeScannerSandbox({
            preseed: savedMeta('https://slf.fm/transfers.php?sort=5'),
            href
        });
        assert.equal(typeof scanner.currentPageIndexFromLocation, 'function', 'currentPageIndexFromLocation must be installed');
        assert.equal(typeof scanner.canonicalMarketUrl, 'function', 'canonicalMarketUrl must be installed');
        assert.equal(typeof scanner.fetchLogicalPage, 'function', 'fetchLogicalPage must be installed');
        assert.equal(typeof scanner.parsePagerInfo, 'function', 'parsePagerInfo must be installed');
        assert.equal(typeof scanner.runOriginal, 'function', 'pagination run wrapper must preserve runOriginal');
        setLocation(sandbox, href);
        scanner.state = scanner.loadMeta();
        assert.equal(scanner.state.baseUrl, 'https://slf.fm/transfers.php?sort=5', 'stale meta is preseeded');

        const firstHtml = marketDoc([rowFor(6479476)], { current: 1, start: 1, end: 50, total: 4106 }).innerHTML;
        const fetched = [];
        scanner.browserFetch = async url => {
            fetched.push(url);
            return { ok: true, status: 200, text: async () => firstHtml };
        };
        let originalCalled = 0;
        scanner.runOriginal = async () => { originalCalled++; };
        await scanner.run(false);

        assert.equal(originalCalled, 1, 'fresh run continues after initialization');
        assert.deepEqual(fetched, ['https://slf.fm/transfers.php?sort=2'], 'page 1 uses the current canonical market URL');
        assert.equal(fetched.some(url => url.includes('sort=5')), false, 'stale saved base is never fetched');
        assert.equal(scanner.state.baseUrl, 'https://slf.fm/transfers.php?sort=2');
    });

    await test('M5 resume with mismatched saved base returns with status and no fetch', async () => {
        const href = 'https://slf.fm/transfers.php?sort=2&page=3';
        const { scanner, sandbox } = makeScannerSandbox({
            preseed: savedMeta('https://slf.fm/transfers.php?sort=5'),
            href
        });
        assert.equal(typeof scanner.currentPageIndexFromLocation, 'function', 'currentPageIndexFromLocation must be installed');
        assert.equal(typeof scanner.canonicalMarketUrl, 'function', 'canonicalMarketUrl must be installed');
        assert.equal(typeof scanner.runOriginal, 'function', 'pagination run wrapper must preserve runOriginal');
        setLocation(sandbox, href);
        scanner.state = scanner.loadMeta();
        const statuses = [];
        scanner.status = text => statuses.push(String(text || ''));
        const fetched = [];
        scanner.browserFetch = async url => { fetched.push(url); throw new Error('must not fetch'); };
        let originalCalled = 0;
        scanner.runOriginal = async () => { originalCalled++; };

        await scanner.run(true);
        assert.equal(originalCalled, 0, 'mismatched resume must return before the original run');
        assert.deepEqual(fetched, [], 'mismatched resume performs no network fetch');
        assert.ok(statuses.some(text => text.includes('Выдача рынка изменилась')), 'mismatch status is explicit');
        assert.equal(scanner._initialFirstPage, null, 'no cross-base initialization page is retained');
    });

    await test('page signatures are sorted unique transfer keys and pinned ads do not change them', async () => {
        const { scanner } = makeScannerSandbox();
        assert.equal(typeof scanner.pageSignature, 'function', 'pageSignature must be installed');
        const unique = Array.from({ length: 50 }, (_, i) => ({ key: `transfer:${i + 1}` }));
        const pinned = [...unique, ...unique.slice(0, 5)].reverse();
        const signature = scanner.pageSignature(unique);
        assert.equal(signature, scanner.pageSignature([...unique].reverse()));
        assert.equal(signature, scanner.pageSignature(pinned), '55 rows with pinned duplicates have the 50-key signature');
        assert.equal(signature.startsWith('50:'), true);
        assert.equal(scanner.dedupeRows(pinned).length, 50, 'pinned ads dedupe by transfer key');
        assert.equal(scanner.pageSignature([{ key: 'transfer:b' }, { key: 'transfer:a' }, { key: 'transfer:a' }]), '2:transfer:a|transfer:b');
    });

    await test('parsePage emits transfer-only rows and drops rows without either identity', async () => {
        const { scanner } = makeScannerSandbox({ href: 'https://slf.fm/transfers.php?sort=2' });
        assert.equal(typeof scanner.parsePage, 'function', 'parsePage must be installed');
        assert.equal(typeof scanner.transferIdFromHref, 'function', 'transferIdFromHref must be installed');
        scanner.state = scanner.defaults();
        const transferOnlyById = `<div class="fmx-row fmx-tmarket" id="tl-9990001">
          <span data-col="name"><span class="flags c_en_18" title="Англия"></span><a href="/transfers.php?action=view&amp;transfer_id=9990001"><span class="wide_format">Тестов Игрок</span><span class="mobile_format">Тестов</span></a></span>
          <span data-col="price"><span title="10.00M">10M</span></span>
          <span data-col="actions"><a class="fmx-goto" href="/transfers.php?action=view&amp;transfer_id=9990001">детали</a></span>
        </div>`;
        const transferOnlyByGoto = `<div class="fmx-row fmx-tmarket" id="tl-unknown">
          <span data-col="name">Без Ссылки Игрок</span>
          <span data-col="actions"><a class="fmx-goto" href="/transfers.php?action=view&amp;transfer_id=9990002">детали</a></span>
        </div>`;
        const neither = `<div class="fmx-row fmx-tmarket" id="tl-malformed">
          <span data-col="name">Нет идентификатора</span><span data-col="price">10M</span>
        </div>`;
        const doc = marketDoc([FIRST_ROW, transferOnlyById, transferOnlyByGoto, neither]);
        const rows = scanner.parsePage(doc, 0, 'https://slf.fm/transfers.php?sort=2');

        assert.equal(rows.length, 3, 'normal row plus two transfer-only rows; neither-id row is dropped');
        const byId = rows.find(row => row.transferId === '9990001');
        assert.ok(byId, 'tl-id transfer-only row is emitted');
        assert.equal(byId.key, 'transfer:9990001');
        assert.equal(byId.playerId, '');
        assert.equal(byId.playerUrl, '');
        assert.equal(byId.name, 'Тестов Игрок');
        assert.equal(byId.transferDetailUrl, 'https://slf.fm/transfers.php?action=view&transfer_id=9990001');
        assert.equal(byId.price, null);
        assert.deepEqual(plain(byId.positions), []);

        const byGoto = rows.find(row => row.transferId === '9990002');
        assert.ok(byGoto, 'goto transfer_id supplies identity when row id is not numeric');
        assert.equal(byGoto.playerId, '');
        assert.equal(byGoto.name, 'Без Ссылки Игрок');
        assert.equal(byGoto.transferDetailUrl, 'https://slf.fm/transfers.php?action=view&transfer_id=9990002');
        assert.equal(rows.some(row => row.name === 'Нет идентификатора'), false, 'row with neither id is dropped');
        const normal = rows.find(row => row.playerId === '6763971');
        assert.ok(normal, 'ordinary player row remains intact');
        assert.equal(normal.transferId, '6479476');
    });

    await test('transfer-only row can resolve player identity from its detail page', async () => {
        const { scanner } = makeScannerSandbox({ href: 'https://slf.fm/transfers.php?sort=2' });
        assert.equal(typeof scanner.resolvePlayerIdentity, 'function', 'resolvePlayerIdentity must be installed');
        assert.equal(typeof scanner.resolvePlayerIdentityFromDocument, 'function', 'detail identity resolver must be installed');
        const row = {
            key: 'transfer:9990001',
            transferId: '9990001',
            transferDetailUrl: 'https://slf.fm/transfers.php?action=view&transfer_id=9990001',
            playerId: '',
            playerUrl: '',
            name: 'Тестов Игрок'
        };
        const detailDoc = parseHtml(`<div class="trv__player-name">Тестов Игрок</div>
          <a href="/player.php?action=view&amp;id=6763971" title="Тестов Игрок">профиль</a>`);
        const requested = [];
        scanner.fetchDocumentUrl = async url => {
            requested.push(url);
            return detailDoc;
        };
        const resolved = await scanner.resolvePlayerIdentity(row);
        assert.deepEqual(requested, [row.transferDetailUrl]);
        assert.equal(resolved.playerId, '6763971');
        assert.equal(resolved.playerUrl, 'https://slf.fm/player.php?action=view&id=6763971');
    });

    await test('empty and replayed fetched pages are explicit errors', async () => {
        const { scanner } = makeScannerSandbox();
        assert.equal(typeof scanner.fetchLogicalPage, 'function', 'fetchLogicalPage must be installed');
        assert.equal(typeof scanner.validateFetchedPage, 'function', 'validateFetchedPage must be installed');
        assert.equal(typeof scanner.pageSignature, 'function', 'pageSignature must be installed');
        assert.equal(typeof scanner.parsePage, 'function', 'parsePage must be installed');
        assert.equal(typeof scanner.pageUrl, 'function', 'pageUrl must be installed');
        assert.equal(typeof scanner.parsePagerInfo, 'function', 'parsePagerInfo must be installed');
        scanner.state = scanner.defaults();
        scanner.state.baseUrl = 'https://slf.fm/transfers.php';
        const emptyDoc = marketDoc([], { current: 1 });
        scanner.fetchDocumentUrl = async () => emptyDoc;
        await assert.rejects(() => scanner.fetchLogicalPage(0, new Set()), /empty_market_page_1/);

        const row = rowFor(6479476);
        const doc = marketDoc([row], { current: 1 });
        scanner.fetchDocumentUrl = async () => doc;
        const rows = scanner.parsePage(doc, 0, scanner.pageUrl(0));
        const signature = scanner.pageSignature(rows);
        await assert.rejects(() => scanner.fetchLogicalPage(0, new Set([signature])), /duplicate_market_page_1/);
    });

    await test('wrong current-page indicator is rejected instead of silently substituted', async () => {
        const { scanner } = makeScannerSandbox();
        assert.equal(typeof scanner.validateFetchedPage, 'function', 'validateFetchedPage must be installed');
        assert.equal(typeof scanner.pageUrl, 'function', 'pageUrl must be installed');
        assert.equal(typeof scanner.parsePagerInfo, 'function', 'parsePagerInfo must be installed');
        const doc = marketDoc([rowFor(6479476)], { current: 1 });
        assert.throws(() => scanner.validateFetchedPage(doc, 1, scanner.pageUrl(1)), /wrong_page_expected_2_got_1/);
    });

    await test('scan checkpoints nextPage only after a successful append', async () => {
        const { scanner, sandbox } = makeScannerSandbox();
        setLocation(sandbox, 'https://slf.fm/transfers.php');
        scanner.state = scanner.defaults();
        scanner.state.baseUrl = 'https://slf.fm/transfers.php';
        scanner.state.totalPages = 1;
        scanner.fixedTotalPages = 1;
        const events = [];
        scanner.appendCollection = async (name, rows) => { events.push({ type: 'append', name, count: rows.length }); };
        scanner.saveMeta = function () { events.push({ type: 'save', nextPage: this.state.nextPage, phase: this.state.phase }); };
        await scanner.scanAllPages(false);
        assert.equal(scanner.state.phase, 'enrich');
        assert.equal(scanner.state.nextPage, 1);
        assert.equal(scanner.state.scannedPages, 1);
        assert.equal(events[0].type, 'append');
        assert.equal(events[0].count, 1);
        assert.equal(events[1].type, 'save');
        assert.equal(events[1].nextPage, 1, 'checkpoint is written after append');
    });

    await test('resume reconstructs prior page keys from the VPS index and continues at nextPage', async () => {
        const { scanner } = makeScannerSandbox();
        scanner.state = scanner.defaults();
        scanner.state.baseUrl = 'https://slf.fm/transfers.php';
        scanner.state.totalPages = 2;
        scanner.state.nextPage = 1;
        scanner.state.scannedPages = 1;
        scanner.fixedTotalPages = 2;
        const prior = { key: 'transfer:1', page: 0 };
        const next = { key: 'transfer:2', page: 1 };
        const reads = [];
        const appended = [];
        scanner.readCollection = async name => { reads.push(name); return [prior]; };
        scanner.fetchLogicalPage = async page => {
            assert.equal(page, 1);
            return { pageRows: [next], signature: scanner.pageSignature([next]), pageUrl: scanner.pageUrl(1) };
        };
        scanner.appendCollection = async (name, rows) => { appended.push({ name, rows: plain(rows) }); };
        scanner.saveMeta = () => {};
        await scanner.scanAllPages(true);
        assert.deepEqual(reads, [scanner.indexCollection]);
        assert.equal(appended.length, 1);
        assert.equal(appended[0].rows[0].key, 'transfer:2');
        assert.equal(scanner.state.nextPage, 2);
    });

    await test('resume rejects a replayed page reconstructed from the index', async () => {
        const { scanner } = makeScannerSandbox();
        assert.equal(typeof scanner.fetchLogicalPage, 'function', 'fetchLogicalPage must be installed');
        assert.equal(typeof scanner.scanAllPages, 'function', 'scanAllPages must be installed');
        assert.equal(typeof scanner.validateFetchedPage, 'function', 'validateFetchedPage must be installed');
        assert.equal(typeof scanner.parsePagerInfo, 'function', 'parsePagerInfo must be installed');
        assert.equal(typeof scanner.pageSignature, 'function', 'pageSignature must be installed');
        assert.equal(typeof scanner.pageUrl, 'function', 'pageUrl must be installed');
        scanner.state = scanner.defaults();
        scanner.state.baseUrl = 'https://slf.fm/transfers.php';
        scanner.state.totalPages = 2;
        scanner.state.nextPage = 1;
        scanner.state.scannedPages = 1;
        scanner.fixedTotalPages = 2;
        const prior = { key: 'transfer:1', page: 0 };
        scanner.readCollection = async () => [prior];
        scanner.fetchLogicalPage = async () => ({ pageRows: [prior], signature: scanner.pageSignature([prior]), pageUrl: scanner.pageUrl(1) });
        scanner.appendCollection = async () => { throw new Error('must not append a replay'); };
        scanner.saveMeta = () => {};
        await assert.rejects(() => scanner.scanAllPages(true), /Повторная страница рынка/);
    });

    await test('run state machine reaches idle, scan, enrich and complete without clearing on failure', async () => {
        const { scanner } = makeScannerSandbox();
        scanner.state = scanner.defaults();
        scanner.state.baseUrl = 'https://slf.fm/transfers.php';
        scanner.state.totalPages = 1;
        scanner.fixedTotalPages = 1;
        const phases = [];
        scanner.clearRemoteSession = async () => {};
        scanner.scanAllPages = async function () { this.state.phase = 'scan'; phases.push(this.state.phase); this.state.phase = 'enrich'; };
        scanner.readCollection = async name => name === scanner.indexCollection ? [{ key: 'transfer:1', playerId: '1' }] : [];
        scanner.enrichCandidates = async function () { phases.push(this.state.phase); this.finalRows = []; };
        scanner.saveMeta = function () { phases.push(this.state.phase); };
        scanner.setRunning = () => {};
        await scanner.runOriginal(false);
        assert.equal(scanner.state.phase, 'complete');
        assert.ok(phases.includes('idle'), 'fresh defaults are saved in idle phase');
        assert.ok(phases.includes('scan'));
        assert.ok(phases.includes('enrich'));
        assert.equal(phases.at(-1), 'complete');
    });

    await test('reset clears rankingSourceRows and active v10 metadata', async () => {
        const { scanner, removed } = makeScannerSandbox();
        scanner.state = scanner.defaults();
        scanner.rankingSourceRows = [{ key: 'transfer:1' }];
        scanner.rows = [{ key: 'transfer:1' }];
        scanner.finalRows = [{ key: 'transfer:1' }];
        scanner.clearRemoteSession = async () => {};
        scanner.setRunning = () => {};
        await scanner.reset();
        assert.equal(scanner.rankingSourceRows.length, 0);
        assert.equal(scanner.rows.length, 0);
        assert.equal(scanner.finalRows.length, 0);
        assert.equal(scanner.state.phase, 'idle');
        assert.ok(removed.includes(V10_KEY));
    });

    await test('v10 schema is declared once and policies preserve preseeded active metadata', async () => {
        const active = {
            schema: V10_KEY,
            baseUrl: 'https://slf.fm/transfers.php?sort=2',
            totalPlayers: 4106,
            pageSize: 50,
            totalPages: 83,
            nextPage: 4,
            scannedPages: 4,
            indexedPlayers: 200,
            enrichedPlayers: 20,
            maxPrice: 0,
            phase: 'scan'
        };
        const { scanner, storageWrites } = makeScannerSandbox({ preseed: active });
        assert.equal(scanner.storageKey, V10_KEY);
        assert.equal(scanner.schema, V10_KEY);
        assert.equal(scanner.state, null, 'policy evaluation must not initialize/overwrite active state');
        assert.equal(storageWrites.length, 0, 'policy evaluation must not write storage');
        const loaded = scanner.loadMeta();
        assert.equal(loaded.schema, V10_KEY);
        assert.equal(loaded.nextPage, 4);
        assert.equal(loaded.totalPages, 83);
        assert.equal(loaded.phase, 'scan');
        assert.equal(scanner.legacyStorageKeys.length, 9, 'v1–v9 cleanup chain remains declared by the base');
    });

    await test('four ranking modes and labels are installed', async () => {
        const { scanner } = makeScannerSandbox();
        assert.deepEqual(plain(scanner.rankingLabels), {
            young: 'Молодые на вырост',
            now: 'Здесь и сейчас',
            veteran: 'Ветераны за недорого',
            delta: 'Максимальный рост'
        });
        assert.equal(scanner.rankingMode, 'young');
        const tabs = scanner.renderRankingTabs();
        for (const mode of ['young', 'now', 'veteran', 'delta']) assert.ok(tabs.includes(`data-slf-ranking="${mode}"`));
    });

    if (failures.length) {
        console.error(`[transfer-candidate-pagination] ${failures.length} failing assertion(s)`);
        for (const { name, error } of failures) console.error(`  - ${name}: ${error.stack || error.message}`);
        process.exitCode = 1;
    } else {
        console.log('[transfer-candidate-pagination] OK: pager, URLs, validation, dedupe, sessions, v10 init, rankings');
    }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) runPaginationTests().catch(error => { console.error(error); process.exitCode = 1; });

export { makeScannerSandbox, marketDoc, rowFor, setLocation };
