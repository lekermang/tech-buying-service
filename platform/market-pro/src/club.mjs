import { makeId, nowIso } from "./ids.mjs";
import { audit } from "./store.mjs";
import { notify, notifyOwner } from "./notify.mjs";
import { normalizePhotos } from "./security.mjs";
import { hasPaidAccess, publicSafeListing } from "./access.mjs";
import { publicRetailProduct } from "./retail.mjs";
import { DEFAULT_MARKUP, retailFromSupplier } from "./price-engine.mjs";
import { qrMatrix } from "./qr.mjs";
import { tariffOf } from "./market.mjs";
import { CATEGORIES } from "./exchange.mjs";
import { blockedMessage } from "./motors.mjs";
import { DAY } from "./subscriptions.mjs";

const rejected=(message,code="invalid")=>({ok:false,code,message});
const text=(v,n=72)=>String(v??"").replace(/[\u0000-\u001f\s]+/gu," ").trim().slice(0,n);
const noAds=s=>!/(?:https?:|@|www\.|[\wа-яё]+\.(?:ru|com|me|net|рф|biz)\b|(?:\+?7|8)[\s().-]*(?:\d[\s().-]*){10})/iu.test(s);
const cash=v=>Number.isSafeInteger(v)&&v>=100&&v<=50000000;
const active=u=>u?.status==="active";
const dayKey=now=>new Date(now+3*3600000).toISOString().slice(0,10);
const money=n=>n.toLocaleString("ru-RU")+" ₽";
const validItem=p=>p?.retailPrice>0 && !p.stale && !p.askPrice;
const stocked=p=>["supplier","kaluga"].includes(p?.stock);
const qualifies=(p,w)=>validItem(p)&&(!w.max||p.retailPrice<=w.max)&&(!w.stock||stocked(p));

export function priceTimeline(retail,p) {
  if(!validItem(p))return [];
  const points=[{at:p.updatedAt,price:p.retailPrice}];
  for(const entry of retail.priceHistory||[]) {
    if(entry.productId!==p.id || !Number.isSafeInteger(entry.from) || entry.from<=0 || !Number.isFinite(Date.parse(entry.at)))continue;
    const value=retailFromSupplier(entry.from,DEFAULT_MARKUP);
    if(value!==points.at(-1).price)points.push({at:entry.at,price:value});
    if(points.length>=7)break;
  }
  return points;
}

export function setWatch(state,user,input) {
  if(!active(user))return rejected("Войдите в профиль.","auth");
  const w=user.catalogWatches ||= {};
  const id=String(input.id||"");
  if(input.remove===true) {
    if(Object.hasOwn(w,id))delete w[id];
    return {ok:true};
  }
  const raw=state.retail?.products?.[id];
  const p=raw?.id===id && publicRetailProduct(state.retail,raw);
  if(!p)return rejected("Товар сейчас недоступен.");
  if(input.consent!==true)return rejected("Разрешите уведомления в MAX.");
  const max=input.max??null,stock=input.stock===true;
  if((max!==null&&!cash(max))||(!stock&&!max))return rejected("Укажите цену или выберите появление в наличии.");
  if(!w[id] && Object.keys(w).length>=40)return rejected("Выберите до 40 моделей.");
  w[id]={id,title:p.title,max,stock,createdAt:nowIso()};
  w[id].matched=qualifies(p,w[id]);
  return {ok:true,matched:w[id].matched};
}

export function listWatches(state,user) {
  if(!active(user))return rejected("Войдите в профиль.","auth");
  return {ok:true,items:Object.values(user.catalogWatches||{}).map(w=>{
    const p=state.retail?.products?.[w.id];
    const current=p&&publicRetailProduct(state.retail,p);
    return {...w,price:current?.retailPrice||null,available:!!current,label:current&&!current.stale?current.stockLabel:"Цена уточняется"};
  })};
}

