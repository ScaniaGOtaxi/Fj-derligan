/* Mock cloud only; real Service Worker, cache, closed-tab restart and network loss. */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/workspace/onboarding-tools/node_modules/playwright');
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:8030/test/';
const group='11111111-1111-4111-8111-111111111111';
const members=Array.from({length:7},(_,i)=>({id:`aaaaaaaa-aaaa-4aaa-8aaa-${String(i+1).padStart(12,'0')}`,name:'Offline '+i,player_mode:'normal',country_code:'SE'}));
const db={sessions:[],rounds:[],positions:[],scores:[],sessionPosts:0,positionCalls:0,scoreCalls:0,owner:'user-a',failScores:false,dropPositionReply:false};
async function mock(route){
 const req=route.request(),u=new URL(req.url()),method=req.method(),body=req.postDataJSON();let data=[];
 const eq=key=>(u.searchParams.get(key)||'').replace(/^eq\./,'');
 if(u.pathname.endsWith('/token'))data={access_token:'mock',refresh_token:'refresh',expires_in:3600,user:{id:db.owner,email:'offline@example.invalid'}};
 else if(u.pathname.endsWith('badminton_admins'))data=[{role:'super_admin'}];
 else if(u.pathname.endsWith('badminton_groups'))data=[{id:group,name:'Offlinegrupp'}];
 else if(u.pathname.endsWith('get_badminton_group_players'))data=members;
 else if(u.pathname.endsWith('badminton_sessions')){
  if(method==='POST'){db.sessionPosts++;if(!db.sessions.some(x=>x.id===body.id))db.sessions.push({...body});data=[];}
  else{data=db.sessions.filter(s=>(!eq('id')||s.id===eq('id'))&&(!eq('group_id')||s.group_id===eq('group_id'))&&(!eq('status')||s.status===eq('status')));if(method==='PATCH')for(const s of data)Object.assign(s,body);}
 }else if(u.pathname.endsWith('badminton_rounds')){
  if(method==='POST'){for(const row of body)if(!db.rounds.some(r=>r.id===row.id))db.rounds.push({...row});data=[];}
  else{data=db.rounds.filter(r=>(!eq('id')||r.id===eq('id'))&&(!eq('session_id')||r.session_id===eq('session_id')));if(method==='PATCH')for(const r of data)Object.assign(r,body);}
 }else if(u.pathname.endsWith('save_badminton_group_round_players')){
  db.positionCalls++;assert.equal(db.positions.length,0,'must not duplicate committed positions');db.positions.push(...body.p_positions);data=null;
  if(db.dropPositionReply){db.dropPositionReply=false;return route.abort('failed');}
 }else if(u.pathname.endsWith('badminton_round_players'))data=db.positions;
 else if(u.pathname.endsWith('set_badminton_live_scores')){
  if(db.failScores)return route.fulfill({status:503,json:{message:'Mock server unavailable'}});
  db.scoreCalls++;const i=db.scores.findIndex(s=>s.p_session_id===body.p_session_id&&s.p_round_number===body.p_round_number);if(i<0)db.scores.push(body);else db.scores[i]=body;data=null;
 }else if(u.pathname.endsWith('get_badminton_admin_scores')){const score=db.scores.find(s=>s.p_session_id===body.p_session_id&&s.p_round_number===body.p_round_number);data=score?Object.entries(score.p_scores).map(([c,v])=>({court_number:Number(c),...v,enabled:score.p_enabled})):[];}
 else if(u.pathname.endsWith('get_badminton_result_statistics'))data=db.scores.flatMap(s=>Object.entries(s.p_scores).map(([c,v])=>({session_id:s.p_session_id,round_number:s.p_round_number,court_number:Number(c),...v})));
 return route.fulfill({status:200,json:data});
}
async function login(p){await p.evaluate(()=>badmintonV14ShowTab('overview'));await p.locator('#cloudEmail').fill('offline@example.invalid');await p.locator('#cloudPassword').fill('not-real-password');await p.locator('#cloudLogin').click();await p.waitForFunction(()=>!!badmintonCloudRole());}
async function ready(p){await p.waitForFunction(()=>window.badmintonOffline?.ready,{timeout:15000});}
async function sync(p){await p.waitForFunction(()=>!document.getElementById('bmOfflineSync').disabled);await p.evaluate(()=>badmintonOffline.sync());await p.waitForFunction(()=>!document.getElementById('bmOfflineSync').disabled);}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const c=await browser.newContext({viewport:{width:844,height:390}}),errors=[];
  await c.route('https://**/*',r=>r.abort());await c.route('https://frkhzwutziysnjibaxfa.supabase.co/**',mock);
  await c.addInitScript(()=>sessionStorage.setItem('badminton-test-v2:splashSeen','1'));
  let p=await c.newPage();p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message)});await p.goto(base,{waitUntil:'networkidle'});await ready(p);
  await login(p);await p.evaluate(()=>document.getElementById('cloudLoadGroups').click());await p.waitForFunction(()=>document.getElementById('cloudGroupSelect').options.length===2);
  await p.evaluate(group=>{const el=document.getElementById('cloudGroupSelect');el.value=group;el.dispatchEvent(new Event('change'));document.getElementById('cloudImportRotation').click();},group);await p.waitForFunction(()=>getPlayerPool().length===7);
  const cache=await p.evaluate(()=>JSON.parse(bmStorage.getItem('badmintonOfflineGroupsV1')));assert.equal(cache.owner,'user-a');assert.equal(cache.groups[0].members.length,7);
  await p.close();await c.setOffline(true);p=await c.newPage();p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message)});await p.goto(base+'?offline-test=1',{waitUntil:'domcontentloaded'});await ready(p);
  await p.waitForFunction(()=>badmintonOffline.mode);assert.equal(await p.evaluate(()=>badmintonCloudRole()),null);assert(await p.locator('#v14Nav [data-tab="admins"]').isHidden());assert(await p.locator('#v14Nav [data-tab="live"]').isHidden());
  await p.evaluate(group=>{badmintonV14ShowTab('overview');document.getElementById('bmOfflineGroup').value=group;document.getElementById('bmOfflineUseGroup').click();document.getElementById('courts').value='2';document.getElementById('courts').dispatchEvent(new Event('change'));},group);
  await p.locator('#bmAllowTwoOne').check();await p.evaluate(()=>{document.getElementById('rounds').add(new Option('3','3'));document.getElementById('rounds').value='3';document.getElementById('rounds').dispatchEvent(new Event('change'));});await p.evaluate(()=>generate());
  assert.equal(await p.evaluate(()=>schedule.length),3);assert(await p.evaluate(()=>schedule.every(r=>r.rest.length===0&&r.courts.some(c=>c.type==='2 mot 1'))));assert.equal(db.sessionPosts,0);
  await p.locator('#gameView .bmScoreLayer').first().locator('[data-team="0"][data-delta="1"]').click();
  assert.equal(await p.evaluate(()=>badmintonOffline.game.scores[1].values[1].red),1);
  await p.evaluate(()=>markRoundDone());assert.deepEqual(await p.evaluate(()=>badmintonOffline.game.done),[0]);
  await p.close();p=await c.newPage();p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message)});await p.goto(base+'index.html?restart=1',{waitUntil:'domcontentloaded'});await ready(p);await p.evaluate(()=>badmintonV14ShowTab('play'));
  assert.equal(await p.locator('#gameView .bmScoreValue').first().textContent(),'1');assert.deepEqual(await p.evaluate(()=>[...completedRounds]),[0]);assert.equal(await p.evaluate(()=>schedule.length),3);
  await p.evaluate(()=>nextRound());await p.locator('#gameView .bmScoreLayer').first().locator('[data-team="1"][data-delta="1"]').click();await p.evaluate(()=>markRoundDone());await p.evaluate(()=>nextRound());await p.evaluate(()=>markRoundDone());
  assert(await p.evaluate(()=>badmintonOffline.game.finished));assert.equal(await p.evaluate(()=>badmintonOffline.game.synced||false),false);
  await p.evaluate(()=>badmintonV14ShowTab('overview'));const downloadPromise=p.waitForEvent('download');await p.locator('#bmOfflineBackup').click();const download=await downloadPromise,content=JSON.parse(fs.readFileSync(await download.path(),'utf8'));assert(!JSON.stringify(content).includes('refresh_token'));assert.equal(content.state.games[0].done.length,3);
  await c.setOffline(false);db.owner='user-b';await login(p);await sync(p);assert.equal(db.sessionPosts,0,'another account must not upload');
  db.owner='user-a';db.dropPositionReply=true;await login(p);await p.waitForFunction(()=>!document.getElementById('bmOfflineSync').disabled);db.failScores=true;await sync(p);assert.equal(db.sessions.length,1);assert.equal(db.positions.length,21);assert.equal(await p.evaluate(()=>badmintonOffline.game.synced||false),false);
  db.failScores=true;await sync(p);assert.equal(db.positionCalls,1);assert.equal(db.sessions[0].status,'active');assert.equal(await p.evaluate(()=>badmintonOffline.game.synced||false),false);
  db.failScores=false;await sync(p);assert.equal(db.sessions.length,1);assert.equal(db.positionCalls,1);assert.equal(db.sessions[0].status,'completed');assert(await p.evaluate(()=>badmintonOffline.game.synced));assert.equal(db.rounds.filter(r=>r.status==='completed').length,3);assert.equal(db.scores.find(s=>s.p_round_number===1).p_scores[1].red,1);
  const posts=db.sessionPosts;await sync(p);assert.equal(db.sessionPosts,posts);
  assert.deepEqual(errors,[]);await p.screenshot({path:'/workspace/work/offline-test.png',fullPage:true});
  const fixture=await p.evaluate(()=>JSON.parse(JSON.stringify(badmintonOffline.game)));
  console.log('PASS real offline startup/restart, cached group, 2v1, scores, local completion, backup without credentials, owner isolation, response loss, retry without duplicates, verified sync.');await c.close();
  // An existing online game keeps its ID. Concurrent cloud edits must be detected.
  const online=await browser.newContext({viewport:{width:844,height:390}});
  await online.route('https://**/*',r=>r.abort());await online.route('https://frkhzwutziysnjibaxfa.supabase.co/**',mock);
  db.sessions[0].status='active';db.rounds.forEach(r=>r.status='pending');
  await online.addInitScript(({fixture,group})=>{
   const set=(k,v)=>localStorage.setItem('badminton-test-v2:'+k,JSON.stringify(v));
   set('badmintonV14AuthSession',{access_token:'mock',refresh_token:'refresh',user_id:'user-a'});
   localStorage.setItem('badminton-test-v2:badmintonV14SelectedGroup',group);
   set('badmintonV14GameState',{rounds:fixture.rounds,index:0,done:[],courtCount:2,cloud:{sessionId:fixture.id,groupId:group,finished:false}});
   sessionStorage.setItem('badminton-test-v2:splashSeen','1');
  },{fixture,group});
  const live=await online.newPage();live.on('pageerror',e=>errors.push(e.message));await live.goto(base,{waitUntil:'networkidle'});await ready(live);
  await live.waitForFunction(()=>!!badmintonCloudContext()?.sessionId);
  await live.waitForFunction(()=>JSON.parse(bmStorage.getItem('badmintonOfflineScoreBaseline')||'{}')[badmintonCloudContext()?.sessionId]?.[1]);
  await live.evaluate(()=>badmintonV14ShowTab('play'));
  await live.locator('#gameView .bmScoreLayer').first().locator('[data-team="0"][data-delta="1"]').click();
  await live.waitForFunction(()=>JSON.parse(bmStorage.getItem('badmintonOfflineScoreBaseline')||'{}')[badmintonCloudContext()?.sessionId]?.[1]?.values[1]?.red===2);
  const before=db.scoreCalls,postsBefore=db.sessionPosts;
  await online.setOffline(true);await live.waitForFunction(()=>badmintonOffline.mode&&!!badmintonOffline.game);await live.evaluate(()=>badmintonV14ShowTab('play'));
  await live.locator('#gameView .bmScoreLayer').first().locator('[data-team="0"][data-delta="1"]').click();
  await live.evaluate(async()=>{markRoundDone();window.bmCenteredConfirm=async()=>true;await badmintonOffline.finish();});
  assert.equal(await live.evaluate(()=>badmintonOffline.game.id),fixture.id);
  db.scores.find(s=>s.p_round_number===1).p_scores[1].red=9;
  await online.setOffline(false);await sync(live);assert.equal(db.scoreCalls,before);assert.equal(db.sessions[0].status,'active');assert.match(await live.locator('#bmOfflineStatus').textContent(),/ändrats i molnet/);
  db.scores.find(s=>s.p_round_number===1).p_scores[1].red=2;await sync(live);
  assert(await live.evaluate(()=>badmintonOffline.game.synced));assert.equal(db.scores.find(s=>s.p_round_number===1).p_scores[1].red,3);assert.equal(db.sessionPosts,postsBefore);await online.close();
  console.log('PASS ongoing cloud game continues offline on same ID, conflict stops overwrite, safe retry syncs partial completed game.');
  // No login is needed for a fully local game. OFF still respects rest fairness.
  const guest=await browser.newContext({viewport:{width:390,height:844}});await guest.route('https://**/*',r=>r.abort());
  let g=await guest.newPage();g.on('pageerror',e=>errors.push(e.message));await g.goto(base,{waitUntil:'networkidle'});await ready(g);await guest.setOffline(true);
  await g.waitForFunction(()=>badmintonOffline.mode);
  await g.evaluate(()=>{for(let i=0;i<7;i++){document.getElementById('cloudNewPlayer').value='Gäst '+i;document.getElementById('cloudAddPlayer').click();}document.getElementById('courts').value='2';document.getElementById('courts').dispatchEvent(new Event('change'));});
  await g.evaluate(()=>generate());assert(await g.evaluate(()=>schedule.every(r=>r.rest.length===1&&r.courts.every(c=>c.type!=='2 mot 1'))));assert.equal(await g.evaluate(()=>badmintonOffline.game.groupId),null);
  await g.locator('#gameView .bmScoreLayer').first().locator('[data-team="0"][data-delta="1"]').click();
  await g.evaluate(async()=>{markRoundDone();window.bmCenteredConfirm=async()=>true;await badmintonOffline.finish();});
  const old=await g.evaluate(()=>badmintonOffline.game.id);await g.evaluate(()=>generate());assert.notEqual(await g.evaluate(()=>badmintonOffline.game.id),old);assert.equal(await g.locator('#gameView .bmScoreValue').first().textContent(),'0');
  const second=await guest.newPage();await second.goto(base,{waitUntil:'domcontentloaded'});await ready(second);await g.waitForFunction(()=>badmintonOffline.locked);assert(await g.evaluate(()=>badmintonGameReadOnly()));
  await guest.close();assert.deepEqual(errors,[]);console.log('PASS guest offline games, 7/2 OFF rest, partial finish, separate score keys and stale-tab write protection.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
