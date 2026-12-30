// Isolated acceptance test. node image-flow.cjs <ATOQ-root> <node_modules> <input.webp>
// Requires Playwright, @sparticuz/chromium, esbuild, React + react-dom. Local loopback WebP fixture. Requires openssl. No outbound traffic.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const pw=require('playwright'),chrome=require('@sparticuz/chromium');
const [src,deps,example]=process.argv.slice(2).map(p=>path.resolve(p));
const esbuild=require(path.join(deps,'esbuild'));
const input=fs.readFileSync(example);
const mock=String.raw`
window.x={downloads:0,history:0,uploads:0,quotes:0,creates:0,status:0,receipts:0,account:'fixture-1',mode:'regular',key:''};
const x=window.x;
export const getToken=()=>x.account, refreshBalance=()=>{}, specialIntent=()=>null, mediaIntent=()=>null;
export const money=n=>(n/100).toFixed(2)+' ₽';
export class ApiError extends Error{}
const item=()=>({id:'job-01',kind:'image',status:'done',result_url:location.origin+'/result.webp',model:'Тестовая модель',charged_kop:0});
export const api={
 downloadLink:async(id)=>{if(id!=='job-01')throw Error('wrong receipt');x.downloads++;return {url:location.origin+'/result.webp',filename:'atom-v11.webp',mime:'image/webp'}},
 generations:async(kind)=>{x.history++;if(kind!=='image')throw Error('wrong kind');await new Promise(r=>setTimeout(r,140));return {items:x.mode==='nohistory'?[]:[{...item(),id:'declined',status:'failed'},{...item(),kind:'video',id:'video'},item()]}},
 upload:async(filename,data)=>{if(!data.startsWith('data:image/webp;base64,'))throw Error('invalid upload');x.uploads++;return {item:{id:'local-photo'}}},
 mediaQuote:async(k,p,m,o)=>{if(k!=='image'||o.reference_id!=='local-photo')throw Error('wrong quote');x.quotes++;return {input_tag:'fixture-price',model:'Тестовая модель',reserve_kop:230,available_kop:x.mode==='empty'?0:500,free:false}},
 generate:async(k,p,key,m,o,q)=>{x.creates++;x.key=key;if(x.mode==='lost')throw Error('lost response');if(x.mode==='pending')return {item:{...item(),status:'queued'}};if(x.mode==='invalid')return {item:{...item(),result_url:'http://demo.invalid/bad'}};return {item:item()}},
 genReceipt:async(key)=>{x.receipts++;return {item:key===x.key?item():null}},
 genStatus:async()=>{x.status++;return {item:item()}}
};`;
const entry=String.raw`
import React,{useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {useOrbTask,OrbTaskStrip,orbPlan} from './src/components/assistant/OrbTask.tsx';
import {mountPrism,statusForm} from './src/atom/sphere/atom-prism.mjs';
function Test(){
 const f=useOrbTask(true,'home'),el=useRef(null),host=useRef(null);
 window.lastPic=()=>f.last();
 window.start=()=>f.begin(orbPlan('Сделай фото для объявления'));
 window.confirmTwice=()=>{f.confirm();f.confirm()};
 useEffect(()=>{host.current=mountPrism(el.current);return ()=>host.current.destroy()},[]);
 const key=statusForm('idle',f.task?.phase,'',f.visualKind);
 useEffect(()=>{host.current.set(key);window.x.keyForm=key},[key]);
 return <main><small>АТОМ AI　 /　 ЛОКАЛЬНАЯ ПРОВЕРКА</small><canvas ref={el}/><OrbTaskStrip flow={f}/></main>
}
createRoot(document.getElementById('root')).render(<Test/>);`;
const css='*{box-sizing:border-box}body{margin:0;color:#e3efff;font:16px/1.5 system-ui;background:radial-gradient(ellipse at 50% 30%,#0b2148,#020618 66%);min-height:100vh}main{display:flex;align-items:center;flex-direction:column;padding:36px 0}canvas{width:min(310px,84vw);height:min(310px,84vw);display:block}small{font-size:11px;letter-spacing:1.9px;color:#99b9e6}section{border:1px solid #22406c;border-radius:26px;padding:20px;width:min(330px,94vw);background:#091327}img{border-radius:16px;width:100%;height:166px;display:block;object-fit:cover;margin:12px auto}a{color:#64e5ff}button,label{border:none;background:#2461d4;color:white;font-size:15px;cursor:pointer;padding:9px 16px;border-radius:30px}button:disabled{opacity:.5}section>div:last-child{display:flex;justify-content:space-between;align-items:center;margin-top:12px}section>div:last-child button{background:#122849}input{width:1px;opacity:0}p{margin:8px 0}';
(async()=>{
 const bundle=(await esbuild.build({write:false,bundle:true,jsx:'automatic',nodePaths:[deps],stdin:{contents:entry,resolveDir:src,loader:'tsx'},define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/^(@\/lib\/api|\.\/api)$/},()=>({path:'api-mock',namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:mock,loader:'ts'}));
 b.onResolve({filter:/^@\/lib\//},a=>({path:path.join(src,'src',a.path.slice(2)+'.ts')}));
 }}]})).outputFiles[0].text;
 const browser=await pw.chromium.launch({executablePath:await chrome.executablePath(),args:['--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-zygote','--disable-background-networking']});
 const temp=fs.mkdtempSync(path.join(require("os").tmpdir(),"atom-local-"));
 const key=path.join(temp,'localhost.key'), cert=path.join(temp,'localhost.crt');
 require('child_process').execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
 const local=require('https').createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(req,res)=>{
 if(req.url!=='/result.webp'){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':'image/webp','Content-Length':input.length});res.end(input);
 });
 fs.rmSync(temp,{recursive:true});
 await new Promise(resolve=>local.listen(0,'127.0.0.1',resolve));
 const origin='https://127.0.0.1:'+local.address().port;
 const checks=[];
 try{for(const width of [390,1440]){
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:844},acceptDownloads:true,isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce'});
 const unexpected=[],errors=[];
 await ctx.route('**/*',r=>{
 const url=r.request().url();
 if(url===origin+'/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><div id="root"></div><script src="/test.js"></script>'});
 if(url===origin+'/test.js')return r.fulfill({contentType:'application/javascript',body:bundle});
 if(url===origin+'/result.webp')return r.continue();
 unexpected.push(url);return r.abort();
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(7500);
 for(const mode of ['regular','lost','pending','empty','invalid','switch','last','nohistory','latehistory']){
 await page.goto(origin+'/');await page.waitForFunction(()=>window.x?.keyForm==='idle');
 if(['last','nohistory','latehistory'].includes(mode)){
 assert.ok(await page.evaluate(m=>{x.mode=m;return lastPic()},mode));
 if(mode==='latehistory'){await page.evaluate(()=>{x.account='fixture-2';window.dispatchEvent(new Event('atom-auth-change'))});await page.waitForTimeout(330);assert.equal(await page.evaluate(()=>x.keyForm),'idle');assert.equal(await page.locator('img').count(),0)}
 if(mode==='nohistory'){await page.waitForFunction(()=>x.keyForm==='error');assert.equal(await page.locator('img').count(),0)}
 if(mode==='last'){
 await page.waitForFunction(()=>x.keyForm==='done'&&document.querySelector('[data-orb-preview]')?.naturalWidth>0);
 assert.ok(await page.getByText('Ваше последнее изображение · без списания').isVisible());
 const [file]=await Promise.all([page.waitForEvent('download'),page.getByText('Скачать',{exact:true}).click()]);
 assert.equal(await file.failure(),null);assert.ok(fs.readFileSync(await file.path()).equals(input));await file.delete();
 assert.equal(await page.evaluate(()=>x.downloads),1);
 }
 const summary=await page.evaluate(()=>{let {uploads,quotes,creates,receipts,status,keyForm,history,downloads}=x;return {uploads,quotes,creates,receipts,status,keyForm,history,downloads}});
 assert.equal(summary.history,1);assert.equal(summary.uploads+summary.quotes+summary.creates+summary.receipts+summary.status,0);
 checks.push({width,mode,...summary});console.log('PASS',width,mode);continue;
 }
 assert.equal(await page.evaluate(m=>{x.mode=m;return start()},mode),true);
 await page.waitForFunction(()=>x.keyForm==='photo');
 await page.getByLabel('Исходное фото').setInputFiles({name:'local.webp',mimeType:'image/webp',buffer:input});
 await page.waitForFunction(()=>x.keyForm==='confirm');
 const button=page.getByRole('button',{name:/Создать/});assert.match(await button.innerText(),/2.30/);
 assert.equal(await page.evaluate(()=>x.creates),0);
 if(mode==='empty'){assert.ok(await button.isDisabled());await page.evaluate(()=>confirmTwice());assert.equal(await page.evaluate(()=>x.creates),0)}
 else if(mode==='switch'){await page.evaluate(()=>{x.account='fixture-2';window.dispatchEvent(new Event('atom-auth-change'))});await page.waitForFunction(()=>x.keyForm==='idle');assert.equal(await page.evaluate(()=>x.creates),0)}
 else{
 if(mode==='regular')await button.click();else await page.evaluate(()=>confirmTwice());
 if(mode==='invalid'){await page.waitForFunction(()=>x.keyForm==='error');assert.equal(await page.locator('img').count(),0);await page.getByRole('button',{name:'Оставить в истории'}).click()}
 else{
 await page.waitForFunction(()=>x.keyForm==='done'&&document.querySelector('img')?.naturalWidth>0);
 assert.equal(await page.getByText('История',{exact:true}).getAttribute('href'),'/app/history');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 if(mode==='lost')assert.equal(await page.evaluate(()=>x.receipts),1);
 if(mode==='pending')assert.equal(await page.evaluate(()=>x.status),1);
 if(mode==='regular'){
 await page.screenshot({path:'image-fixture-'+width+'.png'});
 const [file]=await Promise.all([page.waitForEvent('download'),page.getByText('Скачать',{exact:true}).click()]);
 assert.equal(await file.failure(),null);assert.ok(fs.readFileSync(await file.path()).equals(input));await file.delete();
 }
 }
 assert.equal(await page.evaluate(()=>x.creates),1);
 }
 const summary=await page.evaluate(()=>{let {uploads,quotes,creates,receipts,status,keyForm}=x;return {uploads,quotes,creates,receipts,status,keyForm}});
 assert.equal(summary.uploads,1);assert.equal(summary.quotes,1);
 checks.push({width,mode,...summary});
 console.log('PASS',width,mode);
 }
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);await ctx.close();
 }
 fs.writeFileSync('image-checks.json',JSON.stringify({test:'No provider calls. WebP fixture, local receipt and same-origin download. Custom layout for isolated component.',checks},null,2));
 }finally{local.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});


