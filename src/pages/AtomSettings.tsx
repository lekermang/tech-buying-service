import { useState } from "react";
import PageSEO from "@/components/seo/PageSEO";
import { AtomButton, AtomCard, AtomHeading, AtomText } from "@/atom/design";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";
import { loadAtomSettings, saveAtomSettings, type AtomLocalSettings } from "@/atom/commercial/localStore";

export default function AtomSettings() {
  const [settings, setSettings] = useState<AtomLocalSettings>(() => loadAtomSettings());
  const [saved, setSaved] = useState("");

  const update = (patch: Partial<AtomLocalSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    setSaved("");
  };

  return (
    <AtomCommercialShell title="ATOM — настройки">
      <PageSEO title="ATOM — настройки" description="Локальные настройки внешнего вида ATOM. Голос Deep_Voice_Man не меняется." url="https://skypka24.com/reliseii/settings" />
      <section className="atom-commercial__section">
        <AtomHeading>Настройки</AtomHeading>
        <AtomText>Параметры сохраняются только в этом браузере. Голос остаётся Deep_Voice_Man и здесь не переключается.</AtomText>
        <AtomCard>
          <label className="atom-commercial__field">
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(event) => update({ reducedMotion: event.target.checked })}
            />
            Уменьшить движение
          </label>
          <label className="atom-commercial__field">
            Скорость движения
            <input
              type="range"
              min={0.5}
              max={1}
              step={0.1}
              value={settings.fiberDensity}
              onChange={(event) => update({ fiberDensity: Number(event.target.value) })}
            />
          </label>
          <label className="atom-commercial__field">
            Плотность частиц
            <input
              type="range"
              min={0.5}
              max={1}
              step={0.1}
              value={settings.neuronDensity}
              onChange={(event) => update({ neuronDensity: Number(event.target.value) })}
            />
          </label>
          <label className="atom-commercial__field">
            Свечение
            <input
              type="range"
              min={0.4}
              max={1.2}
              step={0.1}
              value={settings.glow}
              onChange={(event) => update({ glow: Number(event.target.value) })}
            />
          </label>
          <AtomButton
            onClick={() => {
              saveAtomSettings(settings);
              setSaved("Настройки сохранены в этом браузере.");
            }}
          >
            Сохранить
          </AtomButton>
          {saved && <p className="atom-commercial__note">{saved}</p>}
        </AtomCard>
      </section>
    </AtomCommercialShell>
  );
}
