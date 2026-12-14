/* A stalled cloud response must not block local play or erase the saved session. */
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/workspace/onboarding-tools/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const c=await browser.newContext(),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await c.route('https://**/*',r=>r.abort());await c.route('https://frkhzwutziysnjibaxfa.supabase.co/**',()=>new Promise(()=>{}));
  await c.addInitScript(()=>{localStorage.setItem('badminton-test-v2:badmintonV14AuthSession',JSON.stringify({access_token:'mock',refresh_token:'preserve-me',user_id:'user-a'}));sessionStorage.setItem('badminton-test-v2:splashSeen','1');});
  await p.goto(process.env.TEST_BASE_URL||'http://127.0.0.1:8030/test/',{waitUntil:'domcontentloaded'});
  await p.locator('#bmOfflineStart').click();
  await p.evaluate(()=>{for(let i=0;i<4;i++){document.getElementById('cloudNewPlayer').value='Lokal '+i;document.getElementById('cloudAddPlayer').click();}});
  await p.evaluate(()=>generate());assert((await p.evaluate(()=>schedule.length))>0);assert.equal(await p.evaluate(()=>badmintonCloudRole()),null);
  await p.waitForFunction(()=>document.getElementById('cloudStatus').textContent.includes('Molnet kunde inte nås'),null,{timeout:12000});
  assert.equal(await p.evaluate(()=>JSON.parse(bmStorage.getItem('badmintonV14AuthSession')).refresh_token),'preserve-me');
  assert(await p.locator('#v14Nav [data-tab="admins"]').isHidden());assert.deepEqual(errors,[]);
  console.log('PASS stalled cloud times out, local play starts during stall, saved refresh token preserved, no cloud privileges granted.');await c.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
