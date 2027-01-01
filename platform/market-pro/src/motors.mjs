// Public car cards and private, two-party requests. Never retain a complete VIN.
import { makeId, nowIso } from "./ids.mjs";
import { notify, notifyOwner } from "./notify.mjs";
const segments = new Set(["car","parts","donor","wheels","tools","bike","truck","service"]);
const normalize = x => String(x??"").normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\p{Cc}/gu," ").trim().replace(/\s+/g," ");
const fail = (code,message) => ({ok:false,code,message});
const idPattern= /(?:^|[^A-Z0-9])[A-HJ-NPR-Z0-9](?:[ -]?[A-HJ-NPR-Z0-9]){16}(?![A-Z0-9])/i;
export function blockedMessage(value) {
  const clean=normalize(value).toLowerCase().replace(/[\u3002\uff61]/g,".").replace(/\s*(?:\[\.\]|\(\.\)|\.)\s*/gu,(x)=>x.includes(".")?".":x);
  const links=/(?:[a-z][a-z0-9+.-]*:\/\/|https?\s*:|www\.|(?:^|[^\p{L}\d])@[\p{L}\d_]{2,}|[\p{L}\d_-]+\.(?:ru|рф|su|com|net|org|io|me|biz|top|app|link|site|click|online|xyz|shop|pro|cc|info|vk|club|by|kz|us|ru\.com|[a-z]{2,22})(?![\p{L}\d])|[\p{L}\d_.-]+@[\p{L}\d-]+\.)/iu;
  if (links.test(clean) || /(?:^|\s)(?:https?|t\.me|wa\.me|vk\.com|www)\s*[:/]/i.test(clean)) return "link";
  if (/(?:подпи(?:шись|шитесь|сывайся|сывайтесь) на|заходи(?:те)? (?:на|в) (?:наш|мой|канал|группу)|вступай(?:те)? в (?:наш|чат|группу|канал)|промо[- ]?код|реферал[а-яё]* (?:код|ссылк)|заработ[а-яё]* (?:без вложений|на дому)|пиши(?:те)? в (?:лс|личк)|размещ[а-яё]* реклам|накрутка подписчиков|предлага[ею][мт]? (?:свои )?услуги|срочн[а-яё]* набор в команду)/iu.test(clean)) return "promo";
  if (/(?:^|[^\dA-Za-z])(?:\+?[78][\s().-]*)?(?:9\d{2}|\(?[348]\d\d\)?)[\s().-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}(?!\d)/u.test(clean) || /(?:^|\s)(?:ул\.|улица|проспект|пр-т|переулок|пер\.|шоссе|бульвар|встретимся у|встреча по адресу)\s*[а-яёa-z0-9-]+(?:\s+[а-яё-]+)?[ ,]+(?:д\.?\s*)?\d/iu.test(clean)) return "contact";
  if (idPattern.test(clean)) return "vin";
  return "";
}

