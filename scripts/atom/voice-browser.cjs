const c=require('@sparticuz/chromium'),pw=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
// Run against an isolated build with VITE_ATOM_AUDIO=same-origin. No provider or hardware.
const root=path.resolve(process.argv[2]||'dist');
const tone=require('node:child_process').execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=310:duration=1.2:sample_rate=24000','-b:a','64k','-f','mp3','pipe:1']);
(async()=>{
 const server=require('node:http').createServer((q,s)=>{if(q.url!=='/atom-mic.js'){s.writeHead(404);s.end();return};s.writeHead(200,{'Content-Type':'text/javascript'});s.end(fs.readFileSync(path.join(root,'atom-mic.js')))});
 await new Promise(resolve=>server.listen(4211,'127.0.0.1',resolve));
 const browser=await pw.chromium.launch({executablePath:await c.executablePath(),args:['--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required'],headless:true});
 const urls=[],errors=[];
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
 await context.addInitScript(()=>{
   window.test={phases:[],forms:[],played:[],mic:0};
   const test=window.test;
   const addModule = Worklet.prototype.addModule;
   Worklet.prototype.addModule=async function(...args) { try{const r=await addModule.apply(this,args);test.module='ok';return r;}catch(e){test.module=String(e);throw e;} };

   new MutationObserver(()=>{const el=document.querySelector('.s24-orb');if(!el)return;let p=el.dataset.phase,f=el.querySelector('canvas')?.dataset.form;if(p&&p!==test.phases.at(-1))test.phases.push(p);if(f&&f!==test.forms.at(-1))test.forms.push(f)}).observe(document.documentElement||document,{subtree:true,attributes:true,childList:true});
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    test.played.push({bytes:this.buffer.length*4,peak:Math.max(...this.buffer.getChannelData(0).subarray(0,12000)),context:this.context.state});
    return start.apply(this,args);
   };
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
     test.mic++;const audio=new AudioContext(),dest=audio.createMediaStreamDestination();await audio.resume();
     const g=audio.createGain();g.gain.value=0;g.connect(dest);
     const o=audio.createOscillator();o.frequency.value=590;o.connect(g);o.start();
     window.pulse=()=>{const t=audio.currentTime;g.gain.setValueAtTime(.32,t+.2);g.gain.setValueAtTime(0,t+.95)};
     window.capture=dest.stream;return dest.stream;
   }});
 });
 let stt=0;
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url());if (u.origin!=='http://127.0.0.1:4211')return r.abort();
  if(u.pathname.startsWith('/api/atom/')){
    const name=u.pathname.split('/').at(-1); urls.push(name);
    if(name==='stt'){
      const wav=r.request().postDataBuffer(); if(wav.toString('ascii',0,4)!=='RIFF'||wav.readUInt32LE(24)!==16000)errors.push('bad wav');
      return r.fulfill({json:{text:['Стань котом','Расскажи о рельефе полуострова Камчатка'][stt++]||'Стоп'}})
    }
    if(name==='ask')return r.fulfill({json:{text:'Полуостров известен вулканами.'}});
    if(name==='tts')return r.fulfill({contentType:'audio/mpeg',body:tone});
    return r.abort()
  }
  let file=path.resolve(root,'.'+decodeURIComponent(u.pathname));
  if(!file.startsWith(root+'/')||r.request().method()!=='GET')return r.abort();
  if(!fs.existsSync(file)||fs.statSync(file).isDirectory()) {
    if(r.request().resourceType()==='document')file=root+'/index.html'; else return r.fulfill({status:404,body:'{}',contentType:'application/json'});
  }
  return r.fulfill({path:file});
 });
 const p=await context.newPage();p.setDefaultTimeout(15000);
 p.on('pageerror',e=>errors.push(e.message.slice(0,110)));
 try{
  await p.goto('http://127.0.0.1:4211/reliseii',{waitUntil:'domcontentloaded'});
  const orb=p.locator('.s24-orb--brand');
  await orb.tap();await p.waitForSelector('[data-phase=listening]');
  for(let n=1;n<=2;n++){
    await p.evaluate(()=>window.pulse());
    await p.waitForFunction(k=>test.played.length===k,n,{timeout:13000});await p.waitForSelector('[data-phase=listening]');
  }
  await p.evaluate(()=>window.pulse());await p.waitForSelector('[data-phase=off]');
  const state=await p.evaluate(()=>({...test,tracks:capture.getTracks().map(t=>t.readyState)}));
  assert.equal(state.mic,1);assert.deepEqual(state.tracks,['ended']);assert(state.forms.includes('cat'));assert.equal(state.played.length,2);assert(state.played.every(v=>v.peak>.01&&v.context==='running'));
  assert.deepEqual(urls,['stt','tts','stt','ask','tts','stt']);assert.deepEqual(errors,[]);
  console.log('PASS');
 }finally{
  const result={mode:'LOCAL ONLY. Synthetic WebAudio input, mocked recognition and answer, diagnostic MP3 signal. No provider or microphone.',urls,errors,state:await p.evaluate(()=>({...test,tracks:window.capture?.getTracks().map(t=>t.readyState)}))};
  if (process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
 }
 }finally{server.close();await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,500));process.exit(1)})
