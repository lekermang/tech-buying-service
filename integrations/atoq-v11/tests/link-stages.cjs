// From a test tree with an isolated PostgreSQL instance created by test-link.sh.
// Client -> site POST -> site core -> actual Python handlers and temporary DB.
// Replace only deployment wiring, transport, credentials, provider and physical speaker.
const {execFileSync,spawn}=require("node:child_process");
const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const esbuild=require(process.env.ATOM_TEST_ESBUILD||"esbuild");
const speech=execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=310:duration=1.2:sample_rate=24000","-b:a","64k","-write_xing","0","-id3v2_version","0","-f","mp3","pipe:1"]);
assert.equal(process.env.ATOM_TEST_ISOLATED,"1");
const fixtureKey="test-dummy-not-a-key";
(async()=>{
 const compiled=(await esbuild.build({write:false,bundle:true,platform:'node',format:'cjs',stdin:{contents:
  'export {Route} from "./src/routes/api.atom.speak.tsx";export {requestSiteSpeech} from "./src/lib/site-speech-contract.ts";export {executeSiteSpeech} from "./src/server/atom-speech-core.ts";',
  resolveDir:process.cwd(),loader:'tsx'},plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^@tanstack\/react-router$/},()=>({path:'router',namespace:'f'}));
  b.onResolve({filter:/^@tanstack\/react-start\/server-only$/},()=>({path:'boundary',namespace:'f'}));
  b.onResolve({filter:/func2url\.json$/},()=>({path:'urls',namespace:'f'}));
  b.onLoad({filter:/.*/,namespace:'f'},a=>({contents:({urls:'export default {staff:"https://staff.invalid/"}',router:'export const createFileRoute=()=>x=>x;',boundary:'export {};'})[a.path]}));
 }}]})).outputFiles[0].text;
 const mod={exports:{}};
 require('node:vm').runInThisContext(require('node:module').wrap(compiled))(mod.exports,require,mod);
 const {Route,requestSiteSpeech,executeSiteSpeech}=mod.exports;
 const local=spawn("python3",["-u",path.join(__dirname,'link-fixture.py')],{stdio:['pipe','pipe','inherit']});
 const queue=[];
 const io=require("node:readline").createInterface({input:local.stdout});
 io.on('line',line=>queue.shift()?.resolve(JSON.parse(line)));
 local.on('exit',()=>queue.splice(0).forEach(f=>f.reject(Error("local database stopped"))));
 const rpc=data=>new Promise((resolve,reject)=>{queue.push({resolve,reject});local.stdin.write(JSON.stringify(data)+'\n')});
 let sent=0,settled=0,loseAck=false,mode='mp3',dropHeader=true;
 const log=[];
 async function mockFetch(url,init){
  const u=new URL(String(url)),h=new Headers(init.headers);
  const action=u.searchParams.get("action");
  const body=init.body?JSON.parse(init.body):null;
  if(u.hostname==="provider.invalid"){
   sent++;
   assert.equal(h.get("x-auth-token"),null);assert.equal(h.get("authorization"),"Bearer "+fixtureKey);
   assert.equal(u.pathname,"/api/v1/audio/speech");
   assert.deepEqual(Object.keys(body).sort(),["input","model","response_format","voice"]);
   assert.equal(body.voice,"Deep_Voice_Man");assert.equal(body.model,"minimax/speech-2.8-turbo");assert.equal(body.response_format,"mp3");
   if(mode==='drop')throw Error('provider connection interrupted');
   if(mode==='mp3')return new Response(speech,{headers:{'Content-Type':'audio/mpeg'}});
   return Response.json({b64_json:speech.toString('base64'),usage:{cost_rub:0.19}});
  }
  assert.equal(u.hostname,'staff.invalid');
  if(action==='atom_tts_settle_v2' && mode==='settle-offline'){
   settled++; throw Error('fixture settlement link not available');
  }
  const [code,resp]=await rpc({action,method:init.method,session:h.get('x-auth-token')||'',body});
  log.push([action,code]);
  if(action==='atom_tts_begin_v2' && mode==='begin-ack'&&code===200) throw Error('fixture lost reservation response');
  if(action==='atom_tts_settle_v2'){
    settled++;
    if(loseAck&&code===200){loseAck=false;throw Error('lost settlement reply after write')}
  }
  return Response.json(resp,{status:code});
 }
 const previousFetch=globalThis.fetch;
 const prevInfo=console.info,stageLog=[];
 console.info=(tag,payload)=>{if(tag==="[atom-speech]")stageLog.push(JSON.parse(payload))};
 process.env.POLZA_API_KEY=fixtureKey;
 process.env.POLZA_BASE_URL='https://provider.invalid/api/v1';
 globalThis.fetch=mockFetch;
 const route=async (url,options)=>{
   assert.equal(url,'/api/atom/speak');
   const headers=new Headers(options.headers);
   if(dropHeader)headers.delete('x-auth-token');
   const req=new Request("https://site.invalid"+url,{...options,headers});
   return Route.server.handlers.POST({request:req});
 };
 const say=(surface,id,session='tok-owner')=>requestSiteSpeech({surface,origin:'conversation',request_id:id,text:'Семь плюс пять будет двенадцать.'},session,route);
 const check=async (surface,id)=>{
   const audio=await say(surface,id);assert.ok(audio?.blob);
   assert.deepEqual(Buffer.from(await audio.blob.arrayBuffer()),speech);
   for (const state of ['playing','ended']){
    const [code,b]=await rpc({action:'atom_playback',method:'POST',session:'tok-owner',body:{surface,request_id:id,state,first_ms:410,play_ms:1200}});
    assert.equal(code,200);assert.equal(b.ok,true);
   }
 };
 try{
  await check('home','test-home-0001');
  assert.equal(sent,1);console.log('PASS home / dropped header / exact binary MP3 / demo playback events');
  await assert.rejects(say('home','test-home-0001'));assert.equal(sent,1);console.log('PASS duplicate blocked before synthesis');
  await assert.rejects(say('staff','test-role-0002','tok-admin'));assert.equal(sent,1);console.log('PASS only fixture owner may start');
  dropHeader=false;mode='json';loseAck=true;
  const before=settled;
  await check('staff','test-staff-0003');assert.equal(sent,2);assert.equal(settled-before,2);
  console.log('PASS staff / b64_json / lost settlement acknowledgement / only receipt repeated');
  mode='drop';dropHeader=true;
  await assert.rejects(say('home','test-home-0004'));assert.equal(sent,3);
  const [,audit]=await rpc({action:'totals'});
  assert.equal(audit.actual_provider_calls,0);
  assert.deepEqual(audit.rows.map(row=>row.slice(0,3)),[['atom_home_tts','done',1],['atom_home_tts','uncertain',1],['atom_voice_tts','done',1]]);
  assert.equal(audit.rows[2][3],19);assert.ok(audit.rows[1][3]>0);
  console.log('PASS provider timeout accounted once. One staff settlement, no external traffic');
  const summary=async()=>{const [,audit]=await rpc({action:'totals'});return audit.rows.find(x=>x[0]==='atom_home_tts'&&x[1]==='started')?.[2]||0};
  mode='begin-ack';
  await assert.rejects(say('home','test-home-0005'));
  assert.equal(sent,3); assert.equal(await summary(),1);
  await assert.rejects(say('home','test-home-0005'));assert.equal(sent,3); assert.equal(await summary(),1);
  console.log('PASS lost begin response leaves one open reservation, zero synthesis, duplicate blocked');
  mode='settle-offline';const retry0=settled;
  await assert.rejects(say('home','test-home-0006'));assert.equal(sent,4);assert.equal(await summary(),2);
  assert.equal(settled-retry0,2);
  await assert.rejects(say('home','test-home-0006'));assert.equal(sent,4);assert.equal(await summary(),2);
  console.log('PASS both settlement attempts unavailable, provider called once, no delivery or duplicate dispatch');
  const web=stageLog.filter(x=>Object.hasOwn(x,'stages'));
  assert.ok(web.every(x=>x.contract===true && /ready:200:[0-9]+,begin:/.test(x.stages)));
  assert.match(web[0].stages,/provider_start:0:\d+,provider:200:\d+,audio:200:\d+,settle:200:\d+/);
  assert.ok(web.some(x=>x.stages.endsWith("begin:0:0") || /begin:0:\d+$/.test(x.stages)));
  assert.ok(web.some(x=>/settle:0:\d+,settle:0:\d+$/.test(x.stages)));
  assert.doesNotMatch(JSON.stringify(stageLog),/tok-owner|test-dummy|пять|Семь|fixture-1|test-home/);
  console.log('PASS codes for both failures distinguishable from success in site headers. No text or credentials in captured metadata');
  console.log('Same DB status in two independent failures cannot distinguish provider cost.');
 }catch(e){console.error('test actions / status',log);throw e}
 finally{local.stdin.end();io.close();globalThis.fetch=previousFetch;console.info=prevInfo;delete process.env.POLZA_API_KEY; delete process.env.POLZA_BASE_URL}
})().catch(err=>{console.error(err.message.slice(0,380));process.exitCode=1});


