const FLAG_REGION = {
  "🇪🇺": "EU",
  "🇺🇸": "US",
  "🇨🇳": "CN",
  "🇷🇺": "RU",
  "🇭🇰": "HK",
  "🇯🇵": "JP",
  "🇰🇷": "KR",
  "🇦🇪": "AE",
  "🇮🇳": "IN",
  "🇬🇧": "GB",
  "🇨🇦": "CA",
  "🇸🇬": "SG",
  "🇦🇺": "AU",
  "🇰🇿": "KZ",
  "🇲🇾": "MY",
  "🇨🇱": "CL",
  "🇵🇦": "PA",
  "🇹🇭": "TH",
  "🇻🇳": "VN",
  "🇳🇿": "NZ",
};

const COLORS = [
  "natural titanium", "black titanium", "white titanium", "desert titanium", "blue titanium",
  "space gray", "space black", "sky blue", "icyblue", "jetblack", "midnight", "starlight",
  "ultramarine", "graphite", "silver", "gold", "black", "white", "blue", "green", "pink",
  "purple", "yellow", "red", "orange", "teal", "cream", "gray", "grey", "violet", "mint",
  "natural", "desert", "obsidian", "porcelain", "hazel", "rose", "coral",
  "fuchsia", "nickel", "copper", "strawberry", "topaz", "ceramic", "kanzan", "vinca",
];

