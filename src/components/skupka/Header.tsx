import { useUnlockAvailability } from "@/lib/unlockV1";
import { useState, useEffect } from "react";
import GoldTicker from "./header/GoldTicker";
import MainNav, { type NavLink } from "./header/MainNav";
import MobileMenu from "./header/MobileMenu";
import SellGoldModal, { type ClientType, type Probe } from "./header/SellGoldModal";
import YooKassaModal from "./YooKassaModal";
import { isPhoneValid } from "@/lib/phoneFormat";

const GOLD_PRICE_URL = "https://functions.poehali.dev/0e3260ee-7b92-4be2-833b-d3fcc9d2472d";
const SEND_LEAD_URL = "https://functions.poehali.dev/52666ff7-db52-4b6a-a90e-d60aeed699de";

const NAV_LINKS: NavLink[] = [
  { label: "Главная", href: "#hero" },
  { label: "Что принимаем", href: "#catalog" },
  { label: "Trade In", href: "#tradein" },
  { label: "Как работает", href: "#how" },
  { label: "Гарантии", href: "#guarantees" },
  { label: "Филиалы", href: "#branches" },
  { label: "Контакты", href: "#contacts" },
  { label: "Вакансии", href: "#jobs" },
];

interface HeaderProps {
  scrollTo: (href: string) => void;
  goldOpen?: boolean;
}

const PROBES: Probe[] = [
  { label: "375", value: 375, coeff: 0.375 },
  { label: "500", value: 500, coeff: 0.500 },
  { label: "585", value: 585, coeff: 0.585 },
  { label: "750", value: 750, coeff: 0.750 },
  { label: "850", value: 850, coeff: 0.850 },
  { label: "900", value: 900, coeff: 0.900 },
  { label: "916", value: 916, coeff: 0.916 },
  { label: "999", value: 999, coeff: 0.999 },
];

