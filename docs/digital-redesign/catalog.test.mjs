import assert from "node:assert/strict";
import {catalogRegions,filterProducts} from "../../src/components/digital-redesign/digital-showcase.js";
const a={id:1,regionCode:"AE",regionName:"ОАЭ",nominalLabel:"100 AED",priceRub:2999};
const b={id:2,regionCode:"CA",regionName:"Канада",nominalLabel:"10 CAD",priceRub:849};
const c={id:3,regionCode:"CA",regionName:"Канада",nominalLabel:"25 CAD",priceRub:2149,available:false};
const d={id:4,regionCode:"CA",regionName:"Канада",nominalLabel:"50 CAD",priceRub:null};
const all=[a,b,c,d];
assert.deepEqual(filterProducts(all,{region:"CA"}),[b,c,d]);
assert.deepEqual(filterProducts(all,{query:"КАНАДА 25"}),[c]);
assert.deepEqual(filterProducts(all,{query:"оаэ AED"}),[a]);
assert.deepEqual(filterProducts(all,{sort:"low"}),[b,c,a,d]);
assert.deepEqual(filterProducts(all,{sort:"high"}),[a,c,b,d]);
assert.deepEqual(filterProducts(all,{query:"nonexistent"}),[]);
assert.equal(catalogRegions(all).find(x=>x.code==="CA").min,849);
assert.equal(catalogRegions([c,d])[0].min,Infinity);
assert.equal(filterProducts(all,{query:"Канада 10"})[0],b);
assert.deepEqual(all,[a,b,c,d]);
console.log("10 catalog assertions passed");
import {readFileSync} from "node:fs";
import {nominalCount,purchaseSnapshot,resolvePurchase,purchasable} from "../../src/components/digital-redesign/digital-showcase.js";
const catalog=JSON.parse(readFileSync(new URL("./catalog-preview.json",import.meta.url)));
assert.equal(catalog.length,27);
assert.equal(new Set(catalog.map(p=>p.id)).size,27);
assert.equal(catalog.filter(p=>p.popular).length,4);
assert.deepEqual(catalogRegions(catalog).map(r=>[r.code,r.count,r.min]),[
 ["AE",3,1549],["SA",5,2149],["BE",5,649],["AT",5,649],["FI",4,1399],["CA",5,449]
]);
for (const p of catalog) {
 assert.equal(filterProducts(catalog,{region:p.regionCode,query:p.nominalLabel.split(" ")[0]})[0].id,p.id);
 assert.equal(purchasable(p),true);
 assert.equal(resolvePurchase(catalog,purchaseSnapshot(p)).product,p);
}
assert.equal(filterProducts(catalog,{query:"Канада 10"}).length,1);
assert.equal(filterProducts(catalog,{query:"Канада 100"}).length,1);
assert.equal(filterProducts(catalog,{sort:"low"})[0].id,"CA5");
assert.equal(filterProducts(catalog,{sort:"high"})[0].id,"AE500");
assert.equal(nominalCount(3),"3 номинала");
assert.equal(nominalCount(5),"5 номиналов");
assert.equal(resolvePurchase([{...a,priceRub:3000}],purchaseSnapshot(a)).status,"changed");
assert.equal(resolvePurchase([{...a,regionCode:"CA"}],purchaseSnapshot(a)).status,"changed");
assert.equal(resolvePurchase([{...a,nominalLabel:"50 AED"}],purchaseSnapshot(a)).status,"changed");
assert.equal(resolvePurchase([{...a,available:false}],purchaseSnapshot(a)).status,"unavailable");
assert.equal(resolvePurchase([],purchaseSnapshot(a)).status,"unavailable");
assert.equal(resolvePurchase([a],null).status,"unavailable");
console.log("Full 27-product catalog, price/region/nominal checks and stale/unavailable purchase checks passed.");
