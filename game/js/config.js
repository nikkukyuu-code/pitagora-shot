// Online ranking endpoint (Cloudflare Worker + D1). Empty string = local-only ranking.
// On localhost (automated tests) the *test* worker is used so production data is never touched.
const PROD = 'https://pitagora-ranking.nikkukyuu.workers.dev';
const TEST = 'https://pitagora-ranking-test.nikkukyuu.workers.dev';
const local = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('rankapi') : null;
export const API_BASE = q === 'off' ? '' : (local || q === 'test') ? TEST : PROD;
