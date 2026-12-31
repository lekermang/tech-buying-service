import Header from "@/components/skupka/Header";
import { AtomOrb } from "@/atom/Orb";

export default function Reliseii() {
  return (
    <div className="min-h-screen bg-[#070b12] text-white">
      <Header scrollTo={(href) => { window.location.href = "/" + href; }} />
      <main className="mx-auto flex max-w-3xl flex-col items-center px-4 pb-20 pt-28 text-center">
        <AtomOrb size="brand" />
        <p className="font-roboto text-xs uppercase tracking-[0.28em] text-[#9fd0ff]">ATOM</p>
        <h1 className="mt-3 font-oswald text-4xl font-bold sm:text-5xl">Атом решит любую задачу.</h1>
        <p className="mt-4 max-w-xl font-roboto text-base leading-relaxed text-white/70">
          Живая сфера — персонаж студии. Голос и состояние идут из одного контроллера Атома.
        </p>
      </main>
    </div>
  );
}
