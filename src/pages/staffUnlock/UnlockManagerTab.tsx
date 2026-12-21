import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/ui/icon";
import { UNLOCK_CATEGORIES, REQUEST_STATUS, unlockRequest, rub } from "@/lib/unlockV1";

type State = {enabled:boolean;available:boolean;last_sync_at:string|null;last_error:string|null;supplier_balance:string|null;currency:string|null;published_count:number};
type Service = {code:string;kind:string;supplier_title:string;supplier_group:string;supplier_price:string;eta:string;restricted:boolean;active:boolean;public_title:string|null;category:string|null;price_rub:string|null;published:boolean};
type Inquiry = {id:number;name:string;phone:string;model:string;notes:string;category:string;service_code:string|null;status:string;quote_rub:string|null;created_at:string};
type LegacyOrder = {id:number;service_name:string;status:string;price_client:string|null;created_at:string};
type Overview = {state:State;catalog:Service[];requests:Inquiry[]};
const input="rounded-lg border border-white/15 bg-[#161616] text-white px-3 py-2 w-full min-w-0 text-sm";
const button="rounded-lg font-semibold text-sm px-4 py-2 bg-[#e6c46e] text-black disabled:opacity-40";
const panel="rounded-2xl bg-[#141311] border border-white/10 p-4 sm:p-5";
const formatDate=(s:string|null)=>s?new Date(s).toLocaleString("ru-RU"):"—";

