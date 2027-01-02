import {parseBulletin} from "./danel-batch.js?v=0.9.39";
const el=id=>document.getElementById(id);
const fmt=at=>at?new Date(at).toLocaleString("ru-RU",{timeZone:"Europe/Moscow",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})+" мск":"нет данных";
let batch,check,busy=false;
async function api(op,payload={},code="") {
  const res=await fetch("/api/danel/web/"+op,{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",
    headers:{"content-type":"application/json","x-market-browser":"danel",...(code?{"x-market-token":code}:{})},
    body:JSON.stringify(payload)});
  if(res.status===401)throw Error("Проверьте код или подключение браузера.");
  if(res.status===409)throw Error("Данные изменились. Сверьте прайс повторно.");
  if(!res.ok)throw Error("Сервер не подтвердил операцию. Проверьте подключение и статус витрины.");
  return res.json();
}
async function run(fn){
  if(busy)return;
  busy=true;
  el("error").textContent="";
  for(const key of ["activate","preview","apply","file"])el(key).disabled=true;
  try {await fn();}
  catch(e){el("error").textContent=e.message;}
  finally{
    busy=false;
    for(const key of ["activate","apply","file"])el(key).disabled=false;
    el("preview").disabled=!batch;
  }
}
async function status(){
  const s=await api("status");
  el("pairing").hidden=s.connected;
  el("upload").hidden=!s.connected;
  el("state").textContent=s.connected?"Браузер подключён · Прайс на витрине "+fmt(s.publishedAt):"Для загрузки требуется код владельца";
  return s.connected;
}
el("activate").onclick=()=>run(async()=>{
  const code=el("code").value.replace(/[ -]/g,"").toUpperCase();
  el("code").value="";
  if(!/^[A-F0-9]{16}$/.test(code))throw Error("Проверьте 16 символов кода.");
  await api("pair",{},code);
  if(!await status())throw Error("Не удалось сохранить подключение в браузере.");
});
el("file").onchange=()=>run(async()=>{
  batch=null;check=null;el("report").hidden=true;el("fileInfo").textContent="";
  const file=el("file").files[0];
  if(!file || file.size>1800000)throw Error("Выберите JSON до 1,8 МБ.");
  let data;
  try{data=JSON.parse(await file.text());}catch{throw Error("Не удалось прочитать файл JSON.");}
  batch=parseBulletin(data);
  const {groups,rows,empty,priced,ask,supplier,preorder,gone}=batch;
  el("fileInfo").textContent=[fmt(Math.max(...groups.map(g=>g.at))*1000),groups.length+" разделов",rows+" позиций",
    priced+" с ценой",ask+" уточнить",supplier+" у поставщика",preorder+" под заказ",gone+" снято",
    empty.length?"Пустые разделы пропущены · "+empty.join(", "):""].filter(Boolean).join(" · ");
});
function render(r){
  el("report").hidden=false;
  el("heading").textContent=r.committed?"Витрина обновлена":r.ready?"Можно обновить":r.same&&!r.applied&&!r.rejected&&!r.expired?"Прайс уже загружен":"Нужна проверка";
  el("metrics").replaceChildren();
  for(const [key,title] of Object.entries({rows:"Строк",added:"Новых",changed:"Изменений",removed:"Снято",applied:"Разделов",same:"Без изменений",rejected:"Отклонено",expired:"Устарело",largeChanges:"Скачков более 25%",partial:"Без снятия пропусков"})){
    const card=document.createElement("div"),n=document.createElement("b");
    n.textContent=r[key];card.append(n,title);el("metrics").append(card);
  }
  el("note").textContent=[r.committed?"Дата прайса · "+fmt(r.publishedAt):"На витрине пока ничего не изменилось.",
    r.partial?"В сильно сократившихся разделах пропущенные позиции останутся без цены до подтверждения.":"",
    r.conflicts?.length?"Проверьте разделы · "+r.conflicts.join(", "):""].filter(Boolean).join(" ");
  check=r.ready&&!r.committed?r.check:null;
  el("apply").hidden=!check;
}
el("preview").onclick=()=>run(async()=>{
  check=null;el("report").hidden=true;
  const r=await api("preview",{groups:batch.groups});
  render(r);
});
el("apply").onclick=()=>run(async()=>{
  if(!check)return;
  const old=check;check=null;el("apply").hidden=true;
  const r=await api("apply",{groups:batch.groups,check:old});
  render(r);
  await status();
});
run(status);
