/* Local games are separate from cloud authorization. Only verified accounts may sync. */
(() => {
 'use strict';
 const KEY='badmintonOfflineV1',CACHE='badmintonOfflineGroupsV1';
 const read=(key,fallback)=>{try{return JSON.parse(bmStorage.getItem(key))||fallback;}catch{return fallback;}};
 let state=read(KEY,{version:1,mode:false,current:null,games:[]});
 if(state.version!==1||!Array.isArray(state.games))state={version:1,mode:false,current:null,games:[]};
 let cache=read(CACHE,{owner:null,groups:[]}),busy=false,message='',ready=false,locked=false;
 const clone=value=>JSON.parse(JSON.stringify(value));
 const current=()=>state.games.find(g=>g.id===state.current);
 const identity=()=>window.badmintonCloudIdentity?.()||null;
 const uuid=()=>crypto.randomUUID();
 const storageError=()=>{message='⚠️ Lagringen är full eller blockerad. Exportera säkerhetskopian innan du stänger appen.';render();};
 function save(){if(locked)return false;try{bmStorage.setItem(KEY,JSON.stringify(state));return true;}catch{storageError();return false;}}
 function saveCache(){try{bmStorage.setItem(CACHE,JSON.stringify(cache));}catch{storageError();}}
 function status(text){message=text;render();}
 function notify(){document.documentElement.classList.toggle('bmOfflineMode',state.mode);window.dispatchEvent(new Event('badminton:offline-changed'));render();}
 function setMode(value){state.mode=value;save();notify();}
 function groupCache(owner){return cache.owner===owner?cache.groups:[];}
 function capture(){
  const game=current();if(!state.mode||!game||typeof schedule==='undefined')return;
  game.index=currentRoundIndex;game.done=[...completedRounds];game.updated=new Date().toISOString();save();render();
 }
 function restore(game){
  state.current=game.id;state.mode=true;save();notify();
  window.badmintonPendingCloud=null;
  window.dispatchEvent(new CustomEvent('badminton:restore-rotation',{detail:{rounds:clone(game.rounds),done:game.done||[],resumeIndex:Math.min(game.index||0,game.rounds.length-1),courtCount:game.courtCount,cloud:null}}));
  window.badmintonScoreRefresh?.();refreshFinish();
 }
 function enter(){
  if(locked)return;
  if(document.documentElement.classList.contains('viewer-mode')||bmRecoveryMode)return;
  // Keep an existing cloud game on its own session ID; do not make a duplicate game.
  const binding=window.badmintonCloudContext?.()||window.badmintonPendingCloud;
  if(!state.mode&&binding?.sessionId&&typeof schedule!=='undefined'&&schedule.length){
   let game=state.games.find(g=>g.id===binding.sessionId);
   if(!game){const user=identity()||read('badmintonV14AuthSession',{});game={id:binding.sessionId,owner:user.user_id||user.id||null,groupId:binding.groupId,groupName:document.getElementById('cloudGroupSelect')?.selectedOptions[0]?.text||'Grupp',members:clone(cache.groups.find(g=>g.id===binding.groupId)?.members||[]),existing:true,rounds:clone(schedule),roundIds:[],courtCount:Number(document.getElementById('courts').value),done:[...completedRounds],index:currentRoundIndex,scores:{},baseline:read('badmintonOfflineScoreBaseline',{})[binding.sessionId]||{},finished:!!binding.finished,created:new Date().toISOString()};
    const stored=read('badminton-v20-score-test',{});
    game.rounds.forEach((round,r)=>round.courts.forEach((court,c)=>{const key=[game.id,r,c,court.players.join('|')].join('::');if(stored[key]){game.scores[r+1]??={enabled:bmStorage.getItem('badminton-v20-score-enabled')==='true',values:{}};game.scores[r+1].values[c+1]={red:stored[key][0],blue:stored[key][1]};}}));
    state.games.push(game);
   }
   state.current=game.id;
  }
  window.badmintonProfiles.reset();setMode(true);if(current())restore(current());else window.badmintonV14ShowTab?.('settings');
  status('Lokalt läge. Rotation och poäng sparas på denna enhet. Live kräver internet.');
 }
 function useGroup(id){
  if(current()&&!current().finished){status('Avsluta det öppna lokala spelet innan du byter spelarlista.');return;}
  const group=cache.groups.find(g=>g.id===id);
  if(!group){status('Välj en hämtad grupp eller lägg till lokala spelare.');return;}
  savePlayerPool(group.members.map(p=>({id:p.id,groupId:group.id,name:p.name,mode:p.player_mode||'normal',selected:true})));
  bmStorage.setItem('badmintonV13ActiveGroupId',group.id);window.badmintonProfiles.reset();
  // Cached profiles are used locally; edits must never call privileged cloud endpoints.
  for(const p of group.members){window.badmintonSetCountry(p.name,p.country_code||'SE');window.badmintonSetGender(p.name,p.player_gender||'man');window.badmintonSetSecondCountry(p.name,p.second_country_code||null);}
  refreshPlayerListUI();status('Spelare hämtade från enhetens kopia av '+group.name+'.');
 }
 function start(detail){
  const pool=getPlayerPool(),groupIds=[...new Set(pool.filter(p=>p.selected).map(p=>p.groupId).filter(Boolean))];
  const id=groupIds.length===1?groupIds[0]:null,group=cache.groups.find(g=>g.id===id);
  const names=new Set(detail.rounds.flatMap(r=>[...r.rest,...r.courts.flatMap(c=>c.players)]));
  const members=(group?.members||[]).filter(p=>names.has(p.name));
  const eligible=group&&members.length===names.size&&members.every(p=>pool.some(x=>x.name===p.name&&x.id===p.id&&x.groupId===group.id));
  const game={id:uuid(),owner:eligible?cache.owner:null,groupId:eligible?group.id:null,groupName:eligible?group.name:'Lokala spelare',members:clone(members),existing:false,roundIds:detail.rounds.map(()=>uuid()),rounds:clone(detail.rounds),courtCount:detail.courtCount,done:[],index:0,scores:{},baseline:{},finished:false,created:new Date().toISOString()};
  state.games.push(game);state.current=game.id;window.badmintonPendingCloud=null;save();window.badmintonScoreRefresh?.();render();refreshFinish();
 }
 function refreshFinish(){if(!state.mode)return;const b=document.getElementById('bmFinishGame');if(b){b.disabled=locked||!current()||!!current().finished;b.textContent=current()?.finished?'✓ Lokala spelet avslutat':'Avsluta lokalt spel';b.title='Spara spelet på denna enhet';}const s=document.getElementById('bmFinishGameStatus');if(s)s.textContent=current()?.finished?'Sparat på enheten. Molnstatus visas under Lokalt läge.':'Lokalt spel – avslutning kräver inte internet.';}
 async function finish(automatic=false){
  const game=current();if(!game||game.finished)return;
  if(!automatic&&!(await window.bmCenteredConfirm('Avsluta lokalt spel','Avsluta spelet och behålla resultat på denna enhet? Ospelade rundor räknas inte.','Avsluta spel')))return;
  capture();game.finished=true;game.ended=new Date().toISOString();save();render();refreshFinish();window.badmintonScoreRefresh?.();
  if(navigator.onLine)void sync();
 }
 function backup(){
  capture();const blob=new Blob([JSON.stringify({format:'badminton-offline-backup-v1',exported:new Date().toISOString(),state,groups:cache},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='badminton-offline-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const canonical=rows=>JSON.stringify(rows.map(p=>[p.round_id,p.player_id,p.court_number??null,p.team_number??null,p.activity]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
 const sameScore=(a,b)=>JSON.stringify([!!a?.enabled,a?.values||{}])===JSON.stringify([!!b?.enabled,b?.values||{}]);
 const scoreFromRows=rows=>({enabled:rows.some(r=>r.enabled),values:Object.fromEntries(rows.map(r=>[r.court_number,{red:r.red,blue:r.blue}]))});
 function results(game){
  const matches=[];
  for(const i of game.done)game.rounds[i].courts.forEach((court,c)=>{const score=game.scores[i+1]?.values[c+1];matches.push({session_id:game.id,round_number:i+1,court_number:c+1,round_status:'completed',red:score?.red??null,blue:score?.blue??null,players:court.players.map((name,k)=>({id:game.members?.find(p=>p.name===name)?.id||name,name,team:window.badmintonTwoOne.teamNumber(court,k)}))});});
  return window.badmintonResults.calculate(matches);
 }
 async function upload(game){
  const owner=identity()?.id;if(!owner||owner!==game.owner)throw Error('Logga in med samma konto som hämtade gruppen.');
  const authVersion=window.badmintonAuthVersion(),check=()=>{if(locked||identity()?.id!==owner||window.badmintonAuthVersion()!==authVersion)throw Error('Inloggningen eller den lokala kopian har ändrats. Ingen fortsatt synkning.');};
  const req=async(path,options)=>{check();const result=await window.badmintonCloudRequest(path,options);check();return result;};
  const post=(path,body,prefer='return=minimal')=>req('/rest/v1/'+path,{method:'POST',headers:{Prefer:prefer},body:JSON.stringify(body)});
  const sessionPath='/rest/v1/badminton_sessions?id=eq.'+game.id;
  let sessions=await req(sessionPath+'&select=id,group_id,status,name,court_count');
  if(sessions.length&&sessions[0].group_id!==game.groupId)throw Error('Gruppen stämmer inte. Synkningen avbröts.');
  if(!sessions.length){
   if(game.existing)throw Error('Molnspelet har tagits bort. Den lokala kopian behålls.');
   const members=await post('rpc/get_badminton_group_players',{p_group_id:game.groupId},'return=representation');
   if(!Array.isArray(members)||game.members.some(p=>!members.some(m=>m.id===p.id)))throw Error('En spelare har tagits bort från gruppen. Kontrollera medlemskapet före synkning.');
   const active=await req('/rest/v1/badminton_sessions?select=id&group_id=eq.'+game.groupId+'&status=eq.active');
   if(active.length)throw Error('Gruppen har ett annat aktivt molnspel. Avsluta det i molnläget innan du synkar.');
   await post('badminton_sessions?on_conflict=id',{id:game.id,group_id:game.groupId,name:'Offline '+new Date(game.created).toLocaleString('sv-SE'),court_count:game.courtCount,status:'active',created_at:game.created},'resolution=ignore-duplicates,return=minimal');
   sessions=await req(sessionPath+'&select=id,group_id,status,name,court_count');
  }
  if(sessions.length!==1||sessions[0].court_count!==game.courtCount||sessions[0].group_id!==game.groupId)throw Error('Molnspelet kunde inte verifieras.');
  if(sessions[0].status==='completed'){
   const matches=await post('rpc/get_badminton_result_statistics',{p_group_id:game.groupId},'return=representation');
   for(const number of game.done){for(let c=0;c<game.rounds[number].courts.length;c++){
    const row=matches.find(m=>m.session_id===game.id&&m.round_number===number+1&&m.court_number===c+1),score=game.scores[number+1]?.values[c+1];
    if(!row||score&&(row.red!==score.red||row.blue!==score.blue))throw Error('Molnspelet är avslutat med andra resultat. Kopian finns kvar lokalt.');
   }}
   game.synced=true;save();return;
  }
  let rounds=await req('/rest/v1/badminton_rounds?select=id,round_number,status&session_id=eq.'+game.id+'&order=round_number.asc');
  if(!game.existing){
   await post('badminton_rounds?on_conflict=id',game.roundIds.map((id,i)=>({id,session_id:game.id,round_number:i+1,status:'pending'})),'resolution=ignore-duplicates,return=minimal');
   rounds=await req('/rest/v1/badminton_rounds?select=id,round_number,status&session_id=eq.'+game.id+'&order=round_number.asc');
  }
  if(rounds.length!==game.rounds.length||rounds.some((r,i)=>r.round_number!==i+1||!game.existing&&r.id!==game.roundIds[i]))throw Error('Molnets rundor stämmer inte med den lokala kopian.');
  game.roundIds=rounds.map(r=>r.id);save();
  {
   const ids=new Map(game.members.map(p=>[p.name,p.id])),positions=[];
   game.rounds.forEach((r,i)=>{r.courts.forEach((c,j)=>c.players.forEach((name,k)=>positions.push({round_id:rounds[i].id,player_id:ids.get(name),court_number:j+1,team_number:window.badmintonTwoOne.teamNumber(c,k),activity:c.type==='Singel'?'single':'double'})));r.rest.forEach(name=>positions.push({round_id:rounds[i].id,player_id:ids.get(name),court_number:null,team_number:null,activity:'rest'}));});
   const readPositions=()=>req('/rest/v1/badminton_round_players?select=round_id,player_id,court_number,team_number,activity&round_id=in.('+game.roundIds.join(',')+')&limit=12000');
   let existing=await readPositions();
   if(positions.some(p=>!p.player_id))throw Error('Spelar-ID saknas i den sparade gruppen. Ingen molnändring görs.');
   if(!existing.length&&!game.existing){await post('rpc/save_badminton_group_round_players',{p_session_id:game.id,p_positions:positions});existing=await readPositions();}
   if(canonical(existing)!==canonical(positions))throw Error('Spelarplaceringarna kunde inte verifieras. Ingen dubblett skapades.');
  }
  for(const [number,scores] of Object.entries(game.scores)){
   if(game.existing){
    if(!game.dirty?.includes(Number(number)))continue;
    const rows=await post('rpc/get_badminton_admin_scores',{p_session_id:game.id,p_round_number:Number(number)},'return=representation'),remote=scoreFromRows(rows),baseline=game.baseline[number];
    if(sameScore(scores,baseline))continue;
    if(!sameScore(remote,scores)&&(!baseline||!sameScore(remote,baseline)))throw Error('Poängen för runda '+number+' har ändrats i molnet eller saknar jämförelsekopia. Ingen poäng skrivs över.');
   }
   await post('rpc/set_badminton_live_scores',{p_session_id:game.id,p_round_number:Number(number),p_enabled:scores.enabled,p_scores:scores.values});
  }
  for(const i of game.done){await req('/rest/v1/badminton_rounds?id=eq.'+rounds[i].id+'&select=id',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({status:'completed',completed_at:game.ended||game.updated})}).then(rows=>{if(rows.length!==1)throw Error('Rundan kunde inte bekräftas.');});}
  const verified=await req('/rest/v1/badminton_rounds?select=id,round_number,status&session_id=eq.'+game.id);
  if(game.done.some(i=>!verified.some(r=>r.id===rounds[i].id&&r.status==='completed')))throw Error('Färdiga rundor kunde inte verifieras.');
  const ended=await req(sessionPath+'&status=eq.active&select=id',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({status:'completed',ended_at:game.ended})});
  if(ended.length!==1)throw Error('Spelets avslutning kunde inte bekräftas. Försök igen.');
  game.synced=true;save();
 }
 async function sync(){
  if(busy||locked)return;if(!navigator.onLine){status('Offline – alla lokala spel finns kvar på enheten.');return;}
  busy=true;render();
  const run=async()=>{for(const game of state.games.filter(g=>g.finished&&!g.synced&&g.owner===identity()?.id)){await upload(game);}};
  try{
   if(!identity())throw Error('Logga in under Admin för att synka. Lokala spel finns kvar.');
   if(!navigator.locks)throw Error('Synkning kräver en webbläsare med Web Locks, exempelvis aktuell Chrome, Edge eller Safari.');
   await navigator.locks.request('badminton-offline-sync',{ifAvailable:true},async lock=>{if(!lock)throw Error('Synkning pågår i en annan flik.');await run();});
   status('Synkningen är kontrollerad. Se varje spels status nedan.');
  }catch(e){status('⚠️ '+e.message+' Lokala uppgifter behålls.');}
  finally{busy=false;render();}
 }
 function render(){
  const box=document.getElementById('bmOfflinePanel');if(!box)return;
  box.querySelector('#bmOfflineStatus').textContent=message||(state.mode?'Lokalt läge – sparar på enheten.':'Molnläge. Lokalt läge kan användas utan inloggning.');
  box.querySelector('#bmOfflineStart').hidden=state.mode;
  box.querySelector('#bmOfflineExit').hidden=!state.mode;
  const group=box.querySelector('#bmOfflineGroup'),selected=group.value;
  group.replaceChildren(new Option('Välj en grupp sparad på enheten',''));cache.groups.forEach(g=>group.add(new Option(g.name,g.id)));group.value=selected;
  const list=box.querySelector('#bmOfflineGames');list.replaceChildren();
  for(const game of [...state.games].reverse()){
   const line=document.createElement('p'),label=document.createElement('span');label.textContent=game.groupName+' · '+new Date(game.created).toLocaleDateString('sv-SE')+' · '+game.done.length+'/'+game.rounds.length+' rundor · '+(game.synced?'Synkat till molnet':!game.groupId?'Endast lokalt':!game.finished?'Sparat lokalt – avsluta spelet före synkning':identity()&&identity().id!==game.owner?'Kräver ursprungligt Admin-konto':'Väntar på synkning');
   const open=document.createElement('button');open.type='button';open.textContent=game.finished?'Visa':'Fortsätt';open.onclick=()=>{if(current()&&!current().finished&&current()!==game){status('Avsluta nuvarande lokala spel först.');return;}restore(game);};line.append(label,' ',open);list.append(line);
   if(window.badmintonResults&&game.done.length){
    const data=results(game),details=document.createElement('details'),title=document.createElement('summary');title.textContent='Lokala resultat · '+data.matches.length+' matcher med poäng';details.append(title);
    for(const [heading,players] of [['Singel och dubbel',data.players],['2 mot 1 (separat)',data.twoAgainstOne]]){
     if(!players.some(p=>p.played))continue;
     const h=document.createElement('h4');h.textContent=heading;details.append(h);
     for(const p of players.filter(p=>p.played)){const row=document.createElement('p');row.textContent=p.name+' · '+p.played+' matcher · '+p.wins+' vinster · '+p.for+'–'+p.against+' poäng';details.append(row);}
    }
    const note=document.createElement('p');note.textContent=data.unscored+' matcher utan registrerat resultat (saknade poäng eller 0–0).';details.append(note);list.append(details);
   }
  }
  box.querySelector('#bmOfflineSync').disabled=busy;
  const add=document.getElementById('cloudAddPlayer');if(add)add.textContent=state.mode?'Lägg till lokal spelare':'Skapa ny spelare i gruppen';
  const banner=document.getElementById('bmOfflineBanner');if(banner){banner.hidden=!state.mode;banner.textContent=locked?'⚠️ Spelen ändrades i en annan flik. Fortsätt där eller ladda om här.':(navigator.onLine?'Lokalt läge':'Offline')+' – '+(current()?.synced?'spelet är synkat till molnet':'sparat på enheten')+' · Live kräver internet';}
  refreshFinish();
 }
 function init(){
  if(document.documentElement.classList.contains('viewer-mode')||bmRecoveryMode)return;
  const style=document.createElement('style');style.id='bmOfflineReadinessStyles';style.textContent='#bmOfflineReady{padding:16px!important;border:3px solid #ff7b85!important;border-radius:12px;background:#451a20!important;color:#fff!important;line-height:1.55}#bmOfflineReady strong{display:block;font-size:18px;letter-spacing:.3px}#bmOfflineReady[data-ready="true"]{border-color:#65e8a1!important;background:#123d29!important}';document.head.append(style);
  const panel=document.createElement('section');panel.id='bmOfflinePanel';panel.className='v14Box';
  panel.innerHTML='<h3>📱 Lokalt läge och säkerhetskopia</h3><p>Spela utan internet. Hämta gruppens spelare online i förväg för att kunna synka resultat till samma grupp. Lokala namn utan grupp sparas bara här.</p><p id="bmOfflineStatus" role="status" aria-live="polite"></p><div class="cloudRow"><button type="button" id="bmOfflineStart">Spela lokalt / offline</button><button type="button" id="bmOfflineExit">Till molnläge</button><button type="button" id="bmOfflineSync">Synka avslutade spel</button><button type="button" id="bmOfflineBackup">Exportera säkerhetskopia</button></div><div class="cloudRow"><select id="bmOfflineGroup" aria-label="Grupp sparad på enheten"></select><button type="button" id="bmOfflineUseGroup">Använd sparade spelare</button></div><div id="bmOfflineGames"></div><p id="bmOfflineReady" role="status" aria-live="polite" aria-atomic="true" data-ready="false"><strong>🔴 EJ KLAR FÖR OFFLINE</strong>Öppna appen med internet och vänta tills denna ruta blir grön.</p><p>På en delad enhet kan andra se lokala spel. Exportera en säkerhetskopia; webbläsarens data kan raderas. Live, molnstatistik, inbjudningar och nya molnspelare kräver internet.</p>';
  document.getElementById('v14-overview').prepend(panel);
  const banner=document.createElement('div');banner.id='bmOfflineBanner';banner.setAttribute('role','status');document.getElementById('cloudTestPanel').prepend(banner);
  panel.querySelector('#bmOfflineStart').onclick=enter;
  panel.querySelector('#bmOfflineExit').onclick=()=>{if(current()&&!current().finished){status('Avsluta det lokala spelet innan du går till molnläge.');return;}if(locked)return;state.current=null;schedule=[];currentRoundIndex=0;window.badmintonPendingCloud=null;bmStorage.removeItem('badmintonV14GameState');document.getElementById('gameView').classList.remove('active');window.dispatchEvent(new Event('badminton:offline-exit'));setMode(false);window.badmintonV14ShowTab('overview');};
  panel.querySelector('#bmOfflineSync').onclick=()=>void sync();panel.querySelector('#bmOfflineBackup').onclick=backup;
  panel.querySelector('#bmOfflineUseGroup').onclick=()=>{if(!state.mode)enter();useGroup(panel.querySelector('#bmOfflineGroup').value);window.badmintonV14ShowTab?.('settings');};
  const finishButton=document.getElementById('bmFinishGame');finishButton.addEventListener('click',e=>{if(state.mode){e.stopImmediatePropagation();void finish();}},true);
  notify();if(!navigator.onLine&&!state.mode)enter();else if(state.mode){window.badmintonProfiles.reset();if(current())restore(current());}
  navigator.serviceWorker?.ready.then(reg=>{const target=reg.active;if(target)target.postMessage({type:'BADMINTON_OFFLINE_READY'});});
  navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='BADMINTON_OFFLINE_READY'){ready=true;const indicator=panel.querySelector('#bmOfflineReady');indicator.dataset.ready='true';indicator.innerHTML='<strong>✓ KLAR FÖR OFFLINE</strong>Appfilerna är sparade på denna enhet. Hämta även gruppens spelare innan du går offline.';}});
  window.addEventListener('badminton:auth-changed',()=>{render();if(identity()&&navigator.onLine)void sync();});
 }
 window.badmintonOffline={
  get mode(){return state.mode;},get game(){return state.mode?current():null;},get ready(){return ready;},get locked(){return locked;},
  enter,finish,sync,backup,refreshFinish,results,
  async prepare(){
   if(locked)return false;
   if(current()&&!current().finished){status('Avsluta det öppna lokala spelet innan du skapar ett nytt.');window.badmintonV14ShowTab?.('play');return false;}
   try{bmStorage.setItem('badmintonOfflineWriteCheck','1');bmStorage.removeItem('badmintonOfflineWriteCheck');return true;}catch{storageError();return false;}
  },
  rememberGroups(owner,groups){if(!owner)return;if(cache.owner!==owner)cache={owner,groups:[]};cache.groups=groups.map(g=>({...g,members:cache.groups.find(old=>old.id===g.id)?.members||[]}));saveCache();render();},
  rememberMembers(owner,id,members){if(cache.owner!==owner)return;const group=cache.groups.find(g=>g.id===id);if(group){group.members=clone(members);saveCache();render();}},
  baseline(session,round,rows){const all=read('badmintonOfflineScoreBaseline',{}),value=scoreFromRows(rows);all[session]??={};all[session][round]=value;try{bmStorage.setItem('badmintonOfflineScoreBaseline',JSON.stringify(all));}catch{storageError();}const game=current();if(state.mode&&game?.existing&&game.id===session){game.baseline[round]=value;save();}},
  scoresEdited(round,values,enabled){const game=current();if(!state.mode||!game||game.finished)return;game.scores[round]={enabled,values:clone(values)};game.dirty??=[];if(!game.dirty.includes(round))game.dirty.push(round);game.synced=false;save();render();},
  score(round,court){return state.mode?current()?.scores[round]?.values[court]:null;},
  storageError
 };
 window.addEventListener('badminton:rotation-created',e=>{if(state.mode)start(e.detail);});
 window.addEventListener('badminton:round-changed',()=>{capture();refreshFinish();});
 window.addEventListener('badminton:round-completed',()=>{capture();if(state.mode&&current()?.done.length===current()?.rounds.length)void finish(true);});
 window.addEventListener('offline',()=>{if(!state.mode)enter();else render();});
 window.addEventListener('online',()=>{render();if(identity())void sync();});
 window.addEventListener('pagehide',capture);
 window.addEventListener('storage',e=>{if(e.key==='badminton-netlify:'+KEY&&e.newValue!==e.oldValue){locked=true;status('Lokala spel ändrades i en annan flik. Fortsätt där eller ladda om den här fliken.');window.badmintonScoreRefresh?.();refreshFinish();}});
 document.addEventListener('DOMContentLoaded',()=>setTimeout(init,0));
})();
