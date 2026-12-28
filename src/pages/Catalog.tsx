import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { useAtomPage } from "@/atom/useAtomPage";
import { shownPrices } from "@/atom/commands";
import CatalogOrderModal from "@/components/catalog/CatalogOrderModal";
import CatalogNav from "@/components/catalog/CatalogNav";
import CatalogSidebar from "@/components/catalog/CatalogSidebar";
import CatalogGrid from "@/components/catalog/CatalogGrid";
import CatalogBanners from "@/components/catalog/CatalogBanners";
import Header from "@/components/skupka/Header";
import ContactsFooter from "@/components/skupka/ContactsFooter";
import Icon from "@/components/ui/icon";
import { CatalogItem, CATALOG_URL } from "@/pages/catalog.types";
import PageSEO from "@/components/seo/PageSEO";

const MODEL_FILTERS: Record<string, string[]> = {
  "iPhone 17/AIR/PRO/MAX":   ["Все", "Pro Max", "Pro", "Air", "iPhone 17"],
  "iPhone 16/e/+/PRO/MAX":   ["Все", "Pro Max", "Pro", "Plus", "iPhone 16", "16e"],
  "iPhone 15/+/PRO/MAX":     ["Все", "Pro Max", "Pro", "Plus", "iPhone 15"],
  "iPhone 11/12/13/14":      ["Все", "iPhone 14", "iPhone 13", "iPhone 12", "iPhone 11"],
  "MacBook":                 ["Все", "Air M4", "Pro 14", "Pro 16", "Air M3"],
  "Apple Watch":             ["Все", "Ultra 3", "Ultra 2", "S11", "SE3"],
  "AirPods":                 ["Все", "Pro 3", "Pro 2", "Max 2", "4 ANC", "AirPods 4"],
  "Apple iPad":              ["Все", "Air M4", "Mini 7", "iPad 11"],
  "Samsung S-Z":             ["Все", "Ultra", "S25+", "S25"],
  "Samsung A-M":             ["Все", "A55", "A35"],
};
import { BRAND_PRIORITY, sortItems, sortCategories } from "@/components/catalog/catalog.utils";

interface CartEntry { item: CatalogItem; qty: number; }

const AUTH_URL = "https://functions.poehali.dev/420ad7e7-26c9-4540-9369-6bca5d26d3aa";

