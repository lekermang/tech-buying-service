import { FormEvent, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import PageSEO from "@/components/seo/PageSEO";
import { AtomBadge, AtomButton, AtomCard, AtomHeading, AtomSlogan, AtomText } from "@/atom/design";
import { AtomOrb } from "@/atom/Orb";
import { prismCommand } from "@/atom/sphere/atom-prism.mjs";
import { localPrism } from "@/atom/sphere/signals";
import { useAtom } from "@/atom/AtomProvider";
import { atom } from "@/atom/runtime";
import { DIRECTIONS, NOT_READY_CLAIMS } from "@/atom/commercial/catalog";
import { setAtomHandoff } from "@/atom/commercial/handoff";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";
import { promptAtomInstall } from "@/atom/commercial/pwa";

export default function Reliseii() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [installNote, setInstallNote] = useState("");
  const {voice:voiceReady,phase} = useAtom();
  const [reaction,setReaction] = useState("");

  const hero = useRef<HTMLElement>(null);
  const localShape = !files.length && !!prismCommand(text);
  function showForm(command: string) {
    const reply = localPrism(command);
    if (!reply) return false;
    setReaction(reply);
    if (prismCommand(command)) {
      const field = hero.current?.querySelector("textarea");
      if (document.activeElement === field) field?.blur();
      requestAnimationFrame(() => {
        const ball = hero.current?.querySelector(".s24-orb--brand");
        if (!ball) return;
        const rect = ball.getBoundingClientRect();
        if (rect.top < 8 || rect.bottom > (window.visualViewport?.height ?? innerHeight) - 8) {
          ball.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
      });
    }
    return true;
  }
  const start = (prompt?: string) => {
    if (!files.length && showForm(prompt ?? text)) { setText(""); return; }
    setAtomHandoff({ text: prompt ?? text, files });
    navigate("/reliseii/app");
  };

  const install = async () => {
    const prompted = await promptAtomInstall();
    if (prompted) return;
    setInstallNote("В Safari нажмите «Поделиться» и «На экран Домой». В Chrome откройте меню и выберите установку, если она доступна.");
  };

  const gallery = useMemo(
    () => DIRECTIONS.flatMap((item) => item.capabilities.map((src) => ({ src, name: item.name }))),
    [],
  );

  return (
    <AtomCommercialShell title="ATOM — Твой интеллект. Твои возможности. Твой АТОМ">
      <PageSEO
        title="ATOM — Твой интеллект. Твои возможности. Твой АТОМ"
        description="ATOM помогает вести разговор, помнить контекст и переходить к делу. Двенадцать направлений."
        url="https://skypka24.com/reliseii"
        ogImage="https://skypka24.com/atom-ai/hero/hero-atom.avif"
      />

      <section ref={hero} className="atom-commercial__hero atom-stage">
        <AtomOrb size="brand" />
        <div className="atom-commercial__hero-copy">
          <h1>Твой интеллект. Твои возможности. Твой АТОМ</h1>
          <AtomSlogan variant="secondary" />
          <AtomText>
            Нажмите на сферу и задайте вопрос. Атом сохранит ход беседы в текущем сеансе.
          </AtomText>
          <form
            className="atom-commercial__composer"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              start();
            }}
          >
            <label>
              <span className="sr-only">Запрос</span>
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                data-prism-target="prompt" rows={2}
                placeholder="Опишите идею или напишите «Улыбнись»"
              />
            </label>
            <div className="atom-commercial__actions">
              <AtomButton tone="voice" onClick={() => atom.toggle()} disabled={!voiceReady}>
                {phase === "off" ? "Микрофон" : "Завершить разговор"}
              </AtomButton>
              <label data-prism-attach="" className="atom-btn atom-btn--ghost">
                Прикрепить фото
                <input
                  type="file" multiple
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 4))}
                />
              </label>
              <AtomButton type="submit">{localShape ? "Показать" : "Начать бесплатно"}</AtomButton>
              <AtomButton tone="ghost" onClick={() => void install()}>
                Установить ATOM
              </AtomButton>
            </div>
            <div className="atom-actions" aria-label="Примеры реакций">
              {["Улыбнись","Стань котом","Покажи робота","Покажи сердце","Стань хаски","Покажи феникса","Стань спорткаром","Покажи салют"].map(command =>
                <button key={command} type="button" onClick={()=>showForm(command)}>{command}</button>)}
            </div>
            <div aria-live="polite" className="atom-commercial__muted">{reaction}</div>
            {!voiceReady && (
              <p className="atom-commercial__note">Голос сейчас недоступен. Можно начать с текстового запроса.</p>
            )}
            {files.length > 0 && <p className="atom-commercial__muted">Выбрано фото: {files.length}</p>}
            {installNote && <p className="atom-commercial__note">{installNote}</p>}
          </form>
        </div>
      </section>

      <section className="atom-commercial__section atom-commercial__intro" id="intro">
        <div>
          <AtomHeading as="h2" size="lg">
            Один интеллект для разговора и дела
          </AtomHeading>
          <AtomText>
            ATOM помогает сформулировать мысль, удержать контекст и выбрать следующий шаг. Разговор можно начать сразу и
            продолжить в рабочем пространстве.
          </AtomText>
          <div className="atom-commercial__actions">
            <Link className="atom-btn atom-btn--primary" to="/reliseii/app">
              Открыть рабочее пространство
            </Link>
            <Link className="atom-btn atom-btn--ghost" to="/reliseii/gallery">
              Смотреть галерею
            </Link>
          </div>
        </div>
        <div className="atom-commercial__intro-brain">
          <img loading="lazy" className="atom-commercial__direction-image" src="/atom-ai/hero/hero-atom.avif" alt="Визуальная коллекция Атома" />
        </div>
      </section>

      <section className="atom-commercial__section" id="directions">
        <AtomHeading as="h2" size="lg">
          Двенадцать направлений
        </AtomHeading>
        <AtomText>Выберите задачу: личные планы, работа, фото, тексты, учёба или память разговора.</AtomText>
        <div className="atom-commercial__grid">
          {DIRECTIONS.map((item) => (
            <AtomCard key={item.id}>
              <img className="atom-commercial__direction-image" src={item.image} alt={item.name} />
              <AtomBadge>{item.name}</AtomBadge>
              <AtomHeading as="h3" size="lg">
                {item.headline}
              </AtomHeading>
              <AtomText>{item.description}</AtomText>
              <p className="atom-commercial__note">{item.readinessNote}</p>
              <Link className="atom-btn atom-btn--primary" to={item.path}>
                Открыть {item.name}
              </Link>
            </AtomCard>
          ))}
        </div>
      </section>

      <section className="atom-commercial__section" id="gallery">
        <AtomHeading as="h2" size="lg">
          Галерея возможностей
        </AtomHeading>
        <AtomText>Оригинальные образы направлений ATOM.</AtomText>
        <div className="atom-commercial__gallery">
          {gallery.map((item) => (
            <img key={item.src} src={item.src} alt={item.name} />
          ))}
        </div>
        <Link className="atom-btn atom-btn--ghost" to="/reliseii/gallery">
          Открыть полную галерею
        </Link>
      </section>

      <section className="atom-commercial__section" id="voice">
        <AtomHeading as="h2" size="lg">
          Голос
        </AtomHeading>
        <AtomText>Говорите с ATOM так же, как в рабочем пространстве. Ответ звучит тем же голосом.</AtomText>
      </section>

      <section className="atom-commercial__section" id="memory">
        <AtomHeading as="h2" size="lg">
          Память
        </AtomHeading>
        <AtomText>
          Разговор сохраняется в этом браузере. Можно спросить, с чего началась беседа. Память между устройствами пока
          недоступна.
        </AtomText>
      </section>

      <section className="atom-commercial__section" id="business">
        <AtomHeading as="h2" size="lg">
          Для работы
        </AtomHeading>
        <img className="atom-commercial__direction-image" src="/atom-ai/business/business-04.avif" alt="BUSINESS" />
        <AtomText>В BUSINESS можно разобрать бриф, письмо и следующий шаг.</AtomText>
        <Link className="atom-btn atom-btn--ghost" to="/reliseii/business">
          Страница BUSINESS
        </Link>
      </section>

      <section className="atom-commercial__section" id="sites">
        <AtomHeading as="h2" size="lg">
          Создание сайтов
        </AtomHeading>
        <p className="atom-commercial__note">Конструктор сайтов пока недоступен.</p>
      </section>

      <section className="atom-commercial__section" id="tariffs">
        <AtomHeading as="h2" size="lg">
          Тарифы
        </AtomHeading>
        <AtomText>Страница не меняет живые тарифы. Актуальные пакеты ATOM появятся после публикации прайса.</AtomText>
        <Link className="atom-btn atom-btn--ghost" to="/reliseii/tariffs">
          Открыть раздел тарифов
        </Link>
      </section>

      <section className="atom-commercial__section" id="referral">
        <AtomHeading as="h2" size="lg">
          Реферальная программа
        </AtomHeading>
        <p className="atom-commercial__note">Реферальные выплаты пока недоступны.</p>
        <Link className="atom-btn atom-btn--ghost" to="/reliseii/referral">
          Открыть реферальный раздел
        </Link>
      </section>

      <section className="atom-commercial__section" id="faq">
        <AtomHeading as="h2" size="lg">
          Частые вопросы
        </AtomHeading>
        <div className="atom-commercial__grid">
          <AtomCard>
            <AtomHeading as="h3" size="lg">
              Генерация видео
            </AtomHeading>
            <AtomText>Можно собрать сценарий и структуру ролика. Готовый видеофайл пока недоступен.</AtomText>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h3" size="lg">
              Где открыть рабочий ATOM?
            </AtomHeading>
            <AtomText>В рабочем пространстве на этой платформе.</AtomText>
          </AtomCard>
          <AtomCard>
            <AtomHeading as="h3" size="lg">
              Меняются ли тарифы магазина?
            </AtomHeading>
            <AtomText>Нет. Витрина Скупка24 и живые тарифы остаются прежними.</AtomText>
          </AtomCard>
        </div>
      </section>

      <section className="atom-commercial__section" id="legal">
        <AtomHeading as="h2" size="lg">
          Правовые ссылки
        </AtomHeading>
        <AtomText>Политика конфиденциальности и оферта ATOM пока не опубликованы. Реквизиты магазина открываются отдельно.</AtomText>
        <Link to="/requisites">Реквизиты</Link>
      </section>

      <section className="atom-commercial__section" id="contacts">
        <AtomHeading as="h2" size="lg">
          Контакты
        </AtomHeading>
        <AtomText>Скупка24 · Калуга, ул. Кирова, 11</AtomText>
        <a href="tel:+79929990333">+7 (992) 999-03-33</a>
      </section>

      <section className="atom-commercial__section" id="limits">
        <AtomHeading as="h2" size="lg">
          Пока недоступно
        </AtomHeading>
        <ul className="atom-commercial__limits">
          {NOT_READY_CLAIMS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </AtomCommercialShell>
  );
}