const Header = ({ scrollTo, goldOpen = false }: HeaderProps) => {
  const unlockAvailable = useUnlockAvailability();
  const navLinks = unlockAvailable ? [...NAV_LINKS,{label:"Активация и разблокировка",href:"/unlock"}] : NAV_LINKS;
  const [menuOpen, setMenuOpen] = useState(false);
  const [goldPrice, setGoldPrice] = useState<{ buy: number; buy_usd?: number; xau_usd?: number; usd_rub?: number; date: string } | null>(null);
  const [goldHistory, setGoldHistory] = useState<{ date: string; price: number }[]>([]);
  const [goldSettings, setGoldSettings] = useState({
    retail_discount: 15, retail_deduction: 0,
    wholesale_discount: 10, wholesale_deduction: 0,
    bulk_discount: 15, bulk_deduction: 50,
  });
  const [sellOpen, setSellOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [clientType, setClientType] = useState<ClientType>('retail');
  const [probe, setProbe] = useState(585);
  const [weight, setWeight] = useState("");
  const [form, setForm] = useState({ name: "", phone: "" });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [contactChannels, setContactChannels] = useState<string[]>([]);
  const [contactTime, setContactTime] = useState("");

  useEffect(() => {
    if (goldOpen) setSellOpen(true);
  }, [goldOpen]);

  // Компактная шапка при скролле > 60px
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const load = () => {
      fetch(GOLD_PRICE_URL)
        .then(r => r.json())
        .then(d => {
          if (d && typeof d.buy === 'number') {
            setGoldPrice({
              buy: d.buy,
              buy_usd: typeof d.buy_usd === 'number' ? d.buy_usd : undefined,
              xau_usd: typeof d.xau_usd === 'number' ? d.xau_usd : undefined,
              usd_rub: typeof d.usd_rub === 'number' ? d.usd_rub : undefined,
              date: d.date || '',
            });
          }
          if (Array.isArray(d.history) && d.history.length > 0) setGoldHistory(d.history);
          if (d.settings) {
            setGoldSettings(prev => ({ ...prev, ...d.settings }));
          }
        })
        .catch(() => {});
    };
    load();
    const interval = setInterval(load, 5 * 60 * 1000); // обновление каждые 5 минут
    return () => clearInterval(interval);
  }, []);

  const handleNav = (href: string) => {
    if (href.startsWith("/")) { window.location.assign(href); setMenuOpen(false); return; }
    scrollTo(href);
    setMenuOpen(false);
  };

  const selectedProbe = PROBES.find(p => p.value === probe) || PROBES[2];

  const getDiscountAndDeduction = () => {
    if (clientType === 'bulk') return { discount: goldSettings.bulk_discount / 100, deduction: goldSettings.bulk_deduction };
    if (clientType === 'wholesale') return { discount: goldSettings.wholesale_discount / 100, deduction: goldSettings.wholesale_deduction };
    return { discount: goldSettings.retail_discount / 100, deduction: goldSettings.retail_deduction };
  };
  const { discount, deduction } = getDiscountAndDeduction();

  const calcPrice = (coeff: number) =>
    goldPrice ? Math.round(goldPrice.buy * coeff * (1 - discount) - deduction) : null;

  const activePrice = calcPrice(selectedProbe.coeff);
  const weightNum = parseFloat(weight.replace(',', '.')) || 0;
  const totalPrice = activePrice && weightNum > 0 ? Math.round(activePrice * weightNum) : null;

  const priceRetail999 = goldPrice
    ? Math.round(goldPrice.buy * 0.999 * (1 - goldSettings.retail_discount / 100) - goldSettings.retail_deduction)
    : null;
  const priceWholesale999 = goldPrice
    ? Math.round(goldPrice.buy * 0.999 * (1 - goldSettings.wholesale_discount / 100) - goldSettings.wholesale_deduction)
    : null;

  const clientLabel = clientType === 'retail' ? 'Физлицо' : clientType === 'wholesale' ? 'Оптовый (от 30 г)' : 'Крупный опт (от 300 г)';

  const handleSell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !isPhoneValid(form.phone)) {
      alert("Введите имя и номер телефона целиком в формате +7 (___) ___-__-__");
      return;
    }
    setSending(true);
    try {
      await fetch(SEND_LEAD_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          category: "Золото",
          desc: `Проба: ${probe}, вес: ${weight || '?'} г, цена: ${activePrice} ₽/г, итого: ${totalPrice ? totalPrice.toLocaleString('ru-RU') : '?'} ₽. Тип: ${clientLabel}`,
          client_type: clientLabel,
          gold_price: `${activePrice} ₽/г (проба ${probe}, вес ${weight || '?'} г = ${totalPrice ? totalPrice.toLocaleString('ru-RU') : '?'} ₽)`,
          weight: weight || null,
          purity: probe || null,
          total_price: totalPrice || null,
          contact_channels: contactChannels,
          contact_time: contactTime,
          device: `Золото (проба ${probe})`,
        }),
      });
      setSent(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50">
      {/* ══════════════════════════════════════════════════════
          UNIFIED COSMIC HEADER — bg #07050A
          ══════════════════════════════════════════════════════ */}
      <div
        className={`relative transition-all duration-500 ${
          compact
            ? "shadow-[0_8px_48px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,215,0,0.1)]"
            : "shadow-[0_4px_24px_rgba(0,0,0,0.4)]"
        }`}
        style={{ background: "linear-gradient(180deg, #07050A 0%, #080608 100%)" }}
      >
        {/* ── Фоновый слой: туманность + звёздное поле ── */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {/* Nebula — крупные размытые сферы */}
          <div className="absolute -top-20 -left-20 w-80 h-80 rounded-full blur-3xl opacity-60"
            style={{ background: "radial-gradient(circle, rgba(255,215,0,0.07) 0%, transparent 70%)" }} />
          <div className="absolute -top-10 right-1/4 w-64 h-64 rounded-full blur-3xl opacity-40"
            style={{ background: "radial-gradient(circle, rgba(255,160,0,0.05) 0%, transparent 70%)" }} />
          <div className="absolute top-0 right-0 w-48 h-48 rounded-full blur-2xl opacity-30"
            style={{ background: "radial-gradient(circle, rgba(255,215,0,0.06) 0%, transparent 70%)" }} />
          {/* Горизонтальный золотой луч */}
          <div className="absolute top-0 left-0 right-0 h-[1px] opacity-60"
            style={{ background: "linear-gradient(90deg, transparent 0%, rgba(255,215,0,0.0) 10%, rgba(255,215,0,0.35) 35%, rgba(255,240,180,0.7) 50%, rgba(255,215,0,0.35) 65%, rgba(255,215,0,0.0) 90%, transparent 100%)" }} />
          {/* 12-точечное звёздное поле */}
          <div className="absolute inset-0" style={{
            backgroundImage: [
              "radial-gradient(1.2px 1.2px at 8% 25%, rgba(255,215,0,0.7) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 18% 65%, rgba(255,215,0,0.45) 0%, transparent 100%)",
              "radial-gradient(1.5px 1.5px at 31% 15%, rgba(255,230,150,0.6) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 44% 75%, rgba(255,215,0,0.4) 0%, transparent 100%)",
              "radial-gradient(1.2px 1.2px at 55% 30%, rgba(255,215,0,0.55) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 67% 55%, rgba(255,230,150,0.35) 0%, transparent 100%)",
              "radial-gradient(1.3px 1.3px at 74% 20%, rgba(255,215,0,0.5) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 82% 70%, rgba(255,215,0,0.4) 0%, transparent 100%)",
              "radial-gradient(1.4px 1.4px at 90% 40%, rgba(255,230,150,0.6) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 96% 15%, rgba(255,215,0,0.45) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 3% 80%, rgba(255,215,0,0.5) 0%, transparent 100%)",
              "radial-gradient(1.2px 1.2px at 50% 50%, rgba(255,240,180,0.3) 0%, transparent 100%)",
            ].join(", ")
          }} />
        </div>

        {/* ── Левая вертикальная золотая линия ── */}
        <div className="absolute left-0 top-0 bottom-0 w-[1px] pointer-events-none"
          style={{ background: "linear-gradient(180deg, transparent 0%, rgba(255,215,0,0.5) 20%, rgba(255,215,0,0.8) 50%, rgba(255,215,0,0.5) 80%, transparent 100%)" }} />
        {/* ── Правая вертикальная золотая линия ── */}
        <div className="absolute right-0 top-0 bottom-0 w-[1px] pointer-events-none"
          style={{ background: "linear-gradient(180deg, transparent 0%, rgba(255,215,0,0.3) 20%, rgba(255,215,0,0.5) 50%, rgba(255,215,0,0.3) 80%, transparent 100%)" }} />

        {/* ══════════ ROW 1: GOLD TICKER ══════════ */}
        <GoldTicker
          goldPrice={goldPrice}
          goldHistory={goldHistory}
          priceRetail999={priceRetail999}
          priceWholesale999={priceWholesale999}
          onSellClick={() => { setSellOpen(true); setSent(false); setForm({ name: "", phone: "" }); }}
          compact={compact}
        />

        {/* ── Внутренний разделитель между тикером и навом ── */}
        <div className="pointer-events-none" style={{
          height: "1px",
          margin: "0 16px",
          background: "linear-gradient(90deg, transparent 0%, rgba(255,215,0,0.0) 5%, rgba(255,215,0,0.2) 30%, rgba(255,215,0,0.35) 50%, rgba(255,215,0,0.2) 70%, rgba(255,215,0,0.0) 95%, transparent 100%)"
        }} />

        {/* ══════════ ROW 2: MAIN NAV ══════════ */}
        <MainNav
          navLinks={navLinks}
          menuOpen={menuOpen}
          onToggleMenu={() => setMenuOpen(!menuOpen)}
          onNav={handleNav}
          compact={compact}
          onPayClick={() => setPayOpen(true)}
        />

        {/* ── Нижняя граница всей шапки ── */}
        <div className="absolute bottom-0 left-0 right-0 h-[1px] pointer-events-none"
          style={{ background: "linear-gradient(90deg, transparent 0%, rgba(255,215,0,0.1) 10%, rgba(255,215,0,0.5) 40%, rgba(255,240,180,0.8) 50%, rgba(255,215,0,0.5) 60%, rgba(255,215,0,0.1) 90%, transparent 100%)" }} />
      </div>

      {/* ── Мобильное меню (вне контейнера, поверх всего) ── */}
      <MobileMenu
        open={menuOpen}
        navLinks={navLinks}
        onNav={handleNav}
        onPayClick={() => setPayOpen(true)}
      />

      <YooKassaModal open={payOpen} onClose={() => setPayOpen(false)} />

      <SellGoldModal
        open={sellOpen}
        onClose={() => setSellOpen(false)}
        probes={PROBES}
        clientType={clientType}
        setClientType={setClientType}
        probe={probe}
        setProbe={setProbe}
        weight={weight}
        setWeight={setWeight}
        goldPrice={goldPrice}
        activePrice={activePrice}
        weightNum={weightNum}
        totalPrice={totalPrice}
        sent={sent}
        sending={sending}
        form={form}
        setForm={setForm}
        onSubmit={handleSell}
        contactChannels={contactChannels}
        setContactChannels={setContactChannels}
        contactTime={contactTime}
        setContactTime={setContactTime}
      />
    </header>
  );
};

export default Header;