export function asMotorDraft(extras,description,city) {
  const input = extras.motor;
  if (!input || !segments.has(input.kind)) return fail("motor","Выберите раздел авто.");
  const text=normalize(description);
  const fields={make:42,model:52,year:4,km:7,article:35,spec:72,prefix:8};
  const m={kind:input.kind};
  if(!normalize(city))return fail("city","Укажите город.");
  for(const [key,len] of Object.entries(fields)){
    const v=normalize(input[key]);
    if (v.length>len || /[<>]/.test(v) || blockedMessage(v)) return fail("field","Проверьте характеристики. Не указывайте контакты, ссылки или полный VIN.");
    if (v) m[key]=v;
  }
  if(m.prefix && !/^[A-HJ-NPR-Z0-9]{8}$/i.test(m.prefix)) return fail("prefix","Допустимы только первые 8 знаков VIN без I, O и Q.");
  if(m.prefix)m.prefix=m.prefix.toUpperCase();
  if (m.year && (!/^\d{4}$/.test(m.year)||+m.year<1886||+m.year>new Date().getUTCFullYear()+1))return fail("year","Проверьте год выпуска.");
  if (m.km && !/^\d{1,7}$/.test(m.km))return fail("km","Введите пробег цифрами в километрах.");
  if(["car","bike","truck","donor"].includes(m.kind)&&(!m.make||!m.model||!m.year))return fail("vehicle","Укажите марку, модель и год выпуска.");
  if(m.article && !/^[\p{L}\p{N}][\p{L}\p{N}\- ./_]{1,34}$/u.test(m.article))return fail("article","Проверьте артикул детали.");
  const price=Number(String(extras.price??"").replace(/\s/g,""));
  if(!Number.isSafeInteger(price)||price<100||price>999999999)return fail("price","Цена должна быть от 100 до 999 999 999 ₽.");
  if(!text||text.length>500||!extras.photos?.length)return fail("motor","Добавьте фото и короткое описание до 500 символов.");
  const details=[text,city,extras.condition,extras.defects,extras.kit].map(normalize);
  if(details.some(s=>blockedMessage(s)||/[<>]/.test(s))||details.slice(1).some(s=>s.length>120))return fail("private","Контакты, адреса, VIN, ссылки и реклама не допускаются.");
  const model=[m.make,m.model,m.year].filter(Boolean).join(" ");
  const title=[model,text.slice(0,100),m.article].filter(Boolean).join(" · ");
  if(blockedMessage(title))return fail("private","Проверьте данные объявления.");
  return {ok:true, fields:{title,raw:text,model,category:"auto",city:details[1],condition:details[2],defects:details[3],kit:details[4],
    price,motor:m,source:"auto",missing:[],photos:extras.photos,qty:1,intent:"sell"}};
}

export function motorFeed(items){
  return items.filter(x=>x.category==="auto" && x.motor && segments.has(x.motor.kind) && !x.example && x.status==="exchange" && x.inStock!==false)
    .map(x=>({id:x.id,title:x.title,price:x.price,city:x.city,condition:x.condition,number:x.number,motor:x.motor,photo:Boolean(x.photos?.[0])}));
}

// A call for advice is never a listing. Fixed subjects, no phone, address or documents.
export function privateDesk(state,user,owner,input,now=Date.now()){
  const denied=()=>fail("auth","Откройте личный кабинет в MAX.");
  if(!owner&&(!user?.maxUserId||user.status!=="active"))return denied();
  const topics={jewelry:"Ювелирные изделия",vehicle:"Авто и запчасти",electronics:"Техника",other:"Другой вопрос"};
  const mine=(state.inquiries||[]).filter(r=>owner||r.userId===user.id);
  const view=r=>({id:r.id,topic:topics[r.topic],text:r.text,reply:r.reply,at:r.at});
  if(!input)return {ok:true,owner,items:mine.map(view)};
  const text=normalize(input.text);
  if (!text||text.length>450||blockedMessage(text)||/[<>]/.test(text)||/(?:\d[ -]?){12}/.test(text))
    return fail("text","До 450 символов. Без ссылок, адресов, номеров телефонов и документов.");
  if(owner){
    const row=mine.find(r=>r.id===input.id);
    if(!row||row.reply)return fail("closed","Обращение уже закрыто или не найдено.");
    row.reply=text;
    notify(state,row.userId,"inquiry","Владелец ответил. Откройте «Чаты» → «Вопрос владельцу».", {id:row.id});
    return {ok:true,item:view(row)};
  }
  if(typeof input.topic!=="string"||!Object.hasOwn(topics,input.topic)||input.consent!==true)return fail("consent","Выберите тему и подтвердите отправку владельцу.");
  if(mine.filter(t=>now-Date.parse(t.at)<86400000).length>=5)return fail("limit","Можно отправить до пяти вопросов за сутки.");
  if(mine.some(t=>t.text===text&&t.topic===input.topic&&!t.reply))return fail("duplicate","Вопрос уже передан владельцу.");
  const row={id:makeId("ask"),userId:user.id,at:nowIso(now),text,reply:"",topic:input.topic};
  (state.inquiries ||= []).unshift(row);
  notifyOwner(state,"inquiry","Новый вопрос. Откройте MARKET PRO → Чаты → Вопросы клиентов.",{id:row.id});
  return {ok:true,item:view(row)};
}
