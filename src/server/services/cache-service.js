function createCacheService({ ttlSeconds }) {
  const memoryCache = new Map();

  function get(key) {
    const cached = memoryCache.get(key);
    if (!cached) return null;

    const ageSeconds = (Date.now() - cached.cachedAtMs) / 1000;
    if (ageSeconds > ttlSeconds) {
      memoryCache.delete(key);
      return null;
    }

    console.log(`[cache] HIT key=${key} age=${Math.floor(ageSeconds)}s ttl=${ttlSeconds}s`);
    return cached.data;
  }

  function set(key, value) {
    memoryCache.set(key, {
      cachedAtMs: Date.now(),
      data: value,
    });
    console.log(`[cache] MISS key=${key} stored ttl=${ttlSeconds}s`);
  }

  return {
    get,
    set,
  };
}

module.exports = {
  createCacheService,
};