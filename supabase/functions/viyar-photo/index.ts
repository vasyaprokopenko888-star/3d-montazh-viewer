const origin = 'https://vasyaprokopenko888-star.github.io';
const catalog = 'https://viyar.pl';
const viewerKey = "sb_publishable_AYXin55Aak6kFI5Q9agD2Q_rWL2B2Gp";
const cache = new Map<string, { expires: number; photo: string | null }>();
const pending = new Map<string, Promise<string | null>>();

async function findPhoto(article: string) {
  const matchPhoto = new RegExp('/upload/resize_cache/photos/320_320_1/ph' + article + '(?:_[A-Za-z0-9]+)?\\.jpg(?=["\\s?])', 'i');
  const response = await fetch(catalog + '/search/?q=' + article, { signal: AbortSignal.timeout(6000) });
  if (!response.ok || new URL(response.url).origin !== catalog) throw Error('Catalog unavailable');
  const html = await response.text();
  const match = html.match(matchPhoto);
  return match ? catalog + match[0] : null;
}

Deno.serve(async (request) => {
  const cors = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'apikey',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const reply = (photo: string | null, status = 200) =>
    new Response(JSON.stringify({ photo }), { status, headers: {
      ...cors, 'Cache-Control': status === 200 ? (photo ? 'public, max-age=86400' : 'public, max-age=300') : 'no-store',
    } });
  if (request.method !== 'GET') return reply(null, 405);
  if (request.headers.get('apikey') !== viewerKey) return reply(null, 401);
  const article = new URL(request.url).searchParams.get('article') || '';
  if (!/^\d{1,12}$/.test(article)) return reply(null, 400);
  const previous = cache.get(article);
  if (previous && previous.expires > Date.now()) return reply(previous.photo);
  let lookup = pending.get(article);
  if (!lookup) {
    if (pending.size >= 8) return reply(null, 503);
    lookup = findPhoto(article).finally(() => pending.delete(article));
    pending.set(article, lookup);
  }
  try {
    const photo = await lookup;
    if (cache.size >= 1024) cache.delete(cache.keys().next().value!);
    cache.set(article, { photo, expires: Date.now() + (photo ? 86400000 : 300000) });
    return reply(photo);
  } catch {
    return reply(null, 502);
  }
});
