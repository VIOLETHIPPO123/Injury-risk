import { useEffect, useState } from "react";
import { Button, Card, EmptyState, PageLayout, Table } from "../components/ui";
import {
  deleteInactiveRoster as defaultDelete,
  getInactiveRosters as defaultLoad,
} from "../services/adminService";
import { SignedOutError } from "../services/apiFetch";
import "./AdminPage.css";

export const DEFAULT_DAYS = 60;

const DATE = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric" });

// A Supabase user id is a long UUID; its start is enough to tell users apart on screen.
const shortId = (id) => (id.length > 8 ? `${id.slice(0, 8)}…` : id);

// Admin only: the rosters of users who haven't been seen for a while, each with a delete button
// that asks first. Deleting removes the roster and format choice, not the user's account.
// `formats` (id, label) names each roster's format; `load` and `remove` are the service calls,
// swappable in tests.
function AdminPage({ formats = [], load = defaultLoad, remove = defaultDelete }) {
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [draftDays, setDraftDays] = useState(String(DEFAULT_DAYS));
  const [rosters, setRosters] = useState(null);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState(null);

  // Loads the list whenever the threshold changes. A response that arrives after a newer
  // request started is ignored.
  useEffect(() => {
    let ignore = false;
    load(days)
      .then((list) => {
        if (ignore) return;
        setRosters(list);
        setError(null);
      })
      .catch((err) => {
        if (!ignore && !(err instanceof SignedOutError)) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [load, days]);

  const formatLabel = (id) => formats.find((f) => f.id === id)?.label ?? id;

  function applyDays(e) {
    e.preventDefault();
    const value = Number(draftDays);
    if (Number.isInteger(value) && value >= 1) {
      setNotice(null);
      setConfirming(null);
      setDays(value);
    }
  }

  function handleDelete(roster) {
    setDeleting(true);
    setError(null);
    remove(roster.profileId, days)
      .then(({ entriesDeleted }) => {
        setRosters((prev) => prev.filter((r) => r.profileId !== roster.profileId));
        setNotice(`Deleted the roster of user ${shortId(roster.profileId)} (${entriesDeleted} players).`);
      })
      .catch((err) => {
        if (!(err instanceof SignedOutError)) setError(err.message);
      })
      .finally(() => {
        setDeleting(false);
        setConfirming(null);
      });
  }

  return (
    <PageLayout
      title="Inactive rosters"
      subtitle="Rosters of users who haven't signed in for a while. Deleting one clears the roster, not the account."
      width="wide"
      className="admin-page"
    >
      <Card as="form" className="admin-threshold" onSubmit={applyDays}>
        <label htmlFor="admin-days">Inactive for more than</label>
        <input
          id="admin-days"
          type="number"
          min="1"
          step="1"
          value={draftDays}
          onChange={(e) => setDraftDays(e.target.value)}
        />
        <span>days</span>
        <Button type="submit" size="sm">Show</Button>
      </Card>

      {notice && <p className="refresh-result" role="status">{notice}</p>}
      {error && <p className="roster-error" role="alert">{error}</p>}

      {rosters === null && !error && <p>Loading inactive rosters…</p>}
      {rosters?.length === 0 && (
        <EmptyState title={`No rosters inactive for more than ${days} days.`} />
      )}
      {rosters?.length > 0 && (
        <Card padded={false}>
          <Table caption={`${rosters.length} inactive ${rosters.length === 1 ? "roster" : "rosters"}`}>
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Last active</th>
                <th scope="col">Players</th>
                <th scope="col">Format</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rosters.map((roster) => (
                <tr key={roster.profileId}>
                  <td>
                    <code title={roster.profileId}>{shortId(roster.profileId)}</code>
                  </td>
                  <td>{roster.lastActiveAt ? DATE.format(new Date(roster.lastActiveAt)) : "Never"}</td>
                  <td>{roster.rosterSize}</td>
                  <td>{formatLabel(roster.formatId)}</td>
                  <td className="admin-actions">
                    {confirming === roster.profileId ? (
                      <div className="admin-confirm" role="group" aria-label="Confirm delete">
                        <span>Delete {roster.rosterSize} players? This can't be undone.</span>
                        <Button variant="danger" size="sm" disabled={deleting} onClick={() => handleDelete(roster)}>
                          {deleting ? "Deleting…" : "Delete"}
                        </Button>
                        <Button variant="ghost" size="sm" disabled={deleting} onClick={() => setConfirming(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="danger"
                        size="sm"
                        aria-label={`Delete the roster of user ${roster.profileId}`}
                        onClick={() => setConfirming(roster.profileId)}
                      >
                        Delete roster
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </PageLayout>
  );
}

export default AdminPage;
