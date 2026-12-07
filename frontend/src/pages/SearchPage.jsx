import { useMemo, useState } from "react";
import SearchBar from "../components/SearchBar";
import FilterChips from "../components/FilterChips";
import PlayerCard from "../components/PlayerCard";
import { Button, Card, EmptyState, PageLayout } from "../components/ui";
import { EMPTY_SEARCH, filterPlayers, hasActiveQuery, hasActiveSearch } from "../utils/filterPlayers";
import { sortByRisk } from "../utils/sortByRisk";
import "./SearchPage.css";

const DIRECTION_LABELS = { desc: "Highest risk first", asc: "Lowest risk first" };

const MAX_SUGGESTIONS = 6;
// How many result cards show at first, and how many more each "Show more" adds.
export const PAGE_SIZE = 48;

// The positions a fantasy manager picks from, first; the rest wait behind "More positions".
const FANTASY_POSITIONS = ["QB", "RB", "WR", "TE", "PK", "DEF"];
// The data's codes, as a fantasy manager knows them: a place kicker is a K.
const POSITION_LABELS = { PK: "K" };
const POSITION_NAMES = {
  QB: "Quarterback", RB: "Running back", FB: "Fullback", WR: "Wide receiver", TE: "Tight end",
  PK: "Kicker", DEF: "Team defense", P: "Punter", LS: "Long snapper", H: "Holder",
  PR: "Punt returner", KR: "Kick returner", LT: "Left tackle", LG: "Left guard", C: "Center",
  RG: "Right guard", RT: "Right tackle", DE: "Defensive end", DT: "Defensive tackle",
  LB: "Linebacker", CB: "Cornerback", FS: "Free safety", SS: "Strong safety",
};

