import { describe, it, expect, vi } from 'vitest';
import { relay } from '../src/server/relay';
const config = { workerUrl: 'http://127.0.0.1:8787', publicOrigin: 'http://127.0.0.1:3000', serviceToken: 's'.repeat(32) };
const req = (path = '/api/auth/sign-out', origin: string | null = config.publicOrigin) => new Request(config.publicOrigin + path, {
  method: 'POST', headers: { ...(origin ? { origin } : {}), cookie: 'session=example',
    'content-type': 'application/json', 'x-atelier-service-token': 'forged', 'x-user-id': 'forged', 'x-forwarded-for': 'forged' }, body: '{}',
});
describe('same-origin relay', () => {
  it('overwrites credentials, strips identities and IPs, preserves cookies separately', async () => {
    const headers = new Headers(); headers.append('Set-Cookie', 'a=1; HttpOnly'); headers.append('Set-Cookie', 'b=2; HttpOnly');
    const send = vi.fn(async () => new Response('{}', { headers }));
    const result = await relay(req(), config, send);
    expect(result.status).toBe(200);
    expect(result.headers.getSetCookie()).toEqual(['a=1; HttpOnly', 'b=2; HttpOnly']);
    expect(result.headers.get('cache-control')).toBe('no-store');
    const init = (send.mock.calls[0] as unknown as [URL, RequestInit])[1];
    const sent = new Headers(init.headers);
    expect(sent.get('x-atelier-service-token')).toBe(config.serviceToken);
    expect(sent.get('x-user-id')).toBeNull(); expect(sent.get('x-forwarded-for')).toBeNull();
    expect(sent.get('cookie')).toBe('session=example'); expect(sent.get('origin')).toBe(config.publicOrigin);
    expect(init.redirect).toBe('manual'); expect(init.cache).toBe('no-store');
  });
  it.each([null, 'https://foreign.test'])('rejects origin %s before forwarding', async origin => {
    const send = vi.fn(); expect((await relay(req(undefined, origin), config, send)).status).toBe(403); expect(send).not.toHaveBeenCalled();
  });
  it('limits paths and methods', async () => {
    const send = vi.fn();
    expect((await relay(req('/api/auth/delete-user'), config, send)).status).toBe(404);
    expect((await relay(req('/api/v1/me'), config, send)).status).toBe(405);
    expect(send).not.toHaveBeenCalled();
  });
  it('fails closed without configuration and on network failure', async () => {
    expect((await relay(req(), { ...config, serviceToken: '' })).status).toBe(503);
    const response = await relay(req(), config, async () => { throw new Error('private data'); });
    expect(response.status).toBe(503); expect(await response.text()).not.toContain('private');
  });
  it('rejects redirects and excessive payloads', async () => {
    expect((await relay(req(), config, async () => Response.redirect('https://foreign.test'))).status).toBe(502);
    const send = vi.fn();
    const request = new Request(config.publicOrigin + '/api/auth/sign-out', { method: 'POST', headers: { origin: config.publicOrigin }, body: 'x'.repeat(16385) });
    expect((await relay(request, config, send)).status).toBe(413); expect(send).not.toHaveBeenCalled();
  });
});
it('forwards project creation, private listing and exact project reads', async () => {
  const send = vi.fn(async () => Response.json({ spaceId: 'example' }));
  expect((await relay(req('/api/v1/projects'), config, send)).status).toBe(200);
  const path = '/api/v1/projects/12345678-1234-1234-1234-123456789abc';
  expect((await relay(new Request(config.publicOrigin + path), config, send)).status).toBe(200);
  expect((await relay(req(path), config, send)).status).toBe(405);
  expect((await relay(new Request(config.publicOrigin + path + '/export'), config, send)).status).toBe(404);
  expect((await relay(new Request(config.publicOrigin + '/api/v1/projects'), config, send)).status).toBe(200);
  expect(send).toHaveBeenCalledTimes(3);
});
it('forwards title mutation only by POST with the exact origin', async () => {
  const path = '/api/v1/projects/12345678-1234-1234-1234-123456789abc/title';
  const send = vi.fn(async () => Response.json({ bookRevision: 1 }));
  expect((await relay(req(path), config, send)).status).toBe(200);
  expect((await relay(req(path, 'https://foreign.test'), config, send)).status).toBe(403);
  expect((await relay(new Request(config.publicOrigin + path), config, send)).status).toBe(405);
  expect(send).toHaveBeenCalledTimes(1);
});
it('forwards large profile drafts while retaining origin, method and transport limits', async () => {
  const path = '/api/v1/projects/12345678-1234-1234-1234-123456789abc/profile';
  const send = vi.fn(async () => Response.json({ bookRevision: 1 }));
  const post = (body: string) => new Request(config.publicOrigin + path, { method: 'POST', headers: { origin: config.publicOrigin }, body });
  expect((await relay(post('x'.repeat(20000)), config, send)).status).toBe(200);
  expect((await relay(post('x'.repeat(524289)), config, send)).status).toBe(413);
  expect((await relay(req(path, 'https://foreign.test'), config, send)).status).toBe(403);
  expect((await relay(new Request(config.publicOrigin + path), config, send)).status).toBe(405);
  expect(send).toHaveBeenCalledTimes(1);
});
it('relays chapter reads and saves with strict path, origin and transport boundaries', async () => {
  const base = '/api/v1/projects/12345678-1234-1234-1234-123456789abc/chapters';
  const detail = base + '/abcdefab-1234-1234-1234-123456789abc';
  const send = vi.fn(async () => Response.json({}));
  for (const path of [base, detail]) {
    expect((await relay(new Request(config.publicOrigin + path), config, send)).status).toBe(200);
    expect((await relay(req(path), config, send)).status).toBe(200);
    expect((await relay(req(path, null), config, send)).status).toBe(403);
    expect((await relay(new Request(config.publicOrigin + path, { method: 'DELETE' }), config, send)).status).toBe(405);
  }
  const post = (body: string) => new Request(config.publicOrigin + detail, {
    method: 'POST', headers: { origin: config.publicOrigin }, body });
  expect((await relay(post('é'.repeat(500000)), config, send)).status).toBe(200);
  expect((await relay(post('x'.repeat(2097153)), config, send)).status).toBe(413);
  expect((await relay(req(detail + '/unexpected'), config, send)).status).toBe(404);
  expect(send).toHaveBeenCalledTimes(5);
});
it('relays chapter ordering and dossier commands with exact methods',async()=>{
 const id='00000000-0000-4000-8000-000000000001';const send=vi.fn(async()=>new Response('{}'));
 for(const suffix of ['chapters/order','dossier/draft','dossier/submit','dossier/plan']){
  const path=`/api/v1/projects/${id}/${suffix}`;
  expect((await relay(req(path),config,send)).status).toBe(200);
  expect((await relay(new Request(config.publicOrigin+path),config,send)).status).toBe(405);
 }
 expect((await relay(new Request(config.publicOrigin+`/api/v1/projects/${id}/dossier`),config,send)).status).toBe(200);
 expect((await relay(req(`/api/v1/projects/${id}/dossier`),config,send)).status).toBe(405);
});
