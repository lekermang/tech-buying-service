import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Icon from "@/components/ui/icon";
import GlobalNav from "@/components/layout/GlobalNav";
import GlobalFooter from "@/components/layout/GlobalFooter";
import PageSEO from "@/components/seo/PageSEO";
import { UNLOCK_CATEGORIES, REQUEST_STATUS, unlockRequest, useUnlockAvailability, rub, type PublicService, type UnlockCategory } from "@/lib/unlockV1";

const field="w-full rounded-xl bg-[#171615] border border-white/15 p-3 text-white placeholder:text-white/35 focus:border-[#d6b65c] outline-none";
const gold="inline-flex justify-center items-center gap-2 rounded-xl bg-[#e6c46e] px-5 py-3 font-semibold text-black hover:bg-[#f4d58c] disabled:opacity-45 disabled:cursor-not-allowed";
const faq=[
  ["Можно ли снять любую блокировку?", "Нет. Возможность зависит от модели, типа ограничения и правил производителя или оператора. Мы принимаем только устройства законного владельца."],
  ["Нужно ли заранее оплачивать?", "Нет. На первом этапе заявка бесплатная. Специалист проверит возможность выполнения и согласует окончательную цену до оплаты."],
  ["Какие данные понадобятся?", "Модель устройства, описание проблемы и контакт для связи. Не сообщайте пароли, коды подтверждения и данные Apple ID или Google."],
  ["Где вы находитесь?", "Сервис находится в Калуге, ул. Кирова, 11. Возможность дистанционного выполнения специалист уточнит по вашей заявке."],
];

type Inquiry = {id:number;token:string};
type Track = {id:number;status:string;model:string;category:string;quote_rub?:string;updated_at:string};

