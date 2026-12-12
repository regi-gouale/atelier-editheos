export interface RelayConfig { workerUrl: string; publicOrigin: string; serviceToken: string }
const routes = new Map([
  ['/api/v1/editorial','GET'], ['/api/auth/sign-up/email', 'POST'], ['/api/auth/sign-in/email', 'POST'],
  ['/api/auth/sign-out', 'POST'], ['/api/v1/projects', 'POST'], ['/api/auth/get-session', 'GET'], ['/api/v1/me', 'GET'],
]);
const error = (code: string, status: number) => Response.json({ error: code }, {
  status, headers: { 'Cache-Control': 'no-store' },
});
export async function relay(request: Request, config: RelayConfig, send: typeof fetch = fetch) {
  const path = new URL(request.url).pathname;
  const chapterRoute = /^\/api\/v1\/projects\/[a-f0-9-]{36}\/chapters(?:\/[a-f0-9-]{36}(?:\/(?:plan|review))?)?$/.test(path);
  const dossierRoute = /^\/api\/v1\/projects\/[a-f0-9-]{36}\/dossier(?:\/(?:draft|submit|plan))?$/.test(path);
  const orderRoute = /^\/api\/v1\/projects\/[a-f0-9-]{36}\/chapters\/order$/.test(path);
  const progressRoute = /^\/api\/v1\/projects\/[a-f0-9-]{36}\/progress$/.test(path);
  const method = progressRoute ? 'POST' : dossierRoute ? (path.endsWith('/dossier') ? 'GET' : 'POST') : orderRoute ? 'POST' : chapterRoute ? 'POST' : routes.get(path) ?? (/^\/api\/v1\/projects\/[a-f0-9-]{36}\/(?:title|profile)$/.test(path) ? 'POST' : undefined) ?? (/^\/api\/v1\/projects\/[a-f0-9-]{36}$/.test(path) ? 'GET' : undefined);
  if (!method) return error('NOT_FOUND', 404);
  if (method !== request.method && !((progressRoute || path === '/api/v1/projects' || (chapterRoute && !path.endsWith('/plan'))) && request.method === 'GET')) return error('METHOD_NOT_ALLOWED', 405);
  let upstream: URL;
  try {
    upstream = new URL(config.workerUrl);
    const origin = new URL(config.publicOrigin);
    const allowed = (url: URL) => url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname));
    if (!allowed(upstream) || !allowed(origin) || origin.origin !== config.publicOrigin ||
        upstream.username || upstream.password || upstream.pathname !== '/' || upstream.search || upstream.hash ||
        config.serviceToken.length < 32) throw new Error();
  } catch { return error('SERVICE_UNAVAILABLE', 503); }
  if (request.method === 'POST' && request.headers.get('origin') !== config.publicOrigin)
    return error('ORIGIN_FORBIDDEN', 403);
  const headers = new Headers({ 'x-atelier-service-token': config.serviceToken });
  // Allowlist: never trust browser-provided service credentials, identity or IP headers.
  for (const name of ['cookie', 'origin', 'content-type']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const body = request.method === 'POST' ? await request.text() : undefined;
    if (body && new TextEncoder().encode(body).length > ((chapterRoute || dossierRoute || orderRoute) ? 2097152 : path.endsWith('/profile') ? 524288 : 16384)) return error('BODY_TOO_LARGE', 413);
    const response = await send(new URL(path, upstream), {
      method: request.method, headers, body, redirect: 'manual', cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    // Never follow upstream redirects with service credentials, nor expose redirect destinations.
    if (response.status >= 300 && response.status < 400) return error('UPSTREAM_ERROR', 502);
    const output = new Headers({ 'Cache-Control': 'no-store' });
    output.set('Content-Type', response.headers.get('content-type') ?? 'application/json');
    for (const cookie of response.headers.getSetCookie()) output.append('Set-Cookie', cookie);
    return new Response(response.body, { status: response.status, headers: output });
  } catch { return error('SERVICE_UNAVAILABLE', 503); }
}
export function relayFromEnvironment(request: Request) {
  return relay(request, {
    workerUrl: process.env.ATELIER_WORKER_URL ?? '',
    publicOrigin: process.env.ATELIER_PUBLIC_ORIGIN ?? '',
    serviceToken: process.env.ATELIER_SERVICE_TOKEN ?? '',
  });
}
