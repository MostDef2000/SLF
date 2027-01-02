#!/usr/bin/env node
// #525 — FMX market parser contract tests.
//
// This file also owns the tiny, dependency-free HTML/DOM shim used by the
// sibling node suites.  It is deliberately a test shim, not a browser DOM:
// it implements only the selectors and node operations used by the real
// transfer-analyzer modules.  Fixtures below are sanitized extracts of the
// live fm2026 v2 markup; no /tmp probe files are needed at run time.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

// ---------------------------------------------------------------------------
// Minimal HTML parser / selector engine (node stdlib only).
// ---------------------------------------------------------------------------

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const kebab = name => String(name).replace(/[A-Z]/g, ch => `-${ch.toLowerCase()}`);
const camel = name => String(name).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());

function decodeEntities(value) {
    return String(value ?? '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, entity) => {
        const lower = entity.toLowerCase();
        if (lower === 'amp') return '&';
        if (lower === 'lt') return '<';
        if (lower === 'gt') return '>';
        if (lower === 'quot') return '"';
        if (lower === 'apos') return "'";
        if (lower === 'nbsp') return '\u00a0';
        if (lower.startsWith('#x')) return String.fromCodePoint(parseInt(lower.slice(2), 16));
        if (lower.startsWith('#')) return String.fromCodePoint(parseInt(lower.slice(1), 10));
        return whole;
    });
}

class MiniText {
    constructor(text, parentNode = null) {
        this.nodeType = 3;
        this.textContent = String(text ?? '');
        this.parentNode = parentNode;
    }
    get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
    cloneNode() { return new MiniText(this.textContent); }
}

function parseStyle(style, target) {
    for (const declaration of String(style || '').split(';')) {
        const colon = declaration.indexOf(':');
        if (colon < 0) continue;
        const name = declaration.slice(0, colon).trim();
        const value = declaration.slice(colon + 1).trim();
        if (name) target[name] = value;
    }
}

