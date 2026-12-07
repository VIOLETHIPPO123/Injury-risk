import { useContext } from "react";
import NavMenu from "../NavMenu";
import RosterLink from "../RosterLink";
import { NavContext } from "./NavContext";
import "./PageLayout.css";

// The frame every page but the home page uses: the navigation menu, an optional back link, the
// title area (title, subtitle, actions beside the title) and the content, at one of the set
// widths: "narrow" (a form or one player), "medium" (text and the roster), "wide" (grids) or
// "full" (the app's whole width).
function PageLayout({ title, subtitle, back, actions, width = "medium", className = "", children }) {
  const navItems = useContext(NavContext);

  return (
    <section className={`page page-${width} ${className}`.trim()}>
      {navItems && <NavMenu items={navItems} />}
      <header className="page-header">
        {back && <RosterLink onClick={back.onClick}>{back.label}</RosterLink>}
        <div className="page-title-row">
          <h1 className="page-title">{title}</h1>
          {actions && <div className="page-actions">{actions}</div>}
        </div>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </header>
      <div className="page-content">{children}</div>
    </section>
  );
}

export default PageLayout;
