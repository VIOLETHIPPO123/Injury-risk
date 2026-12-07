import "./Table.css";

// A data table. It scrolls sideways inside its own box when it's wider than the screen, so the
// page never does; the box can take focus (so the keyboard can scroll it) and fades at an edge
// that has more to see. Pass the <thead> and <tbody> as children.
function Table({ className = "", caption, children, ...rest }) {
  const label = rest["aria-label"] ?? caption ?? "Table";
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className={`table ${className}`.trim()} {...rest}>
        {caption && <caption>{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export default Table;
