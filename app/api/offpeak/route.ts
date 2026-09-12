import {database,seed,session,balances,hash,passwordHash,field,id,now} from '@/lib/server';
import {totals} from '@/lib/business';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
export async function GET(req:Request){try{
 await seed();const d=database(),user=await session(req);
 const restaurants=(await d.prepare("SELECT r.*,o.id offer_id,o.percent,o.start,o.end,o.capacity,o.active,o.terms,(SELECT COUNT(*) FROM claims c WHERE c.offer_id=o.id) claimed FROM restaurants r LEFT JOIN offers o ON o.restaurant_id=r.id WHERE r.status='approved' ORDER BY o.percent DESC").all()).results;
 let claims:any[]=[],managed:any[]=[],transactions:any[]=[],offers:any[]=[],applications:any[]=[];
 if(user){
 const clause=user.role==='admin'?'1=1':user.role==='restaurant'?'r.owner_id=?':'c.user_id=?';const params=user.role==='admin'?[]:[user.id];
 claims=(await d.prepare(`SELECT c.*,r.name restaurant,r.id restaurant_id,r.owner_id,o.terms,o.start,t.id transaction_id FROM claims c JOIN offers o ON o.id=c.offer_id JOIN restaurants r ON r.id=o.restaurant_id LEFT JOIN transactions t ON t.claim_id=c.id WHERE ${clause} ORDER BY c.created DESC`).bind(...params).all()).results;
 transactions=(await d.prepare(`SELECT t.*,r.name restaurant FROM transactions t JOIN claims c ON c.id=t.claim_id JOIN offers o ON o.id=c.offer_id JOIN restaurants r ON r.id=o.restaurant_id WHERE ${clause} ORDER BY t.created DESC`).bind(...params).all()).results;
 if(user.role!=='diner'){
 managed=(await d.prepare(`SELECT * FROM restaurants WHERE ${user.role==='admin'?'1=1':'owner_id=?'}`).bind(...params).all()).results;
 offers=(await d.prepare(`SELECT o.*,r.name restaurant,(SELECT COUNT(*) FROM claims WHERE offer_id=o.id) claimed FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE ${user.role==='admin'?'1=1':'r.owner_id=?'}`).bind(...params).all()).results;
 if(user.role==='admin')applications=managed;
 }}
 return json({user,restaurants,claims,managed,transactions,offers,applications,balance:user?await balances(user.id):{points:0,credit:0},serverTime:now()});
 }catch(e){console.error(e);return json({error:'The database is unavailable. Please try again shortly.'},503);}}
