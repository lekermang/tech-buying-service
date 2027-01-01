import { createDraftFromText, confirmDrafts, invitePack, registerUser, sessionUser } from "./market.mjs";
import { sendMaxMessage } from "./maxapi.mjs";

const CHANNEL = "https://max.ru/id402810962699_biz";
const introduction = [
  "**Скупка24 · MARKET PRO**",
  "Смотрите цены на новую технику и условия получения в Калуге. В прайсе можно выбрать нужные модели.",
  "На бирже можно бесплатно выставить свою вещь или написать продавцу. Номер телефона скрыт.",
].join("\n\n");

export function marketKeyboard(baseUrl) {
  const app = (text,payload) => ({ type: "open_app", text, web_app: "id402810962699_bot", payload });
  const rows = [
    [app("Новая техника","shop"), app("Прайс","prices")],
    [app("Биржа","market"), app("Продать","sellers")],
    [app("Быстрый выкуп","auctions"),app("Следить за ценой","watches")],
    [app("Авто и запчасти","auto"),app("Оценить золото","gold")],
    [app("Вопрос владельцу","ask"),{type:"link",text:"Чат MARKET PRO",url:"https://max.ru/join/cLt5iEemYriST-4Nlqfsjr-vz2z8mVgGGm9n720K9tg"}],
    [app("Мой кабинет","profile"),app("Подписка","subscribe")],
    [app("Для бизнеса","pro"), { type: "link", text: "Канал MAX", url: CHANNEL }],
    [{ type: "callback", text: "Как разместить", payload: "mp:add" }, { type: "callback", text: "Условия PRO", payload: "mp:pay" }],
  ];
  if (baseUrl) rows.push([{ type: "link", text: "Открыть в браузере", url: baseUrl }]);
  rows.push([{ type: "callback", text: "Услуги Скупка24", payload: "menu:home" }]);
  return rows;
}

