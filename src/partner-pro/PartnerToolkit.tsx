import { useState } from "react";
import { LESSONS, correctLessonAnswer } from "./academyContent";
import { PartnerReferralHub } from "./PartnerReferralHub";
import type { ReferralProgramView, ReferralQuery } from "./referralPresentation";
import { money, planGoal, rateLabel, referralProgress, type Kind, type ReferralSummary, type Tariffs } from "./partnerSupport";

const panel = "rounded-2xl border border-[#3b3426] bg-[#171613] p-4 sm:p-6 text-[#f4efe6]";
const action = "rounded-xl bg-[#e6bd67] px-4 py-2.5 font-semibold text-[#17120a] hover:bg-[#f1cc85] disabled:opacity-50";
const outline = "rounded-xl border border-[#6e5c38] px-3 py-2.5 text-[#eed6a0] hover:bg-[#2f281b]";
const muted = "text-sm leading-relaxed text-[#b8b2a7]";
const labels: Record<Kind, string> = { apple: "Apple", other: "Другая техника", repair: "Ремонт", gold: "Золото" };
const states: Record<ReferralSummary["state"], string> = {
  in_progress: "В процессе", pending: "На проверке", available: "Доступно", paid: "Выплачено", review: "Требует проверки",
};

type Props = {
  tariffs: Tariffs;
  goalRub: number;
  earnedThisMonthRub: number;
  completedLessonIds: readonly string[];
  inviteUrl: string | null;
  referrals: readonly ReferralSummary[];
  referralProgram?: ReferralProgramView | null; // V7 server projection; V6 fallback preserved
  onReferralQueryChange?: (query:ReferralQuery)=>Promise<void>;
  isTraining: boolean;
  onSaveGoal?: (goal: number) => Promise<void>;
  onCompleteLesson?: (lessonId: string, answer: number) => Promise<void>;
};

