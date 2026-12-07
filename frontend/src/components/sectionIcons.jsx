// The four sections' line icons, shared by the home page's feature cards and every page's title.
// Drawn in the current text color (currentColor).
export const ICONS = {
  roster: (
    <path d="M4 6h16M4 12h16M4 18h10" />
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.5-4.5" />
    </>
  ),
  "my-roster": (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 3h6v3H9zM9 11h6M9 15h6" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
};
