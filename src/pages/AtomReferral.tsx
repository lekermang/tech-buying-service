import { useMemo, useState } from "react";
import PageSEO from "@/components/seo/PageSEO";
import { AtomButton, AtomCard, AtomHeading, AtomText } from "@/atom/design";
import { AtomCommercialShell } from "@/atom/commercial/AtomCommercialShell";
import { loadReferral } from "@/atom/commercial/localStore";

export default function AtomReferral() {
  const referral = useMemo(() => loadReferral(), []);
  const link = `${location.origin}/reliseii?ref=${referral.code}`;
  const [copied, setCopied] = useState("");

  return (
    <AtomCommercialShell title="ATOM — реферальная программа">
      <PageSEO title="ATOM — реферальная программа" description="Реферальный раздел ATOM. Выплаты пока недоступны." url="https://skypka24.com/reliseii/referral" />
      <section className="atom-commercial__section">
        <AtomHeading>Реферальная программа</AtomHeading>
        <AtomText>Здесь можно проверить вид ссылки. Код хранится в браузере, переходы по нему пока не учитываются.</AtomText>
        <p className="atom-commercial__note">Начисления и выплаты пока недоступны.</p>
        <AtomCard>
          <AtomHeading as="h2" size="lg">
            Ваш локальный код
          </AtomHeading>
          <AtomText>{referral.code}</AtomText>
          <AtomText>{link}</AtomText>
          <AtomButton
            onClick={async () => {
              try { await navigator.clipboard.writeText(link); } catch { setCopied("Скопируйте ссылку из строки выше."); return; }
              setCopied("Ссылка скопирована. Выплаты пока недоступны.");
            }}
          >
            Скопировать ссылку
          </AtomButton>
          {copied && <p className="atom-commercial__note">{copied}</p>}
        </AtomCard>
      </section>
    </AtomCommercialShell>
  );
}
