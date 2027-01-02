#!/usr/bin/env node
// #525 — alter card parser and live-only cache regressions.
// The HTML fixture is a sanitized extract of the live alter.php card.  The
// small DOM shim is shared with the FMX node suite; no probe files or external
// packages are needed at run time.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parseHtml, MiniDOMParser } from './test-transfer-fmx-parsing.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

// Verbatim sanitized real-layout oracle from the live alter.php card
// (tests/browser/fixtures/fm2026-transfer-alter.html).  Both 2025 VIP rows
// and the 2023/24 VIP row are intentional; missing-VIP coverage is a separate
// synthetic mutation below, not a mutation of this real-layout fixture.
const ALTER_FIXTURE = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>Alter fixture</title></head><body>
<div id="alter" class="mint">
  <div class="alt-top"><div class="alt-who">
    <div class="alt-kicker">Реальная статистика · <a href="/player.php?action=view&amp;id=6763971">карточка игрока</a></div>
    <div class="alt-name">Harry Arnison</div>
    <div class="alt-meta">
      <span>Англия</span><i class="alt-dot"></i><span class="mint-tip" title="03.03.2002"><b>24</b> года</span>
      <i class="alt-dot"></i><span>талант <b>2</b></span>
      <i class="alt-dot"></i><span class="mint-tip" title="скаут-скилл 151.31">скилл <b>151</b></span>
    </div>
  </div></div>
  <div class="alt-grid alt-grid--side">
    <aside class="alt-side"><div class="mint-card alt-scout">
      <div class="alt-scout__top"><h3 class="alt-scout__l">Скаут-скилл</h3><span class="alt-scout__v mint-tip" title="скаут-скилл игрока сейчас">151.31</span></div>
      <div class="alt-scout__h">скилл по сезонам</div>
      <div class="alt-sk"><span class="alt-sk__s">25/25</span><span class="alt-sk__bar"><i></i></span><span class="alt-sk__v">154.74</span></div>
      <div class="alt-scout__sum"><span>скилл</span><b>132.82</b></div>
      <div class="alt-scout__h">влияние таланта</div>
      <div class="alt-sk"><span class="alt-sk__s">скилл</span><span class="alt-sk__bar"><i></i></span><span class="alt-sk__v">132.82</span><span class="alt-sk__s">класс <span class="alter__talent">т2</span></span><span class="alt-sk__bar"><i></i></span><span class="alt-sk__v">153.00</span></div>
      <div class="alt-scout__sum alt-scout__sum--total"><span>итог</span><b class="mint-tip" title="разница со скаут-скиллом: -14.46">136.85</b></div>
    </div></aside>
    <div class="ai-content"><div class="alt-col">
      <div class="mint-card alt-car">
        <div class="mint-card__head alt-sh"><h2 class="mint-card__title">2025<span class="mint-chip mint-chip--green mint-tip">в скилле 154.74</span></h2></div>
        <div class="mint-table alt-st-t">
          <div class="mint-head"><span>Лига</span><span>Команда</span><span>Игр</span><span>Старт</span><span>Замена</span><span>Минут</span><span>%</span></div>
          <div class="mint-row">
            <span class="alt-lg"><a class="alt-tbl" href="/alter.php?action=table&amp;id=6763971">таблица</a><span class="alt-lvl">2</span><a href="/alter.php?action=table&amp;id=6763971">Victoria NPL</a><span class="alt-ts" title="базовый талант / скилл середняка лиги (VIP)">2/152</span></span>
            <span class="alt-tm"><a href="/alter.php?action=team&amp;team_id=5153">Oakleigh Cannons</a></span>
            <span class="alt-num alt-sep alt-g">7/27</span><span class="alt-num">5</span><span class="alt-num">2</span><span class="alt-num">433′</span><span class="alt-num alt-pct mint-tip" title="доля минут сезона: 17.82% · меньше 50%">17%</span><span class="alt-num alt-sep">0</span><span class="alt-num">0</span>
          </div>
          <div class="mint-row">
            <span class="alt-lg"><a class="alt-tbl" href="/alter.php?action=table&amp;id=6763971">таблица</a><span class="alt-lvl">1</span><a href="/alter.php?action=table&amp;id=6763971">Premier League</a><span class="alt-ts">2/162</span></span>
            <span class="alt-tm"><a href="/alter.php?action=team&amp;team_id=2318">Aberystwyth Town</a></span>
            <span class="alt-num alt-sep alt-g">15/32</span><span class="alt-num">15</span><span class="alt-num">0</span><span class="alt-num">1294′</span><span class="alt-num alt-pct mint-tip" title="доля минут сезона: 44.93% · меньше 50%">44%</span><span class="alt-num alt-sep">1</span><span class="alt-num">0</span>
          </div>
          <div class="mint-row alt-sum"><span class="alt-sum__t">итого за сезон</span><span class="alt-num alt-sep">22</span><span class="alt-num">20</span><span class="alt-num">2</span><span class="alt-num">1727′</span><span></span><span class="alt-num alt-sep">1</span><span class="alt-num">0</span></div>
        </div>
      </div>
      <div class="mint-card alt-car">
        <div class="mint-card__head alt-sh"><h2 class="mint-card__title">2023/24<span class="mint-chip mint-chip--soft">не в скилле</span></h2></div>
        <div class="mint-table alt-st-t">
          <div class="mint-head"><span>Лига</span><span>Команда</span><span>Игр</span><span>Старт</span><span>Замена</span><span>Минут</span><span>%</span></div>
          <div class="mint-row">
            <span class="alt-lg"><a class="alt-tbl" href="/alter.php?action=table&amp;id=6763971">таблица</a><span class="alt-lvl">6</span><a href="/alter.php?action=table&amp;id=6763971">National League N / S</a><span class="alt-ts">2/130</span></span>
            <span class="alt-tm"><a href="/alter.php?action=team&amp;team_id=4825">Blyth Spartans</a></span>
            <span class="alt-num alt-sep alt-g">14/34</span><span class="alt-num">2</span><span class="alt-num">12</span><span class="alt-num">375′</span><span class="alt-num alt-pct mint-tip" title="доля минут сезона: 12.25% · меньше 50%">12%</span><span class="alt-num alt-sep">0</span><span class="alt-num">0</span>
          </div>
        </div>
      </div>
    </div></div>
  </div>
