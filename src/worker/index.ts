import { ProgressStore } from '../server/progress';
import { EditorialStore } from '../server/editorial';
import { DossierStore, DossierError } from '../server/dossiers';
import { createAuth, type Env } from './auth';
import { ProjectStore } from '../server/projects';
import { ChapterStore } from '../server/chapters';
import { ManuscriptStore, ManuscriptError } from '../server/manuscript';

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
      const progressRoute=path.match(/^\/api\/v1\/projects\/([a-f0-9-]{36})\/progress$/);
      if(progressRoute){
        const session=await auth.api.getSession({headers:request.headers});if(!session)return json({error:'UNAUTHORIZED'},401);
        const store=new ProgressStore(env.DB);
        if(request.method==='GET')return json(await store.read(progressRoute[1],session.user.id));
        if(request.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405);
        const text=await request.text();if(new TextEncoder().encode(text).length>16384)return json({error:'BODY_TOO_LARGE'},413);
        let body:unknown;try{body=JSON.parse(text);}catch{return json({error:'INVALID_COMMAND'},400);}
        return json(await store.save(progressRoute[1],session.user.id,body));
      }
      const reviewRoute = path.match(/^\/api\/v1\/projects\/([a-f0-9-]{36})\/chapters\/([a-f0-9-]{36})\/review$/);
      if (reviewRoute || path === '/api/v1/editorial') {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session) return json({ error: 'UNAUTHORIZED' },401);
        const store = new EditorialStore(env.DB);
        if (!reviewRoute) return request.method === 'GET' ? json(await store.assignments(session.user.id)) : json({error:'METHOD_NOT_ALLOWED'},405);
        if (request.method === 'GET') return json(await store.read(reviewRoute[1],reviewRoute[2],session.user.id));
        if (request.method !== 'POST') return json({error:'METHOD_NOT_ALLOWED'},405);
        const text = await request.text(); if(new TextEncoder().encode(text).length>2097152) return json({error:'BODY_TOO_LARGE'},413);
        let body:unknown; try{body=JSON.parse(text);}catch{return json({error:'INVALID_COMMAND'},400);}
        return json(await store.mutate(reviewRoute[1],reviewRoute[2],session.user.id,body));
      }
      const dossierRoute = path.match(/^\/api\/v1\/projects\/([a-f0-9-]{36})\/dossier(?:\/(draft|submit|plan))?$/);
      if (dossierRoute) {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session) return json({ error: 'UNAUTHORIZED' }, 401);
        const store = new DossierStore(env.DB);
        if (!dossierRoute[2] && request.method === 'GET') return json(await store.read(dossierRoute[1], session.user.id));
        if (!dossierRoute[2] || request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
        const text = await request.text();
        if (new TextEncoder().encode(text).length > 2097152) return json({ error: 'BODY_TOO_LARGE' }, 413);
        let body: unknown; try { body = JSON.parse(text); } catch { return json({ error: 'INVALID_COMMAND' },400); }
        return json(await store.mutate(dossierRoute[1], session.user.id, dossierRoute[2] as 'draft'|'submit'|'plan', body));
      }
      const chapterRoute = path.match(/^\/api\/v1\/projects\/([a-f0-9-]{36})\/chapters(?:\/(order|[a-f0-9-]{36})(\/plan)?)?$/);
      if (chapterRoute) {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session) return json({ error: 'UNAUTHORIZED' }, 401);
        const [, spaceId, chapterId, planRoute] = chapterRoute;
        if ((planRoute || chapterId === 'order') && request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
        const chapters = new ChapterStore(env.DB);
        const manuscript = new ManuscriptStore(env.DB);
        if (request.method === 'GET') return json(chapterId
          ? await manuscript.chapter(spaceId, session.user.id, chapterId)
          : await chapters.list(spaceId, session.user.id));
        if (request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
        const bytes = await request.text();
        if (new TextEncoder().encode(bytes).length > 2097152) return json({ error: 'BODY_TOO_LARGE' }, 413);
        let body: unknown;
        try { body = JSON.parse(bytes); } catch { return json({ error: 'INVALID_COMMAND' }, 400); }
        if (chapterId === 'order') {
          if (planRoute) return json({ error: 'NOT_FOUND' }, 404);
          return json(await chapters.reorder(spaceId, session.user.id, body));
        }
        if (planRoute) return json(await chapters.updatePlan(spaceId, session.user.id, chapterId, body));
        if (!chapterId) return json(await chapters.create(spaceId, session.user.id, body));
        // Bind the command to the URL; injected identities and fields remain rejected by the schema.
        if (!body || typeof body !== 'object' || Array.isArray(body) || 'chapterId' in body)
          return json({ error: 'INVALID_COMMAND' }, 400);
        return json(await manuscript.save(spaceId, session.user.id, { ...body, chapterId }));
      }
      if (path === '/api/v1/projects' || /^\/api\/v1\/projects\/[a-f0-9-]{36}(?:\/(?:title|profile))?$/.test(path)) {
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session) return json({ error: 'UNAUTHORIZED' }, 401);
        const store = new ProjectStore(env.DB);
        if (path === '/api/v1/projects' && request.method === 'GET')
          return json(await store.list(session.user.id));
        if (path !== '/api/v1/projects' && !path.endsWith('/title') && !path.endsWith('/profile') && request.method === 'GET')
          return json(await store.read(path.split('/').at(-1)!, session.user.id));
        if ((path === '/api/v1/projects' || path.endsWith('/title') || path.endsWith('/profile')) && request.method === 'POST') {
          const bytes = await request.text();
          if (new TextEncoder().encode(bytes).length > (path.endsWith('/profile') ? 524288 : 16384)) return json({ error: 'BODY_TOO_LARGE' }, 413);
          let body: unknown;
          try { body = JSON.parse(bytes); } catch { return json({ error: 'INVALID_COMMAND' }, 400); }
          if (path.endsWith('/profile')) return json(await store.saveProfile(path.split('/')[4], session.user.id, body));
          if (path.endsWith('/title')) return json(await store.rename(path.split('/')[4], session.user.id, body));
          return json(await store.create(session.user.id, body, Number(env.DEMO_MANUSCRIPT_QUOTA ?? 2000)), 200);
        }
        return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
      }
      return json({ error: 'NOT_FOUND' }, 404);
    } catch (error) {
      if (error instanceof DossierError) return json({ error: error.code, fields: error.fields }, error.status);
      if (error instanceof ManuscriptError) return json({ error: error.code }, error.status);
      // No request body, cookie, credential, or internal exception is returned.
      return json({ error: 'INTERNAL_ERROR' }, 500);
    }
  },
};