export async function POST(req:Request){try{
 if(req.headers.get('sec-fetch-site')==='cross-site')return json({error:'Cross-site request rejected.'},403);
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return json({error:'Invalid request origin.'},403);
 if(!req.headers.get('content-type')?.includes('application/json'))return json({error:'JSON required.'},415);
 const b=await req.json();await seed();const d=database();const user=await session(req);
 const role=(r:string)=>{if(!user||user.role!==r)throw new Error('You do not have permission for this action.');};
 async function signIn(uid:string){const token=id()+id();await d.prepare('INSERT INTO sessions(id,user_id,expires) VALUES(?,?,?)').bind(await hash(token),uid,Date.now()+86400000).run();return json({ok:true},200,{'Set-Cookie':`offpeak_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${new URL(req.url).protocol==='https:'?'; Secure':''}`});}
 if(b.action==='logout'){const raw=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('offpeak_session='))?.slice(16);if(raw)await d.prepare('DELETE FROM sessions WHERE id=?').bind(await hash(raw)).run();return json({ok:true},200,{'Set-Cookie':'offpeak_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'});}
 if(b.action==='sendCode'){
 const phone=field(b.phone,8,20).replace(/[\s()-]/g,'');if(!/^\+?\d{8,15}$/.test(phone))throw new Error('Enter a valid phone number.');const name=field(b.name||'Diner',1,80),cid=id(),code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
 await d.batch([d.prepare('DELETE FROM challenges WHERE phone=? OR expires<?').bind(phone,Date.now()),d.prepare('INSERT INTO challenges(id,phone,name,code,expires) VALUES(?,?,?,?,?)').bind(cid,phone,name,code,Date.now()+300000)]);return json({challenge:cid,demoCode:code});
 }
 if(b.action==='verifyCode'){
 const c=await d.prepare('DELETE FROM challenges WHERE id=? AND code=? AND expires>? RETURNING *').bind(field(b.challenge),field(b.code,6,6),Date.now()).first<any>();if(!c)throw new Error('That code is invalid or expired. Request another code.');
 await d.prepare('INSERT OR IGNORE INTO users(id,name,phone,role,password) VALUES(?,?,?,?,?)').bind(id(),c.name,c.phone,'diner','').run();const u=await d.prepare("SELECT id FROM users WHERE phone=? AND role='diner'").bind(c.phone).first<any>();return signIn(u.id);
 }
 if(b.action==='portalLogin'){
 if(!['admin','restaurant'].includes(b.role))throw new Error('Invalid portal.');const u=await d.prepare('SELECT * FROM users WHERE phone=? AND role=?').bind(field(b.email).toLowerCase(),b.role).first<any>();if(!u||u.password!==await passwordHash(field(b.password,1,128),u.id))throw new Error('Incorrect email or password.');return signIn(u.id);
 }
 if(b.action==='registerRestaurant'){
 const uid=id(),email=field(b.email,5,150).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid email.');const pw=await passwordHash(field(b.password,10,128),uid);
 await d.batch([d.prepare('INSERT INTO users(id,name,phone,role,password) VALUES(?,?,?,?,?)').bind(uid,field(b.owner,2,80),email,'restaurant',pw),d.prepare('INSERT INTO restaurants(id,owner_id,name,cuisine,suburb,address,description,image,status) VALUES(?,?,?,?,?,?,?,?,?)').bind(id(),uid,field(b.name,2,80),field(b.cuisine,2,40),field(b.suburb,2,80),field(b.address,4,200),field(b.description,10,500),'pizza','pending')]);return signIn(uid);
 }
 if(!user)return json({error:'Please sign in to continue.'},401);
 if(b.action==='reviewRestaurant'){role('admin');if(!['approved','rejected','pending'].includes(b.status))throw new Error('Invalid status.');await d.prepare('UPDATE restaurants SET status=? WHERE id=?').bind(b.status,field(b.id)).run();}
 else if(b.action==='editRestaurant'){
 if(!['admin','restaurant'].includes(user.role))throw new Error('Access denied.');const r=await d.prepare('SELECT * FROM restaurants WHERE id=?').bind(field(b.id)).first<any>();if(!r||(user.role!=='admin'&&r.owner_id!==user.id))throw new Error('Access denied.');await d.prepare('UPDATE restaurants SET name=?,cuisine=?,suburb=?,address=?,description=? WHERE id=?').bind(field(b.name,2,80),field(b.cuisine,2,40),field(b.suburb,2,80),field(b.address,4,200),field(b.description,10,500),r.id).run();
 }
 else if(b.action==='createOffer'){
 role('restaurant');const r=await d.prepare("SELECT * FROM restaurants WHERE id=? AND owner_id=? AND status='approved'").bind(field(b.restaurantId),user.id).first();if(!r)throw new Error('Your restaurant must be approved first.');const percent=Number(b.percent),capacity=Number(b.capacity);if(!Number.isInteger(percent)||percent<1||percent>80||!Number.isInteger(capacity)||capacity<1||capacity>1000)throw new Error('Use a 1–80% discount and 1–1,000 claims.');const start=new Date(b.start),end=new Date(b.end);if(!Number.isFinite(+start)||!Number.isFinite(+end)||end<=start||+end<Date.now())throw new Error('Choose a valid future offer window.');await d.prepare('INSERT INTO offers(id,restaurant_id,percent,start,end,capacity,active,terms) VALUES(?,?,?,?,?,?,?,?)').bind(id(),b.restaurantId,percent,start.toISOString(),end.toISOString(),capacity,1,field(b.terms,3,500)).run();
 }
 else if(b.action==='toggleOffer'){role('restaurant');await d.prepare('UPDATE offers SET active=1-active WHERE id=? AND restaurant_id IN(SELECT id FROM restaurants WHERE owner_id=?)').bind(field(b.id),user.id).run();}
 else if(b.action==='claim'){
 role('diner');const result=await d.prepare("INSERT INTO claims(id,user_id,offer_id,code,status,percent,expires,created) SELECT ?,?,o.id,?,'claimed',o.percent,o.end,? FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE o.id=? AND o.active=1 AND o.end>? AND r.status='approved' AND (SELECT COUNT(*) FROM claims WHERE offer_id=o.id)<o.capacity AND NOT EXISTS(SELECT 1 FROM claims WHERE user_id=? AND offer_id=o.id)").bind(id(),user.id,id().slice(0,8).toUpperCase(),now(),field(b.id),now(),user.id).run();if(!result.meta.changes)throw new Error('Already claimed, sold out or no longer available.');
 }
 else if(b.action==='bill'){
 role('restaurant');const bill=Math.round(Number(b.bill)*100);if(!Number.isSafeInteger(bill)||bill<100||bill>1000000)throw new Error('Bill must be $1–$10,000.');const res=await d.prepare("UPDATE claims SET bill=?,status='ready' WHERE code=? AND status IN('claimed','ready') AND expires>? AND offer_id IN(SELECT o.id FROM offers o JOIN restaurants r ON r.id=o.restaurant_id WHERE r.owner_id=? AND o.start<=?) AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=claims.id)").bind(bill,field(b.code).toUpperCase(),now(),user.id,now()).run();if(!res.meta.changes)throw new Error('Code unavailable, expired, paid, or outside the dining window.');
 }
 else if(b.action==='dispute'){
 role('diner');await d.prepare("UPDATE claims SET status='claimed',bill=NULL WHERE id=? AND user_id=? AND status='ready' AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=claims.id)").bind(field(b.id),user.id).run();
 }
 else if(b.action==='pay'){
 role('diner');if(b.fail)return json({error:'Simulated payment declined. Nothing was charged; you can retry.'},402);
 const c=await d.prepare("SELECT * FROM claims WHERE id=? AND user_id=? AND status='ready' AND expires>?").bind(field(b.id),user.id,now()).first<any>();if(!c)throw new Error('This bill is no longer ready for payment.');if(c.bill!==b.expectedBill)throw new Error('The bill changed. Refresh and review it again.');const balance=await balances(user.id),t=totals(c.bill,c.percent,balance.credit,!!b.useCredit);
 const creditSQL='((SELECT COUNT(*)*1000 FROM redemptions WHERE user_id=?)-(SELECT COALESCE(SUM(credit),0) FROM transactions WHERE user_id=?))';
 const result=await d.prepare(`INSERT INTO transactions(id,claim_id,user_id,subtotal,discounted,credit,paid,commission,restaurant_net,points,created) SELECT ?,c.id,?,?,?,?,?,?,?,?,? FROM claims c WHERE c.id=? AND c.user_id=? AND c.status='ready' AND c.bill=? AND c.expires>? AND ${creditSQL}>=? AND NOT EXISTS(SELECT 1 FROM transactions WHERE claim_id=c.id)`).bind(id(),user.id,t.subtotal,t.discounted,t.credit,t.paid,t.commission,t.restaurantNet,t.points,now(),c.id,user.id,c.bill,now(),user.id,user.id,t.credit).run();if(!result.meta.changes)throw new Error('Payment already processed or credit changed. Refresh before retrying.');
 }
 else if(b.action==='redeem'){
 role('diner');const result=await d.prepare('INSERT INTO redemptions(id,user_id,created) SELECT ?,?,? WHERE (SELECT COALESCE(SUM(points),0) FROM transactions WHERE user_id=?)-(SELECT COUNT(*)*500 FROM redemptions WHERE user_id=?)>=500').bind(id(),user.id,now(),user.id,user.id).run();if(!result.meta.changes)throw new Error('You need 500 points to redeem $10 credit.');
 }
 else throw new Error('Unknown action.');return json({ok:true});
 }catch(e){console.error(e);const message=e instanceof Error?e.message:'Unable to complete request.';return json({error:/UNIQUE constraint/.test(message)?'That account or claim already exists.':/D1|SQLITE|database/i.test(message)?'Unable to save right now. Please retry.':message},400);}}
