const cache = new Map();

const CATEGORY_FALLBACK = {
  "iphone-11-14": "/assets/cat-apple-vivid.jpg",
  "iphone-15": "/assets/cat-apple-vivid.jpg",
  "iphone-16": "/assets/cat-apple-vivid.jpg",
  "iphone-17": "/assets/cat-apple-vivid.jpg",
  "iphone-18": "/assets/cat-apple-vivid.jpg",
  "iphone-duo": "/assets/cat-apple-vivid.jpg",
  ipad: "/assets/cat-ipad-vivid.jpg",
  "android-tablets": "/assets/cat-tablets.jpg",
  macbook: "/assets/cat-mac-vivid.jpg",
  "mac-mini": "/assets/cat-macmini-vivid.jpg",
  imac: "/assets/cat-mac-vivid.jpg",
  "mac-studio": "/assets/cat-mac-vivid.jpg",
  "apple-watch": "/assets/cat-watch-vivid.jpg",
  smartwatches: "/assets/cat-watch-vivid.jpg",
  garmin: "/assets/cat-watch-vivid.jpg",
  airpods: "/assets/cat-airpods-vivid.jpg",
  headphones: "/assets/cat-headphones-vivid.jpg",
  "apple-pencil": "/assets/cat-pencil-vivid.jpg",
  airtag: "/assets/cat-airtag-vivid.jpg",
  "apple-accessories": "/assets/cat-accessories-vivid.jpg",
  "samsung-s": "/assets/cat-android-vivid.jpg",
  "samsung-z": "/assets/cat-fold-vivid.jpg",
  "samsung-a": "/assets/cat-android-vivid.jpg",
  "samsung-m": "/assets/cat-android-vivid.jpg",
  xiaomi: "/assets/cat-android-vivid.jpg",
  redmi: "/assets/cat-android-vivid.jpg",
  poco: "/assets/cat-android-vivid.jpg",
  honor: "/assets/cat-android-vivid.jpg",
  huawei: "/assets/cat-android-vivid.jpg",
  pixel: "/assets/cat-android-vivid.jpg",
  nothing: "/assets/cat-android-vivid.jpg",
  oneplus: "/assets/cat-android-vivid.jpg",
  realme: "/assets/cat-android-vivid.jpg",
  zte: "/assets/cat-android-vivid.jpg",
  nubia: "/assets/cat-android-vivid.jpg",
  redmagic: "/assets/cat-android-vivid.jpg",
  dyson: "/assets/cat-dyson-vivid.jpg",
  playstation: "/assets/cat-consoles-vivid.jpg",
  xbox: "/assets/cat-consoles-vivid.jpg",
  nintendo: "/assets/cat-consoles-vivid.jpg",
  "steam-deck": "/assets/cat-consoles-vivid.jpg",
  jbl: "/assets/cat-speaker-vivid.jpg",
  marshall: "/assets/cat-speaker-vivid.jpg",
  "yandex-stations": "/assets/cat-speaker-vivid.jpg",
  "action-cameras": "/assets/cat-camera-vivid.jpg",
  dji: "/assets/cat-camera-vivid.jpg",
  lego: "/assets/cat-lego-vivid.jpg",
  other: "/assets/cat-other-vivid.jpg",
};

function fallbackFor(item) {
  return CATEGORY_FALLBACK[String(item?.category || "")] || "/assets/cat-other-vivid.jpg";
}

export function categoryCoverPath(category, productId = "") {
  if (productId) return `/retail-photo/${productId}`;
  return fallbackFor({ category });
}

export function publicPhotoPath(item) {
  if (item?.photos?.[0]) return item.photos[0];
  if (item?.photoSource) return `/retail-photo/${item.id}`;
  return fallbackFor(item);
}

export function photoIdFromSource(photoSource) {
  return (String(photoSource || "").match(/appledysonphoto\/(\d+)/) || [])[1] || "";
}

export async function resolveTelegramPhoto(photoSource, photoDir = "") {
  const url = String(photoSource || "");
  const id = photoIdFromSource(url);
  if (!id) return null;
  if (cache.has(id)) return cache.get(id);
  if (photoDir) {
    for (const ext of ["jpg", "jpeg", "webp", "png"]) {
      try {
        const file = `${photoDir}/${id}.${ext}`.replaceAll("\\", "/");
        const { readFile } = await import("node:fs/promises");
        const buf = await readFile(file);
        const packed = { buf, type: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg" };
        cache.set(id, packed);
        return packed;
      } catch {
        /* next extension */
      }
    }
  }
  try {
    const page = await fetch(`https://t.me/appledysonphoto/${id}`, { signal: AbortSignal.timeout(4500), headers: { "user-agent": "Mozilla/5.0 MARKET-PRO" } });
    if (!page.ok) return null;
    const html = await page.text();
    const image = (html.match(/property="og:image" content="([^"]+)"/) || [])[1] || (html.match(/https:\/\/cdn\d*\.telesco\.pe\/file\/[^"' ]+/) || [])[0];
    if (!image || !/^https:\/\//.test(image)) return null;
    const file = await fetch(image, { signal: AbortSignal.timeout(4500) });
    if (!file.ok) return null;
    const buf = Buffer.from(await file.arrayBuffer());
    const type = file.headers.get("content-type") || "image/jpeg";
    if (!/^image\/(?:png|webp|jpeg|jpg)(?:;|$)/i.test(type)) return null;
    const packed = { buf, type };
    cache.set(id, packed);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    return packed;
  } catch {
    return null;
  }
}

export function photoMatchReport(products = []) {
  const list = Object.values(products);
  return {
    matched: list.filter((item) => item.photoSource || item.photos?.length).length,
    unmatched: list.filter((item) => !item.photoSource && !item.photos?.length).map((item) => ({ id: item.id, title: item.title })),
    note: "Покупателю отдаётся локальный путь. Ссылки поставщика в публичный каталог не попадают.",
  };
}

export { fallbackFor };
