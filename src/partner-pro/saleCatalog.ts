/** Manager-facing view. No supplier price, identity, supplier link, or internal margin. */
export type SaleAvailability = "supplier_stock"|"on_order"|"store_stock_confirmed";
export type SaleProduct = {
  catalogId:string; snapshotId:string; category:string; section?:string; title:string;
  minimumRub:number|null; approvedNew:boolean; published:boolean; quoteCurrent:boolean;
  availability:SaleAvailability; approvedImageUrl?:string|null; confirmedWarrantyLabel?:string|null;
};
export function salePreview(item:SaleProduct, askingRub:number) {
  if(!item.published||!item.approvedNew||!item.quoteCurrent||!Number.isSafeInteger(item.minimumRub)||item.minimumRub===null||item.minimumRub<=0
    ||!Number.isSafeInteger(askingRub)||askingRub<item.minimumRub)return null;
  return {minimumRub:item.minimumRub,customerRub:askingRub,partnerRub:askingRub-item.minimumRub};
}
export function availabilityLabel(value:SaleAvailability):string {
  if(value==="store_stock_confirmed")return "В магазине · наличие подтверждено";
  if(value==="supplier_stock")return "У поставщика · получение согласуем";
  return "Под заказ · срок подтвердим";
}
export function listingText(item:SaleProduct, askingRub:number):string|null {
  const view=salePreview(item,askingRub);
  if(!view||!item.title.trim())return null;
  const lines=[
    item.title+" — новый",
    "Цена: "+new Intl.NumberFormat("ru-RU").format(view.customerRub)+" ₽.",
    availabilityLabel(item.availability)+".",
    "Самовывоз: Скупка24, Калуга, ул. Кирова, 11. Дату и время получения согласуем заранее.",
    "Оформление и оплата в магазине.",
  ];
  if(item.confirmedWarrantyLabel?.trim())lines.push("Гарантия: "+item.confirmedWarrantyLabel+".");
  else lines.push("Условия гарантии и комплектность уточняются в магазине.");
  return lines.join("\n");
}
export function validPreferredTime(date:string,time:string,kalugaToday:string):boolean {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^[0-2]\d:[0-5]\d$/.test(time)||date<kalugaToday||Number(time.slice(0,2))>23)return false;
  const d=new Date(date+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date;
}
export type PickupReceipt={ code:string; productTitle:string; customerRub:number; requestedLabel:string; status:"awaiting_confirmation"|"confirmed"; confirmedLabel?:string };
export function pickupMessage(r:PickupReceipt):string|null {
  if(!/^[0-9]{4}$/.test(r.code)||!Number.isSafeInteger(r.customerRub)||r.customerRub<=0||!r.productTitle.trim()||!r.requestedLabel.trim())return null;
  if(r.status==="confirmed"&&!r.confirmedLabel?.trim())return null;
  const lines=[
    r.status==="confirmed"?"Получение подтверждено.":"Создали заявку на получение. Наличие и время ещё подтвердим.",
    r.productTitle+" · "+new Intl.NumberFormat("ru-RU").format(r.customerRub)+" ₽",
    (r.status==="confirmed"?"Время получения: "+r.confirmedLabel:"Желаемое время: "+r.requestedLabel)+" (Калуга).",
    "Код заявки: "+r.code+".",
    "Скупка24, ул. Кирова, 11. Маршрут: https://skypka24.com/visit",
    "Оплата и выдача в магазине. До подтверждения наличия не приезжайте."
  ];
  if(r.status==="confirmed")lines[lines.length-1]="Оплата и выдача в магазине. Если планы изменятся, напишите мне.";
  return lines.join("\n");
}
export type SaleCatalogQuery={page:number;pageSize:number;category:string;search:string};
export type SaleCatalogPage={query:SaleCatalogQuery;total:number;categories:readonly string[];items:readonly SaleProduct[];todayKaluga:string};
export type PickupDraft={catalogId:string;snapshotId:string;customerRub:number;preferredDate:string;preferredTime:string};