const Catalog = () => {
  const location = useLocation();
  const initialQuery = typeof location.state?.atomSearch === "string" ? location.state.atomSearch.slice(0, 80) : "";
  const serial = useRef(0);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [markup, setMarkup] = useState(3500);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [showLoginBanner, setShowLoginBanner] = useState(false);
  const [activeCategory, setActiveCategory] = useState(initialQuery ? "" : "iPhone 17/AIR/PRO/MAX");
  const [activeBrand, setActiveBrand] = useState("");
  const [activeStorage, setActiveStorage] = useState("");
  const [activeColor, setActiveColor] = useState("");
  const [activeSimType, setActiveSimType] = useState("");
  const [modelFilter, setModelFilter] = useState("Все");
  const [search, setSearch] = useState(initialQuery);
  const [filterAvail, setFilterAvail] = useState("");
  const [loading, setLoading] = useState(true);
  const [orderItem, setOrderItem] = useState<CatalogItem | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Проверка авторизации по токену в localStorage
  useEffect(() => {
    const token = localStorage.getItem("client_token");
    if (!token) { setIsLoggedIn(false); return; }
    fetch(AUTH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Token": token },
      body: JSON.stringify({ action: "me" }),
    }).then(r => r.json()).then(d => {
      setIsLoggedIn(!!(d && d.id));
    }).catch(() => setIsLoggedIn(false));
  }, []);

  const load = (cat: string, q: string, avail: string) => {
    const request = ++serial.current;
    setLoading(true);
    const params = new URLSearchParams();
    if (cat) params.set("category", cat);
    if (q) params.set("search", q);
    if (avail) params.set("availability", avail);
    params.set("limit", "500");
    fetch(`${CATALOG_URL}?${params}`)
      .then(r => r.json())
      .then(d => {
        if (request !== serial.current) return;
        setItems(sortItems(d.items || []));
        if (d.categories?.length) setCategories(sortCategories(d.categories));
        if (typeof d.markup === 'number') setMarkup(d.markup);
        setLoading(false);
      })
      .catch(() => { if (request === serial.current) { setItems([]); setLoading(false); } });
  };

  useEffect(() => {
    load(initialQuery ? "" : "iPhone 17/AIR/PRO/MAX", initialQuery, "");
    fetch(`${CATALOG_URL}?limit=1`).then(r => r.json()).then(d => {
      if (d.categories?.length) setCategories(sortCategories(d.categories));
    });
    return () => { ++serial.current; clearTimeout(debounceRef.current); };
  }, []);

  const handleSearch = (val: string) => {
    ++serial.current;
    setLoading(true);
    setSearch(val);
    setActiveBrand("");
    setActiveStorage("");
    setActiveColor("");
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => load(activeCategory, val, filterAvail), 400);
  };

  const handleCategory = (cat: string) => {
    setActiveCategory(cat);
    setActiveBrand("");
    setActiveStorage("");
    setActiveColor("");
    setModelFilter("Все");
    setSearch("");
    load(cat, "", filterAvail);
    setSidebarOpen(false);
  };

  const handleAvail = (avail: string) => {
    setFilterAvail(avail);
    load(activeCategory, search, avail);
  };

  const handleBrandChange = (brand: string) => {
    setActiveBrand(prev => prev === brand ? "" : brand);
    setActiveStorage("");
    setActiveColor("");
    setActiveSimType("");
  };

  const handleStorageChange = (storage: string) => {
    setActiveStorage(prev => prev === storage ? "" : storage);
  };

  const handleColorChange = (color: string) => {
    setActiveColor(prev => prev === color ? "" : color);
  };

  const handleSimTypeChange = (sim: string) => {
    setActiveSimType(prev => prev === sim ? "" : sim);
  };

  const resetFilters = () => {
    setActiveBrand("");
    setActiveStorage("");
    setActiveColor("");
    setActiveSimType("");
    setFilterAvail("");
    setModelFilter("Все");
    load(activeCategory, search, "");
  };

  const addToCart = useCallback((item: CatalogItem) => {
    setCart(prev => {
      const ex = prev.find(e => e.item.id === item.id);
      if (ex) return prev.map(e => e.item.id === item.id ? { ...e, qty: e.qty + 1 } : e);
      return [...prev, { item, qty: 1 }];
    });
  }, []);

  const removeFromCart = useCallback((id: number) => setCart(prev => prev.filter(e => e.item.id !== id)), []);

  const cartTotal = useMemo(() => cart.reduce((s, e) => s + ((e.item.price || 0) + markup) * e.qty, 0), [cart, markup]);
  const cartCount = useMemo(() => cart.reduce((s, e) => s + e.qty, 0), [cart]);

  const brandsInCategory = useMemo(() => Array.from(new Set(items.map(i => i.brand))).sort((a, b) => {
    const ai = BRAND_PRIORITY.indexOf(a), bi = BRAND_PRIORITY.indexOf(b);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  }), [items]);

  const itemsForFilters = useMemo(() => activeBrand ? items.filter(i => i.brand === activeBrand) : items, [items, activeBrand]);

  const storagesInCategory = useMemo(() => Array.from(new Set(
    itemsForFilters.map(i => i.storage).filter(Boolean)
  )).sort((a, b) => parseInt(a || "0") - parseInt(b || "0")) as string[], [itemsForFilters]);

  const colorsInCategory = useMemo(() => Array.from(new Set(
    itemsForFilters.map(i => i.color).filter(Boolean)
  )).sort() as string[], [itemsForFilters]);

  const simTypesInCategory = useMemo(() => Array.from(new Set(
    itemsForFilters.map(i => i.sim_type).filter(Boolean)
  )).sort() as string[], [itemsForFilters]);

  const filteredItems = useMemo(() => items.filter(i => {
    if (activeBrand && i.brand !== activeBrand) return false;
    if (activeStorage && i.storage !== activeStorage) return false;
    if (activeColor && i.color !== activeColor) return false;
    if (activeSimType && i.sim_type !== activeSimType) return false;
    if (modelFilter && modelFilter !== "Все") {
      const name = `${i.model}`.toLowerCase();
      const f = modelFilter.toLowerCase();
      if (f === "pro" || f === "pro max" || f === "air" || f === "plus" || f === "ultra") {
        const words = name.split(/[\s/]+/);
        if (f === "pro max") {
          if (!name.includes("pro max")) return false;
        } else if (f === "pro") {
          if (!words.includes("pro") || name.includes("pro max")) return false;
        } else if (f === "air") {
          if (!words.includes("air")) return false;
        } else if (f === "ultra") {
          if (!words.includes("ultra")) return false;
        } else if (f === "plus") {
          if (!name.includes("plus") && !name.includes("+")) return false;
        }
      } else {
        if (!name.includes(f)) return false;
      }
    }
    return true;
  }), [items, activeBrand, activeStorage, activeColor, activeSimType, modelFilter]);

  useAtomPage({
    details: () => ({
      products: loading || cartOpen || showLoginBanner ? [] : shownPrices(orderItem ? [orderItem] : filteredItems, markup),
      actions: ["Найди в каталоге", "Покажи только в наличии"],
    }),
    command: (text, intent) => {
      if (cartOpen || orderItem || showLoginBanner) return null;
      const number = /^(?:сколько стоит|какая цена у) (первый|второй|третий|четвертый|пятый|шестой|[1-6])(?: товар)?$/.exec(text);
      if (number) {
        if (loading) return "Цены ещё загружаются.";
        const position = Number(number[1]) || ["", "первый", "второй", "третий", "четвертый", "пятый", "шестой"].indexOf(number[1]);
        const item = shownPrices(filteredItems, markup)[position - 1];
        if (!item) return "В списке нет такого товара.";
        return [item.name, item.price === null ? "Цена по запросу" : item.price + " рублей", item.availability].join(". ");
      }
      if (text === "покажи только в наличии" || text === "покажи товары в наличии") {
        clearTimeout(debounceRef.current);
        handleAvail("in_stock");
        return "Показываю товары в наличии.";
      }
      if (intent?.kind !== "search") return null;
      clearTimeout(debounceRef.current);
      setSearch(intent.query);
      setActiveCategory(""); setActiveBrand(""); setActiveStorage(""); setActiveColor(""); setActiveSimType("");
      setModelFilter("Все"); setFilterAvail(""); setSidebarOpen(false);
      load("", intent.query, "");
      return "Ищу в каталоге.";
    },
  });

  const activeFiltersCount = useMemo(() => [activeBrand, activeStorage, activeColor, activeSimType, filterAvail, modelFilter !== "Все" ? modelFilter : ""].filter(Boolean).length, [activeBrand, activeStorage, activeColor, activeSimType, filterAvail, modelFilter]);

  // Заглушка scrollTo для хедера (на каталоге якорей нет — ведём на главную)
  const scrollTo = (href: string) => {
    window.location.href = "/" + href;
  };

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-white">
      <PageSEO
        title="Каталог б/у техники — iPhone, MacBook, Android | Скупка24 Калуга"
        description="Купить б/у iPhone, MacBook, Android в Калуге. Проверенная техника с гарантией 30 дней. Честные цены, возврат 7 дней. Скупка24 — Кирова 11."
        keywords="купить iPhone Калуга, б/у iPhone Калуга, MacBook б/у Калуга, каталог техники Калуга, скупка24 каталог"
        url="https://skypka24.com/catalog"
        schema={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Каталог б/у техники Скупка24",
          description: "Проверенные смартфоны, ноутбуки и гаджеты с гарантией",
          url: "https://skypka24.com/catalog",
          provider: { "@type": "LocalBusiness", name: "Скупка24", url: "https://skypka24.com" },
        }}
      />

      {/* Шапка главной */}
      <Header scrollTo={scrollTo} />

      {/* Отступ под fixed-хедер */}
      <div className="h-[88px] md:h-[100px] lg:h-[116px]" />

      {/* Баннеры + фильтры сверху */}
      <CatalogBanners
        onCategory={handleCategory}
        activeCategory={activeCategory}
      />

      {/* Поиск — липкий */}
      <CatalogNav
        search={search}
        filterAvail={filterAvail}
        filterPanelOpen={filterPanelOpen}
        activeFiltersCount={activeFiltersCount}
        activeCategory={activeCategory}
        activeBrand={activeBrand}
        activeStorage={activeStorage}
        activeColor={activeColor}
        activeSimType={activeSimType}
        brandsInCategory={brandsInCategory}
        storagesInCategory={storagesInCategory}
        colorsInCategory={colorsInCategory}
        simTypesInCategory={simTypesInCategory}
        onSearch={handleSearch}
        onAvail={handleAvail}
        onFilterPanelToggle={() => setFilterPanelOpen(v => !v)}
        onSidebarOpen={() => setSidebarOpen(true)}
        onBrandChange={handleBrandChange}
        onStorageChange={handleStorageChange}
        onColorChange={handleColorChange}
        onSimTypeChange={handleSimTypeChange}
        onResetFilters={resetFilters}
        cartCount={cartCount}
        onCartOpen={() => setCartOpen(true)}
        modelFilters={MODEL_FILTERS[activeCategory]}
        modelFilter={modelFilter}
        onModelFilter={setModelFilter}
      />

      <div className="max-w-[1400px] mx-auto flex">

        <CatalogSidebar
          categories={categories}
          activeCategory={activeCategory}
          activeBrand={activeBrand}
          activeStorage={activeStorage}
          activeColor={activeColor}
          activeSimType={activeSimType}
          activeFiltersCount={activeFiltersCount}
          search={search}
          items={items}
          brandsInCategory={brandsInCategory}
          storagesInCategory={storagesInCategory}
          colorsInCategory={colorsInCategory}
          simTypesInCategory={simTypesInCategory}
          sidebarOpen={sidebarOpen}
          onCategory={handleCategory}
          onBrandChange={handleBrandChange}
          onStorageChange={handleStorageChange}
          onColorChange={handleColorChange}
          onSimTypeChange={handleSimTypeChange}
          onResetFilters={resetFilters}
          onSidebarClose={() => setSidebarOpen(false)}
        />

        <CatalogGrid
          filteredItems={filteredItems}
          brandsInCategory={brandsInCategory}
          loading={loading}
          search={search}
          activeBrand={activeBrand}
          activeCategory={activeCategory}
          activeStorage={activeStorage}
          activeColor={activeColor}
          activeFiltersCount={activeFiltersCount}
          markup={markup}
          onBuy={(item) => {
            if (!isLoggedIn) { setShowLoginBanner(true); return; }
            setOrderItem(item);
          }}
          onAddToCart={addToCart}
          isLoggedIn={isLoggedIn}
          onBrandChange={handleBrandChange}
          onStorageReset={() => setActiveStorage("")}
          onColorReset={() => setActiveColor("")}
          onResetFilters={resetFilters}
          onCategory={handleCategory}
        />
      </div>

      <ContactsFooter scrollTo={scrollTo} />

      {/* Модалка заказа */}
      {orderItem && <CatalogOrderModal item={orderItem} markup={markup} onClose={() => setOrderItem(null)} />}

      {/* Баннер: нужна авторизация */}
      {showLoginBanner && (
        <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowLoginBanner(false)}>
          <div className="bg-[#141414] border border-white/10 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl"
            onClick={e => e.stopPropagation()}>
            <div className="flex justify-center pt-1 pb-4 sm:hidden">
              <div className="w-10 h-1 rounded-full bg-white/10" />
            </div>
            <div className="w-14 h-14 rounded-2xl bg-[#FFD700]/10 flex items-center justify-center mx-auto mb-4">
              <Icon name="Tag" size={26} className="text-[#FFD700]" />
            </div>
            <h3 className="text-white font-bold text-xl text-center mb-2">−1 000 ₽ на первый заказ</h3>
            <p className="text-white/40 text-sm text-center mb-4 leading-relaxed">
              Зарегистрируйтесь бесплатно — и получите скидку 1 000 ₽ на первую покупку. Цена уже видна, регистрация только для заказа.
            </p>
            {/* Плашка скидки */}
            <div className="flex items-center justify-between bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl px-4 py-3 mb-5">
              <span className="text-[#10B981] text-sm font-bold">Скидка на первый заказ</span>
              <span className="text-[#10B981] text-xl font-black">−1 000 ₽</span>
            </div>
            <a href="/client"
              className="block w-full btn-gold-premium py-3.5 rounded-xl text-center text-sm mb-3">
              Зарегистрироваться бесплатно
            </a>
            <a href="/client"
              className="block w-full text-white/40 hover:text-white text-sm py-2 text-center transition-colors">
              Уже есть аккаунт — войти
            </a>
            <button onClick={() => setShowLoginBanner(false)}
              className="block w-full text-white/20 hover:text-white/40 text-xs py-1.5 text-center transition-colors">
              Закрыть
            </button>
          </div>
        </div>
      )}

      {/* Корзина */}
      {cartOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setCartOpen(false)}>
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
            onClick={e => e.stopPropagation()}>
            <div className="flex justify-center pt-3 pb-1 sm:hidden">
              <div className="w-10 h-1 rounded-full bg-black/10" />
            </div>
            <div className="flex items-center justify-between px-6 pt-4 pb-3 border-b border-black/5">
              <h3 className="text-lg font-semibold text-[#1d1d1f]">Корзина {cartCount > 0 && `(${cartCount})`}</h3>
              <button onClick={() => setCartOpen(false)}
                className="w-8 h-8 rounded-full bg-[#f5f5f7] flex items-center justify-center">
                <Icon name="X" size={16} className="text-[#1d1d1f]/60" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-3">
              {cart.length === 0 ? (
                <div className="text-center py-12">
                  <Icon name="ShoppingCart" size={40} className="text-black/15 mx-auto mb-3" />
                  <p className="text-[#1d1d1f]/40 text-sm">Корзина пуста</p>
                </div>
              ) : cart.map(e => (
                <div key={e.item.id} className="flex items-center gap-3 bg-[#f5f5f7] rounded-2xl p-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-[#1d1d1f] leading-snug truncate">
                      {[e.item.brand, e.item.model, e.item.storage, e.item.color].filter(Boolean).join(" ")}
                    </div>
                    <div className="text-sm font-semibold text-[#1d1d1f] mt-0.5">
                      {e.item.price ? ((e.item.price + markup) * e.qty).toLocaleString("ru-RU") + " ₽" : "—"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => e.qty > 1
                      ? setCart(c => c.map(x => x.item.id === e.item.id ? { ...x, qty: x.qty - 1 } : x))
                      : removeFromCart(e.item.id)}
                      className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#1d1d1f]/60 hover:text-[#1d1d1f] border border-black/8">
                      <Icon name="Minus" size={12} />
                    </button>
                    <span className="text-sm font-semibold text-[#1d1d1f] w-4 text-center">{e.qty}</span>
                    <button onClick={() => setCart(c => c.map(x => x.item.id === e.item.id ? { ...x, qty: x.qty + 1 } : x))}
                      className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#1d1d1f]/60 hover:text-[#1d1d1f] border border-black/8">
                      <Icon name="Plus" size={12} />
                    </button>
                    <button onClick={() => removeFromCart(e.item.id)}
                      className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-red-400 border border-black/8 ml-1">
                      <Icon name="Trash2" size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {cart.length > 0 && (
              <div className="px-6 pb-6 pt-3 border-t border-black/5">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm text-[#1d1d1f]/50">Итого</span>
                  <span className="text-xl font-bold text-[#1d1d1f]">{cartTotal.toLocaleString("ru-RU")} ₽</span>
                </div>
                <button
                  onClick={() => { setCartOpen(false); if (cart.length === 1) setOrderItem(cart[0].item); }}
                  className="w-full bg-[#0071e3] hover:bg-[#0077ed] text-white font-medium py-3.5 rounded-xl transition-colors text-sm">
                  Оформить заказ
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Catalog;