function ServiceEditor({ item, onSave, busy }: {item:Service;onSave:(body:Record<string,unknown>)=>void;busy:boolean}) {
  const [title,setTitle]=useState(item.public_title||"");
  const [category,setCategory]=useState(item.category||"activation");
  const [price,setPrice]=useState(item.price_rub||"");
  const [approved,setApproved]=useState(false);
  useEffect(()=>{setTitle(item.public_title||"");setCategory(item.category||"activation");setPrice(item.price_rub||"");setApproved(false)},[item]);
  const blocked=item.restricted||!item.active||item.kind==="UNKNOWN";
  return <article className={panel}>
    <div className="flex flex-wrap gap-2 justify-between items-start"><div className="min-w-0 flex-1">
      <div className="text-xs text-white/45 break-words">{item.kind} · {item.supplier_group}</div>
      <h3 className="text-sm font-semibold text-white mt-1 break-words">{item.supplier_title}</h3>
      <div className="text-xs text-white/45 mt-1">Тариф поставщика: {item.supplier_price} · {item.eta||"Срок не указан"}</div>
    </div><span className={"rounded-full text-xs px-2 py-1 "+(item.published?"text-emerald-300 bg-emerald-500/10":"text-white/50 bg-white/5")}>{item.published?"Опубликована":blocked?"Недоступна":"Не опубликована"}</span></div>
    {!blocked&&<div className="mt-4 grid sm:grid-cols-2 gap-3">
      <label className="sm:col-span-2 text-sm text-white/60">Название для клиента<input className={input+" mt-1"} value={title} onChange={e=>setTitle(e.target.value)} maxLength={120}/></label>
      <label className="text-sm text-white/60">Категория<select className={input+" mt-1"} value={category} onChange={e=>setCategory(e.target.value)}>{UNLOCK_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <label className="text-sm text-white/60">Розничная цена, ₽<input className={input+" mt-1"} type="number" min="1" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
      <label className="flex items-start gap-2 sm:col-span-2 text-sm text-white/65"><input className="mt-1 accent-[#e6c46e]" type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>Проверил услугу, условия поставщика, допустимость и цену с учётом курса.</label>
      <button className={button} disabled={busy||!approved||!title.trim()||Number(price)<=0} onClick={()=>onSave({code:item.code,title,category,price_rub:price,approved,published:true})}>Утвердить услугу</button>
    </div>}
    {item.published&&<button className="text-sm text-red-300 underline mt-3" disabled={busy} onClick={()=>onSave({code:item.code,published:false})}>Снять с публикации</button>}
  </article>
}

function InquiryEditor({item,onSave,busy}:{item:Inquiry;onSave:(body:Record<string,unknown>)=>void;busy:boolean}) {
  const [status,setStatus]=useState(item.status);
  const [quote,setQuote]=useState(item.quote_rub||"");
  useEffect(()=>{setStatus(item.status);setQuote(item.quote_rub||"")},[item]);
  return <article className={panel}>
    <div className="flex flex-wrap gap-2 justify-between"><div><div className="text-xs text-white/45">№{item.id} · {formatDate(item.created_at)}</div>
      <h3 className="text-white font-semibold mt-1">{item.model} · {item.name}</h3>
      <p className="text-sm text-white/55">{UNLOCK_CATEGORIES.find(c=>c.id===item.category)?.title}{item.service_code?" · "+item.service_code:""}</p></div>
      <a className="text-[#e6c46e] text-sm font-medium" href={"tel:"+item.phone}>{item.phone}</a></div>
    {item.notes&&<p className="text-sm text-white/65 whitespace-pre-wrap break-words mt-3">{item.notes}</p>}
    <div className="grid sm:grid-cols-2 gap-3 mt-4">
      <label className="text-sm text-white/60">Статус<select value={status} onChange={e=>setStatus(e.target.value)} className={input+" mt-1"}>{Object.entries(REQUEST_STATUS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label className="text-sm text-white/60">Согласованная цена, ₽<input type="number" min="0" step="0.01" value={quote} onChange={e=>setQuote(e.target.value)} className={input+" mt-1"}/></label>
      <button className={button+" sm:col-span-2"} disabled={busy||(status==="quoted"&&Number(quote)<=0)} onClick={()=>onSave({id:item.id,status,quote_rub:quote})}>Сохранить</button>
    </div>
  </article>
}

export default function UnlockManagerTab({token}:{token:string}) {
  const [data,setData]=useState<Overview|null>(null);
  const [tab,setTab]=useState<"connection"|"catalog"|"requests"|"legacy">("connection");
  const [legacy,setLegacy]=useState<LegacyOrder[]>([]);
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    try {setData(await unlockRequest<Overview>("adminOverview",{},token));}
    catch(e){setError(e instanceof Error?e.message:"Не удалось загрузить данные");}
  },[token]);
  useEffect(()=>{load()},[load]);
  useEffect(()=>{setPage(0)},[search]);
  useEffect(()=>{
    if(tab==="legacy") unlockRequest<{orders:LegacyOrder[]}>("adminGetOrders",{},token).then(d=>setLegacy(d.orders)).catch(e=>setError(e.message));
  },[tab,token]);
  async function mutate(action:string,body:Record<string,unknown>={}) {
    setBusy(true);setError("");setMessage("");
    try {
      const result=await unlockRequest<{ok:boolean;count?:number}> (action,body,token);
      setMessage(action==="syncServices"?"Синхронизировано услуг: "+result.count:"Сохранено");
    } catch(e) {setError(e instanceof Error?e.message:"Не удалось выполнить действие");}
    finally {await load();setBusy(false)}
  }
  const state=data?.state;
  const filtered=(data?.catalog||[]).filter(s=>[s.code,s.supplier_title,s.public_title,s.kind,s.supplier_group].join(" ").toLowerCase().includes(search.toLowerCase()));
  return <div className="p-4 sm:p-6 max-w-5xl mx-auto text-white">
    <div className="flex items-center gap-3 mb-5">
      <div className="w-12 h-12 bg-[#d6b65c]/15 rounded-xl flex items-center justify-center text-[#e6c46e]"><Icon name="ShieldCheck" size={24}/></div>
      <div className="flex-1"><h2 className="font-oswald font-bold text-xl">Активация и разблокировка</h2><p className="text-sm text-white/50">Управление поставщиком, услугами и заявками</p></div>
      <button className="rounded-lg border border-white/15 p-3" onClick={load} aria-label="Обновить"><Icon name="RefreshCw" size={18}/></button>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
      {[[state?.available?"Открыт":"Закрыт","Онлайн-приём"],[String(data?.catalog.length||0),"Услуги поставщика"],[String(state?.published_count||0),"Утверждено"],[String(data?.requests.filter(r=>r.status==="new").length||0),"Новые заявки"]].map(([value,label])=><div key={label} className={panel}><div className="text-white/50 text-xs">{label}</div><div className="text-xl mt-1 font-bold text-[#e6c46e]">{value}</div></div>)}
    </div>
    <nav className="flex flex-wrap gap-2 mb-5">{([["connection","Подключение"],["catalog","Каталог и цены"],["requests","Заявки"],["legacy","История заказов"]] as const).map(([key,title])=><button key={key} onClick={()=>setTab(key)} className={"px-4 py-2 rounded-lg text-sm "+(tab===key?"bg-[#e6c46e] text-black font-semibold":"bg-white/5 text-white/65")}>{title}</button>)}</nav>
    {error&&<div role="alert" className="mb-4 border border-red-500/30 rounded-lg bg-red-500/10 p-3 text-red-200 text-sm">{error}</div>}
    {message&&<div role="status" className="mb-4 border border-emerald-500/30 rounded-lg bg-emerald-500/10 p-3 text-emerald-200 text-sm">{message}</div>}
    {!data&&!error&&<p className="text-white/50">Загружаем данные…</p>}
    {tab==="connection"&&<section className={panel}>
      <h3 className="font-semibold text-lg mb-2">3GSM · REST API v1</h3>
      <p className="text-sm text-white/50 mb-4">Секреты хранятся на сервере. Синхронизация проверяет баланс и каталог без платных заказов.</p>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
        <div><dt className="text-xs text-white/45">Баланс поставщика</dt><dd className="text-xl font-semibold text-[#e6c46e]">{state?.supplier_balance!=null?state.supplier_balance+" "+state.currency:"Не проверен"}</dd></div>
        <div><dt className="text-xs text-white/45">Последняя синхронизация</dt><dd>{formatDate(state?.last_sync_at||null)}</dd></div>
      </dl>
      {state?.last_error&&<p className="mb-4 text-red-300 text-sm">{state.last_error}</p>}
      <button className={button} disabled={busy} onClick={()=>mutate("syncServices")}>{busy?"Выполняем…":"Проверить API и синхронизировать"}</button>
      <div className="border-t border-white/10 mt-6 pt-5">
        <h3 className="font-semibold">Публикация на сайте</h3>
        <p className="text-white/55 text-sm mt-2">Главный экран и меню показывают направление только после успешной синхронизации не старше 24 часов и утверждения хотя бы одной услуги. Заказы и оплата через API не активированы.</p>
        <button className={button+" mt-3"} disabled={busy||!state} onClick={()=>mutate("setPublic",{enabled:!state?.enabled})}>{state?.enabled?"Закрыть онлайн-приём":"Открыть онлайн-приём"}</button>
      </div>
    </section>}
    {tab==="catalog"&&<section><label className="block text-sm text-white/60 mb-4">Поиск по поставщику<input value={search} onChange={e=>setSearch(e.target.value)} className={input+" mt-1"} placeholder="Название, ID, IMEI или SERVER"/></label>
      <p className="text-white/50 text-sm mb-3">Найдено: {filtered.length} · проверяйте каждую услугу перед публикацией. Цена поставщика клиенту не передаётся.</p>
      <div className="grid lg:grid-cols-2 gap-3">{filtered.slice(page*30,page*30+30).map(s=><ServiceEditor key={s.code} item={s} busy={busy} onSave={b=>mutate("publishService",b)}/>)}</div>
      <div className="flex justify-between gap-3 mt-4"><button className={button} disabled={page===0} onClick={()=>setPage(p=>p-1)}>Назад</button><span className="text-white/50 text-sm self-center">{page+1} / {Math.max(1,Math.ceil(filtered.length/30))}</span><button className={button} disabled={(page+1)*30>=filtered.length} onClick={()=>setPage(p=>p+1)}>Далее</button></div>
    </section>}
    {tab==="requests"&&<div className="grid lg:grid-cols-2 gap-3">{(data?.requests||[]).length===0?<p className="text-white/50">Новых заявок пока нет.</p>:data?.requests.map(r=><InquiryEditor key={r.id} item={r} busy={busy} onSave={b=>mutate("updateRequest",b)}/>)}</div>}
    {tab==="legacy"&&<section className={panel}><p className="text-sm text-white/55 mb-4">Сохранённые заказы предыдущей системы. Новые платные API-заказы пока отключены.</p>{legacy.length===0?<p className="text-white/50">Заказов нет.</p>:legacy.map(o=><div key={o.id} className="py-3 border-b border-white/10 flex flex-wrap justify-between gap-2"><div>#{o.id} {o.service_name}<p className="text-sm text-white/50">{formatDate(o.created_at)}</p></div><div className="text-white/60 text-sm">{o.status} {o.price_client&&rub(o.price_client)}</div></div>)}</section>}
  </div>
}
