import "./Table.css";

// A data table. It scrolls sideways inside its own box when it's wider than the screen, so the
// page never does. Pass the <thead> and <tbody> as children.
function Table({ className = "", caption, children, ...rest }) {
  return (
    <div className="table-scroll">
      <table className={`table ${className}`.trim()} {...rest}>
        {caption && <caption>{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export default Table;
