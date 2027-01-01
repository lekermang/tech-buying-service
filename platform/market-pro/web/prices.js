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
    return clean(prefix + p.title + (p.sim && !p.title.toLowerCase().includes(p.sim.toLowerCase()) ? " · " + p.sim : ""));
  };
  function csvCell(value) {
    const cell = clean(value);
    return '"' + (/^[=+@-]/.test(cell) ? "'" : "") + cell.replaceAll('"','""') + '"';
  }
  function build(data, options = {}, now = Date.now()) {
    const amount = options.markup ?? 0;
    if (!markups.includes(amount)) throw new Error("Наценка не поддерживается");
    const names = new Map(data.categories.map(p=>[p.id, p.title]));
    const words = clean(options.q).toLowerCase().split(" ");
    const rows = data.rows.filter(p => Number.isSafeInteger(p.base) && p.base > 0 && Date.parse(p.validUntil) > now
      && (!options.category || p.category === options.category) && (!options.stock || p.stock === options.stock)
      && words.every(w => `${title(p)} ${p.category?.startsWith("iphone-") ? "" : names.get(p.category) || ""} ${p.storage || ""} ${p.brand || ""} ${p.color || ""} ${p.category}`.toLowerCase().includes(w)));
    const header = "Новая техника · Калуга\nПрайс от " + date(new Date(now).toISOString())
      + (data.latestAt ? "\nПоследнее обновление · "+date(data.latestAt) : "");
    const footer = "Цену и наличие подтвердим перед заказом." + (options.channel ? "\nНовые поступления в MAX\n"+channel : "");
    const csv = ["Категория;Модель;Наличие;Цена (руб.);Обновление (мск)"];
    const pages = [];
    let lines = [], group;
    for (const p of rows) {
      const price = p.base + amount;
      const name = title(p);
      const cat = names.get(p.category) || "Техника";
      const label = { supplier:"У поставщика", kaluga:"В Калуге", preorder:"Под заказ", expected:"Ожидается" }[p.stock] || "Наличие уточняется";
      const line = `${name} — ${fmt(price)} ₽ · ${label}`;
      if (lines.join("\n").length + line.length + cat.length > 3000) {
        pages.push(lines.join("\n"));
        lines = [];
        group = null;
      }
      if (group !== cat) lines.push((lines.length ? "\n" : "") + cat);
      group = cat;
      lines.push(line);
      csv.push([csvCell(cat), csvCell(name), csvCell(label), price, csvCell(date(p.updatedAt))].join(";"));
    }
    if (lines.length) pages.push(lines.join("\n"));
    return { count: rows.length, csv: csv.join("\r\n"), text: [header,...pages,footer].join("\n\n"),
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
  function ownList(source="plain") {
    const dialog=document.createElement("dialog");
    dialog.className="price-sheet";
    dialog.setAttribute("aria-label","Собрать свой прайс");
    dialog.innerHTML=`<div class="price-top"><h2>Свой прайс</h2><button aria-label="Закрыть" data-action="close">×</button></div>
      <div class="sheet-body">
        <label>Источник<select id="priceSource"><option value="plain">Обычный прайс</option><option value="telegram">Telegram · DanEL</option><option value="vk">Публикация из VK</option></select></label>
        <p class="price-note" id="tgHelp" hidden>В DanEL скопируйте сообщение с заголовком «Категория» целиком. Вставьте ниже и укажите дату сообщения. Можно выбрать result.json одной группы из Telegram Desktop.</p>
        <p class="price-note">Прайс обрабатывается на устройстве. Цены в магазине не изменятся.</p>
        <label class="price-note">Файл TXT или JSON из Telegram или VK<input type="file" id="priceFile" accept=".txt,.json,text/plain,application/json"></label>
        <label id="vkChoice" hidden>Выберите публикацию<select id="vkPost"></select></label>
        <label>Дата и время исходного прайса, мск<input type="datetime-local" id="manualTime" required></label>
        <label>Текст сообщения<textarea id="manualList" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="400000" placeholder="Категория: Телефоны&#10;iPhone 17 Pro 256 Black — 105 000 ₽ ✅&#10;Samsung S26 256 Black — 84 000 ₽ 🚗"></textarea></label>
        <p class="price-note">✅ У поставщика · 🚗 Под заказ. Без отметки наличие уточняется.</p>
        <div role="alert" id="manualError"></div>
      </div>
      <div class="price-bottom"><button class="btn" data-action="send">Проверить и выбрать наценку</button></div>`;
    const previous=document.body.style.overflow;
    const field=id=>dialog.querySelector("#"+id);
    const format=field("priceSource");
    const hint=()=>{
      const tg=format.value==="telegram";
      field("tgHelp").hidden=!tg;
      dialog.querySelector("h2").textContent=tg?"Прайс из Telegram":"Свой прайс";
    };
    format.value=source===true?"vk":source==="telegram"?"telegram":"plain";
    format.onchange=hint;
    hint();
    field("manualList").oninput=()=>{
      if(format.value==="plain"&&/актуальное наличие и цены/i.test(field("manualList").value)){
        format.value="telegram";
        hint();
      }
    };
    let posts=[];
    function choose(){
      const rec=posts[field("vkPost").selectedIndex];
      if(!rec)return;
      field("manualList").value=rec.text;
      field("manualTime").value=new Date(Date.parse(rec.updatedAt)+10800000).toISOString().slice(0,16);
      format.value=rec.telegram?"telegram":"vk";
      hint();
    }
    field("vkPost").onchange=choose;
    field("priceFile").onchange=async e=>{
      const file=e.target.files[0];
      if(!file)return;
      field("manualError").textContent="";
      field("vkChoice").hidden=true;
      field("vkPost").replaceChildren();
      field("manualList").value=field("manualTime").value="";
      const send=dialog.querySelector("[data-action=send]");
      send.disabled=true;
      try{
        if(file.size>2000000)throw Error("Файл больше 2 МБ.");
        const raw=await file.text();
        if(/\.json$/i.test(file.name)){
          const json=JSON.parse(raw);
          posts=(json?.messages||json?.chats)?MarketDanEL.exported(json):MarketVK.exported(json);
          posts.forEach((post,i)=>field("vkPost").add(new Option((post.category?post.category+" · ":"")+date(post.updatedAt)+" · "+post.count+" поз.",String(i))));
          field("vkChoice").hidden=false;
          choose();
        }else{
          if(raw.length>400000)throw Error("Разделите прайс на несколько файлов.");
          field("manualList").value=raw;
          field("manualList").oninput();
        }
      }catch(err){
        field("manualError").textContent=err instanceof SyntaxError?"Проверьте формат JSON.":err.message;
      }finally{send.disabled=false; e.target.value=""}
    };
    let next;
    dialog.onclose=()=>{
      document.body.style.overflow=previous;
      dialog.remove();
      if (next) show(next);
    };
    dialog.querySelector("[data-action=close]").onclick=()=>dialog.close();
    dialog.querySelector("[data-action=send]").onclick=()=>{
      try {
        let text=field("manualList").value;
        if(format.value==="telegram"){
          text=MarketDanEL.priceText(text);
        }else if(format.value==="vk"){
          const parsed=MarketVK.postText(text);
          text=parsed.text.split("\n").filter(line=>!/Цену уточняйте/i.test(line)).join("\n");
          if(!parsed.count||!text)throw Error("В публикации нет цен для отправки.");
        }
        next=manualRows(text,field("manualTime").value+":00+03:00");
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
    sheet.setAttribute("aria-label","Прайс новой техники");
    sheet.innerHTML=`<div class="price-top"><h2>Прайс</h2><button data-action="manual">Свой прайс</button><button data-action="close" aria-label="Закрыть">×</button></div>
      <div class="sheet-body">
        <p class="price-note" id="basis"></p>
        <div class="price-fields">
          <label>Категория<select id="pcat"><option value="">Все модели</option></select></label>
          <label>Наличие<select id="pstock"><option value="">Любое</option><option value="kaluga">В Калуге</option><option value="supplier">У поставщика</option><option value="preorder">Под заказ</option><option value="expected">Ожидается</option><option value="ask">Уточнить наличие</option></select></label>
        </div>
        <input id="pquery" type="search" aria-label="Найти модель" placeholder="Например, 17 Pro 256">
        <b>Наценка на единицу, ₽</b>
        <div class="price-marks">${markups.map(v=>`<button aria-label="${v?"Плюс "+v+" ₽":"Без наценки"}" data-amount="${v}">${v?"+"+v:"0 ₽"}</button>`).join("")}</div>
        <label class="price-check"><input id="pchannel" type="checkbox">Добавить ссылку на канал MAX</label>
        <div class="price-info"><b id="pcount"></b><small id="pexcluded"></small></div>
        <div id="ppager"><button data-action="prev" aria-label="Предыдущая часть">‹</button><span id="ppage"></span><button data-action="next" aria-label="Следующая часть">›</button></div>
        <textarea readonly aria-label="Сообщение для отправки" id="ptext"></textarea>
        <label class="price-check" id="pguard" hidden><input type="checkbox" id="pconfirm">Разрешаю передачу цен закупки без наценки</label>
        <div class="price-files"><button data-action="txt">Скачать TXT</button><button data-action="csv">Скачать CSV</button></div>
        <button data-action="file" hidden>Поделиться всем прайсом в TXT</button>
      </div>
      <div class="price-bottom"><small id="pnote" role="status"></small><div class="price-files"><button data-action="copy">Копировать</button><button data-action="send">Поделиться</button></div></div>`;
    const find = id => sheet.querySelector("#"+id);
    const action = id => sheet.querySelector('[data-action="'+id+'"]');
    find("basis").textContent = (owner ? "От закупки · Только для владельца." : data.basis==="manual" ? "От введённых вами цен." : "От розничной цены. Наценка добавляется сверху.") + " Цены витрины не изменятся.";
    if (initial.applied?.length) find("basis").textContent += " Фильтры каталога · "+initial.applied.join(" · ");
    try {
      action("file").hidden = !navigator.share || !navigator.canShare?.({files:[new File(["1"],"price.txt",{type:"text/plain"})]});
    } catch { action("file").hidden = true; }
    const present = new Set(data.rows.map(row=>row.category));
    if (initial.category) {
      present.add(initial.category);
      if (!data.categories.some(c=>c.id===initial.category)) find("pcat").add(new Option(initial.category,initial.category));
    }
    data.categories.filter(c=>present.has(c.id)).forEach(c=>find("pcat").add(new Option(c.title,c.id)));
    if (present.has(initial.category)) find("pcat").value=initial.category;
    find("pquery").value = initial.q || "";
    find("pstock").value = initial.stock || "";
    find("pchannel").checked=Boolean(initial.channel);
    let amount = (owner || manual) ? 3000 : 0, page=0, result;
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
    function showPage() {
      const locked=!find("pguard").hidden&&!find("pconfirm").checked;
      find("ptext").value=locked?"Подтвердите показ закупочных цен ниже.":result.pages[page]||"Нет свежих цен по выбранным условиям.";
      find("ptext").scrollTop=0;
      find("ppager").hidden=locked||result.pages.length<2;
      find("ppage").textContent=`Часть ${page+1} из ${result.pages.length}`;
      action("prev").disabled=!page;
      action("next").disabled=page>=result.pages.length-1;
      action("send").textContent=result.pages.length>1?"Отправить часть":"Поделиться";
      for (const op of ["copy","send","txt","csv","file"]) action(op).disabled=!result.count||locked;
    }
    sheet.oninput=e=>{if(e.target.id==="pconfirm")showPage();else if(e.target.id!=="ptext")refresh()};
    sheet.onclick=async e=>{
      const btn=e.target.closest("button");
      if(!btn||btn.disabled)return;
      if(btn.hasAttribute("data-amount")){amount=Number(btn.dataset.amount);return refresh()}
      const op=btn.dataset.action;
      if(op==="close" || op==="manual")return sheet.close(op);
      if(op==="prev"||op==="next"){page+=op==="prev"?-1:1;find("pnote").textContent="";return showPage()}
      if(Date.now()>=result.expires || (data.fetchedAt && Date.now()-data.fetchedAt>5*60000)){
        find("pnote").textContent="Обновите прайс. Время проверки истекло."; return;
      }
      if(!result.count || (!find("pguard").hidden&&!find("pconfirm").checked))return;
      const text=result.pages[page];
      try {
        const name = "Market-Pro-"+new Date(Date.now()+10800000).toISOString().slice(0,10);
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
      } catch {
        find("ptext").focus();find("ptext").select();
        find("pnote").textContent="Текст выделен. Выберите «Копировать».";
      }
    };
    const previous=document.body.style.overflow;
    sheet.onclose=()=>{document.body.style.overflow=previous;sheet.remove();if(sheet.returnValue==="manual")ownList()};
    document.body.append(sheet);
    refresh();
    sheet.showModal();
    document.body.style.overflow="hidden";
    return sheet;
  }
  globalThis.MarketPrices=Object.freeze({build,show,share,date,title,markups,channel,manualRows,ownList});
})();
