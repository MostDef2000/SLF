// Tm Enrichment Cache — live-only, in-memory (never persisted).
// Assigned onto the TMEnrichmentLayer facade; method names kept for
// tm-enrichment-profile.js / tm-enrichment-history-rumors.js consumers.

if (typeof TMEnrichmentLayer !== 'undefined' && TMEnrichmentLayer) {
    TMEnrichmentLayer.stage3TmEnrichmentCacheApplied = true;

    const memoryCache = new Map();

    Object.assign(TMEnrichmentLayer, {
    loadCache() {
        return Object.fromEntries(memoryCache);
    },

    saveCache(cache) {
        memoryCache.clear();
        for (const [key, value] of Object.entries(cache || {})) {
            memoryCache.set(key, value);
        }
    },

    clearCache() {
        memoryCache.clear();
    },

    getCache(key) {
        const item = memoryCache.get(key);

        if (!item) return null;

        const fetchedAt = Number(item.fetchedAt || 0);

        if (!fetchedAt || Date.now() - fetchedAt > this.cacheTtlMs) {
            return null;
        }

        return item;
    },

    peekBySlfPlayerId(playerId) {
        const id = String(playerId || '').trim();
        if (!id) return null;

        return this.getCache(`slf:${id}`);
    },

    setCache(key, value) {
        memoryCache.set(key, {
            ...value,
            fetchedAt: Date.now()
        });
    },

    });
}