export function setBuyoutAlerts(state,user,input) {
  if(!active(user))return rejected("Войдите в профиль.","auth");
  if(input.remove===true){delete user.buyoutAlerts;return {ok:true};}
  if(!hasPaidAccess(state,user))return rejected("Заявки на выкуп открываются с PRO.","pro");
  const city=text(input.city,50),category=text(input.category,18),max=input.max??null;
  if(input.consent!==true || (category&&!CATEGORIES.some(c=>c.id===category)) ||
    !noAds(city) || (max!==null&&!cash(max)))return rejected("Проверьте параметры и согласие на уведомления.");
  user.buyoutAlerts={city,category,max,lastAt:user.buyoutAlerts?.lastAt||0};
  return {ok:true};
}

// No public listing or contact field is created for a private estimate.
const kinds=["Кольцо","Серьги","Цепочка","Браслет","Подвеска","Другое"];
const grades=["Не знаю","375","500","583","585","750","875","916","958","999"];
export function estimate(state,user,input,manage=false,now=Date.now()) {
  if(!active(user))return rejected("Войдите в профиль.","auth");
  const all=state.estimates ||= {};
  const rows=Object.values(all);
  const mine=rows.filter(q=>q.userId===user.id);
  if(input.action==="new"){
    const key=text(input.request,80);
    if(!/^[a-z0-9_-]{8,80}$/i.test(key))return rejected("Обновите форму.");
    const old=mine.find(q=>q.request===key);
    if(old)return {ok:true,id:old.id};
    const kind=text(input.kind),grade=text(input.grade),weight=input.weight??null;
    const note=text(input.note,240);
    const photo=normalizePhotos(input.photo?[input.photo]:[]);
    if(!kinds.includes(kind)||!grades.includes(grade)||!noAds(note)||blockedMessage(note)||input.consent!==true ||
      !photo.ok || (input.photo && (input.photo.length>500000 || !/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i.test(input.photo))) || (weight!==null && (!Number.isFinite(weight)||weight<=0||weight>10000)) || (!weight&&!input.photo))
      return rejected("Укажите вес или приложите фото. Проверьте согласие и уберите контакты.");
    if(mine.filter(q=>now-Date.parse(q.createdAt)<DAY).length>=3)return rejected("Можно отправить три заявки за сутки.");
    if(rows.filter(q=>q.status==="pending").length>=100)return rejected("Очередь заполнена. Повторите позднее.");
    const q={id:makeId("est"),request:key,userId:user.id,kind,grade,weight,note,photo:photo.photos[0]||"",
      status:"pending",createdAt:nowIso(now)};
    all[q.id]=q;
    audit(state,user.id,"estimate_request",{id:q.id});
    notifyOwner(state,"estimate_request","Новая закрытая заявка на предварительную оценку. Откройте кабинет владельца.");
    return {ok:true,id:q.id};
  }
  const q=all[input.id];
  if(!q?.id || (!manage && q.userId!==user.id))return rejected("Заявка недоступна.","forbidden");
  if(input.action==="photo")return {ok:true,photo:q.photo};
  if(q.status!=="pending")return rejected("Заявка уже обработана.");
  if(input.action==="cancel" && q.userId===user.id) {
    q.status="cancelled";q.photo="";q.note="";
  } else if(input.action==="answer"&&manage){
    const reply=text(input.reply,350);
    if(reply.length<4||!noAds(reply)||blockedMessage(reply))return rejected("Укажите результат оценки без контактов и ссылок.");
    q.status="answered";q.reply=reply;
    notify(state,q.userId,"estimate","Готов ответ по предварительной оценке. Посмотрите результат в личном кабинете.");
  } else return rejected("Недостаточно прав.","forbidden");
  q.closedAt=nowIso(now);
  audit(state,user.id,"estimate_"+q.status,{id:q.id});
  return {ok:true};
}
export function estimates(state,user,manage=false) {
  if(!active(user))return rejected("Войдите в профиль.","auth");
  return {ok:true,items:Object.values(state.estimates||{}).reverse()
    .filter(q=>manage?q.status==="pending":q.userId===user.id)
    .map(({id,kind,weight,grade,status,note,photo,reply,createdAt})=>({id,kind,weight,grade,status,note,hasPhoto:!!photo,reply,createdAt}))};
}

