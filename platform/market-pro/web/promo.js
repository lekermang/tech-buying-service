const get = id => document.getElementById(id);
let link = "https://max.ru/id402810962699_bot?startapp=market";
if (matchMedia("(prefers-color-scheme: dark)").matches) document.documentElement.dataset.theme = "dark";

get("channelLink").addEventListener("click", () => {
  fetch("/api/channel-click?from=promo", {method:"POST",keepalive:true}).catch(()=>{});
});
get("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(link);
    get("feedback").textContent="Ссылка скопирована";
  } catch {
    get("feedback").textContent=link;
  }
};
get("forward").onclick = async () => {
  const text="Скупка24 · Биржа техники в MAX";
  if (navigator.share) {
    try { await navigator.share({text,url:link}); return; }
    catch (error) { if (error.name==="AbortError") return; }
  }
  location.href="https://max.ru/:share?text="+encodeURIComponent(text+"\n"+link);
};

fetch("/api/promo-kit").then(res=>res.json()).then(kit=>{
  const market=kit.invites?.find(item=>item.id==="market");
  if (market?.startapp?.startsWith("https://max.ru/")) link=market.startapp;
  if (kit.qr?.market) {
    get("qr").innerHTML=kit.qr.market;
    get("qr").hidden=false;
  }
}).catch(()=>{ /* The direct catalogue, channel and invite links work without a QR. */ });
