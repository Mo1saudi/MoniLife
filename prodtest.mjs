const BASE='https://omni-life-api.vercel.app';
const email='omni.prod.test.'+Date.now()+'@gmail.com';
const pin='864209';
async function post(path, body, token){
  const r=await fetch(BASE+'/api/trpc/'+path,{method:'POST',headers:{'content-type':'application/json',...(token?{'x-omni-manual-token':token}:{})},body:JSON.stringify({json:body})});
  return {status:r.status, json:await r.json().catch(()=>null)};
}
async function get(path, token){
  const r=await fetch(BASE+'/api/trpc/'+path,{headers:token?{'x-omni-manual-token':token}:{}});
  return {status:r.status, json:await r.json().catch(()=>null)};
}
const reg=await post('manualAuth.register',{fullName:'Prod Test',birthDate:'1994-02-02',email,phone:'01000000003',pin,passwordConfirmation:pin});
console.log('1) register on PRODUCTION:',reg.status, reg.json?.result?.data?.json?.email ?? JSON.stringify(reg.json).slice(0,160));
const login=await post('manualAuth.login',{email,pin});
const token=login.json?.result?.data?.json?.manualSessionToken;
console.log('2) login:',login.status,'token?',Boolean(token));
if(!token) process.exit(1);
const before=await get('userData.get',token);
console.log('3) device B before any upload:',JSON.stringify(before.json?.result?.data?.json));
const snapshot={tasks:[{id:'p1',title:'مهمة من جهاز أول'}],habits:[{id:'ph1',title:'عادة'}],finance:{expenses:[{id:'pe1',amountEgp:250}]}};
const put=await post('userData.put',{payload:JSON.stringify(snapshot),clientUpdatedAt:new Date().toISOString(),deviceId:'prod-device-A'},token);
console.log('4) device A upload:',put.json?.result?.data?.json?.status,'rev',put.json?.result?.data?.json?.snapshot?.revision);
const fromB=await get('userData.get',token);
const restored=JSON.parse(fromB.json?.result?.data?.json?.payload||'{}');
console.log('5) device B restored:',JSON.stringify(restored.tasks),'expense',restored.finance?.expenses?.[0]?.amountEgp);
const stale=await post('userData.put',{payload:JSON.stringify({tasks:[]}),clientUpdatedAt:new Date(Date.now()-3600e3).toISOString(),deviceId:'prod-device-C'},token);
console.log('6) older snapshot rejected:',stale.json?.result?.data?.json?.status);
const del=await post('manualAuth.deleteAccount',{email,pin,confirmation:'DELETE'});
console.log('7) cleanup:',del.status,JSON.stringify(del.json?.result?.data?.json));
const after=await post('manualAuth.login',{email,pin});
console.log('8) login after delete:',after.status);
