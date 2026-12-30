import { useEffect, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { AtomPage } from "@/atom/design";
import { RELISEII_NAV } from "@/atom/commercial/catalog";
import { useAtomPwa } from "@/atom/commercial/useAtomPwa";
import "@/atom/commercial/commercial.css";

export function AtomCommercialShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  useAtomPwa(true);
  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <AtomPage className="atom-commercial">
      <div className="atom-commercial__wrap">
        <nav className="atom-commercial__nav" aria-label="ATOM">
          <Link to="/reliseii">
            <span className="atom-word">Атом AI</span>
          </Link>
          <div className="atom-commercial__nav-links">
            {RELISEII_NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === "/reliseii"}>
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
        {children}
      </div>
    </AtomPage>
  );
}
