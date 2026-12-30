/** Run from repo root after npm run build. Requires Playwright plus Chromium. */
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path");
const root=path.resolve("dist");
const cases=[
  ["Атом, стань котиком!","cosmicCat"],["Стань собачкой","husky"],["Стань машинкой","supercar"],
  ["Стань фениксом","phoenix"],["Стань золотой галактикой","goldGalaxy"],["Покажи чёрную дыру","singularity"],
  ["Запусти салют","fireworks"],["Покажи северное сияние","aurora"],["Покажи как человек бежит","run"],
  ["Покажи как человек играет на ПК","gaming"],["Покажи чтение","read"],["Покажи грозу","storm"],
  ["Улыбнись","smile"],["Подмигни мне","wink"],["Верни шар","idle"],
];
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
 try{
  for(const [width,height] of [[390,844],[1440,940]]){
   const ctx=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block",reducedMotion:"reduce"});
   const p=await ctx.newPage(),errors=[],posts=[];
   p.setDefaultTimeout(12500);
   let fetches=0, events=0;
   p.on("pageerror",e=>errors.push(e.message));
   await ctx.route("**/*",route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.method()!=="GET") {
      const isEvent=u.hostname==="functions.poehali.dev"&&u.searchParams.get("action")==="track";
      if(isEvent){
        events++;
        if(cases.some(([phrase])=>req.postData()?.includes(phrase)))errors.push("Command in analytics");
      }else posts.push(req.method());
    }
    if(u.origin!=="http://localhost:4211"||req.method()!=="GET")return route.abort();
    if(u.pathname.endsWith("/nebula.webp"))fetches++;
    let file=path.resolve(root,"."+u.pathname);
    if(!file.startsWith(root+path.sep))return route.abort();
    if(!fs.existsSync(file)) {
     if(req.resourceType()!=="document")return route.fulfill({status:404,body:"{}"});
     file=path.join(root,"index.html");
    }
    return route.fulfill({path:file});
   });
   await p.goto("http://localhost:4211/reliseii");
   const q=p.locator(".atom-stage textarea"),ball=p.locator(".s24-orb--brand canvas");
   await ball.waitFor();
   assert.equal(await ball.count(),1);
   assert.equal(fetches,0,"Should not preload the texture");
   const start=posts.length;
   for(const [cmd,key] of cases){
    await q.fill(cmd);
    const button=p.locator(".atom-stage button[type=submit]");
    assert.equal((await button.innerText()).trim(),"Показать");
    await button.click();
    await p.waitForFunction(k=>document.querySelector(".s24-orb--brand canvas")?.dataset.form===k,key);
    if(key==="cosmicCat")await p.waitForFunction(()=>performance.getEntriesByType("resource").some(r=>r.name.endsWith("/nebula.webp")));
    await p.waitForTimeout(100);
    const view=await ball.evaluate(canvas=>{
     const b=canvas.parentElement.getBoundingClientRect();
     const g=canvas.getContext("2d"),n=canvas.width,bytes=g.getImageData(n*.28,n*.28,n*.44,n*.44).data;
     let bright=0;
     for(let i=0;i<bytes.length;i+=4) if(Math.max(bytes[i],bytes[i+1],bytes[i+2])>145)bright++;
     return [b.top>=-1&&b.bottom<=innerHeight+1,document.documentElement.scrollWidth<=innerWidth+1,bright>8];
    });
    assert.deepEqual(view,[true,true,true],cmd+" "+width+" "+view);
   }
   assert.equal(fetches,1); assert.equal(posts.length,start); assert.deepEqual(errors,[]);
   await q.fill("Создай фото хаски для объявления");
   assert.doesNotMatch(await p.locator(".atom-stage button[type=submit]").innerText(),/Показать/);
   console.log(width,"PASS",cases.length,"commands, one atlas, no non-analytics POST, no overflow. Intercepted events",events);
   await ctx.close();
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
