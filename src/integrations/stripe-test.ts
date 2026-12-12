/** Test-only transport boundary. No live payments, entitlement activation or public route. */
export class StripeTest {
 constructor(private secret:string,private origin:string,private send:typeof fetch=fetch){
  if(!secret.startsWith('sk_test_')&&!secret.startsWith('rk_test_'))throw new Error('STRIPE_TEST_KEY_REQUIRED');
  const u=new URL(origin);if(u.origin!==origin||(!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))&&u.protocol!=='https:'))throw new Error('INVALID_RETURN_ORIGIN');
 }
 async checkout(input:{orderId:string;priceId:string;idempotencyKey:string}){
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(input.orderId)||!/^price_[a-zA-Z0-9]+$/.test(input.priceId)||!input.idempotencyKey||input.idempotencyKey.length>128)throw new Error('INVALID_ORDER');
  const body=new URLSearchParams({mode:'payment','line_items[0][price]':input.priceId,'line_items[0][quantity]':'1','metadata[orderId]':input.orderId,success_url:this.origin+'/compte?payment=returned',cancel_url:this.origin+'/compte?payment=cancelled'});
  const r=await this.send('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:`Bearer ${this.secret}`,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':input.idempotencyKey,'Stripe-Version':'2026-11-18.endive'},body,redirect:'error'});
  if(!r.ok)throw new Error('STRIPE_TEST_UNAVAILABLE');const data=await r.json();
  if(data.livemode!==false||typeof data.id!=='string'||typeof data.url!=='string'||new URL(data.url).origin!=='https://checkout.stripe.com')throw new Error('INVALID_TEST_SESSION');
  return {id:data.id,url:data.url};
 }
}
