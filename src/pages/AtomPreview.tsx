import { useEffect, useState } from "react";
import PageSEO from "@/components/seo/PageSEO";
import { AtomButton, AtomCard, AtomHeading, AtomText } from "@/atom/design";
import { AtomOrb } from "@/atom/Orb";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";
import { FORMS, type PrismKey } from "@/atom/sphere/atom-prism.mjs";
import { signalPrism } from "@/atom/sphere/signals";
import { DIRECTIONS } from "@/atom/commercial/catalog";

type ManifestFile = { path: string; role: string };

export default function AtomPreview() {
  const [files, setFiles] = useState<ManifestFile[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/atom-ai/assets-manifest.json")
      .then((res) => res.json())
      .then((data) => setFiles(data.files ?? []))
      .catch(() => setError("Манифест изображений не загрузился."));
  }, []);

  return (
    <AtomCommercialShell title="ATOM — предпросмотр">
      <PageSEO title="ATOM — предпросмотр компонентов" description="Локальная страница предпросмотра компонентов и изображений ATOM." url="https://skypka24.com/reliseii/preview" />
      <section className="atom-commercial__section">
        <AtomHeading>Кем станет Атом?</AtomHeading>
        <AtomText>Выберите образ или скажите «Атом, стань котом». Через несколько секунд частицы снова соберутся в сферу.</AtomText>
        <div className="atom-shapes">
          <AtomOrb size="studio" />
          <div className="atom-commercial__chips">
            {(Object.keys(FORMS) as PrismKey[]).filter(key => key !== "picture").map(key => (
              <AtomButton tone="ghost" key={key} onClick={() => signalPrism(key)}>{FORMS[key]}</AtomButton>
            ))}
          </div>
        </div>
        <AtomHeading as="h2" size="lg">
          Направления
        </AtomHeading>
        <div className="atom-commercial__grid">
          {DIRECTIONS.map((item) => (
            <AtomCard key={item.id}>
              <img loading="lazy" src={item.image} alt={item.name} />
              <AtomText>{item.name}</AtomText>
            </AtomCard>
          ))}
        </div>
        <AtomHeading as="h2" size="lg">
          Все изображения
        </AtomHeading>
        {error && <p className="atom-commercial__note">{error}</p>}
        <div className="atom-commercial__gallery">
          {files.map((item) => (
            <AtomCard key={item.path}>
              <img loading="lazy" src={item.path} alt={item.path} />
              <AtomText>
                {item.role}: {item.path}
              </AtomText>
            </AtomCard>
          ))}
        </div>
      </section>
    </AtomCommercialShell>
  );
}
