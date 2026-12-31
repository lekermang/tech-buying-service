export function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/^[\s,.:!?-]+|[\s,.:!?-]+$/g, "")
    .replace(/^(?:атом|atom)[\s,.:!-]+/, "")
    .replace(/^пожалуйста[ ,]+|[ ,]+пожалуйста$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function quickAnswer(text: string) {
  const t = normalize(text);
  if (!t) return null;
  if (/^(привет|здравствуй|здравствуйте|добрый день|добрый вечер|доброе утро|хай)$/.test(t))
    return "На связи. Чем помочь?";
  if (/^(ты тут|ты здесь|ты на связи|слышишь меня|работаешь|на связи)$/.test(t))
    return "Да, я на связи. Чем помочь?";
  if (/^(как дела|как ты)$/.test(t)) return "На связи, готов помочь. Что нужно?";
  if (
    t.length < 56 &&
    /(сколько длится оценка|как долго оценка|оценка сколько|за сколько оцените|время оценки)/.test(t)
  )
    return "Оценка обычно занимает около 15 минут.";
  if (t.length < 48 && /(оценка бесплатн|бесплатная оценка|диагностика бесплатн)/.test(t))
    return "Оценка бесплатная, обычно около 15 минут.";
  if (t.length < 42 && /(где вы|ваш адрес|как доехать|куда приехать|какие филиалы|адреса)/.test(t))
    return "Мы в Калуге: Кирова 11 и Кирова 7/47. Работаем круглосуточно.";
  if (t.length < 42 && /(какой телефон|номер телефона|как позвонить|ваш номер)/.test(t))
    return "Звоните +7 992 999-03-33. Работаем круглосуточно.";
  if (t.length < 42 && /(когда платите|когда деньги|когда выплата|выплата когда)/.test(t))
    return "Выплата в день обращения, после оценки.";
  return null;
}

export function spokenReply(answer: string, question: string) {
  const text = answer.trim();
  if (!text) return text;
  if (/подробн|расскажи|почему|как устроен|по шагам|список/.test(normalize(question))) return text;
  const parts = text.split(/(?<=[.!?…])\s+/).filter(Boolean);
  return parts.slice(0, 2).join(" ") || text;
}

export function pathKey(input: string) {
  try {
    return (
      decodeURIComponent(input.split(/[?#]/)[0])
        .toLowerCase()
        .replace(/[/\\]+/g, "/")
        .replace(/\/+$/, "") || "/"
    );
  } catch {
    return "/unknown";
  }
}
export function scopeFor(input: string) {
  const section = pathKey(input).split("/")[1];
  return section === "staff"
    ? "staff"
    : [
          "admin",
          "platform",
          "app",
          "ii",
          "business",
          "cabinet",
          "client",
          "transfer",
          "p",
          "investor",
          "owner",
          "partner",
          "repair-status",
          "safe-deals",
          "qr",
          "tools-sync",
          "act",
          "unknown",
        ].includes(section)
      ? "private:" + section
      : "public";
}

const places: Record<string, string> = {
  "/": "Главная",
  "/catalog": "Каталог техники",
  "/ocenka": "Оценка техники",
  "/repair": "Ремонт",
  "/tools": "Инструменты",
  "/topgold": "Золото",
  "/apple": "Техника Apple",
  "/atom": "Атом",
  "/reliseii": "ИИ-студия",
  "/ii": "ИИ-студия",
  "/blog": "Блог",
  "/repair-discount": "Скидка на ремонт",
  "/unlock": "Разблокировка",
  "/skupka-antikvariata": "Антиквариат",
  "/vykup-avto": "Выкуп авто",
  "/kupim-uchastok": "Покупка участков",
  "/vykup-spectehniki": "Выкуп спецтехники",
  "/prajs": "Запрос прайса",
  "/requisites": "Реквизиты",
  "/skupka-iphone-kaluga": "Скупка iPhone",
  "/cena-zolota-kaluga": "Цена золота",
  "/skupka-zolota-kaluga": "Скупка золота",
};
export function place(input: string) {
  const key = pathKey(input);
  if (scopeFor(key) !== "public") return scopeFor(key) === "staff" ? "Рабочий кабинет" : "Личный раздел";
  return places[key] || places["/" + key.split("/")[1]] || "Скупка24";
}

export type Intent =
  | { kind: "stop" }
  | { kind: "scroll"; direction: "top" | "bottom" | "up" | "down" }
  | { kind: "route"; to: string }
  | { kind: "search"; query: string }
  | { kind: "shop"; view: "stock" | "sell" | "buy" | "labels" }
  | { kind: "staff"; tab: string }
  | { kind: "urgent" }
  | { kind: "closeLeads" };
const destinations: Record<string, string> = {
  главная: "/",
  главную: "/",
  "главную страницу": "/",
  каталог: "/catalog",
  "каталог техники": "/catalog",
  оценку: "/ocenka",
  оценщик: "/ocenka",
  "оценку техники": "/ocenka",
  ремонт: "/repair",
  "ремонт техники": "/repair",
  золото: "/TopGold",
  "цену золота": "/cena-zolota-kaluga",
  инструменты: "/tools",
  контакты: "/#contacts",
  обмен: "/#tradein",
  блог: "/blog",
  антиквариат: "/skupka-antikvariata",
  "технику apple": "/Apple",
  прайс: "/prajs",
  атома: "/atom",
  "чат с атомом": "/atom",
  "редактор фото": "/atom",
  мастерскую: "/atom",
};
const staffTabs: Record<string, string> = {
  заявки: "leads",
  "панель заявок": "leads",
  "мой день": "myday",
  ремонт: "repair",
  ремонты: "repair",
  зарплату: "salary",
  запросы: "wanttobuy",
  клиентов: "clients",
  клиенты: "clients",
  скупку: "smartlombard",
  чат: "chat",
  авито: "avitopro",
  аналитику: "analytics",
  финансы: "finance",
  трафик: "visitors",
  золото: "gold",
  сотрудников: "employees",
  функции: "functions",
  акции: "promo",
  развитие: "growth",
};

export function intentFor(input: string, staff = false, studio = false): Intent | null {
  const t = normalize(input);
  if (
    /^(?:заверши разговор|закончи разговор|выключись|отключись|отключи микрофон|заверши диалог|выключи микрофон)$/.test(
      t,
    )
  )
    return { kind: "stop" };
  const scroll =
    /^(?:(?:прокрути|пролистай|листай|прокрути страницу) )?(вверх|вниз|в начало|в конец|наверх)$/.exec(t);
  if (scroll)
    return {
      kind: "scroll",
      direction:
        scroll[1] === "вверх"
          ? "up"
          : scroll[1] === "вниз"
            ? "down"
            : scroll[1] === "в конец"
              ? "bottom"
              : "top",
    };
  if (staff && /^(?:закрой заявки|закрой панель заявок)$/.test(t)) return { kind: "closeLeads" };
  if (!staff) {
    const query = /^(?:найди в каталоге|поищи в каталоге|покажи в каталоге) (.{1,80})$/.exec(t);
    if (query) return { kind: "search", query: query[1] };
  }
  const target = /^(?:открой раздел|открой|покажи|перейди (?:на|в)) (.+)$/.exec(t)?.[1];
  if (!target) return null;
  if (staff) {
    if (target === "склад") return { kind: "shop", view: "stock" };
    if (target === "продажи") return { kind: "shop", view: "sell" };
    if (target === "прием товара" || target === "новый прием") return { kind: "shop", view: "buy" };
    if (target === "ценники") return { kind: "shop", view: "labels" };
    if (target === "срочные ремонты" || target === "срочный ремонт") return { kind: "urgent" };
    return Object.prototype.hasOwnProperty.call(staffTabs, target)
      ? { kind: "staff", tab: staffTabs[target] }
      : null;
  }
  if (studio && ["ии студию", "ии-студию", "студию", "ии"].includes(target))
    return { kind: "route", to: "/reliseii/app" };
  if (studio && ["витрину студии", "витрину ии"].includes(target)) return { kind: "route", to: "/reliseii" };
  return Object.prototype.hasOwnProperty.call(destinations, target)
    ? { kind: "route", to: destinations[target] }
    : null;
}

type Product = {
  brand: string;
  model: string;
  storage: string | null;
  color: string | null;
  price: number | null;
  availability: "in_stock" | "on_order";
};
export function shownPrices(items: Product[], markup: number) {
  return items.slice(0, 6).map((i) => ({
    name: [i.brand, i.model, i.storage, i.color].filter(Boolean).join(" ").slice(0, 120),
    price: i.price && Number.isFinite(i.price + markup) ? i.price + markup : null,
    availability: i.availability === "in_stock" ? "в наличии" : "под заказ",
  }));
}
