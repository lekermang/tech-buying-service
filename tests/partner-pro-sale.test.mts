import {test} from "node:test";
import assert from "node:assert/strict";
import {salePreview,listingText,pickupMessage,validPreferredTime,type SaleProduct} from "../src/partner-pro/saleCatalog.ts";
const p:SaleProduct={catalogId:"sku",snapshotId:"v1",title:"Test phone 256 Black",category:"Phones",minimumRub:46100,published:true,approvedNew:true,quoteCurrent:true,availability:"on_order"};
test("manager sets price above minimum, receives entire difference",()=>assert.deepEqual(salePreview(p,49000),{minimumRub:46100,customerRub:49000,partnerRub:2900}));
test("below minimum, unknown, stale or not new prevented",()=>{
  for(const item of [{...p,minimumRub:null},{...p,quoteCurrent:false},{...p,published:false},{...p,approvedNew:false}])assert.equal(salePreview(item,49000),null);
  assert.equal(salePreview(p,46099),null);
});
test("listing exposes only customer price, not minimum or partner reward",()=>{
  const text=listingText(p,49000)!;
  assert.match(text,/49\s000/);
  assert.doesNotMatch(text,/46\s100|2\s900/);
  assert.match(text,/Под заказ/);
  assert.match(text,/Кирова, 11/);
});
test("supplier availability isn't physical store availability",()=>{
  const text=listingText({...p,availability:"supplier_stock"},49000)!;
  assert.match(text,/У поставщика/);
  assert.doesNotMatch(text,/В магазине · наличие подтверждено/);
});
test("valid pickup date/time",()=>{
  assert.equal(validPreferredTime("2026-12-22","15:30","2026-12-21"),true);
  assert.equal(validPreferredTime("2026-12-20","15:30","2026-12-21"),false);
  assert.equal(validPreferredTime("2026-02-31","15:30","2026-02-01"),false);
  assert.equal(validPreferredTime("2026-12-22","29:30","2026-12-21"),false);
});
test("unconfirmed pickup distinguished and leading zero retained",()=>{
  const result={code:"0041",productTitle:"Test phone",customerRub:49000,requestedLabel:"22.12 15:30",status:"awaiting_confirmation" as const};
  const text=pickupMessage(result)!;
  assert.match(text,/ещё подтвердим/);
  assert.match(text,/0041/);
  assert.equal(pickupMessage({...result,status:"confirmed"}),null);
  assert.match(pickupMessage({...result,status:"confirmed",confirmedLabel:"22.12 16:00"})!,/Получение подтверждено/);
});
