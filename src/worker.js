// Cloudflare Worker: serves the site from public/ and answers GET /api/lastfm?method=...&limit=...
// Reads the Last.fm key from the LASTFM_API_KEY environment variable so it never reaches the browser.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/lastfm') {
      if (request.method !== 'GET') {
        return json({ error: 'Method not allowed.' }, 405);
      }
      return handleLastfm(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};

const ALLOWED_METHODS = new Set([
  'user.getinfo',
  'user.gettopartists',
  'user.gettoptracks',
  'user.getrecenttracks',
]);

async function handleLastfm(request, env) {
  if (!env.LASTFM_API_KEY) {
    return json({ error: 'Server is missing LASTFM_API_KEY.' }, 500);
  }

  const url = new URL(request.url);
  const method = url.searchParams.get('method');
  if (!ALLOWED_METHODS.has(method)) {
    return json({ error: 'Unsupported method.' }, 400);
  }

  const params = new URLSearchParams({
    method,
    user: env.LASTFM_USERNAME || 'Fluffy205',
    api_key: env.LASTFM_API_KEY,
    format: 'json',
  });

  const limit = Number(url.searchParams.get('limit'));
  if (Number.isInteger(limit) && limit > 0) {
    params.set('limit', String(Math.min(limit, 50)));
  }

  const upstream = await fetch('https://ws.audioscrobbler.com/2.0/?' + params, {
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  const body = await upstream.text();

  return new Response(body, {
    status: upstream.status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}