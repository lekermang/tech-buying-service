const Danel=(()=>{
  const path="/api/danel/manage";
  const date=value=>value?new Date(value).toLocaleString("ru-RU",{timeZone:"Europe/Moscow",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" мск":"ещё нет";
  const btn=(key,text,primary=false)=>`<button class="btn${primary?"":" ghost"}" type="button" data-danel="${key}">${text}</button>`;
  function panel(){
    return `<section class="card dn-sync"><div class="dn-caption">Новая техника · Только для владельца</div>
      <h3>Прайс DanEL</h3><div class="dn-body" aria-live="polite">
      <p>Цены и наличие из Telegram. К каждой входящей цене прибавляется 3 000 ₽.</p>
      ${btn("status","Подключение и статус")}</div></section>`;
  }
  async function handle(button,api) {
    const body=button.closest(".dn-body"), action=button.dataset.danel;
    if(action==="revoke"&&!confirm("Отключить загрузку и отменить все коды? Загруженные товары сохранятся."))return;
    if(action==="replace"&&!confirm("После ввода нового кода прежнее устройство отключится. Продолжить?"))return;
    button.disabled=true;
    try {
      const d=await api(path,action==="status"?{}:{method:"POST",body:JSON.stringify({action:action==="replace"?"issue":action})});
      if(!d.ok)throw Error();
      const last=d.last, saved=d.lastApplied, web=d.client==="web";
      const recent=d.checkedAt && Date.now()-Date.parse(d.checkedAt)<35*60000 && Date.parse(d.checkedAt)>=Date.parse(d.connectedAt);
      const live=d.connected && recent && (last?.applied || last?.same);
      const status=web&&d.connected?(d.checkedAt?"Браузер подключён":"Браузер подключён · ждём прайс"):!d.connected?"Компьютер не подключён":!d.checkedAt?"Ждём первую проверку":!recent?"Нет связи с программой":!live?"Нет свежего прайса":last.rejected || last.partial?"Обновлено частично":"Связь установлена";
      body.innerHTML=`<strong class="dn-state ${live?"dn-live":""}">${status}</strong>
        <p>Прайс на витрине · ${date(d.publishedAt)}<br>Проверка с ${web?"браузера":"ПК"} · ${date(d.checkedAt)}</p>
        ${saved?`<p>Последняя загрузка · ${date(saved.at)}<br>Строк ${saved.rows} · Новых ${saved.added} · Изменений ${saved.changed} · Снято ${saved.removed}</p>`:""}
        ${last?`<p>Разделов без изменений · ${last.same}<br>Устаревших · ${last.expired} · С ошибками · ${last.rejected}</p>`:""}
        ${d.code?`<div class="dn-code"><small>Одноразовый код до ${date(d.expiresAt)}</small>
        <b>${d.code.match(/.{4}/g).join(" ")}</b>Введите в программе на своём ПК. Не пересылайте код.</div>`:""}
        <p>${web?"Время прайса меняется после получения новой публикации.":"Проверка каждые 15 минут, пока программа запущена."} Через ${d.staleHours} ч без свежих данных цена и наличие требуют уточнения.</p>
        ${btn("status","Обновить статус")}${!d.connected?btn("issue",d.expiresAt?"Новый код":"Получить код для ПК",true):btn("replace","Сменить устройство")}
        ${d.connected||d.expiresAt?btn("revoke",d.connected?"Отключить устройство":"Отменить код"):""}`;
      if(d.code){
        const code=body.querySelector(".dn-code");
        setTimeout(()=>code.remove(), Math.min(600000,Math.max(1,Date.parse(d.expiresAt)-Date.now())));
      }
    } catch {body.innerHTML=`<p>Проверьте интернет и войдите как владелец.</p>${btn("status","Повторить")}`;}
    finally {button.disabled=false;}
  }
  return {panel,handle};
})();