export default function Unlock() {
  const {category:slug}=useParams();
  const selected=UNLOCK_CATEGORIES.find(c=>c.path===slug);
  const title=selected ? selected.title+" в Калуге" : "Активация и разблокировка устройств в Калуге";
  const description=selected ? selected.description+" Сервис Скупка24, Калуга, Кирова 11." : "Активация телефонов, SIM-lock, проверка и настройка смартфонов в Калуге. Скупка24, Кирова 11. Консультация владельцам устройств.";
  const available=useUnlockAvailability();
  const [services,setServices]=useState<PublicService[]>([]);
  const [search,setSearch]=useState("");
  const [category,setCategory]=useState<UnlockCategory>(selected?.id||"activation");
  const [service,setService]=useState("");
  const [name,setName]=useState("");
  const [phone,setPhone]=useState("");
  const [model,setModel]=useState("");
  const [notes,setNotes]=useState("");
  const [website,setWebsite]=useState("");
  const [consent,setConsent]=useState(false);
  const [ownership,setOwnership]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<Inquiry|null>(null);
  const [trackCode,setTrackCode]=useState("");
  const [tracking,setTracking]=useState(false);
  const [trackError,setTrackError]=useState("");
  const [track,setTrack]=useState<Track|null>(null);

  useEffect(()=>{setCategory(selected?.id||"activation");setService("");setSearch("");},[selected]);
  useEffect(()=>{
    let live=true;
    if(available) unlockRequest<{services:PublicService[]}>("catalog").then(d=>{if(live)setServices(d.services||[])}).catch(()=>{if(live)setServices([])});
    else setServices([]);
    return ()=>{live=false};
  },[available]);
  const filtered=services.filter(s=>(!selected||s.category===selected.id)&&s.title.toLowerCase().includes(search.toLowerCase()));
  function choose(s:PublicService) {
    setService(s.id);setCategory(s.category);setResult(null);
    document.getElementById("unlock-request")?.scrollIntoView({behavior:"smooth"});
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError("");setBusy(true);
    try {
      const d=await unlockRequest<Inquiry>("request",{name,phone,model,notes,website,consent,ownership,category,service});
      setResult(d);setTrackCode(d.token);setName("");setPhone("");setNotes("");setModel("");
    } catch(e) {setError(e instanceof Error?e.message:"Не удалось отправить заявку");}
    finally {setBusy(false);}
  }
  async function find(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setTracking(true);setTrackError("");setTrack(null);
    try {
      const d=await unlockRequest<{request:Track|null}>("track",{token:trackCode.trim()});
      if(!d.request) setTrackError("Заявка не найдена. Проверьте код.");
      else setTrack(d.request);
    } catch(e) {setTrackError(e instanceof Error?e.message:"Не удалось проверить статус");}
    finally {setTracking(false);}
  }

  if(slug&&!selected) return <Navigate to="/unlock" replace/>;
  return <div className="min-h-screen bg-[#0b0a09] text-white font-roboto">
    <PageSEO title={title+" | Скупка24"} description={description}
      url={"https://skypka24.com/unlock"+(selected?"/"+selected.path:"")}
      schema={{"@context":"https://schema.org","@type":"Service",name:title,description,
        areaServed:{"@type":"City",name:"Калуга"},provider:{"@type":"LocalBusiness",name:"Скупка24",
          address:{"@type":"PostalAddress",addressLocality:"Калуга",streetAddress:"ул. Кирова, 11"}}}}/>
    <GlobalNav crumbs={selected?[{label:"Активация и разблокировка",to:"/unlock"},{label:selected.title}]:[{label:"Активация и разблокировка"}]} />
    <main className="max-w-6xl mx-auto px-4 sm:px-8 pb-20">
      <section className="relative overflow-hidden mt-6 rounded-[28px] border border-[#d6b65c]/20 bg-gradient-to-br from-[#1b1710] via-[#11100e] to-[#0d0d0d] p-6 sm:p-12">
        <div className="absolute -right-20 -top-24 rounded-full w-96 h-96 bg-[#d6b65c]/10 blur-3xl pointer-events-none" aria-hidden/>
        <div className="relative grid md:grid-cols-[1.4fr_0.6fr] gap-8 items-center">
          <div><span className="text-[#e6c46e] text-sm flex gap-2 items-center"><Icon name="ShieldCheck" size={20}/>Скупка24 · Сервис устройств</span>
            <h1 className="font-oswald font-bold text-4xl sm:text-6xl mt-4 leading-[1.05]">{title}</h1>
            <p className="mt-5 text-white/65 max-w-xl leading-relaxed">{description}</p>
            <div className="flex flex-wrap gap-3 mt-7">
              {available ? <a href="#unlock-request" className={gold}>Оставить заявку <Icon name="ArrowRight" size={18}/></a>
                : <a className={gold} href="tel:+79929990333">Позвонить в сервис <Icon name="Phone" size={18}/></a>}
              <a href="#unlock-track" className="border border-white/20 px-5 py-3 rounded-xl text-sm font-medium">Проверить статус</a>
            </div>
            <div className="text-sm mt-4 text-white/50">{available?"Онлайн-приём открыт. Без предоплаты при отправке заявки.":"Онлайн-приём пока закрыт. Доступна консультация по телефону."}</div>
          </div>
          <div className="hidden md:flex justify-center items-center min-h-[220px]" aria-hidden>
            <div className="relative w-36 h-56 rounded-[30px] border-[3px] border-[#dbb65f]/70 bg-[#0e0e0e] shadow-[0_0_70px_rgba(214,182,92,0.12)] flex items-center justify-center">
              <div className="absolute top-3 h-1.5 w-12 bg-[#d6b65c]/25 rounded-full" />
              <div className="bg-[#d6b65c]/10 text-[#e6c46e] rounded-2xl p-4 border border-[#d6b65c]/30"><Icon name="ShieldCheck" size={44}/></div>
              <div className="absolute bottom-3 h-1 w-12 bg-[#d6b65c]/25 rounded-full"/>
            </div>
          </div>
        </div>
      </section>
      <section className="mt-10">
        <h2 className="font-oswald font-bold text-2xl mb-5">Направления</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {UNLOCK_CATEGORIES.map(c=><Link key={c.id} to={"/unlock/"+c.path} className={"rounded-2xl border p-5 hover:border-[#d6b65c]/70 transition-colors "+(selected?.id===c.id?"border-[#d6b65c]/60 bg-[#d6b65c]/10":"border-white/10 bg-[#151412]")}>
            <Icon name={c.icon} size={26} className="text-[#e6c46e] mb-4"/><h3 className="font-semibold text-lg leading-tight">{c.title}</h3>
            <p className="mt-2 text-sm text-white/55 leading-relaxed">{c.description}</p>
          </Link>)}
        </div>
      </section>
      {available&&<section className="mt-10" aria-label="Каталог услуг">
        <div className="flex flex-wrap gap-3 justify-between items-center mb-5"><h2 className="font-oswald font-bold text-2xl">Доступные услуги</h2>
          <input className={field+" sm:max-w-xs"} aria-label="Поиск услуги" placeholder="Поиск услуги..." value={search} onChange={e=>setSearch(e.target.value)}/>
        </div>
        {filtered.length>0?<div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{filtered.map(s=><div key={s.id} className="rounded-2xl border border-white/10 bg-[#151412] p-5 flex flex-col gap-3">
          <h3 className="font-semibold text-lg">{s.title}</h3>
          <div className="text-white/50 text-sm">{UNLOCK_CATEGORIES.find(c=>c.id===s.category)?.title}</div>
          <div className="mt-auto flex flex-wrap justify-between gap-3 items-center"><div><div className="text-lg text-[#e6c46e] font-bold">от {rub(s.price_rub)}</div><div className="text-xs text-white/50">Уточним до оплаты</div></div>
            <button type="button" className="rounded-xl border border-[#d6b65c]/50 text-[#e6c46e] px-4 py-2" onClick={()=>choose(s)}>Выбрать</button></div>
        </div>)}</div>:<p className="text-white/55">Нет подходящих услуг. Оставьте заявку для индивидуальной проверки.</p>}
      </section>}
      <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-5 mt-10">
        <section id="unlock-request" className="rounded-2xl border border-white/10 bg-[#151412] p-5 sm:p-7 scroll-mt-20">
          <h2 className="font-oswald font-bold text-2xl mb-2">Оставить заявку</h2>
          <p className="text-white/55 text-sm mb-5">Специалист проверит возможность выполнения и согласует стоимость. Пароли и IMEI на этом этапе не нужны.</p>
          {!available?<p className="rounded-xl p-4 bg-white/5 text-white/65">Онлайн-заявки пока недоступны. <a href="tel:+79929990333" className="text-[#e6c46e]">+7 (992) 999-03-33</a></p>:result?<div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <h3 className="font-semibold text-emerald-300">Заявка №{result.id} принята</h3><p className="text-white/60 text-sm mt-2">Сохраните персональный код: он потребуется для проверки статуса.</p>
            <code className="block break-all bg-black/30 rounded-lg px-3 py-3 my-3 select-all">{result.token}</code>
            <button className="text-[#e6c46e] text-sm font-medium" onClick={()=>setResult(null)}>Новая заявка</button>
          </div>:<form onSubmit={submit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-sm">Имя<input className={field+" mt-1"} value={name} onChange={e=>setName(e.target.value)} required maxLength={80}/></label>
              <label className="text-sm">Телефон<input className={field+" mt-1"} type="tel" placeholder="+7" value={phone} onChange={e=>setPhone(e.target.value)} required maxLength={30}/></label>
            </div>
            <label className="block text-sm">Модель устройства<input className={field+" mt-1"} placeholder="Например, iPhone 15 Pro" value={model} onChange={e=>setModel(e.target.value)} required maxLength={100}/></label>
            <label className="block text-sm">Что нужно<select className={field+" mt-1"} value={category} onChange={e=>{setCategory(e.target.value as UnlockCategory);setService("");}}>{UNLOCK_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
            {service&&<div className="text-sm text-[#e6c46e]">Выбрано: {services.find(s=>s.id===service)?.title} <button type="button" onClick={()=>setService("")} className="underline ml-2">Изменить</button></div>}
            <label className="block text-sm">Описание проблемы<textarea className={field+" mt-1 min-h-24"} value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500} placeholder="Не вводите пароли, коды и личные данные"/></label>
            <div className="sr-only" aria-hidden><label>Сайт<input tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/></label></div>
            <label className="flex gap-2 text-sm text-white/65 items-start"><input type="checkbox" className="mt-1 accent-[#e6c46e]" required checked={ownership} onChange={e=>setOwnership(e.target.checked)}/>Я законный владелец устройства или действую с его разрешения.</label>
            <label className="flex gap-2 text-sm text-white/65 items-start"><input type="checkbox" required className="mt-1 accent-[#e6c46e]" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Согласен на обработку контактных данных для ответа на заявку.</label>
            {error&&<p role="alert" className="text-red-300 text-sm">{error}</p>}
            <button disabled={busy} className={gold+" w-full"}>{busy?"Отправляем...":"Отправить заявку"}</button>
          </form>}
        </section>
        <section id="unlock-track" className="rounded-2xl border border-white/10 bg-[#151412] p-5 sm:p-7 self-start scroll-mt-20">
          <h2 className="font-oswald font-bold text-2xl">Статус заявки</h2>
          <p className="mt-2 text-sm text-white/55">Вставьте код, который получили после отправки.</p>
          <form onSubmit={find} className="mt-4 space-y-3"><input className={field} aria-label="Персональный код заявки" placeholder="Код заявки" required value={trackCode} maxLength={100} onChange={e=>setTrackCode(e.target.value)}/>
            <button disabled={tracking} className={gold+" w-full"}>{tracking?"Проверяем...":"Проверить"}</button>
          </form>
          {trackError&&<p role="alert" className="mt-3 text-red-300 text-sm">{trackError}</p>}
          {track&&<div role="status" className="mt-4 border border-white/10 rounded-xl p-4">
            <div className="text-white/50 text-sm">Заявка №{track.id} · {track.model}</div><div className="text-[#e6c46e] font-semibold mt-2">{REQUEST_STATUS[track.status]||track.status}</div>
            {track.quote_rub&&<p className="mt-2 text-sm">Стоимость: {rub(track.quote_rub)}</p>}
          </div>}
          <Link to="/unlock/history" className="text-sm text-[#e6c46e] mt-4 inline-block">История прежних заказов</Link>
          <div className="mt-6 border-t border-white/10 pt-5"><p className="text-white font-semibold">Сервис в Калуге</p><p className="text-white/60 mt-1 text-sm">ул. Кирова, 11</p><a className="text-[#e6c46e] text-sm mt-2 inline-block" href="tel:+79929990333">+7 (992) 999-03-33</a></div>
        </section>
      </div>
      <section className="mt-10"><h2 className="font-oswald font-bold text-2xl mb-4">Частые вопросы</h2><div className="grid md:grid-cols-2 gap-3">{faq.map(([q,a])=><details key={q} className="rounded-xl bg-[#151412] border border-white/10 p-4"><summary className="font-semibold cursor-pointer">{q}</summary><p className="mt-3 text-white/60 text-sm leading-relaxed">{a}</p></details>)}</div></section>
      <Link to="/repair" className="mt-8 inline-flex gap-2 items-center text-[#e6c46e]"><Icon name="ArrowLeft" size={16}/>Все услуги ремонта</Link>
    </main>
    <GlobalFooter/>
  </div>;
}
