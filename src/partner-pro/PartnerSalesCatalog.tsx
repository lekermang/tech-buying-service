import { useState } from "react";
import { Copy, CalendarDays, Package, Search, ShoppingBag } from "lucide-react";
import { availabilityLabel, listingText, pickupMessage, salePreview, validPreferredTime, type PickupDraft, type PickupReceipt, type SaleCatalogPage, type SaleCatalogQuery, type SaleProduct } from "./saleCatalog";
import { money } from "./partnerSupport";
const panel="rounded-2xl border border-[#413826] bg-[#171613] p-4 text-[#f4efe6] sm:p-6";
const box="rounded-xl border border-[#4e4230] bg-[#231e16] p-4";
const gold="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#e6bd67] px-4 py-2.5 font-semibold text-[#17120a] disabled:opacity-40";
const outline="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#6e5c38] px-3 py-2 text-[#eed6a0] disabled:opacity-40";
const input="mt-1 block w-full rounded-lg border border-[#645537] bg-[#27231a] p-3";
const muted="text-sm leading-relaxed text-[#b8b2a7]";
/** Existing authenticated Partner PRO tab. All mutations are injected, not direct CRM writes. */
export function PartnerSalesCatalog({page,canCreate,onQuery,onCreatePickup}:{
  page:SaleCatalogPage;canCreate:boolean;
  onQuery:(query:SaleCatalogQuery)=>Promise<void>;
  onCreatePickup:(draft:PickupDraft)=>Promise<PickupReceipt>;
}) {
  const [selected,setSelected]=useState<SaleProduct|null>(null);
  const [price,setPrice]=useState(0);
  const [date,setDate]=useState(page.todayKaluga);
  const [time,setTime]=useState("");
  const [search,setSearch]=useState(page.query.search);
  const [category,setCategory]=useState(page.query.category);
  const [pending,setPending]=useState(false);
  const [receipt,setReceipt]=useState<PickupReceipt|null>(null);
  const [feedback,setFeedback]=useState("");
  const [booking,setBooking]=useState(false);
  const preview=selected?salePreview(selected,price):null;
  const ad=selected?listingText(selected,price):null;
  const customerMessage=receipt?pickupMessage(receipt):null;
  const maxPage=Math.max(1,Math.ceil(page.total/Math.max(1,page.query.pageSize)));
  function choose(item:SaleProduct){setSelected(item);setPrice(item.minimumRub??0);setReceipt(null);setFeedback("");}
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);setFeedback("Скопировано.");}
    catch{setFeedback("Выделите текст и скопируйте вручную.");}
  }
  async function searchPage(next:number,reset:boolean=false){
    if(pending)return;
    setPending(true);setFeedback("");
    try{await onQuery({page:next,pageSize:page.query.pageSize,category:reset?category:page.query.category,search:reset?search.trim():page.query.search});}
    catch{setFeedback("Не удалось обновить каталог. Попробуйте позже.");}
    finally{setPending(false);}
  }
  async function book(){
    if(!selected||!preview||!canCreate||booking||!validPreferredTime(date,time,page.todayKaluga))return;
    setBooking(true);setFeedback("");setReceipt(null);
    try{
      const response=await onCreatePickup({catalogId:selected.catalogId,snapshotId:selected.snapshotId,customerRub:price,preferredDate:date,preferredTime:time});
      if(!pickupMessage(response))throw Error("Invalid receipt");
      setReceipt(response);setFeedback("Заявка передана в магазин. Следите за подтверждением.");
    }catch{setFeedback("Не удалось оформить заявку. Проверьте цену, актуальность и время.");}
    finally{setBooking(false);}
  }
  return <section className="space-y-4" aria-label="Зарабатывайте с продаж">
    <header className="rounded-3xl border border-[#665238] bg-gradient-to-br from-[#31261a] to-[#171613] p-5 text-[#f4efe6] sm:p-7">
      <ShoppingBag size={30} className="text-[#e6bd67]"/><h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Зарабатывайте с продаж</h1>
      <p className="mt-3 max-w-2xl text-[#d0c7b6]">Выберите новую технику, назначьте цену не ниже указанной минимальной цены и разместите объявление у себя. Найдите покупателя. Весь превышающий минимум доход — ваш после оплаченной выдачи.</p>
      <p className="mt-3 text-sm text-[#ead39e]">Не нужно выкупать товар, принимать деньги или хранить его у себя. Магазин подтверждает наличие, принимает оплату и выдаёт устройство.</p>
    </header>
    <div className={panel}>
      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={e=>{e.preventDefault();void searchPage(1,true);}}>
        <label className="text-sm">Поиск товара<input className={input} value={search} onChange={e=>setSearch(e.target.value)} maxLength={100} placeholder="iPhone, Samsung, Dyson..."/></label>
        <label className="text-sm">Категория<select className={input} value={category} onChange={e=>setCategory(e.target.value)}><option value="">Все категории</option>{page.categories.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
        <button className={gold+" self-end"} type="submit" disabled={pending}><Search size={16}/>Найти</button>
      </form>
      <p className={"mt-3 "+muted}>Найдено: {page.total}. Цена и наличие должны быть подтверждены перед записью.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {page.items.map(item=><article key={item.catalogId} className={box}>
          {item.approvedImageUrl?<img alt={item.title} src={item.approvedImageUrl} className="mb-3 h-40 w-full rounded-lg object-contain bg-[#15130f]" loading="lazy"/>:<div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-[#52432d] bg-[#191713]"><Package size={32} className="text-[#b8a37b]"/></div>}
          <p className="text-xs text-[#b8b2a7]">{item.category}{item.section?" · "+item.section:""}</p><h2 className="mt-2 font-semibold">{item.title}</h2>
          <p className={"mt-2 "+muted}>{availabilityLabel(item.availability)}</p>
          <p className="mt-3 text-sm">Минимальная цена <strong className="block text-xl text-[#efca7b]">{item.minimumRub===null?"Уточнить":money(item.minimumRub)}</strong></p>
          <button type="button" className={outline+" mt-3 w-full"} onClick={()=>choose(item)} disabled={!item.published||!item.approvedNew||!item.quoteCurrent||item.minimumRub===null}>{item.quoteCurrent?"Выбрать товар":"Цена требует обновления"}</button>
        </article>)}
      </div>
      {page.items.length===0&&<p className={"mt-5 "+muted}>Нет товаров с такими фильтрами.</p>}
      <div className="mt-4 flex items-center justify-between gap-2"><button type="button" className={outline} disabled={pending||page.query.page<=1} onClick={()=>searchPage(page.query.page-1)}>Назад</button><span className={muted}>{page.query.page} из {maxPage}</span><button type="button" className={outline} disabled={pending||page.query.page>=maxPage} onClick={()=>searchPage(page.query.page+1)}>Далее</button></div>
    </div>
    {selected&&<div className={panel+" space-y-4"}>
      <div className="flex flex-wrap justify-between gap-2"><h2 className="text-xl font-semibold">{selected.title}</h2><button className={outline} type="button" onClick={()=>{setSelected(null);setReceipt(null)}}>Закрыть</button></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={box}><p className={muted}>Минимальная цена магазина</p><strong className="text-xl">{selected.minimumRub===null?"Уточнить":money(selected.minimumRub)}</strong></div>
        <div className={box}><p className={muted}>Ваш возможный заработок</p><strong className="text-xl text-[#efca7b]">{preview?money(preview.partnerRub):"—"}</strong></div>
      </div>
      <label className="block text-sm">Ваша цена для покупателя, ₽<input className={input} type="number" step={1} min={selected.minimumRub??0} value={Number.isFinite(price)?price:""} onChange={e=>{setPrice(e.target.valueAsNumber);setReceipt(null);}}/></label>
      {!preview&&<p className="text-sm text-amber-200">Введите целую цену не ниже подтверждённого минимума. Просроченный прайс нужно обновить.</p>}
      {ad&&<div className={box}><h3 className="font-semibold">Готовое объявление</h3><pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-[#d0c7b6]">{ad}</pre><button className={gold+" mt-3"} type="button" onClick={()=>copy(ad)}><Copy size={17}/>Скопировать объявление</button><p className={"mt-2 "+muted}>Публикуйте сами, только актуальные условия. Фото используйте из разрешённых материалов каталога.</p></div>}
      <div className={box}><h3 className="font-semibold">Записать покупателя на получение</h3><p className={"mt-1 "+muted}>Согласуйте желаемую дату и время по Калуге. Магазин проверит наличие и подтвердит выдачу. Не обещайте неподтверждённое время.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm">Дата<input type="date" min={page.todayKaluga} className={input} value={date} onChange={e=>{setDate(e.target.value);setReceipt(null)}}/></label><label className="text-sm">Время<input type="time" className={input} value={time} onChange={e=>{setTime(e.target.value);setReceipt(null)}}/></label></div>
        <button type="button" className={gold+" mt-4 w-full sm:w-auto"} onClick={book} disabled={!canCreate||booking||!preview||!validPreferredTime(date,time,page.todayKaluga)}><CalendarDays size={17}/>{booking?"Оформляем…":"Создать заявку на получение"}</button>
      </div>
      {receipt&&customerMessage&&<div className={box}><p className="text-sm text-[#b8b2a7]">{receipt.status==="confirmed"?"Получение подтверждено":"Ожидает подтверждения магазина"}</p><strong className="block text-3xl font-mono text-[#efca7b]">{receipt.code}</strong><pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm">{customerMessage}</pre><button className={outline+" mt-3"} type="button" onClick={()=>copy(customerMessage)}>Скопировать клиенту</button></div>}
    </div>}
    <p role="status" className="text-sm text-[#e6bd67]">{feedback}</p>
  </section>;
}
