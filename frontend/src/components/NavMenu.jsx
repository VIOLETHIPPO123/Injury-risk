import { useEffect, useId, useRef, useState } from "react";
import Button from "./Button";
import "./NavMenu.css";

// The app's menu: a button that shows or hides a list of places (a disclosure, not an ARIA
// menu). `items` are { label, onClick, current }; the current page is marked. Escape closes it
// and puts focus back on the button; so does picking an item, or moving focus or clicking away.
function NavMenu({ items }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const toggleRef = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(event) {
      if (!containerRef.current.contains(event.target)) setIsOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        toggleRef.current.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  function selectItem(onClick) {
    setIsOpen(false);
    onClick();
  }

  return (
    <nav
      className="nav-menu"
      aria-label="Main"
      ref={containerRef}
      onBlur={(e) => {
        if (isOpen && !containerRef.current.contains(e.relatedTarget)) setIsOpen(false);
      }}
    >
      <Button
        ref={toggleRef}
        className="nav-menu-toggle"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-label="Toggle navigation menu"
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="hamburger-icon" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span className="nav-menu-label" aria-hidden="true">Menu</span>
      </Button>

      {isOpen && (
        <ul className="nav-menu-dropdown" id={listId}>
          {items.map(({ label, onClick, current }) => (
            <li key={label}>
              <button
                type="button"
                className={`nav-menu-item${current ? " current" : ""}`}
                aria-current={current ? "page" : undefined}
                onClick={() => selectItem(onClick)}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}

export default NavMenu;
