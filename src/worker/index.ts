import { createAuth, type Env } from './auth';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
async function tokenMatches(actual: string, expected: string) {
  const digest = (s: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [a, b] = await Promise.all([digest(actual), digest(expected)]);
  const left = new Uint8Array(a), right = new Uint8Array(b);
  let different = 0;
  for (let i = 0; i < left.length; i++) different |= left[i] ^ right[i];
  return different === 0;
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const auth = createAuth(env);
      // Independent service authentication; the web relay must overwrite this header.
      if (!await tokenMatches(request.headers.get('x-atelier-service-token') ?? '', env.SERVICE_TOKEN)) {
        return json({ error: 'SERVICE_UNAUTHORIZED' }, 401);
      }
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
          request.headers.get('origin') !== env.PUBLIC_ORIGIN) {
        return json({ error: 'ORIGIN_FORBIDDEN' }, 403);
      }
      const path = new URL(request.url).pathname;
      if (path.startsWith('/api/auth/')) {
        const response = await auth.handler(request);
        const result = new Response(response.body, response);
        result.headers.set('Cache-Control', 'no-store');
        return result;
      }
      if (path === '/api/v1/me' && request.method === 'GET') {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session) return json({ error: 'UNAUTHORIZED' }, 401);
        return json({ userId: session.user.id, name: session.user.name,
          email: session.user.email, emailVerified: session.user.emailVerified });
      }
      return json({ error: 'NOT_FOUND' }, 404);
    } catch {
      // No request body, cookie, credential, or internal exception is returned.
      return json({ error: 'INTERNAL_ERROR' }, 500);
    }
  },
};