// `search`/`onSearchChange` let a parent own the query and chips so they survive leaving
// the page; without them the page keeps its own state. `lockedPositions` restricts results
// to those positions and hides the position chips. Picking a suggestion or a result card
// calls `onSelectPlayer`. With `lockedPositions` it is a search inside another page (the compare
// panel), so it has a small heading of its own instead of the page layout.
function SearchPage({
  players = [],
  roster,
  search,
  onSearchChange,
  lockedPositions,
  onSelectPlayer,
}) {
  const [localSearch, setLocalSearch] = useState(EMPTY_SEARCH);
  // Defaults fill in any field a parent's search object doesn't have yet (e.g. the sort).
  const current = { ...EMPTY_SEARCH, ...(search ?? localSearch) };
  const setSearch = onSearchChange ?? setLocalSearch;
  const update = (changes) => setSearch({ ...current, ...changes });

  // Positions in the order they appear in the data (offense, defense, special teams).
  const positionOptions = useMemo(
    () => [...new Set(players.map((p) => p.position))],
    [players],
  );
  const teamOptions = useMemo(
    () => [...new Set(players.map((p) => p.team))].sort(),
    [players],
  );

  const pool = lockedPositions
    ? players.filter((p) => lockedPositions.includes(p.position))
    : players;
  // In locked mode the position chips are hidden, so any stored selection is ignored.
  const positions = lockedPositions ? [] : current.positions;
  const effectiveSearch = { ...current, positions };
  const matches = filterPlayers(pool, effectiveSearch);
  const filteredPlayers = current.sortByRisk ? sortByRisk(matches, current.sortDirection) : matches;

  // Until a query of 2+ characters is submitted, a chip is picked or the risk sort is on,
  // show a prompt instead of results.
  const searching = hasActiveSearch(effectiveSearch);
  // Suggestions follow what's typed; the results grid waits for Enter.
  const suggestions = hasActiveQuery(current.input)
    ? filterPlayers(pool, { ...effectiveSearch, query: current.input }).slice(0, MAX_SUGGESTIONS)
    : [];
  const isActive =
    current.input !== "" ||
    current.query !== "" ||
    positions.length > 0 ||
    current.teams.length > 0 ||
    current.sortByRisk;
  const prompt = lockedPositions
    ? "Type a player's name, or pick a team."
    : "Type a player's name, or pick a position or team.";

  // The results show a page at a time; a new search starts again at the first page.
  const searchKey = JSON.stringify(effectiveSearch);
  const [shown, setShown] = useState({ key: searchKey, count: PAGE_SIZE });
  const shownCount = shown.key === searchKey ? shown.count : PAGE_SIZE;
  const visiblePlayers = filteredPlayers.slice(0, shownCount);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = positions.length + current.teams.length;
  const countText = `${filteredPlayers.length} ${filteredPlayers.length === 1 ? "player" : "players"}`
    + (current.sortByRisk ? ` · ${DIRECTION_LABELS[current.sortDirection].toLowerCase()}` : "");

  const body = (
    <>
      <Card className="search-controls">
        <SearchBar
          value={current.input}
          onSearch={(input) => update({ input })}
          onSubmit={(query) => update({ query })}
          suggestions={suggestions}
          onSelect={onSelectPlayer}
        />

        {/* On a phone the filters fold away behind this button, so results aren't pushed off screen. */}
        <button
          type="button"
          className="search-filters-toggle"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          Filters{activeFilters > 0 ? ` (${activeFilters})` : ""}
        </button>
        <div className={`search-filters${filtersOpen ? " open" : ""}`}>
          {!lockedPositions && (
            <FilterChips
              label="Position"
              options={positionOptions}
              primary={FANTASY_POSITIONS}
              moreLabel="More positions"
              labelFor={(p) => POSITION_LABELS[p] ?? p}
              titleFor={(p) => POSITION_NAMES[p]}
              selected={current.positions}
              onChange={(selected) => update({ positions: selected })}
            />
          )}
          <FilterChips
            label="Team"
            options={teamOptions}
            selected={current.teams}
            onChange={(selected) => update({ teams: selected })}
          />
        </div>

        <div className="search-sort">
          <button
            type="button"
            className={`search-sort-toggle ${current.sortByRisk ? "selected" : ""}`}
            aria-pressed={current.sortByRisk}
            onClick={() => update({ sortByRisk: !current.sortByRisk })}
          >
            Sort by risk
          </button>
          {current.sortByRisk && (
            <div className="search-sort-order" role="group" aria-label="Sort order">
              {Object.entries(DIRECTION_LABELS).map(([direction, label]) => (
                <button
                  key={direction}
                  type="button"
                  className={direction === current.sortDirection ? "selected" : ""}
                  aria-pressed={direction === current.sortDirection}
                  onClick={() => update({ sortDirection: direction })}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <Button
          variant="ghost"
          size="sm"
          className="search-reset"
          disabled={!isActive}
          onClick={() => setSearch(EMPTY_SEARCH)}
        >
          Clear filters
        </Button>
      </Card>

      {!searching && <EmptyState title={prompt} className="search-prompt" />}
      {searching && filteredPlayers.length === 0 && (
        <EmptyState title="No players found" className="no-results">
          Try a different name, or fewer filters.
        </EmptyState>
      )}
      {searching && filteredPlayers.length > 0 && (
        <p className="search-count" role="status">{countText}</p>
      )}
      {filteredPlayers.length > 0 && (
        <div className="player-grid">
          {visiblePlayers.map((player) => (
            <PlayerCard
              key={player.id}
              {...player}
              roster={roster}
              onClick={onSelectPlayer && (() => onSelectPlayer(player))}
            />
          ))}
        </div>
      )}
      {filteredPlayers.length > shownCount && (
        <Button
          className="search-more"
          onClick={() => setShown({ key: searchKey, count: shownCount + PAGE_SIZE })}
        >
          Show {Math.min(PAGE_SIZE, filteredPlayers.length - shownCount)} more
        </Button>
      )}
    </>
  );

  if (lockedPositions) {
    return (
      <section className="search-page search-embedded">
        <h3 className="search-embedded-title">Search Players</h3>
        {body}
      </section>
    );
  }
  return (
    <PageLayout title="Search Players" width="wide" className="search-page">
      {body}
    </PageLayout>
  );
}

export default SearchPage;