export async function handleMarketUpdate(state, update, { token, publicBaseUrl }) {
  const type = update.update_type || update.type || "";
  if (type === "message_callback" || type === "callback") {
    const payload = String(update.callback?.payload || "");
    const chatId = update.message?.recipient?.chat_id || update.chat_id || update.callback?.user?.user_id;
    const hints = {
      "mp:add": "Отправьте товар одним сообщением, например «Продам iPhone 13 128, 35000».",
      "mp:buy": "Откройте «Биржа» или командой /market.",
      "mp:shop": "Витрина открывается в приложении MARKET PRO.",
      "mp:pay": "Просмотр бесплатный. В «Подписке» выберите тариф и получите счёт. Переведите точную сумму и укажите номер операции в приложении. После сверки владелец откроет доступ. Автосписаний нет.",
      "menu:home": "В «Новой технике» можно оформить заявку, в разделе «Продать» — предложить свою вещь. Перейдите в чат по товару для обсуждения условий.",
    };
    if (Object.hasOwn(hints,payload) && chatId) {
      await sendMaxMessage(token, chatId, hints[payload], marketKeyboard(publicBaseUrl));
      return { handled: true };
    }
    return { handled: false };
  }
  if (type === "bot_started") {
    const payload = String(update.payload || "");
    if (["autosell","ask","desk","shop","prices","pro","sellers","buyers","suppliers","customers","profile","subscribe","auto","gold","auctions","watches","hot"].includes(payload) || payload.startsWith("ref_") || payload.startsWith("market") || payload.startsWith("mp_")) {
      const chatId = update.chat_id;
      await sendMaxMessage(
        token,
        chatId,
        introduction,
        marketKeyboard(publicBaseUrl),
      );
      return { handled: true, referralCode: payload.startsWith("ref_") ? payload.slice(4) : "" };
    }
  }
  const msg = update.message || update;
  const text = String(msg?.body?.text || msg?.text || "").trim();
  const sender = msg?.sender || msg?.from || {};
  const chatId = msg?.recipient?.chat_id || update.chat_id;
  const group = ["chat","channel","group"].includes(String(msg.recipient?.chat_type || "").toLowerCase());
  if (!text || sender.is_bot || (group && !text.startsWith("/"))) return { handled: false };
  const features={
    auctions:["Быстрый выкуп","Разместите товар с фото и стартовой ценой. Собирайте ставки пять минут. Решение о продаже остаётся за вами."],
    ask:["Вопрос владельцу","Напишите владельцу в личном кабинете. Обращение не появится в общем чате."],
    auto:["Авто и детали","Ищите по марке, модели и артикулу или разместите своё объявление."],
    gold:["Оценка украшений","Создайте закрытую заявку и получите предварительную оценку. Фото не публикуются на бирже."],
    watches:["Уведомления","В карточке новой техники задайте желаемую цену или подпишитесь на появление в наличии."],
    hot:["Подборка","Снижения цен и срочные предложения на бирже."],
  };
  const cmd=text.toLowerCase().replace(/^\//,"");
  const section=({выкуп:"auctions",торги:"auctions",авто:"auto",запчасти:"auto","вопрос владельцу":"ask",золото:"gold",уведомления:"watches",выгодное:"hot"})[cmd]||cmd;
  if(Object.hasOwn(features,section)){
    const [label,body]=features[section];
    await sendMaxMessage(token,chatId,body,[[{type:"open_app",text:label,web_app:"id402810962699_bot",payload:section}]]);
    return {handled:true};
  }
  if (/^(?:\/(?:prices?|price_list|прайс|shop|new)|прайс|новая техника)$/iu.test(text)) {
    await sendMaxMessage(token, chatId,
      "**Новая техника · Калуга**\n\nВ «Прайсе» выберите модели и поделитесь подборкой с ценами в виде открытки или PDF. В каталоге можно уточнить наличие и оставить заявку без предоплаты.",
      marketKeyboard(publicBaseUrl));
    return { handled: true };
  }
  if (/^(?:\/channel|канал)$/iu.test(text)) {
    await sendMaxMessage(token, chatId, "В канале MARKET PRO — подборки техники, прайсы и новые лоты.", [[{type:"link",text:"Посмотреть канал",url:CHANNEL}]]);
    return { handled: true };
  }
  if (/^\/(market|pro|биржа|start market|start prices|start shop)$/i.test(text) || text.toLowerCase() === "маркет") {
    await sendMaxMessage(token, chatId, introduction, marketKeyboard(publicBaseUrl));
    return { handled: true };
  }
  // Casual discussions and prices in a group must not open a personal sales draft.
  if (group) return { handled:false };
  if (/^(?:\/(?:profile|subscribe|pay)|подписка|личный кабинет|оплата)$/iu.test(text)) {
    await sendMaxMessage(token,chatId,"Товары можно смотреть бесплатно. В личном кабинете доступен срок подписки, счёт и статус перевода. Номер операции указывайте только внутри приложения.",marketKeyboard(publicBaseUrl));
    return {handled:true};
  }
  const looksLikeTrade = /продам|продаю|куплю|акб|\d{4,6}/i.test(text);
  if (!looksLikeTrade) return { handled: false };
  let user = Object.values(state.users).find((u) => u.maxUserId === Number(sender.user_id));
  if (!user) {
    const created = registerUser(state, {
      name: sender.name || sender.first_name || "Партнёр MAX",
      role: "reseller",
      maxUserId: sender.user_id,
      maxChatId: chatId,
    });
    user = created.user;
  }
  const draft = createDraftFromText(state, user, text, { source: "max" });
  if (!draft.ok) {
    await sendMaxMessage(token, chatId, draft.message);
    return { handled: true };
  }
  if (draft.want) {
    await sendMaxMessage(token, chatId, `Заявка создана: ${draft.want.query}. Найдено лотов: ${draft.matches.length}.`);
    return { handled: true };
  }
  const first = draft.drafts[0];
  const miss = first.missing?.length ? `\nНужно уточнить: ${first.missing.join(", ")}.` : "\nПодтвердите публикацию командой «да».";
  await sendMaxMessage(token, chatId, `Черновик: ${first.title}\nЦена: ${first.price || "не указана"} ₽${miss}\nХарактеристики не додумываются.`);
  return { handled: true, draftIds: draft.drafts.map((d) => d.id) };
}

export async function confirmLastDrafts(state, user, token, chatId) {
  const ids = Object.values(state.drafts).filter((d) => d.ownerId === user.id && d.status === "draft").map((d) => d.id);
  const result = confirmDrafts(state, user, ids, { priorityBuyout: true });
  if (token && chatId) {
    await sendMaxMessage(token, chatId, result.ok ? `Опубликовано лотов: ${result.listings.length}. Сначала 5 минут приоритет Скупка24, затем общая биржа.` : result.message);
  }
  return result;
}

export function marketInvite(state, user, publicBaseUrl) {
  return invitePack(state, user, publicBaseUrl);
}

export { sessionUser };