export function clock(state,now=Date.now()) {
  for(const user of Object.values(state.users)) {
    if(!active(user))continue;
    for(const w of Object.values(user.catalogWatches||{})) {
      const current=state.retail?.products?.[w.id];
      const p=current&&publicRetailProduct(state.retail,current,now);
      const match=!!qualifies(p,w);
      if(!w.matched && match && now-(w.sentAt||0)>3600000) {
        notify(state,user.id,"catalog_watch",`${p.title} · ${money(p.retailPrice)} · ${p.stockLabel}. Наличие подтвердит магазин.`,{productId:w.id});
        w.sentAt=now;
      }
      w.matched=match;
    }
  }
  for(const q of Object.values(state.estimates||{})){
    if(now-Date.parse(q.createdAt)>30*DAY)delete state.estimates[q.id];
    else if(q.closedAt&&now-Date.parse(q.closedAt)>DAY)q.photo="";
  }
  const today=dayKey(now);
  if(state.settings.ownerDigest && today!==state.lastOwnerDigest && new Date(now+10800000).getUTCHours()>=21 && state.settings.superOwnerMaxUserId) {
    const m=overview(state,now);
    state.lastOwnerDigest=today;
    notifyOwner(state,"owner_digest",`MARKET PRO · ${today}\nПодписки за день · ${money(m.today)}\nНовых участников за неделю · ${m.joined}\nОткрыто торгов · ${m.open}\nОценок в очереди · ${m.estimates}\nПереводов на проверке · ${m.waiting}`);
  }
}

export function overview(state,now=Date.now()) {
  const people=Object.values(state.users).filter(p=>!p.official);
  const invoices=Object.values(state.invoices);
  const paid=invoices.filter(b=>b.status==="paid" && Number.isSafeInteger(b.amountRub));
  const key=dayKey(now);
  const total=filter=>paid.filter(b=>filter(Date.parse(b.paidAt))).reduce((sum,b)=>sum+b.amountRub,0);
  const auctions=Object.values(state.auctions||{});
  const days=Array.from({length:7},(_,i)=>dayKey(now-(6-i)*DAY));
  return {today:total(t=>Number.isFinite(t)&&dayKey(t)===key),week:total(t=>t>=now-7*DAY),month:total(t=>t>=now-30*DAY),
    bars:days.map(date=>({date,value:total(t=>Number.isFinite(t)&&dayKey(t)===date)})),
    ownerDigest:!!state.settings.ownerDigest,
    members:people.length,joined:people.filter(p=>Date.parse(p.createdAt)>=now-7*DAY).length,
    watching:people.reduce((s,p)=>s+Object.keys(p.catalogWatches||{}).length,0),
    waiting:invoices.filter(b=>b.status==="receipt_uploaded").length,
    subscribers:people.filter(u=>["PRO","BUSINESS","PREMIUM"].includes(u.tariff)&&(!u.tariffUntil||Date.parse(u.tariffUntil)>now)).length,
    activeLots:Object.values(state.listings).filter(l=>l.status==="exchange").length,
    auctions:auctions.length,open:auctions.filter(a=>a.status==="open" && Date.parse(a.endsAt)>now).length,
    offers:auctions.reduce((s,a)=>s+a.bids.length,0),
    estimates:Object.values(state.estimates||{}).filter(q=>q.status==="pending").length,
    referrals:Object.values(state.referrals||{}).filter(r=>r.rewardGranted).length,
    heat:people.flatMap(p=>Object.values(p.catalogWatches||{})).reduce((acc,w)=>{
      const item=acc.find(row=>row.id===w.id);
      if(item)item.value++;else acc.push({id:w.id,title:w.title,value:1});return acc;
    },[]).sort((a,b)=>b.value-a.value).slice(0,5)};
}

