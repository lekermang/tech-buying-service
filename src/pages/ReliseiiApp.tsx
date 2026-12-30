import PageSEO from "@/components/seo/PageSEO";
import Workspace from "@/atom/Workspace";


export default function ReliseiiApp() {
  // useAtomPwa is applied once by Workspace.
  return (
    <>
      <PageSEO
        title="ATOM — рабочее пространство"
        description="Рабочее пространство ATOM: текст, фото, голос и локальная память."
        url="https://skypka24.com/reliseii/app"
      />
      <Workspace commercial />
    </>
  );
}
