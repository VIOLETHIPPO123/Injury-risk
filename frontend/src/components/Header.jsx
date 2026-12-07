import StaggeredText from "./StaggeredText";
import "./Header.css";

const TITLE = "SIDELINED";
const TAGLINE = "Measure the Strain. Master the Game.";

// Title letters drop in, then the tagline rises word by word. The header stays mounted
// across views, so this plays once per page load. The title is a button back to the home
// page; it stays a button on the home page too (marked as the current page), because
// swapping the element would remount the letters and replay the animation.
// On the home page the title is the page's heading; elsewhere the page has its own, so the
// title is only a link home (role="presentation" keeps the same element, so nothing remounts).
function Header({ onHome, isHome = false }) {
  return (
    <header className="site-header">
      <h1 role={isHome ? undefined : "presentation"}>
        <button
          type="button"
          className="header-home"
          aria-label={`${TITLE}, go to home page`}
          aria-current={isHome ? "page" : undefined}
          onClick={onHome}
        >
          {/* The home page's rising bars, small: shown on sub-pages only (Header.css). */}
          <svg className="site-mark" aria-hidden="true" viewBox="0 0 20 16">
            <rect x="0" y="10" width="4" height="6" rx="1" className="site-mark-low" />
            <rect x="8" y="6" width="4" height="10" rx="1" className="site-mark-medium" />
            <rect x="16" y="1" width="4" height="15" rx="1" className="site-mark-high" />
          </svg>
          <StaggeredText text={TITLE} variant="drop" step={70} />
        </button>
      </h1>
      <p>
        <StaggeredText
          text={TAGLINE}
          by="word"
          variant="rise"
          delay={600}
          step={120}
        />
      </p>
    </header>
  );
}

export default Header;
