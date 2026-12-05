import "./DataTable.css";

// A full-width table for rows of data. Pass the usual <thead>/<tbody> as children. On a narrow
// screen the table scrolls sideways inside its wrapper instead of widening the page.
function DataTable({ className = "", children, ...rest }) {
  return (
    <div className="data-table-scroll">
      <table className={["data-table", className].filter(Boolean).join(" ")} {...rest}>
        {children}
      </table>
    </div>
  );
}

export default DataTable;