function matchesSimple(el, simple) {
    if (!el || el.nodeType !== 1) return false;
    if (simple === ':scope') return el === el.__scope;
    let rest = simple;
    const tag = rest.match(/^[a-zA-Z][a-zA-Z0-9_-]*/);
    if (tag) {
        if (el.tagName !== tag[0].toUpperCase()) return false;
        rest = rest.slice(tag[0].length);
    }
    const tokens = rest.match(/:not\([^)]*\)|[.#][A-Za-z0-9_-]+|\[[^\]]+\]/g) || [];
    for (const token of tokens) {
        if (token.startsWith('.')) {
            if (!el.classList.contains(token.slice(1))) return false;
        } else if (token.startsWith('#')) {
            if (el.id !== token.slice(1)) return false;
        } else if (token.startsWith(':not(')) {
            if (matchesSimple(el, token.slice(5, -1))) return false;
        } else {
            const body = token.slice(1, -1);
            const match = body.match(/^([^\s*=]+)(?:(\*?=)(?:"([^"]*)"|'([^']*)'|([^\]]*)))?$/);
            if (!match) return false;
            const name = match[1];
            const operator = match[2] || '';
            const expected = match[3] ?? match[4] ?? match[5] ?? '';
            const actual = el.getAttribute(name);
            if (operator === '') {
                if (actual === null) return false;
            } else if (operator === '=') {
                if (String(actual ?? '') !== expected) return false;
            } else if (!String(actual ?? '').includes(expected)) {
                return false;
            }
        }
    }
    return true;
}

function selectorParts(selector) {
    const tokens = String(selector).trim().match(/[^\s>]+|\s*>\s*|\s+/g) || [];
    const parts = [];
    let combinator = null;
    for (const token of tokens) {
        if (token.includes('>')) {
            combinator = '>';
        } else if (/^\s+$/.test(token)) {
            if (parts.length && combinator === null) combinator = ' ';
        } else {
            parts.push({ simple: token, combinator: parts.length ? (combinator || ' ') : null });
            combinator = null;
        }
    }
    return parts;
}

function matchesPart(el, parts, index, scope) {
    if (!el || el.nodeType !== 1) return false;
    const part = parts[index];
    if (part.simple === ':scope') return el === scope;
    if (!matchesSimple(el, part.simple)) return false;
    if (index === 0) return true;
    const combinator = part.combinator || ' ';
    if (combinator === '>') {
        return !!el.parentElement && matchesPart(el.parentElement, parts, index - 1, scope);
    }
    let ancestor = el.parentElement;
    while (ancestor) {
        if (matchesPart(ancestor, parts, index - 1, scope)) return true;
        ancestor = ancestor.parentElement;
    }
    return false;
}

function matchesSelector(el, selector, scope) {
    const parts = selectorParts(selector);
    return parts.length > 0 && matchesPart(el, parts, parts.length - 1, scope);
}

function descendants(root, includeRoot = false) {
    const result = [];
    const visit = node => {
        if (node.nodeType === 1) result.push(node);
        for (const child of node.childNodes || []) visit(child);
    };
    if (includeRoot && root.nodeType === 1) result.push(root);
    for (const child of root.childNodes || []) visit(child);
    return result;
}

function queryAll(root, selector, includeRoot = false) {
    const alternatives = String(selector).split(',').map(value => value.trim()).filter(Boolean);
    const result = [];
    const seen = new Set();
    for (const el of descendants(root, includeRoot)) {
        if (seen.has(el)) continue;
        if (alternatives.some(alternative => matchesSelector(el, alternative, root))) {
            seen.add(el);
            result.push(el);
        }
    }
    return result;
}

function serialize(node) {
    if (node.nodeType === 3) return node.textContent;
    const attrs = Object.entries(node.attributes || {}).map(([key, value]) => ` ${key}="${String(value).replace(/"/g, '&quot;')}"`).join('');
    return `<${node.tagName.toLowerCase()}${attrs}>${(node.childNodes || []).map(serialize).join('')}</${node.tagName.toLowerCase()}>`;
}

class MiniElement {
    constructor(tagName = 'div', attributes = {}) {
        this.nodeType = 1;
        this.tagName = String(tagName).toUpperCase();
        this.attributes = {};
        this.childNodes = [];
        this.parentNode = null;
        this.dataset = {};
        this.style = {};
        this.classList = {
            contains: name => this.className.split(/\s+/).filter(Boolean).includes(name),
            add: (...names) => {
                const values = this.className.split(/\s+/).filter(Boolean);
                for (const name of names) if (!values.includes(name)) values.push(name);
                this.className = values.join(' ');
            },
            remove: (...names) => { this.className = this.className.split(/\s+/).filter(name => name && !names.includes(name)).join(' '); },
            [Symbol.iterator]: () => this.className.split(/\s+/).filter(Boolean)[Symbol.iterator]()
        };
        for (const [name, value] of Object.entries(attributes)) this.setAttribute(name, value);
    }
    get children() { return this.childNodes.filter(node => node.nodeType === 1); }
    get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
    get id() { return this.getAttribute('id') || ''; }
    set id(value) { this.setAttribute('id', value); }
    get className() { return this.getAttribute('class') || ''; }
    set className(value) { this.setAttribute('class', value); }
    get hidden() { return this.hasAttribute('hidden'); }
    set hidden(value) { if (value) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
    get textContent() { return this.childNodes.map(node => node.textContent || '').join(''); }
    set textContent(value) {
        this.childNodes = [];
        if (String(value ?? '')) this.appendChild(new MiniText(value));
    }
    get innerText() { return this.textContent; }
    set innerText(value) { this.textContent = value; }
    get innerHTML() { return this.childNodes.map(serialize).join(''); }
    set innerHTML(value) {
        this.childNodes = [];
        const parsed = parseHtml(String(value ?? ''));
        for (const child of [...parsed.childNodes]) this.appendChild(child);
    }
    get firstElementChild() { return this.children[0] || null; }
    get nextElementSibling() {
        if (!this.parentElement) return null;
        const siblings = this.parentElement.children;
        return siblings[siblings.indexOf(this) + 1] || null;
    }
    get nextSibling() {
        if (!this.parentNode) return null;
        const siblings = this.parentNode.childNodes;
        return siblings[siblings.indexOf(this) + 1] || null;
    }
    get href() { return this.getAttribute('href') || ''; }
    setAttribute(name, value) {
        const key = String(name);
        const text = String(value ?? '');
        this.attributes[key] = text;
        if (key.startsWith('data-')) this.dataset[camel(key.slice(5))] = text;
        if (key === 'style') parseStyle(text, this.style);
    }
    getAttribute(name) {
        const key = String(name);
        if (Object.hasOwn(this.attributes, key)) return this.attributes[key];
        if (key.startsWith('data-')) {
            const value = this.dataset[camel(key.slice(5))];
            return value === undefined ? null : String(value);
        }
        return null;
    }
    hasAttribute(name) { return this.getAttribute(name) !== null; }
    removeAttribute(name) {
        delete this.attributes[name];
        if (name.startsWith('data-')) delete this.dataset[camel(name.slice(5))];
    }
    appendChild(node) {
        if (node.parentNode) node.parentNode.removeChild(node);
        node.parentNode = this;
        this.childNodes.push(node);
        return node;
    }
    insertBefore(node, reference) {
        if (node.parentNode) node.parentNode.removeChild(node);
        node.parentNode = this;
        if (reference == null) {
            this.childNodes.push(node);
            return node;
        }
        const index = this.childNodes.indexOf(reference);
        if (index < 0) this.childNodes.push(node);
        else this.childNodes.splice(index, 0, node);
        return node;
    }
    removeChild(node) {
        const index = this.childNodes.indexOf(node);
        if (index >= 0) this.childNodes.splice(index, 1);
        node.parentNode = null;
        return node;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    cloneNode(deep = false) {
        const copy = new MiniElement(this.tagName, this.attributes);
        copy.dataset = { ...this.dataset };
        copy.style = { ...this.style };
        if (deep) for (const child of this.childNodes) copy.appendChild(child.cloneNode(true));
        return copy;
    }
    querySelectorAll(selector) { return queryAll(this, selector); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    matches(selector) { return matchesSelector(this, selector, this); }
    closest(selector) {
        let node = this;
        while (node) {
            if (matchesSelector(node, selector, node)) return node;
            node = node.parentElement;
        }
        return null;
    }
    getElementById(id) { return descendants(this, true).find(el => el.id === id) || null; }
}

function tagEnd(html, start) {
    let quote = null;
    for (let i = start; i < html.length; i++) {
        const ch = html[i];
        if (quote) {
            if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '>') return i;
    }
    return -1;
}

function parseStartTag(raw) {
    const match = raw.match(/^<\s*([a-zA-Z][a-zA-Z0-9_-]*)/);
    if (!match) return null;
    const tagName = match[1];
    const attributes = {};
    const rest = raw.slice(match[0].length, raw.lastIndexOf('>'));
    const attrPattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let attr;
    while ((attr = attrPattern.exec(rest))) {
        attributes[attr[1]] = decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? '');
    }
    return { tagName, attributes };
}

function parseHtml(html) {
    const doc = new MiniElement('#document');
    doc.documentElement = doc;
    doc.body = doc;
    doc.head = doc;
    doc.readyState = 'complete';
    doc.createElement = tag => new MiniElement(tag);
    let current = doc;
    const source = String(html ?? '');
    let cursor = 0;
    while (cursor < source.length) {
        const next = source.indexOf('<', cursor);
        if (next < 0) {
            current.appendChild(new MiniText(decodeEntities(source.slice(cursor))));
            break;
        }
        if (next > cursor) current.appendChild(new MiniText(decodeEntities(source.slice(cursor, next))));
        if (source.startsWith('<!--', next)) {
            const end = source.indexOf('-->', next + 4);
            cursor = end < 0 ? source.length : end + 3;
            continue;
        }
        const end = tagEnd(source, next + 1);
        if (end < 0) {
            current.appendChild(new MiniText(decodeEntities(source.slice(next))));
            break;
        }
        const raw = source.slice(next, end + 1);
        cursor = end + 1;
        if (/^<\s*\//.test(raw)) {
            const tag = raw.match(/^<\s*\/\s*([a-zA-Z][a-zA-Z0-9_-]*)/)?.[1]?.toUpperCase();
            let node = current;
            while (node && node !== doc && node.tagName !== tag) node = node.parentNode;
            if (node && node !== doc) current = node.parentNode || doc;
            continue;
        }
        if (/^<!/.test(raw)) continue;
        const parsed = parseStartTag(raw);
        if (!parsed) continue;
        const el = new MiniElement(parsed.tagName, parsed.attributes);
        current.appendChild(el);
        if (!VOID_TAGS.has(parsed.tagName.toLowerCase()) && !/\/\s*>$/.test(raw)) current = el;
    }
    return doc;
}

class MiniDOMParser {
    parseFromString(html) { return parseHtml(html); }
}

// ---------------------------------------------------------------------------
// Sanitized live FMX extracts.  The first row is the numeric oracle from
// market.dom.html (tl-6479476); the second supplies the potential-image case.
// ---------------------------------------------------------------------------

const FIRST_ROW = `
<div class="fmx-row fmx-tmarket transfers-ui__color_1" id="tl-6479476" data-status="0">
  <span class="fmx-name" data-col="name">
    <span class="flags c_en_18" title="Англия (en)"></span>
    <a href="/player.php?action=view&amp;id=6763971" title="Клуб: ФАР"><span class="wide_format">Эрнисон Гарри</span><span class="mobile_format">Эрнисон</span></a>
  </span>
  <span class="fmx-club wide_format" data-col="club"><a href="/roster.php?id=24054" title="ФАР">ФАР</a></span>
  <span class="fmx-binds wide_format" data-col="real"><a href="/alter.php?id=6763971">профиль</a></span>
  <span class="fmx-pos" data-col="pos"><b>cm</b><span class="extra_position">am</span></span>
  <span class="fmx-num fmx-age" data-col="age"><span title="03.03.2002">24</span></span>
  <span class="fmx-num3" data-col="talent">2</span>
  <span data-col="skill"><span class="fmx-rating">151</span></span>
  <span data-col="pot"></span>
  <span data-col="nom">0.0Н</span>
  <span data-col="tm"><a class="fmx-tmv" href="https://www.transfermarkt.com/harry-arnison/profil/spieler/1049946" title="Рыночная стоимость: 0.00M €"><span class="fmx-tmv__num">—<small>€</small></span></a></span>
  <span data-col="price"><span title="20.20M">20.2M</span></span>
  <span data-col="loan" title="Арендный номинал: 25.90M">25.9M</span>
  <span data-col="date"><span class="mobile_format">2 дн.</span><span class="wide_format">04-01-2027, 18:40</span></span>
  <span data-col="bets"><span class="fmx-bets__count">0</span></span>
  <span data-col="actions"><a href="/transfers.php?action=view&amp;transfer_id=6479476&amp;adv=tracking" class="fmx-goto">детали</a></span>
</div>`;

const POTENTIAL_ROW = `
<div class="fmx-row fmx-tmarket" id="tl-6473705">
  <span data-col="name"><a href="/player.php?action=view&amp;id=5612899" title="Клуб: Нанси"><span class="wide_format">Бондо Уоррен</span></a></span>
  <span data-col="pos"><b>cm</b><span class="extra_position">dm</span></span>
  <span data-col="age"><span title="15.09.2003">23</span></span>
  <span data-col="talent">5</span><span data-col="skill"><span class="fmx-rating">150</span></span>
  <span data-col="pot"><img src="/images/potencial/3.png" title="Потенциал"></span>
  <span data-col="price"><span title="1.50M">1.5M</span></span>
  <span data-col="bets"><span class="fmx-bets__count">2</span></span>
  <span data-col="date"><span class="wide_format">05-01-2027, 10:00</span></span>
  <span data-col="actions"><a class="fmx-goto" href="/transfers.php?action=view&amp;transfer_id=6473705">детали</a></span>
</div>`;

const MALFORMED_ROW = `
<div class="fmx-row fmx-tmarket" id="tl-malformed">
  <span data-col="name">Нет идентификатора</span><span data-col="price">10M</span>
</div>`;

const FMX_FIXTURE = `<div class="fmx-rows fmx-market fmx-market--tight">
  <div class="fmx-rows__head fmx-tmarket"><span data-col="name">Фамилия Имя</span></div>
  ${FIRST_ROW}${POTENTIAL_ROW}${MALFORMED_ROW}
</div>
<table class="mint-table off-reg__table"><tr><td>offers</td></tr></table>
<table class="mint-table rq-table"><tr><td>requests</td></tr></table>`;

// No player.php anchor: the alter link supplies identity and the name cell
// supplies the label.  The actions href is deliberately independent of the
// row id so the canonical-transfer-id regression can reuse this fixture.
const ALTER_FALLBACK_ROW = `
<div class="fmx-row fmx-tmarket" id="tl-111">
  <span class="fmx-name" data-col="name"><span class="flags c_en_18" title="Англия (en)"></span><span>Alpha Name</span></span>
  <span data-col="real"><a href="/alter.php?id=9001">профиль</a></span>
  <span data-col="actions"><a class="fmx-goto" href="/transfers.php?action=view&amp;transfer_id=111">детали</a></span>
</div>`;
const MISMATCHED_TRANSFER_ROW = ALTER_FALLBACK_ROW.replace('transfer_id=111', 'transfer_id=222');

const sorterRow = (id, playerId, name) => FIRST_ROW
    .replaceAll('6479476', id)
    .replaceAll('6763971', playerId)
    .replaceAll('Эрнисон Гарри', name);
const SORTER_FIXTURE = `<div class="fmx-rows fmx-market">
  <div class="fmx-rows__head fmx-tmarket"><span data-col="name">Фамилия Имя</span></div>
  ${sorterRow('111', '9001', 'Alpha Name')}
  <div class="fmx-row fmx-tmarket" id="tl-222" hidden><span data-col="name">Hidden Row</span></div>
  <div class="mint-empty">empty</div>
  ${sorterRow('333', '9002', 'Beta Name')}
  ${sorterRow('444', '9003', 'Gamma Name')}
</div>`;

function makeAnalyzerSandbox() {
    const document = parseHtml(FMX_FIXTURE);
    const debugLogs = [];
    const sandbox = {
        console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
        URL, URLSearchParams, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error,
        location: { pathname: '/transfers.php', search: '', href: 'https://slf.fm/transfers.php', origin: 'https://slf.fm' },
        document,
        CONFIG: { TRANSFER_ANALYZER: { slfAlter: { eligibleMinutesPct: 40 } } },
        buildSlfUrl: value => `https://slf.fm${value}`,
        debugLog: (...args) => debugLogs.push(args),
        setTimeout: () => 0,
        clearTimeout() {},
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        DOMParser: MiniDOMParser
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    for (const file of [
        'src/modules/transfer-analyzer/transfer-market-analyzer.js',
        'src/modules/transfer-analyzer/transfer-table-locator.js',
        'src/modules/transfer-analyzer/transfer-money-parser.js',
        'src/modules/transfer-analyzer/transfer-table-sorter.js'
    ]) vm.runInContext(read(file), sandbox, { filename: file });
    vm.runInContext('globalThis.__Analyzer = TransferMarketAnalyzer;', sandbox);
    return { sandbox, analyzer: sandbox.__Analyzer, document, debugLogs };
}

const failures = [];
function test(name, fn) {
    try {
        fn();
        console.log(`ok — ${name}`);
    } catch (error) {
        failures.push({ name, error });
        console.error(`not ok — ${name}: ${error.message}`);
    }
}

function runFmxTests() {
    const { analyzer, document } = makeAnalyzerSandbox();

    test('FMX root is selected and legacy offers/requests tables are not', () => {
        const marketRoot = analyzer.findTransferTable(document);
        assert.ok(marketRoot, 'expected .fmx-rows.fmx-market');
        assert.equal(marketRoot.classList.contains('fmx-market'), true);
        const offersOnly = parseHtml('<table class="mint-table off-reg__table"><tr><td>offers</td></tr></table><table class="mint-table rq-table"><tr><td>requests</td></tr></table>');
        assert.equal(analyzer.findTransferTable(offersOnly), null, 'offers/requests must not mount as the market');
        assert.equal(typeof analyzer.marketRowElements, 'function', 'native FMX row enumerator is installed');
        if (typeof analyzer.marketRowElements === 'function') {
            assert.equal(analyzer.marketRowElements(marketRoot).length, 3, 'only direct market rows, not the header');
        }
    });

    test('market route excludes detail and removed history surfaces', () => {
        const { sandbox } = makeAnalyzerSandbox();
        sandbox.location.pathname = '/transfers.php';
        sandbox.location.search = '?action=view&transfer_id=6479476';
        assert.equal(sandbox.__Analyzer.isPage(), false, 'detail is not a market page');
        sandbox.location.search = '?action=history';
        assert.equal(sandbox.__Analyzer.isPage(), false, 'history is not a market page');
        sandbox.location.search = '';
        assert.equal(sandbox.__Analyzer.isPage(), true, 'canonical market route is accepted');
    });

    test('live first row follows the FMX data-col contract', () => {
        const rowEl = document.querySelector('#tl-6479476');
        const row = analyzer.parseRow(rowEl, 0);
        assert.ok(row, 'first FMX row must parse');
        assert.equal(row.playerId, '6763971');
        assert.equal(row.name, 'Эрнисон Гарри', 'name comes from wide_format, never anchor title/club');
        assert.notEqual(row.name, 'ФАР');
        assert.deepEqual(plain(row.positions), ['CM', 'AM']);
        assert.equal(row.age, 24, 'age is the visible number, not the birthdate title');
        assert.equal(row.talent, 2);
        assert.equal(row.scoutSkill, 151);
        assert.equal(row.slfPrice, 20200000, '20.20M title token is the price');
        assert.equal(row.slfPriceText, '20.20M');
        assert.equal(row.slfBids, 0, 'zero bids are preserved');
        assert.equal(row.transferId, '6479476');
        assert.equal(row.endDateText, '04-01-2027, 18:40');
        assert.equal(row.potentialLevel, null, 'missing potential image stays null');
        assert.equal(row.nominalRatio, null, '0.0Н is not a positive nominal ratio');
        assert.equal(row.nominalBase, null);
        assert.notEqual(row.slfPrice, 25900000, 'loan value must not be used as price');
        assert.equal(rowEl.dataset.slfOriginalIndex, '0');
        assert.equal(rowEl.dataset.slfPlayerId, '6763971');
    });

    test('potential image and malformed identity handling', () => {
        const potential = analyzer.parseRow(document.querySelector('#tl-6473705'), 1);
        assert.ok(potential);
        assert.equal(potential.potentialLevel, 3, 'numeric potential basename is extracted');
        assert.equal(potential.potentialText, 'Потенциал');
        assert.equal(analyzer.parseRow(document.querySelector('#tl-malformed'), 2), null, 'row without player identity is skipped');
        if (typeof analyzer.parseVisibleRows === 'function') {
            const visible = analyzer.parseVisibleRows(document);
            assert.equal(visible.length, 2, 'malformed row is excluded from visible results');
            assert.deepEqual(plain(visible.map(row => row.playerId)), ['6763971', '5612899']);
        } else {
            assert.fail('parseVisibleRows is missing');
        }
    });

    test('name cell fallback parses identity and label without a player anchor', () => {
        const { analyzer } = makeAnalyzerSandbox();
        const rowEl = parseHtml(ALTER_FALLBACK_ROW).querySelector('#tl-111');
        const row = analyzer.parseRow(rowEl, 0);
        assert.ok(row, 'alter-link fallback must make the row parseable');
        assert.equal(row.playerId, '9001');
        assert.equal(row.name, 'Alpha Name', 'name comes from the name cell, flags removed');
        assert.ok(row.name.length > 0, 'name fallback must not be empty');
        assert.equal(row.transferId, '111');
    });

    test('row transfer id is authoritative over a mismatched actions href', () => {
        const { analyzer, debugLogs } = makeAnalyzerSandbox();
        const rowEl = parseHtml(MISMATCHED_TRANSFER_ROW).querySelector('#tl-111');
        const row = analyzer.parseRow(rowEl, 0);
        assert.ok(row);
        assert.equal(row.transferId, '111', 'tl-111 wins over transfer_id=222');
        assert.equal(row.transferDetailUrl, 'https://slf.fm/transfers.php?action=view&transfer_id=111');
        assert.ok(debugLogs.some(args => String(args[0]).includes('transfer id mismatch')), 'mismatch is logged');
    });

    test('original index and dataset are captured once and never overwritten', () => {
        const { analyzer, document: doc } = makeAnalyzerSandbox();
        const rowEl = doc.querySelector('#tl-6473705');
        const first = analyzer.parseRow(rowEl, 1);
        assert.ok(first);
        assert.equal(first.originalIndex, 1);
        assert.equal(rowEl.dataset.slfOriginalIndex, '1', 'dataset is initialized when absent');

        rowEl.parentNode.appendChild(rowEl); // simulate a sort moving the row
        const reparsed = analyzer.parseRow(rowEl, 0);
        assert.equal(reparsed.originalIndex, 1, 're-parse keeps the original index');
        assert.equal(rowEl.dataset.slfOriginalIndex, '1', 're-parse does not overwrite dataset');

        const preseededEl = parseHtml(ALTER_FALLBACK_ROW).querySelector('#tl-111');
        preseededEl.dataset.slfOriginalIndex = '73';
        const preseeded = analyzer.parseRow(preseededEl, 0);
        assert.equal(preseeded.originalIndex, 73, 'existing dataset is authoritative');
        assert.equal(preseededEl.dataset.slfOriginalIndex, '73', 'existing dataset is not overwritten');
    });

    test('sorter reorders rows and preserves hidden/empty slots through reset', () => {
        const { sandbox, analyzer } = makeAnalyzerSandbox();
        const doc = parseHtml(SORTER_FIXTURE);
        sandbox.document = doc;
        const root = doc.querySelector('.fmx-rows.fmx-market');
        const ids = () => [...root.children].map(el => el.id || el.className.split(' ')[0]);
        const initial = ['fmx-rows__head', 'tl-111', 'tl-222', 'mint-empty', 'tl-333', 'tl-444'];
        assert.deepEqual(ids(), initial);
        assert.equal(typeof analyzer.sortRowsInTableByDataset, 'function', 'sorter is installed');
        assert.equal(typeof analyzer.resetOrder, 'function', 'reset is installed');

        const row111 = doc.querySelector('#tl-111');
        const row333 = doc.querySelector('#tl-333');
        const row444 = doc.querySelector('#tl-444');
        assert.ok(analyzer.parseRow(row111, 0));
        assert.ok(analyzer.parseRow(row333, 1));
        assert.ok(analyzer.parseRow(row444, 2));
        row111.dataset.slfAnalyzerScore = '10';
        row333.dataset.slfAnalyzerScore = '30';
        row444.dataset.slfAnalyzerScore = '20';

        analyzer.sortRowsInTableByDataset(root, 'slfAnalyzerScore', 'desc');
        assert.deepEqual(ids(), ['fmx-rows__head', 'tl-333', 'tl-222', 'mint-empty', 'tl-444', 'tl-111']);
        assert.equal(root.children[2].id, 'tl-222', 'hidden/unparsed row keeps its slot');
        assert.equal(root.children[3].className, 'mint-empty', 'non-row sibling keeps its slot');

        analyzer.resetOrder();
        assert.deepEqual(ids(), initial, 'reset restores the original row order');
        assert.equal(root.children[2].id, 'tl-222');
        assert.equal(root.children[3].className, 'mint-empty');
    });

    test('money and nominal helpers preserve FMX numeric semantics', () => {
        assert.equal(analyzer.parseMoney('20.20M'), 20200000);
        assert.equal(analyzer.parseMoney('1,5M'), 1500000);
        assert.equal(analyzer.parseMoney('2 млн'), 2000000);
        assert.equal(analyzer.parseNominalRatio('0.0Н'), null);
        assert.equal(analyzer.parseNominalRatio('2.5Н'), 2.5);
        const info = analyzer.parseTransferPriceCellInfo(document.querySelector('#tl-6479476'));
        assert.equal(info.currentPrice, 20200000);
        assert.equal(info.source, 'fmx_price_title');
        assert.equal(info.nominalRatio, null);
    });

    if (failures.length) {
        console.error(`[transfer-fmx-parsing] ${failures.length} failing assertion(s)`);
        for (const { name, error } of failures) console.error(`  - ${name}: ${error.stack || error.message}`);
        process.exitCode = 1;
    } else {
        console.log('[transfer-fmx-parsing] OK: FMX root, row oracle, identity, original indexes, slot-preserving sorter, money');
    }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) runFmxTests();

export { parseHtml, MiniDOMParser, MiniElement, MiniText, FMX_FIXTURE, FIRST_ROW, POTENTIAL_ROW, MALFORMED_ROW };