/** Add these cards to the existing Partner workspace; no local account, balance, API or router. */
export function PartnerToolkit(props: Props) {
  const [goal, setGoal] = useState(props.goalRub);
  const [kind, setKind] = useState<Kind>("apple");
  const [lessonIndex, setLessonIndex] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [goalFeedback, setGoalFeedback] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState("");
  const [practiceKind, setPracticeKind] = useState<Kind>("apple");
  const [practiceStep, setPracticeStep] = useState(0);
  const practicePrompts: Record<Kind, string> = {
    apple: "Учебный пример: клиент продаёт iPhone, не знает память и АКБ — запишите на осмотр.",
    other: "Учебный пример: клиент продаёт Android, модель уточнит приёмщик.",
    repair: "Учебный пример: телефон не заряжается; надёжная цена детали неизвестна — предложите диагностику.",
    gold: "Учебный пример: кольцо, владелец не знает пробу — запишите на осмотр без обещания цены.",
  };
  const lesson = LESSONS[lessonIndex];
  const completed = LESSONS.filter(x => props.completedLessonIds.includes(x.id)).length;
  const plan = planGoal(goal, props.earnedThisMonthRub, props.tariffs[kind]);
  const referrals = props.referrals.flatMap(summary => {
    const progress = referralProgress(summary);
    return progress ? [{ summary, progress }] : [];
  });

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyFeedback("Скопировано");
    } catch { setCopyFeedback("Выделите текст и скопируйте вручную."); }
  }
  async function saveGoal() {
    if (!props.onSaveGoal || !Number.isInteger(goal) || goal < 10000 || goal > 200000) return;
    setSavingGoal(true); setGoalFeedback("");
    try { await props.onSaveGoal(goal); setGoalFeedback("Цель сохранена."); }
    catch { setGoalFeedback("Не удалось сохранить. Попробуйте позже."); }
    finally { setSavingGoal(false); }
  }
  async function checkAnswer() {
    if (answer === null || !props.onCompleteLesson) return;
    if (!correctLessonAnswer(lesson.id, answer)) {
      setFeedback("Попробуйте ещё раз. " + lesson.explanation); return;
    }
    setBusy(true);
    try {
      await props.onCompleteLesson(lesson.id, answer);
      setFeedback("Верно! " + lesson.explanation);
    } catch { setFeedback("Ответ не сохранён. Попробуйте ещё раз."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 sm:space-y-6" aria-label="Инструменты Partner PRO">
    {props.isTraining && <p className="rounded-xl border border-amber-600/50 bg-amber-950/40 p-3 text-sm text-amber-100">Учебный режим. Расчёты и уроки не начисляют реальные деньги.</p>}
    <div className={panel}>
      <h2 className="text-xl font-semibold">Моя цель на месяц</h2>
      <p className={muted}>Посчитайте, сколько подтверждённых сделок нужно для достижения цели. Это ориентир, а не гарантированный доход.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[10000, 30000, 100000, 200000].map(v => <button key={v} type="button" className={goal === v ? action : outline} onClick={() => setGoal(v)}>{money(v)}</button>)}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Своя цель, ₽<input className="mt-1 block w-full rounded-xl border border-[#57503e] bg-[#24211b] p-3" type="number" min={10000} max={200000} step={1000} value={Number.isFinite(goal) ? goal : ""} onChange={e => setGoal(e.target.valueAsNumber)} /></label>
        <label className="text-sm">Направление<select className="mt-1 block w-full rounded-xl border border-[#57503e] bg-[#24211b] p-3" value={kind} onChange={e => setKind(e.target.value as Kind)}>{Object.entries(labels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
      </div>
      <p className="mt-4 text-sm">Ставка: <strong>{rateLabel(props.tariffs[kind])}</strong> за подтверждённую сделку.</p>
      {plan ? <div className="mt-4 space-y-3">
        <div className="flex flex-wrap justify-between gap-2 text-sm"><span>Начислено в этом месяце: {money(props.earnedThisMonthRub)}</span><strong>{plan.progress}%</strong></div>
        <progress className="h-3 w-full accent-[#e6bd67]" max={100} value={plan.progress} aria-label="Прогресс цели" />
        <p className="text-lg font-semibold">Осталось {money(plan.left)}</p>
        <p className={muted}>{plan.left === 0 ? "Цель достигнута!" : "Нужно ещё " + (plan.dealsMin === plan.dealsMax ? plan.dealsMin : plan.dealsMin + "–" + plan.dealsMax) + " сделок при указанной ставке."}</p>
      </div> : <p className="mt-4 text-amber-200">Введите цель 10 000–200 000 ₽ и выберите направление с утверждённой ставкой.</p>}
      <button type="button" className={action + " mt-4"} disabled={savingGoal || !props.onSaveGoal || !Number.isInteger(goal) || goal < 10000 || goal > 200000} onClick={saveGoal}>{savingGoal ? "Сохраняем…" : "Сохранить цель"}</button>
      <p className={muted} role="status">{goalFeedback}</p>
    </div>

    <div className={panel}>
      <h2 className="text-xl font-semibold">Академия</h2>
      <p className={muted}>Пройдено {completed} из {LESSONS.length}. Начните с коротких уроков и применяйте подсказки в заявках.</p>
      <progress className="mt-3 h-3 w-full accent-[#e6bd67]" value={completed} max={LESSONS.length} aria-label="Прогресс обучения" />
      <label className="mt-4 block text-sm">Урок<select value={lessonIndex} disabled={busy} onChange={e => { setLessonIndex(Number(e.target.value)); setAnswer(null); setFeedback(""); setCopyFeedback(""); }} className="mt-1 block w-full rounded-xl border border-[#57503e] bg-[#24211b] p-3">{LESSONS.map((l, i) => <option key={l.id} value={i}>{props.completedLessonIds.includes(l.id) ? "✓ " : ""}{l.title} · {l.minutes} мин</option>)}</select></label>
      <h3 className="mt-4 text-lg font-semibold">{lesson.title}</h3>
      <p className={muted}>{lesson.objective}</p>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">{lesson.checklist.map(item => <li key={item}>{item}</li>)}</ul>
      <div className="mt-4 rounded-xl bg-[#24211b] p-4"><h4 className="font-semibold">Сообщение клиенту</h4><p className="mt-2 text-sm leading-relaxed">{lesson.script}</p><button className={outline + " mt-3"} type="button" onClick={() => copy(lesson.script)}>Скопировать</button></div>
      <fieldset className="mt-5 space-y-2"><legend className="mb-2 font-semibold">{lesson.scenario}</legend>
        {lesson.choices.map((choice, i) => <label key={choice} className="flex gap-2 rounded-xl border border-[#4e4738] p-3 text-sm"><input type="radio" name={"academy-" + lesson.id} checked={answer === i} onChange={() => {setAnswer(i); setFeedback("");}} disabled={busy} />{choice}</label>)}
      </fieldset>
      <button type="button" className={action + " mt-3"} onClick={checkAnswer} disabled={busy || answer === null || !props.onCompleteLesson || props.completedLessonIds.includes(lesson.id)}>{props.completedLessonIds.includes(lesson.id) ? "Урок пройден" : busy ? "Проверяем…" : "Ответить"}</button>
      <p className="mt-2 text-sm" role="status">{feedback}</p>
    </div>

    <div className={panel}>
      <h2 className="text-xl font-semibold">Попробуйте учебную заявку</h2>
      <p className={muted}>Симуляция без отправки данных в CRM, без реального кода и без денег.</p>
      <select aria-label="Учебное направление" className="mt-3 block w-full rounded-xl border border-[#57503e] bg-[#24211b] p-3" value={practiceKind} onChange={e => { setPracticeKind(e.target.value as Kind); setPracticeStep(0); }}>{Object.entries(labels).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
      <p className="mt-4 text-sm">{practicePrompts[practiceKind]}</p>
      <ol className="mt-3 space-y-2 text-sm">{["Уточнить, что клиент хочет продать или починить, и предложить визит", "Согласовать время визита и показать сообщение с учебным кодом", "Приёмщик проверяет товар и оформляет подтверждённую операцию", "Посмотреть условный результат; реальное начисление: 0 ₽"].map((item, i) => <li key={item} className={practiceStep > i ? "text-emerald-300" : i === practiceStep ? "font-semibold text-amber-100" : "text-[#999184]"}>{practiceStep > i ? "✓ " : "• "}{item}</li>)}</ol>
      <button type="button" className={action + " mt-4"} onClick={() => setPracticeStep(step => step === 4 ? 0 : step + 1)}>{practiceStep === 4 ? "Повторить обучение" : "Следующий учебный шаг"}</button>
      {practiceStep === 4 && <p className="mt-3 text-sm text-emerald-300" role="status">Учебный цикл завершён. Теперь создайте настоящую заявку в существующем разделе кабинета, когда будете готовы.</p>}
    </div>

    {props.referralProgram ? <PartnerReferralHub data={props.referralProgram} onQueryChange={props.onReferralQueryChange} /> : props.inviteUrl && <div className={panel}>
      <h2 className="text-xl font-semibold">Пригласить партнёра</h2>
      <p className={muted}>{money(props.tariffs.referralBonus)} после трёх проверенных выкупов устройств приглашённым партнёром. Регистрация сама по себе не даёт бонуса.</p>
      <label className="mt-4 block text-sm">Ваша ссылка<input readOnly value={props.inviteUrl} className="mt-1 w-full rounded-xl border border-[#57503e] bg-[#24211b] p-3" /></label>
      <button className={outline + " mt-3"} type="button" onClick={() => copy(props.inviteUrl!)}>Скопировать ссылку</button>
      {referrals.length === 0 && <p className="mt-4 text-sm text-[#b8b2a7]">Пока нет приглашённых партнёров.</p>}
      <div className="mt-4 space-y-3">{referrals.map(({summary, progress}) => <div key={summary.inviteeId} className="rounded-xl border border-[#3b3426] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><strong>{summary.inviteeLabel}</strong><span>{progress.done}/{progress.required}</span></div>
        <progress className="mt-3 h-3 w-full accent-[#e6bd67]" max={progress.required} value={progress.done} aria-label={"Прогресс — " + summary.inviteeLabel} />
        <p className={muted}>{states[summary.state]} · {money(summary.bonus)}</p>
      </div>)}</div>
    </div>}
    <p className="text-sm text-[#b8b2a7]" role="status">{copyFeedback}</p>
  </section>;
}
