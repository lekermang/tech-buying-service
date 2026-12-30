import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageSEO from "@/components/seo/PageSEO";
import { AtomCard, AtomHeading, AtomText } from "@/atom/design";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";
import { FORMS } from "@/atom/sphere/atom-prism.mjs";
import { DIRECTIONS } from "@/atom/commercial/catalog";
import { costSummary, memorySummary } from "@/atom/commercial/localStore";
import {
  catalogPriceLine,
  fetchPolzaCatalog,
  routeAtomDirection,
  type PolzaCatalogSnapshot,
} from "@/atom/commercial/polzaCatalog";

const unavailable = [
  ["Пользователи", "Серверный список пользователей ATOM в этом репозитории отсутствует."],
  ["Тарифы", "Живая таблица тарифов ATOM недоступна."],
  ["Наценки", "Серверные наценки недоступны. Можно сохранить только локальную заметку."],
  ["Модели ИИ", "Идентификаторы живых моделей ATOM на сервере неизвестны. Публичный каталог Polza не подменяет эту модель."],
  ["Доходы", "Нет серверного журнала доходов ATOM."],
  ["Прибыль", "Прибыль нельзя посчитать без доходов и подтверждённой себестоимости."],
  ["Подписки", "Сервер подписок ATOM не подключён."],
  ["Промокоды", "Живые промокоды недоступны. "],
] as const;

export default function AtomOwner() {
  const memory = memorySummary();
  const cost = costSummary();
  const [catalog, setCatalog] = useState<PolzaCatalogSnapshot | null>(null);
  const [catalogNote, setCatalogNote] = useState("Публичный каталог Polza ещё не загружен.");
  const workspaceRoute = routeAtomDirection("workspace");

  useEffect(() => {
    const controller = new AbortController();
    fetchPolzaCatalog(fetch, controller.signal)
      .then((snapshot) => {
        setCatalog(snapshot);
        setCatalogNote(
          `Публичный каталог: ${snapshot.total} моделей. Это список Polza, не живая модель ATOM.`,
        );
      })
      .catch(() => {
        setCatalog(null);
        setCatalogNote("Статус: BLOCKED. Публичный каталог Polza в этом браузере не открылся.");
      });
    return () => controller.abort();
  }, []);

  return (
    <AtomCommercialShell title="ATOM · Статус подключений">
      <PageSEO title="ATOM · Статус подключений" description="Общедоступная проверка подключений. Недоступные данные отмечены статусом." url="https://skypka24.com/reliseii/owner" />
      <section className="atom-commercial__section">
        <AtomHeading>Проверка подключения</AtomHeading>
        <AtomText>
          Кабинет владельца показывает локальные данные этого браузера. Если серверных сведений нет, стоит статус
          «недоступно». Магазин, CRM и платежи Скупка24 отсюда не управляются.
        </AtomText>
        <div className="atom-commercial__grid">
          {unavailable.map(([title, text]) => (
            <AtomCard key={title}>
              <AtomHeading as="h2" size="lg">
                {title}
              </AtomHeading>
              <p className="atom-commercial__note">Статус: недоступно. {text}</p>
            </AtomCard>
          ))}
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Расходы
            </AtomHeading>
            {cost.present ? (
              <AtomText>
                Локальный журнал: {cost.requests} запросов. Себестоимость: неизвестна. Это не счёт и не live-биллинг.
              </AtomText>
            ) : (
              <p className="atom-commercial__note">Статус: нет локальных данных журнала расходов.</p>
            )}
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Память
            </AtomHeading>
            <AtomText>Локальных контуров памяти в этом браузере: {memory.accounts}.</AtomText>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Реферальная программа
            </AtomHeading>
            <p className="atom-commercial__note">Статус: недоступно. Выплаты пока недоступны.</p>
            <Link to="/reliseii/referral">Открыть раздел</Link>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Внешний вид и профили
            </AtomHeading>
            <AtomText>Доступно визуальных профилей: {Object.keys(FORMS).length - 1}.</AtomText>
            <Link to="/atom/lab">Открыть лабораторию</Link>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Голос
            </AtomHeading>
            <AtomText>Текущий голос: Deep_Voice_Man. Смена голоса в этом кабинете закрыта.</AtomText>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Каталог моделей Polza
            </AtomHeading>
            <AtomText>{catalogNote}</AtomText>
            <p className="atom-commercial__note">
              Маршрут рабочего пространства: {workspaceRoute.catalogType}. Живая модель ATOM: {workspaceRoute.liveAtomModel}.
              Генерация через Polza: {workspaceRoute.completions}.
            </p>
            {catalog && (
              <AtomText>
                chat {catalog.byType.chat ?? 0}, image {catalog.byType.image ?? 0}, video {catalog.byType.video ?? 0}, music{" "}
                {catalog.byType.music ?? 0}. {catalogPriceLine(catalog.models.find((item) => item.id === "openai/gpt-4o")) ??
                  "Цена openai/gpt-4o в ответе каталога не найдена."}
              </AtomText>
            )}
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Маркетинговые материалы
            </AtomHeading>
            <AtomText>Направлений: {DIRECTIONS.length}. Полный каталог изображений открывается в галерее.</AtomText>
            <Link to="/reliseii/preview">Открыть предпросмотр</Link>
          </AtomCard>
        </div>
      </section>
    </AtomCommercialShell>
  );
}