// Current retail data only. Private estimates, purchase prices and personal contacts never enter posts.
export function highlights(state,now=Date.now()) {
  const retail=state.retail;
  const drops=[],seen=new Set();
  for(const e of retail?.priceHistory||[]){
    if(seen.has(e.productId)||!(Date.parse(e.at)>=now-7*DAY) || !Number.isSafeInteger(e.from)||e.from===e.to)continue;
    seen.add(e.productId);
    const p=publicRetailProduct(retail,retail.products[e.productId],now);
    const before=retailFromSupplier(e.from,DEFAULT_MARKUP);
    if(validItem(p)&&before>p.retailPrice)drops.push({...p,before,delta:before-p.retailPrice});
  }
  const lots=Object.values(state.listings).filter(l=>l.status==="exchange" && l.inStock!==false && !l.example);
  const featured=lots.filter(l=>l.promo?.kind==="pin" && Date.parse(l.promo.until)>now && publicSafeListing(state,l).featured);
  const urgent=lots.filter(l=>l.urgent&&!featured.includes(l));
  const live=Object.values(state.auctions||{}).filter(a=>a.status==="open"&&Date.parse(a.endsAt)>now);
  return {ok:true,live:live.length,drops:drops.sort((a,b)=>b.delta-a.delta).slice(0,15),
    featured:[...featured,...urgent].slice(0,8).map(l=>publicSafeListing(state,l)),
    used:lots.filter(l=>!/^нов(ое|ая|ый)(?:,|$)/i.test(l.condition||"")).length};
}

export function postIdeas(state,now=Date.now()) {
  const {drops,live}=highlights(state,now),retail=state.retail;
  const current=Object.values(retail?.products||{}).map(p=>publicRetailProduct(retail,p,now)).filter(validItem);
  const recent=current.filter(p=>now-Date.parse(p.updatedAt)<DAY);
  const link="https://max.ru/id402810962699_bot?startapp=";
  const slots=[];
  function add(time,heading,items,payload) {
    const selected=items.filter(p=>noAds(p.title)&&Number.isFinite(Date.parse(p.updatedAt))).slice(0,4);
    const lines=selected.map(p=>`${p.category?.startsWith("iphone-")&&!/iphone/i.test(p.title)?"iPhone ":""}${text(p.title,85)} · ${money(p.retailPrice)} · ${p.stockLabel}`);
    if(!lines.length)return;
    const date=new Date(Math.min(...selected.map(p=>Date.parse(p.updatedAt)))).toLocaleDateString("ru-RU",{timeZone:"Europe/Moscow"});
    slots.push({time,heading,body:`СКУПКА24  •  Калуга\n${heading}\n\n${lines.join("\n")}\n\nЦены от ${date}. Наличие и стоимость уточняйте перед заказом.\n${link+payload}`});
  }
  add("09:00","Утренний прайс",current,"prices");
  add("12:00","Снизились цены",drops,"shop");
  if(live)slots.push({time:"15:00",heading:"Торги на бирже",body:`Открытые торги · ${live}\nПосмотрите лоты и предложите свою цену в MARKET PRO.\n${link}auctions`});
  add("18:00","Обновление наличия",recent.filter(stocked),"shop");
  add("21:00","Вечерняя подборка",current.filter(stocked).slice(-4),"shop");
  return slots;
}

export function shelfExport(state,user,now=Date.now()) {
  const tariff=tariffOf(state,user,now);
  if(!active(user)||(!tariff.owner && tariff.code!=="PREMIUM"))return rejected("Фирменный прайс доступен в PREMIUM.","premium");
  const shop=state.shops[user.shopId];
  if(!shop)return rejected("Сначала создайте витрину.");
  const rows=Object.values(state.listings).filter(l=>l.ownerId===user.id && l.status==="exchange" && l.inStock!==false && cash(l.price) && noAds(l.title))
    .map(l=>({id:l.id,category:l.category,title:l.title,base:l.price,updatedAt:l.updatedAt,stock:"onShelf",validUntil:nowIso(now+5*60000)}));
  if(!rows.length)return rejected("На витрине пока нет активных объявлений.");
  const url=state.settings.botLink+"?startapp=shelf_"+shop.slug;
  return {ok:true,basis:"shelf",brand:noAds(shop.title)?text(shop.title,40):"Моя витрина",city:text(shop.city,35),shopUrl:url,shopCode:qrMatrix(url),channelCode:qrMatrix("https://max.ru/id402810962699_biz"),rows,
    latestAt:nowIso(now),categories:CATEGORIES,total:rows.length,excluded:0};
}
