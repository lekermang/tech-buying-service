import { Link } from "react-router-dom";
import PageSEO from "@/components/seo/PageSEO";
import { AtomCard, AtomHeading, AtomText } from "@/atom/design";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";
import { costSummary, memorySummary } from "@/atom/commercial/localStore";

export default function AtomCabinet() {
  const memory = memorySummary();
  const cost = costSummary();
  const client = typeof localStorage !== "undefined" ? localStorage.getItem("client_token") : null;

  return (
    <AtomCommercialShell title="ATOM — личный кабинет">
      <PageSEO title="ATOM — личный кабинет" description="Локальный кабинет ATOM: память, расходы и вход в кабинет магазина." url="https://skypka24.com/reliseii/cabinet" />
      <section className="atom-commercial__section">
        <AtomHeading>Личный кабинет</AtomHeading>
        <AtomText>Здесь видны данные этого браузера. Серверный кабинет ATOM пока недоступен.</AtomText>
        <div className="atom-commercial__grid">
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Память разговора
            </AtomHeading>
            <AtomText>
              {memory.accounts
                ? `Найдено локальных записей памяти: ${memory.accounts}.`
                : "Локальная память ещё пуста. Начните разговор в рабочем пространстве."}
            </AtomText>
            <Link className="atom-btn atom-btn--primary" to="/reliseii/app">
              Продолжить разговор
            </Link>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Расходы
            </AtomHeading>
            {cost.present ? (
              <AtomText>
                Локальный журнал: {cost.requests} запросов, предотвращено повторов: {cost.duplicatesPrevented}. Стоимость
                остаётся неизвестной.
              </AtomText>
            ) : (
              <p className="atom-commercial__note">Статус: нет локальных данных о запросах.</p>
            )}
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Аккаунт магазина
            </AtomHeading>
            <AtomText>
              {client ? "В этом браузере есть токен кабинета Скупка24." : "Токен кабинета магазина в этом браузере не найден."}
            </AtomText>
            <Link className="atom-btn atom-btn--ghost" to="/cabinet">
              Открыть кабинет магазина
            </Link>
          </AtomCard>
        </div>
      </section>
    </AtomCommercialShell>
  );
}
