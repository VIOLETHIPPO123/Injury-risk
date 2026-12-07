import { createContext } from "react";

// Which of the home page's four sections the current page belongs to ("roster", "search",
// "my-roster", "about"), so the page takes that section's color and icon. Null: the brand's.
export const SectionContext = createContext(null);
