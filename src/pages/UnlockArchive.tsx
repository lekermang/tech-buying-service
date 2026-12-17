import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import GlobalNav from "@/components/layout/GlobalNav";
import { authCall, apiCall, setToken, clearToken, STATUS_LABEL } from "@/pages/unlock/unlockConstants";

type Order={id:number;service_name:string;status:string;created_at:string};
export default function UnlockArchive(){
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [orders,setOrders]=useState<Order[]|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{
    const prev=document.title;document.title="История заказов | Скупка24";
    const meta=document.createElement("meta");meta.name="robots";meta.content="noindex, nofollow";document.head.appendChild(meta);
    return()=>{document.title=prev;meta.remove()};
  },[]);
  async function login(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");setMessage("");
    try{
      const data=await authCall({action:"login",email,password});
      if(!data?.ok||!data?.token)throw new Error(data?.error||"Вход не выполнен");
      setToken(data.token);setPassword("");
      const history=await apiCall("myOrders");
      if(history?.error)throw new Error(history.error);
      setOrders(history?.orders||[]);
    }catch(e){clearToken();setError(e instanceof Error?e.message:"Не удалось войти")}
    finally{setBusy(false)}
  }
  async function reset(){
    setBusy(true);setError("");setMessage("");
    try{
      const data=await authCall({action:"request_reset",email});
      if(!data?.ok)throw new Error(data?.error||"Не удалось отправить запрос");
      setMessage("Если аккаунт существует, инструкция будет отправлена на зарегистрированный email.");
    }catch(e){setError(e instanceof Error?e.message:"Ошибка")}
    finally{setBusy(false)}
  }
  return <div className="min-h-screen bg-[#0b0a09] text-white">
    <GlobalNav crumbs={[{label:"Активация",to:"/unlock"},{label:"История заказов"}]}/>
    <main className="max-w-xl mx-auto p-5 sm:py-12">
      <h1 className="font-oswald text-3xl font-bold mb-3">История прежних заказов</h1>
      <p className="text-sm text-white/60 mb-6">Доступ к сохранённым заказам. Для новых услуг используйте форму заявки.</p>
      {orders===null?<form onSubmit={login} className="p-5 rounded-2xl bg-[#151412] border border-white/10 space-y-4">
        <label className="block text-sm">Email<input className="w-full bg-black/30 border border-white/15 rounded-lg p-3 mt-1" required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label className="block text-sm">Пароль<input className="w-full bg-black/30 border border-white/15 rounded-lg p-3 mt-1" required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
        <button disabled={busy} className="w-full rounded-xl bg-[#e6c46e] py-3 text-black font-semibold disabled:opacity-50">Войти</button>
        <button type="button" disabled={busy||!email} onClick={reset} className="text-sm text-[#e6c46e]">Восстановить пароль по email</button>
        {message&&<p role="status" className="text-sm text-emerald-300">{message}</p>}
        {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}
      </form>:<div className="space-y-3">
        {orders.length===0?<p className="text-white/60">Заказов нет.</p>:orders.map(o=><div key={o.id} className="p-4 rounded-xl border border-white/10 bg-[#151412]"><p>№{o.id} · {o.service_name}</p><p className="text-[#e6c46e] text-sm mt-2">{STATUS_LABEL[o.status]||o.status}</p></div>)}
        <button className="text-[#e6c46e] text-sm" onClick={()=>{authCall({action:"logout"}).catch(()=>{});clearToken();setOrders(null)}}>Выйти</button>
      </div>}
      <Link to="/unlock" className="inline-block text-[#e6c46e] mt-6">Вернуться к услугам</Link>
    </main>
  </div>
}