export function decodeHtml(text) {
  return String(text || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(strong|code|div|p)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&laquo;/g, "«")
    .replace(/&raquo;/g, "»")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractPhotoLinks(html) {
  return [...String(html || "").matchAll(/https:\/\/t\.me\/appledysonphoto\/(\d+)/g)].map((match) => match[0]);
}

function regionFrom(line) {
  for (const [flag, code] of Object.entries(FLAG_REGION)) {
    if (line.includes(flag)) return code;
  }
  return "";
}

function stockFrom(line) {
  if (line.includes("✅")) return "supplier";
  if (line.includes("🚗")) return "preorder";
  if (/уточняйте/i.test(line)) return "ask";
  return "ask";
}

function parseMoney(line) {
  if (/цен[уы]\s+уточняйте/i.test(line)) return { supplierPrice: null, askPrice: true };
  const dual = [...String(line).matchAll(/\s[-—]\s*(\d[\d\s]{2,})\s*\/\s*(\d[\d\s]{2,})/g)].at(-1);
  if (dual) return { supplierPrice: Number(dual[1].replace(/\s/g, "")), askPrice: false };
  const single = [...String(line).matchAll(/\s[-—]\s*(\d[\d\s]{2,})(?=\s*(?:✅|🚗|$))/g)].at(-1);
  if (single) return { supplierPrice: Number(single[1].replace(/\s/g, "")), askPrice: false };
  return { supplierPrice: null, askPrice: /уточняйте/i.test(line) };
}

function splitTitle(cleaned) {
  const ask = cleaned.match(/^(.*?)\s+[-—]\s+цен[уы]\s+уточняйте/i);
  if (ask) return ask[1].trim();
  const priced = cleaned.match(/^(.*)\s+[-—]\s+\d[\d\s\/]*$/);
  if (priced) return priced[1].trim();
  return cleaned.replace(/\s+[-—]\s+(цен[уы]\s+уточняйте|\d[\d\s\/]*).*$/i, "").trim();
}

function detectSim(text, category) {
  const hay = `${text} ${category}`.toLowerCase();
  if (/2\s*sim|dual/.test(hay)) return "2sim";
  if (/nano\s*sim\s*\+\s*esim|sim\s*\+\s*esim/.test(hay)) return "nano+esim";
  if (/\besim\b/.test(hay) && !/sim\s*\+\s*esim/.test(hay)) return "esim";
  if (/wi-?fi/.test(hay)) return "wifi";
  if (/lte|cellular/.test(hay)) return "lte";
  return "";
}

function detectMemory(text) {
  const ramStorage = text.match(/\b(\d+)\s*\/\s*(\d+)\s*(tb|gb)?/i);
  if (ramStorage) {
    const storage = Number(ramStorage[2]);
    const unit = (ramStorage[3] || "gb").toLowerCase();
    return { ram: `${ramStorage[1]}GB`, storage: unit === "tb" ? `${storage}TB` : `${storage}GB` };
  }
  const storage = text.match(/\b(\d+)\s*(tb|gb)\b/i);
  if (storage) return { ram: "", storage: `${storage[1]}${storage[2].toUpperCase()}` };
  const bare = text.match(/\b(64|128|256|512|1024)\b/);
  if (bare) return { ram: "", storage: `${bare[1]}GB` };
  if (/\b1\s*tb\b/i.test(text)) return { ram: "", storage: "1TB" };
  if (/\b2\s*tb\b/i.test(text)) return { ram: "", storage: "2TB" };
  return { ram: "", storage: "" };
}

function detectColor(text) {
  const lower = text.toLowerCase();
  return COLORS.find((color) => lower.includes(color)) || "";
}

function detectKit(text) {
  const kit = [];
  if (/без кейса/i.test(text)) kit.push("без кейса");
  if (/с кейсом/i.test(text)) kit.push("с кейсом");
  if (/с диффузором/i.test(text)) kit.push("с диффузором");
  if (/sport band/i.test(text)) kit.push("Sport Band");
  if (/sport loop/i.test(text)) kit.push("Sport Loop");
  return kit.join(", ");
}

function detectBrand(text, category) {
  const title = String(text || "").toLowerCase();
  const cat = String(category || "").toLowerCase();
  const pick = (hay) => {
    if (/iphone|ipad|macbook|airpods|apple|airtag|imac|mac mini|mac studio|earpods|pencil/.test(hay)) return "Apple";
    if (/samsung|galaxy|\bs2[4-9]\b|buds|galaxy watch/.test(hay) && !/apple watch/.test(hay)) return "Samsung";
    if (/poco/.test(hay)) return "POCO";
    if (/redmi/.test(hay)) return "Redmi";
    if (/xiaomi/.test(hay)) return "Xiaomi";
    if (/honor/.test(hay)) return "Honor";
    if (/huawei/.test(hay)) return "Huawei";
    if (/pixel/.test(hay)) return "Google";
    if (/sony/.test(hay)) return "Sony";
    if (/realme/.test(hay)) return "Realme";
    if (/oneplus/.test(hay)) return "OnePlus";
    if (/nothing/.test(hay)) return "Nothing";
    if (/dyson/.test(hay)) return "Dyson";
    if (/garmin/.test(hay)) return "Garmin";
    if (/playstation|ps5|\bps\b/.test(hay)) return "Sony";
    if (/xbox/.test(hay)) return "Microsoft";
    if (/nintendo|switch/.test(hay)) return "Nintendo";
    if (/steam deck/.test(hay)) return "Valve";
    if (/jbl/.test(hay)) return "JBL";
    if (/marshall/.test(hay)) return "Marshall";
    if (/beats/.test(hay)) return "Beats";
    if (/яндекс/.test(hay)) return "Яндекс";
    if (/gopro/.test(hay)) return "GoPro";
    if (/dji/.test(hay)) return "DJI";
    if (/oculus|quest/.test(hay)) return "Meta";
    return "";
  };
  return pick(title) || pick(cat);
}

function mapFromText(hay, category = "") {
  const cat = String(category || "").toLowerCase();
  const iphoneCat = /iphone/.test(cat);
  if (/pitaka|чехол|стекло|кабель|power adapter|magsafe|аксессуар|magic mouse|magic keyboard/.test(hay)) return "apple-accessories";
  if (/iphone 18/.test(hay) || (iphoneCat && (/\b18 pro\b/.test(hay) || /^18 pro\b|^18 \d{3}/.test(hay)))) return "iphone-18";
  if (/iphone duo/.test(hay) || (iphoneCat && /^duo /.test(hay))) return "iphone-duo";
  if (/iphone 17|iphone air/.test(hay) || (iphoneCat && (/\b17 pro\b|\b17 air\b|\b17e\b/.test(hay) || /^17 /.test(hay) || /^air /.test(hay)))) return "iphone-17";
  if (/iphone duo/.test(hay) || (iphoneCat && /^duo /.test(hay))) return "iphone-duo";
  if (/iphone 16/.test(hay) || (iphoneCat && (/\b16e\b|\b16 plus\b|\b16 pro\b/.test(hay) || /^16e\b|^16 plus\b|^16 pro\b|^16 \d{3}/.test(hay)))) return "iphone-16";
  if (/iphone 15/.test(hay) || (iphoneCat && (/\b15 plus\b|\b15 pro\b/.test(hay) || /^15 \d{3}|^15 plus\b|^15 pro\b/.test(hay)))) return "iphone-15";
  if (/iphone 1[1-4]/.test(hay) || (iphoneCat && /^1[1-4] \d{3}/.test(hay))) return "iphone-11-14";
  if (/ipad/.test(hay)) return "ipad";
  if (/pencil/.test(hay) && !/pencilvac|dyson/.test(hay)) return "apple-pencil";
  if (/macbook|\bmb air\b|\bmb pro\b/.test(hay)) return "macbook";
  if (/imac/.test(hay)) return "imac";
  if (/mac mini/.test(hay)) return "mac-mini";
  if (/mac studio/.test(hay)) return "mac-studio";
  if (/apple watch|\bse2\b|\bse3\b/.test(hay) || (/apple watch/.test(String(category || "").toLowerCase()) && /watch|se2|se3|ultra|s9|s10|s11|s12/.test(hay))) return "apple-watch";
  if (/airpods|earpods/.test(hay)) return "airpods";
  if (/airtag/.test(hay)) return "airtag";
  if (/apple tv/.test(hay)) return "apple-tv";
  if (/кабель|mouse|аксессуар/.test(hay)) return "apple-accessories";
  if (/z fold|z flip|galaxy z/.test(hay)) return "samsung-z";
  if (/\bs2[4-9]\b|galaxy s|s24|s25|s26/.test(hay)) return "samsung-s";
  if (/galaxy a|\ba[0-9]{2}\b/.test(hay)) return "samsung-a";
  if (/galaxy m|\bm[0-9]{2}\b/.test(hay)) return "samsung-m";
  if (/poco/.test(hay)) return "poco";
  if (/redmi/.test(hay) && /pad/.test(hay)) return "android-tablets";
  if (/redmi/.test(hay)) return "redmi";
  if (/xiaomi/.test(hay) && /pad/.test(hay)) return "android-tablets";
  if (/xiaomi/.test(hay)) return "xiaomi";
  if (/honor/.test(hay)) return "honor";
  if (/huawei/.test(hay)) return "huawei";
  if (/pixel/.test(hay)) return "pixel";
  if (/nothing/.test(hay)) return "nothing";
  if (/oneplus/.test(hay)) return "oneplus";
  if (/realme/.test(hay)) return "realme";
  if (/redmagic/.test(hay)) return "redmagic";
  if (/nubia/.test(hay)) return "nubia";
  if (/\bzte\b/.test(hay)) return "zte";
  if (/dyson|pencilvac/.test(hay)) return "dyson";
  if (/garmin/.test(hay)) return "garmin";
  if (/lego/.test(hay)) return "lego";
  if (/ps5|playstation/.test(hay)) return "playstation";
  if (/xbox/.test(hay)) return "xbox";
  if (/nintendo|switch/.test(hay)) return "nintendo";
  if (/steam deck/.test(hay)) return "steam-deck";
  if (/gopro|instax|quest/.test(hay)) return "action-cameras";
  if (/dji/.test(hay)) return "dji";
  if (/jbl/.test(hay)) return "jbl";
  if (/marshall/.test(hay)) return "marshall";
  if (/beats/.test(hay)) return "headphones";
  if (/яндекс станц/.test(hay)) return "yandex-stations";
  if (/buds|наушник|wh-1000/.test(hay)) return "headphones";
  if (/watch/.test(hay)) return "smartwatches";
  if (/pad|планшет|tab /.test(hay)) return "android-tablets";
  return "";
}

export function mapRetailCategory(category, title) {
  const cat = String(category || "").toLowerCase();
  const hay = String(title || "").toLowerCase();
  if (/наушник/.test(cat)) {
    if (/airpods|earpods/.test(hay)) return "airpods";
    if (/\bjbl\b/.test(hay)) return "jbl";
    if (/marshall/.test(hay)) return "marshall";
    return "headphones";
  }
  if (/смарт.?час/.test(cat) && !/apple watch/.test(cat)) {
    if (/garmin/.test(hay)) return "garmin";
    return "smartwatches";
  }
  if (/колонк/.test(cat)) {
    if (/яндекс/.test(hay)) return "yandex-stations";
    if (/\bjbl\b/.test(hay)) return "jbl";
    if (/marshall/.test(hay)) return "marshall";
    return "other";
  }
  if (/планшет/.test(cat)) return "android-tablets";
  if (/lego/.test(cat) || /lego/.test(hay)) return "lego";
  if (/dyson/.test(cat)) return "dyson";
  if (/garmin/.test(cat)) return "garmin";
  return mapFromText(hay, category) || mapFromText(`${cat} ${hay}`, category) || "other";
}

export function categoryFamily(category) {
  const value = String(category || "").toLowerCase();
  if (/iphone 18/.test(value)) return "iphone-18";
  if (/iphone duo|duo/.test(value) && /iphone|duo/.test(value)) return "iphone-duo";
  if (/iphone 17|iphone air/.test(value)) return "iphone-17";
  if (/iphone 16/.test(value)) return "iphone-16";
  if (/iphone 15/.test(value)) return "iphone-15";
  if (/iphone 11|iphone 12|iphone 13|iphone 14/.test(value)) return "iphone-11-14";
  if (/xiaomi|redmi/.test(value)) return "xiaomi-family";
  if (/poco/.test(value)) return "poco-family";
  if (/realme|oneplus|nothing|zte|nubia|redmagic/.test(value)) return "android-other-family";
  if (/андроид/.test(value)) return "android-phones-family";
  if (/honor|pixel|huawei/.test(value)) return "honor-family";
  if (/samsung s/.test(value)) return "samsung-s-family";
  if (/samsung a/.test(value) || value.trim() === "samsung") return "samsung-a-family";
  if (/смарт.?час|galaxy watch/.test(value)) return "smartwatches";
  if (/наушник|buds/.test(value)) return "headphones";
  if (/dyson/.test(value)) return "dyson";
  if (/garmin/.test(value)) return "garmin";
  if (/lego/.test(value)) return "lego";
  if (/sony|xbox|gopro|playstation|игровые консоли/.test(value)) return "console-family";
  if (/камер/.test(value)) return "cameras";
  if (/jbl|marshall|яндекс|beats|колонк/.test(value)) return "audio-family";
  if (/airpods|pitaka|аксессуар/.test(value)) return "airpods-accessories";
  if (/ipad/.test(value)) return "ipad";
  if (/macbook/.test(value)) return "macbook";
  if (/apple watch/.test(value)) return "apple-watch";
  return value.trim() || "other";
}

export function parsePriceLine(line, { category = "", section = "", photo = "", source = "danel", updatedAt = "" } = {}) {
  const raw = String(line || "").replace(/\s+/g, " ").trim()
    .replace(/\s*[—–]\s*(?=\d|цен)|\s+-\s*(?=\d|цен)|-\s+(?=цен)/gi, " - ")
    .replace(/(\d)\s*(?:₽|руб\.?)(?=\s*(?:✅|🚗|$))/ig, "$1");
  if (!raw || /^категория:/i.test(raw) || /актуальное наличие/i.test(raw)) return null;
  if (!/ [-—] |уточняйте/i.test(raw)) return null;
  const money = parseMoney(raw);
  const region = regionFrom(raw);
  const cleaned = raw
    .replace(/\p{Regional_Indicator}/gu, " ")
    .replace(/[✅🚗📸]/gu, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const title = splitTitle(cleaned);
  if (!title || title.length < 2) return null;
  const memory = detectMemory(title);
  const sim = detectSim(`${title} ${section}`, category);
  return {
    raw,
    category: mapRetailCategory(category, title),
    sourceCategory: category,
    section,
    brand: detectBrand(title, category) || detectBrand(`${section} ${title}`, category),
    model: title,
    title: [title, region].filter(Boolean).join(" · "),
    ram: memory.ram,
    storage: memory.storage,
    color: detectColor(title),
    region,
    sim,
    kit: detectKit(title),
    article: (title.match(/\b\d{3}-\d{5}-\d{2}\b/) || title.match(/\b[A-Z]{2,}[A-Z0-9]{2,}\b/) || title.match(/^\d{4,5}\b/) || [])[0] || "",
    supplierPrice: money.supplierPrice,
    askPrice: money.askPrice || money.supplierPrice == null,
    stock: money.askPrice && !raw.includes("🚗") && !raw.includes("✅") ? "ask" : stockFrom(raw),
    photoSource: photo,
    source,
    updatedAt,
  };
}

export function parsePriceMessage(html, meta = {}) {
  const raw = String(html || "");
  const text = decodeHtml(raw);
  const category = ((text.match(/Категория:\s*([^\n]+)/i) || [])[1] || meta.category || "").trim();
  const htmlLines = raw.split(/<br\s*\/?>/i);
  const items = [];
  let section = "";
  let photos = 0;
  for (const htmlLine of htmlLines) {
    const photo = extractPhotoLinks(htmlLine)[0] || "";
    const line = decodeHtml(htmlLine).replace(/\s+/g, " ").trim();
    if (!line || /^категория:/i.test(line) || /актуальное наличие/i.test(line)) continue;
    if (/^(✅|🚗)/.test(line) && !/\s+[-—–]|уточняйте/i.test(line)) continue;
    const parsed = parsePriceLine(line, {
      category,
      section,
      photo,
      source: meta.source || "danel",
      updatedAt: meta.updatedAt || "",
    });
    if (parsed) {
      if (parsed.photoSource) photos += 1;
      items.push(parsed);
      continue;
    }
    if (line.length < 80 && !/\d{4,}/.test(line)) section = line;
  }
  return { category, items, photos, updatedAt: meta.updatedAt || "" };
}

export function productKey(item) {
  return [item.brand, item.model, item.storage, item.ram, item.color, item.region, item.sim, item.kit]
    .map((part) => String(part || "").trim().toLowerCase())
    .join("|");
}
