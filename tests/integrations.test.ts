import {expect,it,vi} from 'vitest';
import {StripeTest} from '../src/integrations/stripe-test';
import {MemoryPrivateStorage,validateStorageConfig} from '../src/integrations/private-storage';
it('refuses live Stripe keys and preserves an idempotency key with a fake transport',async()=>{
 expect(()=>new StripeTest('sk_live_fictitious','https://example.test')).toThrow('STRIPE_TEST_KEY_REQUIRED');
 const send=vi.fn(async()=>Response.json({id:'cs_test_fictitious',url:'https://checkout.stripe.com/test/fictitious',livemode:false}));
 const client=new StripeTest('sk_test_fictitious','https://example.test',send);await client.checkout({orderId:'order-fictitious',priceId:'price_fictitious',idempotencyKey:'mutation-fictitious'});
 expect(send.mock.calls).toHaveLength(1);const call=send.mock.calls[0] as unknown as [string,RequestInit];expect(new Headers(call[1].headers).get('Idempotency-Key')).toBe('mutation-fictitious');expect(String(call[1].body)).toContain('metadata%5BorderId%5D=order-fictitious');
});
it('keeps test storage scoped and detects a changed retry without claiming S3 durability',async()=>{
 const s=new MemoryPrivateStorage();const object={spaceId:'a',objectId:'book',contentType:'application/json' as const,bytes:new TextEncoder().encode('{}')};const receipt=await s.put(object,'m');expect(await s.put(object,'m')).toEqual(receipt);await expect(s.download('b','book')).rejects.toThrow('NOT_FOUND');await expect(s.put({...object,bytes:new Uint8Array([1])},'m')).rejects.toThrow('MUTATION_CONFLICT');
 expect(()=>validateStorageConfig({endpoint:'http://public.test',region:'region',bucket:'bucket',accessKeyId:'fictitious',secretAccessKey:'fictitious'})).toThrow('PRIVATE_STORAGE_CONFIGURATION');
});