</div>
</body></html>`;

// SYNTHETIC mutation: remove only the 2025 1294′ row's VIP hint.  The row and
// its practice minutes must survive, while league comparison loses that row.
const MISSING_VIP_FIXTURE = ALTER_FIXTURE.replace('<span class="alt-ts">2/162</span>', '');

// SYNTHETIC calendar fallback: the real 2025 card is relabelled 2027, with no
// explicit «текущий» sign.  FixedDate below makes 2027 the current year.
const CURRENT_YEAR_FIXTURE = ALTER_FIXTURE.replace('>2025<span class="mint-chip mint-chip--green', '>2027<span class="mint-chip mint-chip--green');

class FixedDate extends Date {
    getFullYear() { return 2027; }
}

function makeAlterContext({ storageCalls = [] } = {}) {
    const context = {
        console,
        Date: FixedDate,
        CONFIG: { TRANSFER_ANALYZER: { slfAlter: { cacheTtlDays: 1, eligibleMinutesPct: 40 } } },
        buildSlfUrl: value => `https://slf.fm${value}`,
        DOMParser: MiniDOMParser,
        localStorage: {
            getItem(key) { storageCalls.push({ op: 'get', key }); return null; },
            setItem(key, value) { storageCalls.push({ op: 'set', key, value }); },
            removeItem(key) { storageCalls.push({ op: 'remove', key }); }
        },
        fetch: async () => ({ ok: true, status: 200, text: async () => ALTER_FIXTURE })
    };
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(`${source('src/modules/transfer-analyzer/slf-alter-layer.js')}\n;globalThis.SLFAlterLayer = SLFAlterLayer;`, context, { filename: 'slf-alter-layer.js' });
    return { context, L: context.SLFAlterLayer, storageCalls };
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

