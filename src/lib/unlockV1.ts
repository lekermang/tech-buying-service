import { useEffect, useState } from "react";

export const UNLOCK_URL = "https://functions.poehali.dev/06607e09-1cc5-4df8-bccf-ed619806e834";

export const UNLOCK_CATEGORIES = [
  { id: "activation", title: "Активация устройств", icon: "Smartphone", path: "activation",
    description: "Помощь с первоначальной настройкой и активацией iPhone, iPad и Android. Восстановление доступа — только через подтверждение владения." },
  { id: "operator", title: "Разблокировка от оператора", icon: "Signal", path: "operator",
    description: "Проверка SIM-lock и возможности официального снятия ограничений оператора для вашего устройства." },
  { id: "diagnostics", title: "Проверка устройства", icon: "ScanLine", path: "diagnostics",
    description: "Диагностика статуса устройства и совместимости перед покупкой, продажей или подключением к сети." },
  { id: "software", title: "Настройка и ПО", icon: "Settings", path: "software",
    description: "Помощь с программным обеспечением, обновлением и настройкой вашего телефона." },
] as const;
export type UnlockCategory = (typeof UNLOCK_CATEGORIES)[number]["id"];
export type PublicService = { id: string; title: string; category: UnlockCategory; price_rub: string; eta: string };
export const REQUEST_STATUS: Record<string,string> = {
  new:"Новая заявка", reviewing:"Проверяем", quoted:"Стоимость согласована",
  in_progress:"В работе", completed:"Выполнено", declined:"Отклонено"
};
export const rub = (value: string | number) => new Intl.NumberFormat("ru-RU", {
  style:"currency",currency:"RUB",maximumFractionDigits:2
}).format(Number(value));

export async function unlockRequest<T>(action: string, body?: Record<string,unknown>, employeeToken?: string): Promise<T> {
  const post = !!body || !!employeeToken;
  const r = await fetch(post ? UNLOCK_URL : UNLOCK_URL + "?action=" + encodeURIComponent(action), {
    method:post ? "POST" : "GET",
    headers:post ? { "Content-Type":"application/json", ...(employeeToken ? {"X-Employee-Token":employeeToken} : {}) } : undefined,
    body:post ? JSON.stringify({...body,action}) : undefined,
    cache:"no-store"
  });
  const result = await r.json();
  if (!r.ok || result.error) throw new Error(result.error || "Не удалось выполнить запрос");
  return result as T;
}

let lastStatus: Promise<boolean> | undefined;
let lastCheck = 0;
function checkAvailability() {
  if (!lastStatus || Date.now()-lastCheck>10000) {
    lastCheck=Date.now();
    lastStatus=unlockRequest<{available:boolean}>("publicStatus").then(d=>d.available===true).catch(()=>false);
  }
  return lastStatus;
}
export function useUnlockAvailability() {
  const [available,setAvailable]=useState(false);
  useEffect(()=>{
    let mounted=true;
    const run=()=>checkAvailability().then(value=>{if(mounted)setAvailable(value)});
    run();
    const timer=window.setInterval(run,60000);
    return ()=>{mounted=false;window.clearInterval(timer)};
  },[]);
  return available;
}
