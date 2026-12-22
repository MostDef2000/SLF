#!/usr/bin/env node
// SLF fix: LLM advisor request timeout must be 60000ms.
// ============================================================
// The advisor endpoint can take longer than the old 35s client timeout; the
// module constant REQUEST_TIMEOUT_MS must be 60000 and must reach the actual
// GM_xmlhttpRequest timeout through LLMSecondOpinion.requestSecondOpinion ->
// Api.postJson -> requestApi. This suite loads the REAL api.js and
// llm-second-opinion.js into one Node vm realm and stubs only the browser
// transport (GM_xmlhttpRequest), following tools/test-llm-second-opinion.mjs.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function createAdvisorRealm() {
    const requests = [];
    const context = {
        console,
        Object,
        Array,
        Map,
        Set,
        Date,
        JSON,
        String,
        Number,
        Promise,
        Math,
        RegExp,
        Error,
        Boolean,
        Symbol,
        setTimeout,
        clearTimeout,
        CONFIG: { SERVER_URL: 'https://slf-api.mostdef.ru' },
        getApiToken: () => 'test-token',
        warnMissingApiTokenOnce: () => {},
        debugLog: () => {},
        debugWarn: () => {},
        GM_xmlhttpRequest(request) {
            requests.push(request);
            request.onload({
                status: 200,
                responseText: JSON.stringify({ available: true, preset: 'x' })
            });
        },
        document: {
            getElementById: () => null,
            createElement: () => ({})
        }
    };
    context.window = context;
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(read('src/core/api.js') + '\n;globalThis.__Api = Api;', context, { filename: 'api.js' });
    vm.runInContext(
        read('src/modules/strategy-data-recommendations/llm-second-opinion.js') + '\n;globalThis.__LLM = LLMSecondOpinion;',
        context,
        { filename: 'llm-second-opinion.js' }
    );
    return { context, requests, LLM: context.__LLM, Api: context.__Api };
}

test('case 10: advisor request receives 60000ms timeout at GM_xmlhttpRequest', async () => {
    const { LLM, requests } = createAdvisorRealm();
    const answer = await LLM.requestSecondOpinion({ schema: 'slf_llm_advisor_request_v1' });

    assert.deepEqual(answer, { available: true, preset: 'x' });
    assert.equal(requests.length, 1, 'exactly one GM request');
    assert.equal(requests[0].url, 'https://slf-api.mostdef.ru/api/advisor');
    assert.equal(requests[0].method, 'POST');
    assert.equal(requests[0].timeout, 60000, 'advisor GM request must use the 60s timeout');
    assert.equal(LLM.REQUEST_TIMEOUT_MS, 60000, 'module constant matches the request timeout');
});
