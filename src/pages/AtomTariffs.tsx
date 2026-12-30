import { Link } from "react-router-dom";
import PageSEO from "@/components/seo/PageSEO";
import { AtomButton, AtomCard, AtomHeading, AtomText } from "@/atom/design";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";

export default function AtomTariffs() {
  return (
    <AtomCommercialShell title="ATOM — тарифы">
      <PageSEO title="ATOM — тарифы"         description="Тарифы ATOM. Страница не меняет живые тарифы." url="https://skypka24.com/reliseii/tariffs" />
      <section className="atom-commercial__section">
        <AtomHeading>Тарифы</AtomHeading>
        <AtomText>
          Страница не меняет живые тарифы. Актуальные пакеты ATOM появятся после публикации прайса.
        </AtomText>
        <div className="atom-commercial__grid">
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Бесплатный старт
            </AtomHeading>
            <AtomText>Можно открыть рабочее пространство и начать текстовый разговор без оплаты.</AtomText>
            <Link className="atom-btn atom-btn--primary" to="/reliseii/app">
              Начать бесплатно
            </Link>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Платные пакеты
            </AtomHeading>
            <p className="atom-commercial__note">Оплата пакетов ATOM пока недоступна.</p>
            <AtomButton tone="ghost" disabled>
              Оплата недоступна
            </AtomButton>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h2" size="lg">
              Магазин Скупка24
            </AtomHeading>
            <AtomText>Оплата техники, ремонта и безопасных сделок остаётся в магазине и не переносится в ATOM.</AtomText>
            <Link className="atom-btn atom-btn--ghost" to="/">
              Вернуться в магазин
            </Link>
          </AtomCard>
        </div>
      </section>
    </AtomCommercialShell>
  );
}
