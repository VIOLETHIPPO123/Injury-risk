import { useContext, useEffect } from "react";
import NavMenu from "../NavMenu";
import RosterLink from "../RosterLink";
import { NavContext } from "./NavContext";
import { SectionContext } from "./SectionContext";
import { SectionIcon } from "../SectionIcon";
import "./PageLayout.css";

const SITE = "Sidelined";

// The frame every page but the home page uses: a toolbar with the navigation menu and an
// optional back link, the title area (title, subtitle, actions beside the title) and the
// content, at one of the set widths: "narrow" (a form or one player), "medium" (text and the
// roster), "wide" (grids) or "full" (the app's whole width). The header always lines up on the
// same left edge; only the content narrows. It names the browser tab after the page, and the
// title can take focus, so App can move focus there when the page changes.
function PageLayout({ title, subtitle, back, actions, width = "medium", className = "", children }) {
  const navItems = useContext(NavContext);
  const section = useContext(SectionContext);

  useEffect(() => {
    document.title = typeof title === "string" ? `${title} · ${SITE}` : SITE;
  }, [title]);

  return (
    <section className={`page page-${width} section-${section ?? "brand"} ${className}`.trim()}>
      {(navItems || back) && (
        <div className="page-toolbar">
          {navItems && <NavMenu items={navItems} />}
          {back && <RosterLink onClick={back.onClick}>{back.label}</RosterLink>}
        </div>
      )}
      <header className="page-header">
        <div className="page-title-row">
          <div className="page-title-group">
            {section && (
              <span className="page-icon">
                <SectionIcon id={section} />
              </span>
            )}
            <h1 className="page-title" tabIndex={-1}>{title}</h1>
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </div>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </header>
      <div className="page-content">{children}</div>
    </section>
  );
}

export default PageLayout;
