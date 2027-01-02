import { createHash, createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "./security.mjs";
import { parsePriceLine, productKey } from "./retail-parse.mjs";
import { applyRetailImport, ensureRetailState } from "./retail.mjs";

const hash = value => createHash("sha256").update(value).digest("hex");
const denied = () => ({ ok: false, code: "denied", message: "Подключение не подтверждено или отозвано." });
const normalize = s => s.replace(/\s+/g," ").trim().toLowerCase();
const groupId = s => hash(normalize(s));
const iso = ms => new Date(ms).toISOString();

// Only the hashes of the device credential and of a short-lived activation code persist.
// A code by itself cannot read the catalog or overwrite prices.
export function manageDanel(state, action, now=Date.now()) {
  const retail=ensureRetailState(state);
  const link=retail.danelLink ||= {};
  let code;
  if (action==="issue") {
    code=randomBytes(8).toString("hex").toUpperCase();
    link.ticket={ digest:hash(code), expires:now+600000 };
  } else if (action==="revoke") {
    delete link.device;
    delete link.ticket;
    delete link.connectedAt;
    delete link.client;
  } else if (action!=="status") return {ok:false,code:"invalid"};
  return {ok:true, connected:Boolean(link.device), connectedAt:link.connectedAt, client:link.client, code,
    expiresAt:link.ticket?.expires>now ? iso(link.ticket.expires) : null,
    checkedAt:link.checkedAt, last:link.last, lastApplied:link.lastApplied,
    publishedAt:retail.suppliers.danel.lastUpdate, staleHours:Number(retail.settings.staleHours||72)};
}

export function acceptsDanel(state, operation, value, now=Date.now()) {
  const link=state.retail?.danelLink;
  if (!link || typeof value!=="string") return false;
  if (operation==="pair") return Boolean(link.ticket && link.ticket.expires>now
    && /^[A-F0-9]{16}$/.test(value) && safeEqual(link.ticket.digest,hash(value)));
  return Boolean(operation==="sync" && link.device && /^mpd_[a-f0-9]{64}$/.test(value)
    && safeEqual(link.device,hash(value)));
}

export function pairDanel(state, code, now=Date.now(), client="pc") {
  if (!acceptsDanel(state,"pair",code,now)) return denied();
  const link=state.retail.danelLink;
  const device="mpd_"+randomBytes(32).toString("hex");
  delete link.ticket;
  link.device=hash(device);
  link.connectedAt=iso(now);
  link.client=client;
  delete link.checkedAt;
  delete link.last;
  return {ok:true,device};
}

const androidGroup = "андроид смартфоны";
const androidBrand = model => /^(vivo|motorola|iqoo|tecno|oukitel|infinix)\s/i.test(model)
  ? ({vivo:"Vivo",motorola:"Motorola",iqoo:"iQOO",tecno:"Tecno",oukitel:"OUKITEL",infinix:"Infinix"})[model.split(" ")[0].toLowerCase()]
  : "";
const unsafe = /[\u0000-\u001f<>@|]|https?:|www\.|(?:t\.me|vk\.ru)\/|(?:\+?7|8)[\s().-]*(?:\d[\s().-]*){10}/iu;
const suffix = /(?:\s+[-–—]\s*|[-–—]\s+)(цен[уы]\s+уточняйте|нет в наличии|нет|распродано|\d{1,3}(?: \d{3})+|\d{2,8})\s*(?:₽|руб\.?)?\s*(✅|🚗|❌)?$/iu;

// Only category, merchandise lines, optional photo numbers and source times arrive from the PC.
function parseGroup(group, updatedAt) {
  const {category,rows}=group;
  if (!Array.isArray(rows) || !rows.length || rows.length>300) return null;
  const items = new Map();
  for (const row of rows) {
    if (!row || typeof row.line!=="string" || row.line.length>230 || unsafe.test(row.line)
      || (row.section!=null && (typeof row.section!=="string" || row.section.length>80 || unsafe.test(row.section)))
      || (row.photo!=null && (!Number.isSafeInteger(row.photo) || row.photo<1 || row.photo>1e9))) return null;
    const line=row.line.replace(/\s+/gu," ").replace(/\ufe0f/g,"").trim();
    const m=line.match(suffix);
    if (!m) return null;
    const model=line.slice(0,m.index).trim();
    // Never let an earlier cost in a multi-price string become part of the public model.
    if (!model || /[✅🚗❌₽]|\s[-–—]\s*\d[\d ]{2,}\s*(?:\/|[-–—]|$)|\d\s*[/]\s*\d{4,}\s*$/u.test(model)) return null;
    const gone=/^(нет|распродано)/iu.test(m[1]) || m[2]==="❌";
    const ask=gone || /^цен/iu.test(m[1]);
    const value=Number(m[1].replace(/ /g,""));
    if ((gone && ["✅","🚗"].includes(m[2])) || (!ask && (!m[2] || !Number.isSafeInteger(value) || value<100 || value>50000000))) return null;
    const item=parsePriceLine(model+" - "+(ask?"Цену уточняйте":value+" "+m[2]), {
      category,section:row.section||"",source:"danel",updatedAt,
      photo:row.photo?"https://t.me/appledysonphoto/"+row.photo:"",
    });
    if (!item || item.model.length>160 || item.supplierPrice!==(ask?null:value)) return null;
    if (normalize(category)===androidGroup && androidBrand(item.model)) item.brand=androidBrand(item.model);
    if (gone) item.stock="unavailable";
    else if (ask && m[2]) item.stock=m[2]==="✅"?"supplier":"preorder";
    delete item.raw;
    const key=productKey(item);
    const prev=items.get(key);
    if (prev && (prev.supplierPrice!==item.supplierPrice || prev.stock!==item.stock)) return null;
    items.set(key,item);
  }
  return [...items.values()];
}

export function syncDanel(state, token, body, now=Date.now()) {
  if (!acceptsDanel(state,"sync",token,now)) return denied();
  const retail=state.retail, link=retail.danelLink;
  if (!Array.isArray(body?.groups) || body.groups.length>80) return {ok:false,code:"format"};
  const result={ok:true, applied:0, same:0, expired:0, rejected:0, added:0, changed:0, removed:0, rows:0, partial:0};
  const previous=link.groups ||= {};
  const old=Object.values(retail.products);
  const byKey=new Map(old.map(p=>[p.key,p]));
  const sets=new Map();
  for (const group of body.groups) {
    const cat=group?.category;
    if (typeof cat!=="string" || !cat.trim() || cat.length>86 || unsafe.test(cat)
      || !Number.isSafeInteger(group.sent) || !Number.isSafeInteger(group.at)
      || group.sent<=0 || group.at<group.sent || group.at*1000>now+300000) {
      result.rejected++; continue;
    }
    const key=groupId(cat);
    // Two fragments of the same category must never remove one another's products.
    if (sets.has(key)) sets.set(key,null);
    else sets.set(key,group);
  }
  const candidates=[], seen=new Map();
  const conflicts=[];
  for (const [id,group] of sets) {
    if (!group) { result.rejected++; continue; }
    const {at,sent,category}=group;
    const ms=at*1000, prev=previous[id];
    if (now-ms>=Number(retail.settings.staleHours||72)*3600000 || (prev && (sent<prev.sent || at<prev.at))) {
      result.expired++; continue;
    }
    if (prev && at===prev.at && sent===prev.sent) { result.same++; continue; }
    const items=parseGroup(group,iso(ms));
    if (!items) { conflicts.push(category); result.rejected++; continue; }
    const existing=old.filter(p=>p.source==="danel" && normalize(p.sourceCategory||"")===normalize(category));
    const newest=existing.reduce((n,p)=>Math.max(n,Date.parse(p.updatedAt)||0),0);
    if (ms<=newest) { if (ms===newest) result.same++; else result.expired++; continue; }
    const entry={id,at,sent,items,existing};
    for (const p of items) {
      const key=productKey(p), current=byKey.get(key);
      if (current && (current.source!=="danel" || current.stock==="sold" || Date.parse(current.updatedAt)>ms
        || normalize(current.sourceCategory||"")!==normalize(category))) entry.invalid=true;
      if (seen.has(key)) { entry.invalid=true; seen.get(key).invalid=true; }
      seen.set(key,entry);
    }
    candidates.push(entry);
  }
  for (const entry of candidates) {
    if (entry.invalid) { conflicts.push(sets.get(entry.id).category); result.rejected++; continue; }
    const {id,at,sent,items,existing}=entry;
    // A previous HTML import inherited the Pixel heading for unrelated phones.
    // Only reconcile a confirmed model/region/SIM match in these two DanEL lists.
    if (normalize(sets.get(id).category)===androidGroup) {
      const confirmed=items.filter(p=>p.brand && p.brand===androidBrand(p.model));
      for(const row of confirmed) {
        const exact=byKey.get(productKey(row));
        const legacy=["Google",""].map(brand=>byKey.get(productKey({...row,brand})))
          .filter(p=>p && p.source==="danel" && p.category==="other" && !p.kalugaQty &&
            !["sold","unavailable"].includes(p.stock) && !seen.has(p.key) &&
            ["vivo tecno infinix",androidGroup].includes(normalize(p.sourceCategory||"")) &&
            Date.parse(p.updatedAt)<at*1000)
          .sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
        if(!exact && legacy.length) {
          const recent=legacy.shift();
          recent.brand=row.brand;
          recent.sourceCategory=row.sourceCategory;
          recent.key=productKey(row);
        }
        for(const duplicate of legacy) {
          duplicate.stock="unavailable";
          result.removed++;
        }
      }
    }
    // Earlier HTML exports lost SIM headings followed by a row of flags. Enrich
    // an unambiguous exact variant in place, keeping links, watches and orders.
    const withoutSim=p=>productKey({...p,sim:"",model:p.model.replace(/[—–]/g,"-")});
    const legacy=new Map();
    for(const p of existing) {
      const k=withoutSim(p);
      legacy.set(k,legacy.has(k)?null:p);
    }
    const count=new Map();
    for(const p of items) count.set(withoutSim(p),(count.get(withoutSim(p)) || 0)+1);
    for(const p of items) {
      if(byKey.has(productKey(p)) || count.get(withoutSim(p))!==1) continue;
      const base=legacy.get(withoutSim(p));
      if(!base || (base.sim && base.sim!==p.sim) || base.stock==="sold" || seen.has(base.key)) continue;
      base.model=p.model;
      base.sim=p.sim;
      base.key=productKey(p);
    }
    const keys=new Set(items.map(productKey));
    const active=existing.filter(p=>!["unavailable","sold"].includes(p.stock));
    const missing=active.filter(p=>!keys.has(p.key));
    // Only retire omissions in a complete snapshot with substantial overlap.
    // Large cut-down lists still refresh explicitly priced rows, leaving the rest to expire.
    const full=sets.get(id).complete===true && missing.length<=Math.floor(active.length*0.25);
    if (!full) {
      result.partial++;
      // A verified, complete but much shorter list is not proof of a sale.
      // Keep old cards accessible but stop promising unconfirmed prices/stock.
      if (sets.get(id).complete===true) for (const p of missing) {
        if (p.kalugaQty>0) continue;
        p.danelUnconfirmed=true;
      }
    }
    const applied=applyRetailImport(state,items,{latestAt:iso(at*1000),full:false,danelStock:true});
    if (!applied.ok || applied.skipped) throw new Error("Прайс не прошёл проверку.");
    if (full) for (const p of missing) {
      if (p.kalugaQty>0) continue;
      p.stock="unavailable";
      result.removed++;
    }
    previous[id]={sent,at};
    result.applied++;
    result.added+=applied.added;
    result.changed+=applied.changed;
    result.rows+=items.length;
  }
  if (result.applied) {
    retail.suppliers.danel.productCount=Object.values(retail.products).filter(p=>!["sold","unavailable"].includes(p.stock)).length;
    link.lastApplied={...result,at:iso(now)};
  }
  if(conflicts.length)result.conflicts=conflicts;
  link.checkedAt=iso(now);
  link.last=result;
  return {...result, publishedAt:retail.suppliers.danel.lastUpdate};
}

// Browser imports are two-phase. Recalculate on the latest state before committing.
// Return aggregates only. A device never gets access to procurement prices or customer data.
export function webImport(state, token, body, commit=false, now=Date.now()) {
  if (!acceptsDanel(state,"sync",token,now) || state.retail.danelLink.client!=="web") return denied();
  const base=state.retail;
  const {products,settings,suppliers,danelLink}=base;
  const draft={retail:{...base,...structuredClone({products,settings,suppliers,danelLink}),
    priceHistory:[...base.priceHistory],importReports:[...base.importReports]}};
  const r=syncDanel(draft,token,body,now);
  if (!r.ok) return r;
  let priced=0, supplier=0, preorder=0, ask=0, largeChanges=0;
  const touched=[];
  for(const p of Object.values(draft.retail.products)){
    const old=products[p.id];
    if(old && old.updatedAt===p.updatedAt && old.stock===p.stock) {
      if(p.danelUnconfirmed && !old.danelUnconfirmed)touched.push([p.key,"unconfirmed"]);
      continue;
    }
    touched.push([p.key,p.supplierPrice,p.stock,p.updatedAt,old?.supplierPrice,old?.stock,old?.updatedAt]);
    if(["sold","unavailable"].includes(p.stock))continue;
    if (old?.supplierPrice && p.supplierPrice && Math.abs(p.supplierPrice/old.supplierPrice-1)>.25) largeChanges++;
    if(p.supplierPrice) priced++; else ask++;
    if(p.stock==="supplier")supplier++;
    if(p.stock==="preorder")preorder++;
  }
  const check=createHmac("sha256",token).update(JSON.stringify([body.groups,r,touched])).digest("hex");
  const ready=!!r.applied && !r.rejected && !r.expired && !largeChanges && r.rows>0 && body.groups.every(g=>g.complete===true) &&
    r.removed<=Math.max(1,Math.floor(r.rows*.1)) && r.added<=Math.max(20,Math.floor(r.rows*.3));
  if(commit){
    if(!ready || body.check!==check) return {ok:false,code:"recheck"};
    state.retail=draft.retail;
  }
  return {...r,check,ready,committed:commit,priced,supplier,preorder,ask,largeChanges};
}
