import { createContext } from "react";

// The nav menu's items ([{ label, onClick }]) for every PageLayout below. App provides them;
// null means no menu (the home page, whose feature cards already lead everywhere).
export const PageNavContext = createContext(null);

// True inside a PageLayout, so a page shown within another page (the search inside the
// player page's compare panel) doesn't bring a second nav menu with it.
export const InsidePageContext = createContext(false);
