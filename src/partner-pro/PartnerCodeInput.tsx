import { useRef, useState } from "react";
import { isVisitCode } from "./partnerSupport";

export type LeadPreview = {
  leadId: string; direction: "buyback" | "repair" | "gold" | "sale";
  title: string; managerLabel: string; scheduledLabel: string;
};
/** Mount within existing Staff form. The parent owns draft binding and normal transaction commit. */
export function PartnerCodeInput({ direction, resolveLead, onSelected }: {
  direction: LeadPreview["direction"];
  resolveLead: (code: string, direction: LeadPreview["direction"]) => Promise<LeadPreview | null>;
  onSelected: (lead: LeadPreview | null) => void;
}) {
  const [code, setCode] = useState("");
  const [lead, setLead] = useState<LeadPreview | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const revision = useRef(0);

  function change(value: string) {
    if (!/^[0-9]{0,4}$/.test(value)) return;
    revision.current++;
    setCode(value); setLead(null); setStatus(""); setLoading(false); onSelected(null);
  }
  async function search() {
    if (!isVisitCode(code) || loading) return;
    const ticket = ++revision.current;
    setStatus(""); setLead(null); onSelected(null); setLoading(true);
    try {
      const result = await resolveLead(code, direction);
      if (ticket !== revision.current) return;
      if (!result || result.direction !== direction) {
        setStatus("Заявка не найдена или недоступна для этой формы."); return;
      }
      setLead(result);
      setStatus("Проверьте сведения и подтвердите привязку к черновику.");
    } catch {
      if (ticket === revision.current) setStatus("Не удалось найти заявку. Попробуйте позднее.");
    } finally { if (ticket === revision.current) setLoading(false); }
  }
  return <fieldset className="rounded-xl border border-[#77643f] p-3">
    <legend className="px-2 text-sm font-medium">Код заявки Partner PRO (если есть)</legend>
    <div className="flex flex-wrap gap-2">
      <input aria-label="Четырёхзначный код заявки" className="w-32 rounded-md border bg-background p-2 text-lg font-mono" autoComplete="off" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={code} onChange={e => change(e.target.value)} />
      <button type="button" className="rounded-md border px-3 py-2 disabled:opacity-50" onClick={search} disabled={!isVisitCode(code) || loading}>{loading ? "Ищем…" : "Найти заявку"}</button>
      <button type="button" className="rounded-md border px-3 py-2" onClick={() => change("")}>Очистить</button>
    </div>
    <p role="status" className="mt-2 text-sm">{status}</p>
    {lead && <div className="mt-3 space-y-1 text-sm">
      <strong>{lead.title}</strong><p>Партнёр: {lead.managerLabel}</p><p>Запись: {lead.scheduledLabel}</p>
      <button type="button" className="mt-2 rounded-md bg-amber-500 px-3 py-2 font-medium text-black" onClick={() => { onSelected(lead); setStatus("Заявка выбрана. Оформите сделку обычным способом."); }}>Заполнить черновик</button>
      <p className="text-muted-foreground">Поиск не создаёт товар, кассовую операцию или начисление.</p>
    </div>}
  </fieldset>;
}
