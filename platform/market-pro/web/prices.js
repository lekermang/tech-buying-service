// Shared by the retail catalogue and the authenticated owner console.
(() => {
  const markups = [0, 1000, 2000, 3000, 5000];
  const channel = "https://max.ru/id402810962699_biz";
  const fmt = n => Number(n).toLocaleString("ru-RU").replace(/\s/g, " ");
  const date = value => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow", day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit"
  }) + " мск" : "даты нет";
  const clean = s => String(s || "").replace(/[\u0000-\u001f\s]+/g," ").trim().slice(0,200);
  const title = p => {
    const prefix = p.category?.startsWith("iphone-") && !/iphone/i.test(p.title) ? "iPhone " : "";
    const sim=({esim:"eSIM","nano+esim":"nano-SIM + eSIM","2sim":"2 SIM",wifi:"Wi-Fi",lte:"LTE"})[p.sim] || p.sim;
    return clean(prefix + p.title + (sim && !p.title.toLowerCase().includes(p.sim.toLowerCase()) ? " · " + sim : ""));
  };
  function csvCell(value) {
    const cell = clean(value);
    return '"' + (/^[=+@-]/.test(cell) ? "'" : "") + cell.replaceAll('"','""') + '"';
  }
  function build(data, options = {}, now = Date.now()) {
    const custom = data.basis==="purchase" || data.basis==="manual";
    const amount = custom ? options.markup ?? 3000 : 0;
    if (!markups.includes(amount)) throw new Error("Наценка не поддерживается");
    const names = new Map(data.categories.map(p=>[p.id, p.title]));
    const words = clean(options.q).toLowerCase().split(" ");
    const rows = data.rows.filter(p => Number.isSafeInteger(p.base) && p.base > 0 && Date.parse(p.validUntil) > now
      && (!options.category || p.category === options.category) && (!options.stock || p.stock === options.stock)
      && words.every(w => `${title(p)} ${names.get(p.category) || ""} ${p.storage || ""} ${p.brand || ""} ${p.color || ""} ${p.category}`.toLowerCase().includes(w)));
    const shelf=data.basis==="shelf";
    const shop = shelf ? data.shopUrl : "https://max.ru/id402810962699_bot?startapp=shop";
    const own = data.basis==="manual" || (data.basis==="purchase" && amount!==3000);
    const header = (shelf ? clean(data.brand)+"  •  "+clean(data.city) : own ? "Прайс · Новая техника" : "СКУПКА24  •  MARKET PRO\nНовая техника  /  Калуга")
      + "\n" + (data.latestAt ? "Цены от "+date(data.latestAt) : "Составлено "+date(new Date(now).toISOString()));
    const footer = "Цену и наличие подтвердим перед заказом." + (own ? "" : "\nКаталог в MAX  "+shop)
      + (options.channel ? "\nНовые поступления  "+channel : "");
    const items=[];
    const sorted = rows.sort((a,b)=>a.category.localeCompare(b.category,"ru")||title(a).localeCompare(title(b),"ru",{numeric:true}));
    const csv = ["Категория;Модель;Наличие;Цена (руб.);Обновление (мск)"];
    const pages = [];
    let lines = [], group;
    for (const p of sorted) {
      const price = p.base + amount;
      const name = title(p);
      const cat = names.get(p.category) || "Техника";
      const label = { onShelf:"На витрине", supplier:"У поставщика", kaluga:"В Калуге", preorder:"Под заказ", expected:"Ожидается" }[p.stock] || "Наличие уточняется";
      items.push({name,cat,price,label,stock:p.stock});
      const line = `${name}\n${fmt(price)} ₽  ·  ${label}`;
      if (lines.join("\n").length + line.length + cat.length > 2820) {
        pages.push(lines.join("\n"));
        lines = [];
        group = null;
      }
      if (group !== cat) lines.push((lines.length ? "\n" : "") + "◆  " + cat + "\n");
      group = cat;
      lines.push(line);
      csv.push([csvCell(cat), csvCell(name), csvCell(label), price, csvCell(date(p.updatedAt))].join(";"));
    }
    if (lines.length) pages.push(lines.join("\n"));
    return { count: rows.length, items, latestAt:data.latestAt, brand:shelf?clean(data.brand):"", city:shelf?clean(data.city):"", own, link:options.channel?channel:own?"":shop,
      code:options.channel?data.channelCode:own?null:data.shopCode, csv: csv.join("\r\n"), text: [header,...pages,footer].join("\n\n"),
      pages: pages.map((s,i) => header + (pages.length>1 ? `\nЧасть ${i+1} из ${pages.length}` : "") + "\n\n"+s+"\n\n"+footer),
      expires: rows.reduce((time,p)=>Math.min(time,Date.parse(p.validUntil)),Infinity) };
  }

  function download(name, text) {
    const a = document.createElement("a");
    const blob = new Blob(["\ufeff",text],{type:name.endsWith(".csv")?"text/csv;charset=utf-8":"text/plain;charset=utf-8"});
    a.href=URL.createObjectURL(blob);
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  async function share(text) {
    if (window.MarketMax?.inMax?.() && window.WebApp?.shareMaxContent) {
      const outcome = await window.MarketMax.shareInMax(text, "");
      if (outcome !== "fallback") return outcome;
    }
    if (navigator.share) {
      try { await navigator.share({text}); return "shared"; }
      catch (err) { if(err.name === "AbortError") return "cancelled"; }
    }
    await navigator.clipboard.writeText(text);
    return "copied";
  }
  // Private reseller lists stay on this device. The result uses the same preview and export guards.
  function manualRows(text, dateText, now = Date.now()) {
    const time = Date.parse(dateText);
    if (!Number.isFinite(time) || time > now + 300000 || time+72*3600000<=now) {
      throw Error("Укажите фактическую дату за последние 72 часа по Москве.");
    }
    const lines = String(text).split(/\r?\n/);
    const rows = [], seen = new Set(), categories = new Map();
    const updatedAt = new Date(time).toISOString();
    const validUntil = new Date(time+72*3600000).toISOString();
    let category = "Мой прайс";
    if (lines.length > 3000) throw Error("Разделите список на части до 3 000 строк.");
    for (const [i,line] of lines.entries()) {
      if (!line.trim()) continue;
      const label=line.match(/^\s*Категория:\s*(.+)$/i);
      if (label) { category=clean(label[1]) || "Мой прайс"; continue; }
      const stock = line.includes("✅") ? "supplier" : line.includes("🚗") ? "preorder" : "ask";
      const part = line.replace(/[✅🚗]/gu,"").trim().match(/^(.+?)(?:\s+[-—–]\s*|[;\t])\s*(\d{2,8}|\d{1,3}(?:\s\d{3}){1,2})\s*(?:₽|руб\.?)?$/i);
      const base = part && Number(part[2].replace(/\s/g,""));
      if (!part || !base || !clean(part[1]) || part[1].length>180 || (line.includes("✅") && line.includes("🚗"))) {
        throw Error("Проверьте строку "+(i+1)+". Нужны модель, тире и целая цена в рублях.");
      }
      const name=clean(part[1]);
      const key=category+"|"+name.toLowerCase();
      if(seen.has(key))throw Error("Повтор модели в строке "+(i+1)+". Уточните вариант.");
      seen.add(key);
      categories.set(category,{id:category,title:category});
      rows.push({title:name,category,stock,base,validUntil,updatedAt});
    }
    if (!rows.length) throw Error("Добавьте хотя бы одну модель с ценой.");
    return {ok:true,basis:"manual",rows,categories:[...categories.values()],latestAt:updatedAt};
  }
  function ownList() {
    const dialog=document.createElement("dialog");
    dialog.className="price-sheet";
    dialog.setAttribute("aria-label","Собрать свой прайс");
    dialog.innerHTML=`<div class="price-top"><h2>Свой прайс</h2><button aria-label="Закрыть" data-action="close">×</button></div>
      <div class="sheet-body">
        <p class="price-note">Вставьте закупочные цены. Список обрабатывается на устройстве. После закрытия окна он не сохраняется.</p>
        <label>Дата и время исходного прайса, мск<input type="datetime-local" id="manualTime" required></label>
        <label>Одна модель на строку<textarea id="manualList" autocapitalize="off" spellcheck="false" maxlength="400000" placeholder="Категория: Телефоны&#10;iPhone 17 Pro 256 Black — 105 000 ₽ ✅&#10;Samsung S26 256 Black — 84 000 ₽ 🚗"></textarea></label>
        <p class="price-note">✅ У поставщика · 🚗 Под заказ. Без отметки наличие уточняется.</p>
        <div role="alert" id="manualError"></div>
      </div>
      <div class="price-bottom"><button class="btn" data-action="send">Проверить и выбрать наценку</button></div>`;
    const previous=document.body.style.overflow;
    let next;
    dialog.onclose=()=>{
      document.body.style.overflow=previous;
      dialog.remove();
      if (next) show(next);
    };
    dialog.querySelector("[data-action=close]").onclick=()=>dialog.close();
    dialog.querySelector("[data-action=send]").onclick=()=>{
      try {
        next=manualRows(dialog.querySelector("#manualList").value, dialog.querySelector("#manualTime").value+":00+03:00");
        dialog.close();
      } catch(error) { dialog.querySelector("#manualError").textContent=error.message; }
    };
    document.body.append(dialog);
    dialog.showModal();
    document.body.style.overflow="hidden";
  }

  function show(data, initial={}) {
    if (!data?.ok) throw Error("Нет данных");
    const owner = data.basis === "purchase";
    const manual = data.basis === "manual";
    const sheet = document.createElement("dialog");
    sheet.className="price-sheet";
    sheet.setAttribute("aria-label",data.basis==="shelf"?"Прайс моей витрины":"Прайс новой техники");
    sheet.innerHTML=`<div class="price-top"><h2>Прайс</h2>${owner||manual?`<button data-action="manual">Свой прайс</button>`:""}<button data-action="close" aria-label="Закрыть">×</button></div>
      <div class="sheet-body">
        <p class="price-note" id="basis"></p>
        <div class="price-fields">
          <label>Категория<select id="pcat"><option value="">Все модели</option></select></label>
          <label>Наличие<select id="pstock"><option value="">Любое</option><option value="kaluga">В Калуге</option><option value="supplier">У поставщика</option><option value="preorder">Под заказ</option><option value="expected">Ожидается</option><option value="ask">Уточнить наличие</option></select></label>
        </div>
        <input id="pquery" type="search" aria-label="Найти модель" placeholder="Например, 17 Pro 256">
        ${owner||manual?`<b>Наценка на единицу, ₽</b>
        <div class="price-marks">${markups.map(v=>`<button aria-label="${v?"Плюс "+v+" ₽":"Без наценки"}" data-amount="${v}">${v?"+"+v:"0 ₽"}</button>`).join("")}</div>`:""}
        <label class="price-check"><input id="pchannel" type="checkbox">Добавить ссылку на канал MAX</label>
        <div class="price-info"><b id="pcount"></b><small id="pexcluded"></small></div>
        <div class="price-type" role="group" aria-label="Формат отправки"><button data-mode="card">Карточка</button><button data-mode="pdf">PDF</button><button data-mode="text">Текст</button></div>
        <div id="ppager"><button data-action="prev" aria-label="Предыдущая часть">‹</button><span id="ppage"></span><button data-action="next" aria-label="Следующая часть">›</button></div>
        <canvas id="pvisual" aria-label="Предпросмотр прайса" role="img"></canvas>
        <textarea readonly aria-label="Сообщение для отправки" id="ptext"></textarea>
        <label class="price-check" id="pguard" hidden><input type="checkbox" id="pconfirm">Разрешаю передачу цен закупки без наценки</label>
        <details><summary>Другие форматы</summary>
          <div class="price-files"><button data-action="txt">Скачать TXT</button><button data-action="csv">Скачать CSV</button></div>
          <button data-action="file" hidden>Поделиться всем прайсом в TXT</button>
        </details>
      </div>
      <div class="price-bottom"><small id="pnote" role="status"></small><div class="price-files"><button data-action="copy">Копировать</button><button data-action="send">Поделиться</button></div></div>`;
    const find = id => sheet.querySelector("#"+id);
    const action = id => sheet.querySelector('[data-action="'+id+'"]');
    find("basis").textContent = data.basis==="shelf" ? data.brand+" · цены вашей витрины." : owner ? "От закупки · Только для владельца." : manual ? "От введённых вами цен." : "Цены как в каталоге. В PDF войдёт вся подборка.";
    if (initial.applied?.length) find("basis").textContent += " Фильтры каталога · "+initial.applied.join(" · ");
    try {
      action("file").hidden = !navigator.share || !navigator.canShare?.({files:[new File(["1"],"price.txt",{type:"text/plain"})]});
    } catch { action("file").hidden = true; }
    const present = new Set(data.rows.map(row=>row.category));
    if(data.basis==="shelf"){
      find("pstock").replaceChildren(new Option("На витрине",""));
      find("pquery").placeholder="Найти по названию";
    }
    if (initial.category) {
      present.add(initial.category);
      if (!data.categories.some(c=>c.id===initial.category)) find("pcat").add(new Option(initial.category,initial.category));
    }
    data.categories.filter(c=>present.has(c.id)).forEach(c=>find("pcat").add(new Option(c.title,c.id)));
    if (present.has(initial.category)) find("pcat").value=initial.category;
    find("pquery").value = initial.q || "";
    find("pstock").value = initial.stock || "";
    find("pchannel").checked=initial.channel ?? !(manual||owner||data.basis==="shelf");
    let amount = (owner || manual) ? 3000 : 0, page=0, result;
    let mode=globalThis.PriceCards ? "card":"text", rendered=0, prepared=null, parts=[];
    const filename = () => "Market-Pro-"+new Date(Date.now()+10800000).toISOString().slice(0,10);
    const expired = () => Date.now()>=result.expires || (data.fetchedAt && Date.now()-data.fetchedAt>5*60000);
    const warn = () => {find("pnote").textContent="Обновите прайс. Время проверки истекло.";};
    const refresh = () => {
      result = build(data,{markup:amount, q:find("pquery").value,category:find("pcat").value,stock:find("pstock").value,channel:find("pchannel").checked});
      page=0;
      find("pconfirm").checked=false;
      find("pguard").hidden=!(owner||manual)||amount!==0;
      sheet.querySelectorAll("[data-amount]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.amount)===amount));
      find("pcount").textContent=fmt(result.count)+" поз.";
      find("pexcluded").textContent=data.excluded ? "По всей выборке исключено "+fmt(data.excluded) : "Только с ценой";
      find("pnote").textContent="";
      showPage();
    };
    async function showPage() {
      const generation=++rendered;
      const locked=!find("pguard").hidden&&!find("pconfirm").checked;
      const empty=!result.count||locked;
      const visual=mode!=="text"&&!empty;
      const pdf=mode==="pdf";
      parts=visual ? PriceCards.parts(result,pdf) : result.pages;
      page=Math.min(page,Math.max(0,parts.length-1));
      prepared=null;
      sheet.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.mode===mode));
      find("pvisual").hidden=true;
      find("ptext").hidden=visual;
      find("ptext").value=locked?"Подтвердите показ закупочных цен ниже.":result.pages[page]||"Нет свежих цен по выбранным условиям.";
      find("ptext").scrollTop=0;
      find("ppager").hidden=empty||parts.length<2;
      find("ppage").textContent=`${pdf?"Лист":visual?"Карточка":"Часть"} ${page+1} из ${parts.length}`;
      action("prev").disabled=!page;
      action("next").disabled=page>=parts.length-1;
      action("copy").textContent=visual ? (pdf?"Скачать PDF":"Скачать JPG"):"Копировать";
      action("send").textContent=visual ? (pdf?"Весь PDF":"Отправить") : result.pages.length>1?"Отправить часть":"Поделиться";
      for (const op of ["copy","send","txt","csv","file"]) action(op).disabled=empty;
      if (!visual) return;
      action("send").disabled=action("copy").disabled=true;
      try {
        const canvas=find("pvisual");
        await PriceCards.preview(canvas,result,parts,page,pdf,()=>generation===rendered);
        if (generation!==rendered) return;
        canvas.hidden=false;
        const file=pdf ? null : await PriceCards.imageFile(canvas,filename()+"-"+(page+1));
        if(generation!==rendered) return;
        prepared=file;
        action("send").disabled=action("copy").disabled=false;
      } catch {
        if (generation!==rendered) return;
        mode="text";page=0;find("pnote").textContent="Предпросмотр недоступен. Отправьте текст.";showPage();
      }
    }
    sheet.oninput=e=>{if(e.target.id==="pconfirm")showPage();else if(e.target.id!=="ptext")refresh()};
    sheet.onclick=async e=>{
      const btn=e.target.closest("button");
      if(!btn||btn.disabled)return;
      if(btn.dataset.mode){mode=btn.dataset.mode;page=0;find("pnote").textContent="";return showPage()}
      if(btn.hasAttribute("data-amount")){amount=Number(btn.dataset.amount);return refresh()}
      const op=btn.dataset.action;
      if(op==="close" || op==="manual")return sheet.close(op);
      if(op==="prev"||op==="next"){page+=op==="prev"?-1:1;find("pnote").textContent="";return showPage()}
      if(expired()) return warn();
      if(!result.count || (!find("pguard").hidden&&!find("pconfirm").checked))return;
      const text=result.pages[page];
      try {
        const name=filename();
        if (mode!=="text" && ["send","copy"].includes(op)) {
          const generation=rendered;
          if (!prepared && mode==="pdf") {
            action("send").disabled=action("copy").disabled=true;
            const update=i=>{
              if (sheet.isConnected && rendered===generation && !expired()) {
                find("pnote").textContent=`Готовим PDF · ${i} из ${parts.length}`;
                return true;
              }
              return false;
            };
            const pdf=await PriceCards.pdfFile(result,parts,name,update);
            if(!sheet.isConnected || generation!==rendered)return;
            action("send").disabled=action("copy").disabled=false;
            if(expired() || !pdf) return warn();
            prepared=pdf;
            find("pnote").textContent="";
            if(op==="send" && navigator.canShare?.({files:[pdf]})){
              find("pnote").textContent="PDF готов. Нажмите «Отправить PDF» и выберите чат.";
              action("send").textContent="Отправить PDF";
              return;
            }
          }
          if (prepared) {
            if (op==="send" && navigator.canShare?.({files:[prepared]})){
              await navigator.share({files:[prepared]});
              find("pnote").textContent="";return;
            }
            PriceCards.save(prepared);
            find("pnote").textContent="Прикрепите сохранённый файл в MAX.";
          }
          return;
        }
        if(op==="txt"||op==="csv")return download(name+"."+op,op==="txt"?result.text:result.csv);
        if(op==="file"){
          const file=new File(["\ufeff",result.text],name+".txt",{type:"text/plain"});
          try { await navigator.share({files:[file]}); }
          catch (err) {
            if (err.name!=="AbortError") find("pnote").textContent="Скачайте TXT и прикрепите его в чате.";
          }
          return;
        }
        const outcome=op==="send"?await share(text):await navigator.clipboard.writeText(text).then(()=>"copied");
        find("pnote").textContent=outcome==="copied"?"Скопировано. Вставьте в нужный чат.":"";
      } catch(error) {
        if (error.name==="AbortError") return;
        if (mode!=="text" && ["send","copy"].includes(op)) {
          action("send").disabled=action("copy").disabled=false;
          find("pnote").textContent="Скачайте файл или выберите «Текст» для отправки в MAX.";
          return;
        }
        find("ptext").focus();find("ptext").select();
        find("pnote").textContent="Текст выделен. Выберите «Копировать».";
      }
    };
    const previous=document.body.style.overflow;
    sheet.onclose=()=>{rendered++;document.body.style.overflow=previous;sheet.remove();if(sheet.returnValue==="manual")ownList()};
    document.body.append(sheet);
    refresh();
    sheet.showModal();
    document.body.style.overflow="hidden";
    return sheet;
  }
  globalThis.MarketPrices=Object.freeze({build,show,share,date,title,markups,channel,manualRows,ownList});
})();
