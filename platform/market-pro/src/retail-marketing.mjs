import { listRetailCatalog, RETAIL_CATEGORIES } from "./retail.mjs";
import { qrSvg } from "./qr.mjs";

export function retailMarketingKit(state, publicBaseUrl = "") {
  const base = String(publicBaseUrl || "").replace(/\/$/, "");
  const catalog = listRetailCatalog(state, { priced:"1" }, true);
  const categories = RETAIL_CATEGORIES.map((cat) => {
    const count = catalog.categories.find((item) => item.id === cat.id)?.count || 0;
    return {
      id: cat.id,
      title: cat.title,
      count,
      url: `${base}/?startapp=shop_${cat.id}`,
      filled: count > 0,
    };
  }).filter((item) => item.filled);
  const products = catalog.items.slice(0, 12).map((item) => ({
    id: item.id,
    title: item.title,
    price: item.retailPrice,
    stock: item.stockLabel,
    url: `${base}/?startapp=item_${item.id}`,
    qr: qrSvg(`${base}/?startapp=item_${item.id}`),
  }));
  const inStock = catalog.items.filter(item => item.stock === "supplier");
  return {
    ok: true,
    budgetRub: 0,
    city: "Калуга",
    landing: `${base}/kaluga`,
    catalog: `${base}/?startapp=shop`,
    categories,
    products,
    inStock: inStock.map((item) => ({ id: item.id, title: item.title, price: item.retailPrice })),
    priceList: catalog.items.filter((item) => item.retailPrice).map((item) => `${item.title} — ${item.retailPrice} ₽`),
    note: "Автопубликации только в разрешённых каналах. Закупочные цены в материалы не входят.",
  };
}
