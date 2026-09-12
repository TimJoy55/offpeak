/* eslint-disable @typescript-eslint/no-explicit-any */
import { env } from 'cloudflare:workers';
import { releaseUserLock, walletLockId } from '@/lib/wallet-lock';
export function database(){if(!env.DB)throw new Error('Database unavailable');return env.DB;}
export const id=()=>crypto.randomUUID();
export const now=()=>new Date().toISOString();
export async function hash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function passwordHash(password:string,salt:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},key,256))).map(x=>x.toString(16).padStart(2,'0')).join('');}
export function field(v:unknown,min=1,max=200){if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw new Error('Please complete all fields with valid values.');return v.trim();}
export async function session(req:Request){const raw=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('offpeak_session='))?.slice(16);if(!raw)return null;return database().prepare('SELECT u.id,u.name,u.phone,u.role FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.id=? AND s.expires>?').bind(await hash(raw),Date.now()).first<any>();}
export async function balances(uid:string){const d=database();const a=await d.prepare('SELECT COALESCE(SUM(points),0) AS points,COALESCE(SUM(credit),0) AS used FROM transactions WHERE user_id=?').bind(uid).first<any>();const b=await d.prepare('SELECT COUNT(*) AS count FROM redemptions WHERE user_id=?').bind(uid).first<any>();return {points:a.points-b.count*500,credit:b.count*1000-a.used};}
export async function withUserLock<T>(uid:string,key:string,work:()=>Promise<T>){
 const d=database();const lockId=walletLockId(uid,key);const expires=Date.now()+10000;
 await d.prepare('DELETE FROM sessions WHERE id=? AND expires<=?').bind(lockId,Date.now()).run();
 try{await d.prepare('INSERT INTO sessions(id,user_id,expires) VALUES(?,?,?)').bind(lockId,uid,expires).run();}
 catch(e){if(/UNIQUE constraint/i.test(e instanceof Error?e.message:String(e)))throw new Error('Another wallet action is already in progress. Please retry.');throw e;}
 try{return await work();}finally{await releaseUserLock(d,lockId,expires);}
}
export async function seed(){
 const d=database();if(await d.prepare("SELECT id FROM users WHERE id='demo-owner'").first())return;
 const pw=await passwordHash('OffpeakDemo26!','demo-owner');const apw=await passwordHash('OffpeakAdmin26!','demo-admin');
 await d.batch([
 d.prepare('INSERT OR IGNORE INTO users(id,name,phone,role,password) VALUES(?,?,?,?,?)').bind('demo-owner','Alex Morgan','owner@offpeak.demo','restaurant',pw),
 d.prepare('INSERT OR IGNORE INTO users(id,name,phone,role,password) VALUES(?,?,?,?,?)').bind('demo-admin','Platform administrator','admin@offpeak.demo','admin',apw),
 ...[
 ['r-pizza','Little Naples','Italian','Carlton','18 Lygon Street, Carlton','Wood-fired pizza, slow afternoons and a little taste of Naples.','pizza'],
 ['r-curry','Saffron Social','Indian','Fitzroy','92 Brunswick Street, Fitzroy','Comforting curries, fragrant spices and a table worth sharing.','curry'],
 ['r-dumplings','The Dumpling Room','Asian','Melbourne CBD','41 Little Bourke Street, Melbourne','Hand-folded dumplings and generous bowls, right in the city.','dumplings']
 ].map(r=>d.prepare('INSERT OR IGNORE INTO restaurants(id,owner_id,name,cuisine,suburb,address,description,image,status) VALUES(?,?,?,?,?,?,?,?,?)').bind(r[0],'demo-owner',...r.slice(1),'approved')),
 ...[['o-pizza','r-pizza',40],['o-curry','r-curry',30],['o-dumplings','r-dumplings',25]].map(o=>d.prepare('INSERT OR IGNORE INTO offers(id,restaurant_id,percent,start,end,capacity,active,terms) VALUES(?,?,?,?,?,?,?,?)').bind(o[0],o[1],o[2],new Date(Date.now()-3600000).toISOString(),new Date(Date.now()+86400000).toISOString(),30,1,'Food only. One claim per diner. Show your code before ordering. Demo window; real partners choose off-peak hours.'))
 ]);
}
