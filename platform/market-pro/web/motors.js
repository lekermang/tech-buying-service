// Same filters and cards on the website and in the MAX Mini App.
(function (root) {
  const invite="https://max.ru/join/cLt5iEemYriST-4Nlqfsjr-vz2z8mVgGGm9n720K9tg";
  const bot="https://max.ru/id402810962699_bot?startapp=";
  const types={car:"Автомобили",parts:"Запчасти",donor:"Авторазбор",wheels:"Шины и диски",tools:"Аксессуары",bike:"Мототехника",truck:"Коммерческий транспорт",service:"Ремонт и сервис"};
  const e=x=>String(x??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const flat=x=>String(x??"").toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\d]/gu,"");
  const prefix=x=>String(x||"").replace(/[\s-]/g,"").toUpperCase();
  const valid=x=>/^[A-HJ-NPR-Z0-9]{8}(?:[A-HJ-NPR-Z0-9]{9})?$/.test(prefix(x));
  const options=(xs,v)=>Object.entries(xs).map(([k,t])=>`<option value="${e(k)}" ${v===k?"selected":""}>${e(t)}</option>`).join("");
  const names=["kind","q","city","min","max","year","condition","order"];
  const f={kind:"",q:"",city:"",min:"",max:"",year:"",condition:"",order:""};
  function filter(items,f,vin=""){
    const q=String(f.q||"").split(/\s+/).map(flat).filter(Boolean);
    const result=items.filter(x=>{
      let m=x.motor;
      if(!m||!Object.hasOwn(types,m.kind)||!/^lst_[0-9a-f]{12}$/.test(x.id))return false;
      const name=[x.title,m.make,m.model,m.year,m.article,m.spec,x.city,types[m.kind]].map(flat).join(" ");
      return (!f.kind||m.kind===f.kind)&&(!f.city||flat(x.city).includes(flat(f.city)))&&
        (!f.min||x.price>=+f.min)&&(!f.max||x.price<=+f.max)&&(!f.year||String(m.year)===String(f.year))&&
        (!vin||valid(vin)&&m.prefix===prefix(vin).slice(0,8))&&q.every(t=>name.includes(t))&&
        (!f.condition||(f.condition==="new"?x.condition==="новое":/^(?:хорошее|как новое|есть следы|на запчасти|б\/у|с пробегом)$/i.test(x.condition)));
    });
    if(f.order==="asc")result.sort((a,b)=>a.price-b.price);
    if(f.order==="desc")result.sort((a,b)=>b.price-a.price);
    if(f.order==="year")result.sort((a,b)=>Number(b.motor.year||0)-Number(a.motor.year||0));
    return result;
  }
  function detail(m) {
    if(!m)return "";
    return [types[m.kind],m.km?Number(m.km).toLocaleString("ru-RU")+" км":"",m.spec,m.article?"Артикул "+m.article:""].filter(Boolean).map(e).join(" · ");
  }
  const link=(href,label,style="")=>`<a class="mw-link ${style}" href="${e(href)}" rel="noopener noreferrer" target="_blank">${label}</a>`;
  function portal(native=true){
    return `<nav class="mw-nav" aria-label="Сервисы MARKET PRO">
    <${native?'button type="button" data-view="auto"':'a href="/auto"'}><svg viewBox="0 0 24 24"><path d="M3 16v-4l2-2 2-5h10l2 5 2 2v4H3ZM3 10h18M5 16v3h2v-3m10 0v3h2v-3M6 13h2m8 0h2"/></svg>Авто и запчасти</${native?"button":"a"}>
    <a target="_blank" rel="noopener noreferrer" href="${invite}"><svg viewBox="0 0 24 24"><path d="M20 14c0 3-3 5-7 5H9l-5 3 1-5a8 8 0 0 1-2-5V9c0-4 4-6 8-6h2c4 0 7 3 7 6Z M8 9h7M8 13h5"/></svg>Общий чат</a>
    <${native?'button type="button" data-view="ask"':'a href="'+bot+'ask"'}><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>Владельцу</${native?"button":"a"}></nav>`;
  }
  function view(native){
    return `<div class="mw" id="motorRoot">
      <section class="mw-cover"><div>MARKET PRO &nbsp; / &nbsp; КАЛУГА</div><h1>Авто и<br>запчасти</h1>
      ${native?'<button class="mw-link main" data-motorsell="1">Разместить объявление</button>':link(bot+"autosell","Разместить в MAX","main")}</section>
      <section class="mw-search" aria-label="Подбор авто и деталей">
        <div class="mw-find"><input type="search" data-mf="q" aria-label="Поиск по марке, детали или артикулу" placeholder="Марка, деталь или артикул" maxlength="70" value="${e(f.q)}">
        <button type="button" id="mwToggle" aria-expanded="false" aria-controls="mwMore">Фильтры</button></div>
        <div class="mw-kinds">${Object.entries({"":"Все",...types}).map(([k,t])=>`<button type="button" data-kind-auto="${k}" aria-pressed="${k===f.kind}">${t}</button>`).join("")}</div>
        <div class="mw-extra" id="mwMore" hidden>
          <div class="mw-fields">
          ${[["city","Город","text","Калуга"],["year","Год выпуска","number","2019"],["min","Цена от, ₽","number","100"],["max","Цена до, ₽","number","Без лимита"]].map(([k,t,ty,ph])=>`<label>${t}<input data-mf="${k}" type="${ty}" value="${e(f[k])}" min="0" placeholder="${ph}"></label>`).join("")}
          <label>Состояние<select data-mf="condition">${options({"":"Любое",new:"Новое",used:"Б/у"},f.condition)}</select></label>
          <label>Первые 8 знаков VIN<input id="mwVIN" autocomplete="off" spellcheck="false" maxlength="20" placeholder="VIN автомобиля"></label>
          </div><p>VIN сверяется на устройстве только по первым 8 знакам с данными продавцов. Полный номер не передаётся. Совместимость уточняйте по артикулу.</p>
        </div>
        <div class="mw-count"><strong id="mwTotal" aria-live="polite">Загрузка…</strong>
        <select data-mf="order" aria-label="Порядок объявлений">${options({"":"Сначала новые",asc:"Сначала дешевле",desc:"Сначала дороже",year:"По году выпуска"},f.order)}</select>
        <button id="mwClear" type="button" hidden>Сбросить</button></div>
      </section>
      <div id="mwList" class="mw-list"></div><button id="mwNext" type="button" hidden>Показать ещё</button>
      <section class="mw-help"><h2>Как подобрать деталь</h2><p>Сверьте номер на старой детали. Для кузовных элементов уточните сторону и поколение, для колёс — размер, разболтовку и вылет.</p>
      <p>В чате укажите модель, год и нужную деталь. Для продажи создайте карточку. Не публикуйте телефоны, ссылки, документы или полный VIN.</p>
      ${link(invite,"Обсудить в MAX")} ${native?'<button class="mw-link" data-view="ask">Спросить владельца</button>':link(bot+"ask","Спросить владельца")}</section>
    </div>`;
  }
  function mount(el,native){
    if(!el)return;
    const $=s=>el.querySelector(s),all=s=>[...el.querySelectorAll(s)];
    let items=[],limit=20,error=false,loaded=false;
    const extra=$("#mwMore"),vin=$("#mwVIN"),toggle=$("#mwToggle");
    function expand(open){extra.hidden=!open;toggle.setAttribute("aria-expanded",String(open));}
    expand(!!(f.city||f.min||f.max||f.year||f.condition));
    function paint(){
      const code=vin.value.trim();
      const problem=code&&!valid(code)?"Проверьте VIN. Нужны 8 или 17 латинских букв и цифр без I, O и Q.":f.min&&f.max&&+f.min>+f.max?"Нижняя цена больше верхней.":f.year&&!/^\d{4}$/.test(f.year)?"Введите год из четырёх цифр.":"";
      const result=problem?[]:filter(items,f,code);
      $("#mwClear").hidden=!(code||names.some(k=>f[k]));
      all("[data-kind-auto]").forEach(b=>b.setAttribute("aria-pressed",String(f.kind===b.dataset.kindAuto)));
      $("#mwTotal").textContent=error?"Каталог недоступен":!loaded?"Загрузка…":"Лотов · "+result.length;
      $("#mwNext").hidden=result.length<=limit;
      const list=$("#mwList");
      if(error){list.innerHTML='<div class="mw-empty"><b>Не удалось загрузить лоты</b><button type="button" id="mwRetry">Повторить</button></div>';return}
      if(!loaded)return;
      if(!result.length){
        list.innerHTML=`<div class="mw-empty"><b>${problem||(items.length?"Совпадений пока нет":"Станьте первым продавцом")}</b>
          ${problem?"":`<p>${items.length?"Измените фильтры или спросите в чате о нужной детали.":"В авторазделе пока нет объявлений. Добавьте фото, город, состояние и цену."}</p>${items.length?link(invite,"Спросить в чате"):native?'<button class="mw-link" data-motorsell="1">Добавить лот</button>':link(bot+"autosell","Добавить лот в MAX")}`}</div>`;return;
      }
      list.innerHTML=result.slice(0,limit).map(x=>{
        const src=(native?"":"https://bbaomnnlo8crq314q0v6.containers.yandexcloud.net")+"/api/auto-photo/"+x.id;
        const body=`${x.photo?`<img src="${src}" loading="lazy" decoding="async" alt="">`:""}<span><strong>${Number(x.price).toLocaleString("ru-RU")} ₽</strong><b>${e(x.title)}</b><small>${detail(x.motor)}</small><small>${e(x.city)} · ${e(x.condition)} · №${e(x.number)}</small></span>`;
        return native?`<button type="button" class="mw-lot" data-open="${x.id}">${body}</button>`:`<a class="mw-lot" href="${bot}lot_${x.id}">${body}</a>`;
      }).join("");
    }
    function changed(ev){
      const k=ev.target.dataset.mf;
      if(k&&names.includes(k))f[k]=ev.target.value;
      limit=20;paint();
    }
    el.addEventListener("input",changed);
    // Blur fires change before the tap on a result. Rebuilding the list here would remove its button.
    el.addEventListener("change",event=>{if(event.target.tagName==="SELECT")changed(event)});
    el.addEventListener("click",ev=>{
      const b=ev.target.closest("button");if(!b)return;
      if(b===toggle){expand(extra.hidden);return}
      if(b.id==="mwRetry"){load();return}
      if(b.id==="mwNext"){limit+=20;paint();return}
      if(b.dataset.kindAuto!==undefined)f.kind=b.dataset.kindAuto;
      else if(b.id==="mwClear"){names.forEach(k=>f[k]="");all("[data-mf]").forEach(i=>i.value="");vin.value="";}
      else return;
      limit=20;paint();
    });
    async function load(){
      loaded=false;error=false;$("#mwList").replaceChildren();paint();
      try{
        const r=await fetch("/api/auto",{cache:"no-store",signal:AbortSignal.timeout(15000)});
        const j=await r.json();if(!r.ok||!j.ok||!Array.isArray(j.items))throw Error();
        items=j.items;loaded=true;
      }catch{error=true}
      if(el.isConnected)paint();
    }
    load();
  }
  root.MarketMotors={view,mount,portal,filter,detail,types,options,bot,invite,valid,category:()=>f.kind||"parts"};
})(globalThis);
