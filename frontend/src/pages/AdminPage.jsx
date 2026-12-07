import { useEffect, useRef, useState } from "react";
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
const lastActive = (roster) => (roster.lastActiveAt ? DATE.format(new Date(roster.lastActiveAt)) : "never");

// Reloading every nflverse job, with a confirmation first (it takes a minute or two), a running
// clock while it works, and its result. `refreshResult` is { ok, text, details? } from App,
// which owns the refresh so it carries on if the admin leaves this page.
function RefreshPanel({ refreshing, refreshResult, onRefresh, onDismiss }) {
  const [confirming, setConfirming] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!refreshing) return undefined;
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => {
      clearInterval(timer);
      setSeconds(0);
    };
  }, [refreshing]);

  return (
    <Card as="section" className="admin-refresh" aria-labelledby="admin-refresh-title">
      <h2 id="admin-refresh-title">Player data</h2>
      <p>
        Reloads players, depth charts, snap counts, injury reports and availability from nflverse.
        It takes a minute or two; you can keep using the app.
      </p>

      {refreshing ? (
        <p className="admin-refresh-running" role="status">
          <span className="admin-spinner" aria-hidden="true" /> Refreshing from nflverse… {seconds}s
        </p>
      ) : confirming ? (
        <div className="admin-confirm" role="group" aria-label="Confirm refresh">
          <span>Reload everything from nflverse now?</span>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setConfirming(false);
              onRefresh();
            }}
          >
            Refresh now
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="primary" onClick={() => setConfirming(true)}>
          Refresh player data
        </Button>
      )}

      {refreshResult && (
        <div
          className={`admin-refresh-result ${refreshResult.ok ? "ok" : "failed"}`}
          role={refreshResult.ok ? "status" : "alert"}
        >
          <p>{refreshResult.text}</p>
          {refreshResult.details?.length > 0 && (
            <ul className="admin-refresh-details">
              {refreshResult.details.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <div className="admin-refresh-actions">
            {!refreshResult.ok && (
              <Button size="sm" onClick={onRefresh}>
                Try again
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              Dismiss
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// Admin only. Two tools: reloading the player data, and the rosters of users who haven't been
// seen for a while, each with a delete that asks first, naming whose roster it is. Deleting
// removes the roster and format choice, not the user's account. `formats` (id, label) names each
// roster's format; `load` and `remove` are the service calls, swappable in tests.
function AdminPage({
  formats = [],
  load = defaultLoad,
  remove = defaultDelete,
  refreshing = false,
  refreshResult = null,
  onRefresh = () => {},
  onDismissRefresh = () => {},
}) {
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [draftDays, setDraftDays] = useState(String(DEFAULT_DAYS));
  const [daysError, setDaysError] = useState(null);
  const [rosters, setRosters] = useState(null);
  const [loadingDays, setLoadingDays] = useState(DEFAULT_DAYS);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState(null);
  const cancelRef = useRef(null);
  const deleteButtons = useRef(new Map());

  // Loads the list whenever the threshold changes. A response that arrives after a newer
  // request started is ignored.
  useEffect(() => {
    let ignore = false;
    load(days)
      .then((list) => {
        if (ignore) return;
        setRosters(list);
        setLoadingDays(null);
        setError(null);
      })
      .catch((err) => {
        if (ignore) return;
        setLoadingDays(null);
        if (!(err instanceof SignedOutError)) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [load, days]);

  // The confirmation takes focus (on the safe choice, Cancel) when it opens.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  const formatLabel = (id) => formats.find((f) => f.id === id)?.label ?? "Unknown format";

  function applyDays(e) {
    e.preventDefault();
    const value = Number(draftDays);
    if (!Number.isInteger(value) || value < 1) {
      setDaysError("Enter a whole number of days, 1 or more.");
      return;
    }
    setDaysError(null);
    setNotice(null);
    setConfirming(null);
    if (value !== days) {
      setLoadingDays(value);
      setDays(value);
    }
  }

  function cancelDelete(profileId) {
    setConfirming(null);
    // Back to the button that opened it, once it's rendered again.
    setTimeout(() => deleteButtons.current.get(profileId)?.focus(), 0);
  }

  function handleDelete(roster) {
    setDeleting(true);
    setError(null);
    remove(roster.profileId, days)
      .then(({ entriesDeleted }) => {
        setRosters((prev) => prev.filter((r) => r.profileId !== roster.profileId));
        setNotice(`Deleted the roster of user ${shortId(roster.profileId)} (${entriesDeleted} players).`);
        setConfirming(null);
      })
      .catch((err) => {
        // The confirmation stays open, with the reason beside it, so the admin can retry or cancel.
        if (!(err instanceof SignedOutError)) setError(`Couldn't delete the roster: ${err.message}`);
      })
      .finally(() => setDeleting(false));
  }

  const caption = rosters
    ? `${rosters.length} ${rosters.length === 1 ? "roster" : "rosters"} inactive for more than ${days} days`
    : "";

  return (
    <PageLayout
      title="Admin"
      subtitle="Tools for keeping the data current and the database tidy. Only admins see this page."
      width="wide"
      className="admin-page"
    >
      <RefreshPanel
        refreshing={refreshing}
        refreshResult={refreshResult}
        onRefresh={onRefresh}
        onDismiss={onDismissRefresh}
      />

      <section className="admin-inactive" aria-labelledby="admin-inactive-title">
        <h2 id="admin-inactive-title">Inactive rosters</h2>
        <p className="admin-section-note">
          Rosters of users who haven't signed in for a while. Deleting one clears the roster, not the account.
        </p>

        <Card as="form" className="admin-threshold" onSubmit={applyDays} noValidate>
          <label htmlFor="admin-days">Inactive for more than</label>
          <input
            id="admin-days"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={draftDays}
            aria-invalid={daysError ? true : undefined}
            aria-describedby={daysError ? "admin-days-error" : undefined}
            onChange={(e) => setDraftDays(e.target.value)}
          />
          <span>days</span>
          <Button type="submit" size="sm">Show</Button>
          {daysError && (
            <p id="admin-days-error" className="admin-field-error">
              {daysError}
            </p>
          )}
        </Card>

        {notice && <p className="refresh-result" role="status">{notice}</p>}
        {error && !confirming && <p className="roster-error" role="alert">{error}</p>}

        {(rosters === null || loadingDays !== null) && !error && (
          <p role="status">Loading inactive rosters…</p>
        )}
        {rosters?.length === 0 && loadingDays === null && (
          <EmptyState title={`No rosters inactive for more than ${days} days.`} />
        )}
        {rosters?.length > 0 && (
          <Card padded={false} className={loadingDays !== null ? "admin-list stale" : "admin-list"}>
            <p className="admin-caption">{caption}</p>
            <Table aria-label={caption}>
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
                    <td data-label="User">
                      <code title={roster.profileId}>{shortId(roster.profileId)}</code>
                    </td>
                    <td data-label="Last active">{lastActive(roster)}</td>
                    <td data-label="Players">{roster.rosterSize}</td>
                    <td data-label="Format">{formatLabel(roster.formatId)}</td>
                    <td className="admin-actions">
                      {confirming === roster.profileId ? (
                        <div className="admin-confirm" role="group" aria-label="Confirm delete">
                          <span>
                            Delete user {shortId(roster.profileId)}'s roster ({roster.rosterSize} players, last
                            active {lastActive(roster)})? This can't be undone.
                          </span>
                          {error && <span className="admin-field-error" role="alert">{error}</span>}
                          <Button variant="danger" size="sm" disabled={deleting} onClick={() => handleDelete(roster)}>
                            {deleting ? "Deleting…" : "Delete roster"}
                          </Button>
                          <Button
                            ref={cancelRef}
                            variant="ghost"
                            size="sm"
                            disabled={deleting}
                            onClick={() => cancelDelete(roster.profileId)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          ref={(node) => {
                            if (node) deleteButtons.current.set(roster.profileId, node);
                            else deleteButtons.current.delete(roster.profileId);
                          }}
                          variant="danger"
                          size="sm"
                          aria-label={`Delete the roster of user ${shortId(roster.profileId)}, last active ${lastActive(roster)}`}
                          onClick={() => {
                            setError(null);
                            setConfirming(roster.profileId);
                          }}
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
      </section>
    </PageLayout>
  );
}

export default AdminPage;