async function runAlterTests() {
    const { L } = makeAlterContext();

    await test('live alter card produces the exact scout/class/final/season oracle', async () => {
        const analysis = L.parse(ALTER_FIXTURE, '6763971', 'https://slf.fm/alter.php?id=6763971');
        assert.equal(analysis.age, 24);
        assert.equal(analysis.talent, 2);
        assert.equal(analysis.currentSkill, 151.31);
        assert.equal(analysis.classSkill, 153.00);
        assert.equal(analysis.finalSkill, 136.85);
        assert.equal(Number(analysis.skillDelta.toFixed(2)), -14.46);
        assert.equal(analysis.seasonSkill, 132.82, 'season-weighted aggregate remains distinct from the 2025 chip');
        assert.deepEqual(plain(analysis.seasonSkills), [{ season: '2025', skill: 154.74 }]);
        assert.equal(analysis.talentSkill, 132.82);
    });

    await test('real season rows keep both 2025 VIP rows and exclude the aggregate', async () => {
        const analysis = L.parse(ALTER_FIXTURE, '6763971', 'https://slf.fm/alter.php?id=6763971');
        assert.equal(analysis.rows.length, 3, 'two 2025 rows plus the 2023/24 row; aggregate is excluded');
        const first = analysis.rows.find(row => row.minutes === 433);
        const second = analysis.rows.find(row => row.minutes === 1294);
        const historical = analysis.rows.find(row => row.seasonActualYear === 2024);
        assert.ok(first && second && historical, 'all real-layout rows are present');
        assert.equal(first.seasonActualYear, 2025);
        assert.equal(second.seasonActualYear, 2025, '1294′ belongs to the 2025 card');
        assert.equal(first.leagueLevel, 2, 'VIP first value is the comparable base talent');
        assert.equal(first.leagueSkill, 152, 'VIP second value is league skill, not .alt-lvl');
        assert.equal(first.gamesPlayed, 7);
        assert.equal(first.gamesPossible, 27);
        assert.equal(first.starts, 5);
        assert.equal(first.minutesPct, 17.82, 'title percentage wins over displayed 17%');
        assert.equal(first.teamText, 'Oakleigh Cannons');
        assert.equal(second.minutes, 1294);
        assert.equal(second.minutesPct, 44.93);
        assert.equal(second.leagueLevel, 2);
        assert.equal(second.leagueSkill, 162);
        assert.equal(second.starts, 15);
        assert.equal(second.teamText, 'Aberystwyth Town');
        assert.equal(historical.minutes, 375);
        assert.equal(historical.minutesPct, 12.25);
        assert.equal(historical.leagueLevel, 2);
        assert.equal(historical.leagueSkill, 130, '2023/24 card retains its 2/130 VIP row');
        assert.equal(analysis.rows.some(row => row.minutes === 1727), false, 'aggregate minutes are not double counted');
        assert.equal(L.sumMinutes(analysis.rows.filter(row => row.seasonActualYear === 2025)), 1727);
        assert.equal(L.sumMinutes(analysis.rows), 2102);
        assert.equal(analysis.leagueRows.length, 3, 'all real-layout VIP rows participate in league comparison');
    });

    await test('synthetic missing-VIP mutation preserves practice minutes but skips league comparison', async () => {
        const analysis = L.parse(MISSING_VIP_FIXTURE, '6763971', 'https://slf.fm/alter.php?id=6763971');
        const row = analysis.rows.find(item => item.minutes === 1294);
        assert.ok(row, 'missing VIP does not discard practice minutes');
        assert.equal(row.minutes, 1294);
        assert.equal(row.minutesPct, 44.93);
        assert.equal(row.leagueLevel, null);
        assert.equal(row.leagueSkill, null);
        assert.equal(analysis.rows.length, 3);
        assert.equal(analysis.leagueRows.length, 2, 'only the mutated row leaves league comparison');
        assert.equal(L.sumMinutes(analysis.rows), 2102);
    });

    await test('missing current season is stale, never fabricated from newest history', async () => {
        const analysis = L.parse(ALTER_FIXTURE, '6763971', 'https://slf.fm/alter.php?id=6763971');
        assert.equal(analysis.hasCurrentSeason, false);
        assert.equal(analysis.currentSeasonYear, null);
        assert.equal(analysis.currentSeasonMinutes, 0);
        assert.equal(analysis.currentRow, null);
        assert.equal(analysis.isCurrentSeasonActive, false);
        assert.equal(analysis.staleActivity, true);
        assert.equal(analysis.lastActiveSeasonActualYear, 2025);
        assert.equal(analysis.rows.filter(row => row.seasonActualYear === 2025).every(row => !row.isCurrentSeason), true, 'newest historical 2025 card is never marked current');
    });

    await test('calendar-year fallback marks a synthetic 2027 card current without an explicit sign', async () => {
        const analysis = L.parse(CURRENT_YEAR_FIXTURE, '6763971', 'https://slf.fm/alter.php?id=6763971');
        const currentRows = analysis.rows.filter(row => row.seasonActualYear === 2027);
        assert.equal(currentRows.length, 2);
        assert.equal(currentRows.every(row => row.seasonActualYear === 2027), true);
        assert.equal(analysis.hasCurrentSeason, true, 'actualYear == FixedDate calendar year is sufficient');
        assert.equal(analysis.currentSeasonYear, 2027);
        assert.equal(analysis.currentRow.seasonActualYear, 2027, 'fallback selects the current-year row');
        assert.equal(analysis.currentSeasonMinutes, 1727);
        assert.equal(analysis.isCurrentSeasonActive, true);
        assert.equal(analysis.staleActivity, false);
    });

    await test('pure season/pair/percentage helpers retain their regressions', async () => {
        assert.equal(typeof L.parsePair, 'function', 'VIP pair helper is installed');
        if (typeof L.parsePair === 'function') assert.deepEqual(plain(L.parsePair('2/152')), { first: 2, second: 152 });
        assert.equal(typeof L.parseSeasonHeading, 'function', 'card heading helper is installed');
        if (typeof L.parseSeasonHeading === 'function') {
            assert.equal(L.parseSeasonHeading('2023/24').actualYear, 2024);
            assert.equal(L.parseSeasonHeading('Сезон 2023/2024').endYear, 2024);
            assert.equal(L.parseSeasonHeading('2025 текущий').isCurrent, true);
        }
        assert.equal(typeof L.parseMinutesPct, 'function', 'card percentage helper is installed');
        if (typeof L.parseMinutesPct === 'function') {
            const titled = parseHtml('<span class="alt-pct" title="доля минут сезона: 17.82% · от 50%">17%</span>').querySelector('.alt-pct');
            const fallback = parseHtml('<span class="alt-pct" title="от 50% — пояснение">44%</span>').querySelector('.alt-pct');
            assert.equal(L.parseMinutesPct(titled), 17.82);
            assert.equal(L.parseMinutesPct(fallback), 44, 'explanation threshold is not used as the row percentage');
        }
        assert.equal(L.getPracticeStatus(24, 0).label, 'Не играет');
        assert.equal(L.getPracticeStatus(24, 1000).label, 'Ротация');
        assert.equal(L.formatDelta(-14.46), '-14.46');
        assert.equal(L.formatSkill(153), '153');
        assert.equal(L.formatSkill(151.31), '151.31');
    });

    await test('getByPlayerId/peek/clearCache are live-only and never touch localStorage', async () => {
        const storageCalls = [];
        const { context, L: live } = makeAlterContext({ storageCalls });
        let fetches = 0;
        context.fetch = async () => {
            fetches++;
            return { ok: true, status: 200, text: async () => ALTER_FIXTURE };
        };
        const first = await live.getByPlayerId('6763971');
        assert.equal(first.currentSkill, 151.31);
        assert.equal(fetches, 1);
        assert.equal(live.peekByPlayerId('6763971'), first, 'in-memory peek returns the live result');
        const second = await live.getByPlayerId('6763971');
        assert.equal(second, first, 'in-memory dedupe avoids a second fetch');
        assert.equal(fetches, 1);
        live.clearCache();
        assert.equal(live.peekByPlayerId('6763971'), null);
        assert.deepEqual(storageCalls, [], 'alter cache must not read/write/remove localStorage');
    });

    if (failures.length) {
        console.error(`[alter-layer-parsing] ${failures.length} failing assertion(s)`);
        for (const { name, error } of failures) console.error(`  - ${name}: ${error.stack || error.message}`);
        process.exitCode = 1;
    } else {
        console.log('[alter-layer-parsing] OK: real card oracle, VIP rows, synthetic missing-VIP/calendar cases, stale season, pure helpers, live-only cache');
    }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) runAlterTests().catch(error => { console.error(error); process.exitCode = 1; });

export { ALTER_FIXTURE, makeAlterContext };
