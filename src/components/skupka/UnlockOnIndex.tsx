import { Link } from "react-router-dom";
import Icon from "@/components/ui/icon";
import { useUnlockAvailability } from "@/lib/unlockV1";

export default function UnlockOnIndex() {
  const available=useUnlockAvailability();
  if (!available) return null;
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-8 py-5">
      <Link to="/unlock" className="group relative overflow-hidden flex flex-col sm:flex-row sm:items-center gap-6 rounded-3xl border border-[#d6b65c]/30 bg-[#100e0b] p-6 sm:p-9 hover:border-[#d6b65c]/65 transition-colors">
        <div aria-hidden className="absolute -right-20 -top-32 h-96 w-96 rounded-full bg-[#d6b65c]/10 blur-3xl pointer-events-none" />
        <div className="relative flex-1">
          <div className="flex items-center gap-3 text-[#d6b65c] text-sm font-medium mb-3"><Icon name="ShieldCheck" size={18}/>Сервисный центр Скупка24</div>
          <h2 className="font-oswald font-bold text-3xl sm:text-4xl text-white leading-tight">Активация и разблокировка</h2>
          <p className="text-white/60 mt-3 max-w-lg text-sm sm:text-base">Проверить устройство, узнать стоимость услуги и оставить заявку. Только с подтверждением права владения.</p>
        </div>
        <div className="relative flex items-center justify-between gap-5">
          <div className="hidden sm:flex h-20 w-20 items-center justify-center rounded-2xl bg-[#d6b65c]/10 border border-[#d6b65c]/25 text-[#e2bd65]"><Icon name="Smartphone" size={38}/></div>
          <span className="inline-flex items-center gap-3 bg-[#e6c46e] text-black px-5 py-3 rounded-xl font-semibold">Все услуги <Icon name="ArrowRight" size={18}/></span>
        </div>
      </Link>
    </section>
  );
}
