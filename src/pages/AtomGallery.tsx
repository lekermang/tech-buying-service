import { useEffect, useMemo, useState } from "react";
import PageSEO from "@/components/seo/PageSEO";
import { AtomBadge, AtomButton, AtomCard, AtomHeading, AtomText } from "@/atom/design";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";

const roles = ["all", "direction", "capability", "demo", "hero", "mobile", "business", "ad-banner", "background", "icon"];

type ManifestFile = { path: string; role: string };

export default function AtomGallery() {
  const [role, setRole] = useState("all");
  const [all, setAll] = useState<ManifestFile[]>([]);
  useEffect(() => {
    fetch("/atom-ai/assets-manifest.json")
      .then((res) => res.json())
      .then((data) => setAll(data.files ?? []))
      .catch(() => setAll([]));
  }, []);
  const files = useMemo(() => all.filter((item) => role === "all" || item.role === role), [all, role]);

  return (
    <AtomCommercialShell title="ATOM — галерея">
      <PageSEO title="ATOM — галерея возможностей" description="Каталог оригинальных изображений ATOM." url="https://skypka24.com/reliseii/gallery" />
      <section className="atom-commercial__section">
        <AtomHeading>Галерея возможностей</AtomHeading>
        <AtomText>Оригинальные материалы ATOM. Нажмите на карточку, чтобы открыть файл.</AtomText>
        <div className="atom-commercial__actions">
          {roles.map((item) => (
            <AtomButton key={item} tone={role === item ? "primary" : "ghost"} onClick={() => setRole(item)}>
              {item === "all" ? "Все" : item}
            </AtomButton>
          ))}
        </div>
        <div className="atom-commercial__gallery">
          {files.map((item) => (
            <AtomCard key={item.path}>
              <a href={item.path} target="_blank" rel="noreferrer">
                <img src={item.path} alt={item.path} />
              </a>
              <AtomBadge>{item.role}</AtomBadge>
              <AtomText>{item.path}</AtomText>
            </AtomCard>
          ))}
        </div>
      </section>
    </AtomCommercialShell>
  );
}
