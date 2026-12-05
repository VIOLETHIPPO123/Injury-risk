import { useContext } from "react";
import Button from "./Button";
import NavMenu from "./NavMenu";
import { InsidePageContext, PageNavContext } from "./pageNav";
import "./PageLayout.css";

// The frame every sub-page sits in: the nav menu, then a title area (an optional back link,
// the page's <h1>, and `meta` under it), then the page's content, all at one content width.
// back: { label, onClick }. width: "xs" (360px), "sm" (480px), "md" (720px), "lg" (960px)
// or "full". The menu's items come from PageNavContext; a PageLayout inside another one
// leaves the menu out.
function PageLayout({
  title,
  back,
  meta,
  width = "full",
  className = "",
  titleClassName,
  children,
  ...rest
}) {
  const navItems = useContext(PageNavContext);
  const nested = useContext(InsidePageContext);
  const classes = ["page-layout", `page-layout-${width}`, className].filter(Boolean).join(" ");
  const hasHeader = back || title || meta;

  return (
    <InsidePageContext.Provider value={true}>
      <section className={classes} {...rest}>
        {navItems && !nested && <NavMenu items={navItems} />}
        {hasHeader && (
          <header className="page-layout-header">
            {back && (
              <Button variant="link" className="page-layout-back" onClick={back.onClick}>
                {back.label}
              </Button>
            )}
            {title && <h1 className={titleClassName}>{title}</h1>}
            {meta && <div className="page-layout-meta">{meta}</div>}
          </header>
        )}
        {children}
      </section>
    </InsidePageContext.Provider>
  );
}

export default PageLayout;
