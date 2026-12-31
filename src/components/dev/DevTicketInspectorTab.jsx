import {
  Building2,
  UtensilsCrossed,
  Camera,
  ShieldCheck,
  Eye,
  Trash2,
  Search,
  RotateCcw,
  KeyRound,
  Zap,
  Droplets
} from 'lucide-react';
import ArrivalPhotoImage from '../common/ArrivalPhotoImage';
import { isPhotoUrlExpired } from '../../utils/photoStorage';

function getTicketStatusMeta(status) {
  const normalized = String(status || 'unknown').toLowerCase();
  if (normalized === 'requested') {
    return { tone: 'crimson', label: 'Requested' };
  }
  if (normalized === 'incoming') {
    return { tone: 'amber', label: 'On Way' };
  }
  if (normalized === 'ready') {
    return { tone: 'emerald', label: 'Ready' };
  }
  if (normalized === 'parked') {
    return { tone: 'emerald', label: 'Parked' };
  }
  if (normalized === 'draft') {
    return { tone: 'violet', label: 'Draft' };
  }
  if (normalized === 'retrieved') {
    return { tone: 'neutral', label: 'Delivered' };
  }
  return { tone: 'neutral', label: status || 'Unknown' };
}

export default function DevTicketInspectorTab({
  enrichedTickets,
  allVenues,
  ticketVenueCategory,
  setTicketVenueCategory,
  ticketVenueFilter,
  setTicketVenueFilter,
  ticketStatusFilter,
  setTicketStatusFilter,
  ticketSearch,
  setTicketSearch,
  onInspectTicket,
  onForceRelease,
  onDeleteTicket,
  formatTxDateTime
}) {
  const q = ticketSearch.trim().toLowerCase();

  const filtered = enrichedTickets.filter((tk) => {
    if (ticketVenueCategory !== 'all' && tk._venueCategory !== ticketVenueCategory) return false;
    if (ticketVenueFilter !== 'all' && tk.venueId !== ticketVenueFilter) return false;
    if (ticketStatusFilter === 'live' && tk.status === 'retrieved') return false;
    if (ticketStatusFilter === 'draft' && tk.status !== 'draft') return false;
    if (ticketStatusFilter === 'parked' && tk.status !== 'parked') return false;
    if (ticketStatusFilter === 'requested' && tk.status !== 'requested') return false;
    if (ticketStatusFilter === 'transit' && tk.status !== 'incoming' && tk.status !== 'ready') return false;
    if (ticketStatusFilter === 'retrieved' && tk.status !== 'retrieved') return false;
    if (ticketStatusFilter === 'photos' && tk._photos.length === 0) return false;
    if (!q) return true;
    return (
      String(tk.id || '').toLowerCase().includes(q) ||
      String(tk._venueName || '').toLowerCase().includes(q) ||
      String(tk.vehicle?.licensePlate || '').toLowerCase().includes(q) ||
      String(tk.vehicle?.make || '').toLowerCase().includes(q) ||
      String(tk.vehicle?.model || '').toLowerCase().includes(q) ||
      String(tk.parkingSpot || '').toLowerCase().includes(q) ||
      String(tk.keyHook || '').toLowerCase().includes(q) ||
      String(tk.carId || tk.garageCarId || '').toLowerCase().includes(q) ||
      String(tk.vipCode || tk.rawCode || '').toLowerCase().includes(q) ||
      String(tk.handoverPin || '').toLowerCase().includes(q) ||
      String(tk.roomNumber || tk.tableNumber || '').toLowerCase().includes(q) ||
      String(tk._parkedByName || '').toLowerCase().includes(q) ||
      String(tk._retrievedByName || '').toLowerCase().includes(q) ||
      String(tk._customerName || '').toLowerCase().includes(q) ||
      String(tk._customerEmail || '').toLowerCase().includes(q) ||
      String(tk._customerPhone || '').toLowerCase().includes(q)
    );
  });

  const liveCount = enrichedTickets.filter((t) => t.status !== 'retrieved').length;
  const withPhotosCount = enrichedTickets.filter((t) => t._photos.length > 0).length;
  const hasActiveFilters =
    ticketVenueCategory !== 'all' ||
    ticketVenueFilter !== 'all' ||
    ticketStatusFilter !== 'all' ||
    Boolean(ticketSearch.trim());

  const resetFilters = () => {
    setTicketVenueCategory('all');
    setTicketVenueFilter('all');
    setTicketStatusFilter('all');
    setTicketSearch('');
  };

  const statusFilters = [
    { id: 'all', label: `All (${enrichedTickets.length})` },
    { id: 'live', label: `Live Active (${liveCount})` },
    { id: 'parked', label: `Parked (${enrichedTickets.filter((t) => t.status === 'parked').length})` },
    { id: 'requested', label: `Requested (${enrichedTickets.filter((t) => t.status === 'requested').length})` },
    {
      id: 'transit',
      label: `On Way / Ready (${enrichedTickets.filter((t) => t.status === 'incoming' || t.status === 'ready').length})`
    },
    { id: 'retrieved', label: `Delivered (${enrichedTickets.filter((t) => t.status === 'retrieved').length})` },
    { id: 'photos', label: `Photos Only (${withPhotosCount})` }
  ];

  return (
    <div className="dev-ticket-inspector animate-slide-up">
      {/* HEADER, KPI SUMMARY & FILTERS CARD */}
      <section className="dti-card" aria-label="Ticket inspector controls">
        <div className="dti-header-row">
          <div className="dti-header-copy">
            <h2 className="dti-title">Ticket Timeline &amp; Photo Evidence Tracker</h2>
            <p className="dti-subtitle">
              Inspect every arrival photo, full stage-by-stage timeline, customer profile, handover PIN, and valet chain of custody per venue.
            </p>
          </div>

          <div className="dti-kpi-row" aria-label="Ticket counts">
            <div className="dti-kpi dti-kpi--emerald">
              <div className="dti-kpi-label">Live Now</div>
              <div className="dti-kpi-value dti-num">{liveCount}</div>
            </div>
            <div className="dti-kpi dti-kpi--sapphire">
              <div className="dti-kpi-label">With Photos</div>
              <div className="dti-kpi-value dti-num">{withPhotosCount}</div>
            </div>
            <div className="dti-kpi dti-kpi--neutral">
              <div className="dti-kpi-label">Total</div>
              <div className="dti-kpi-value dti-num">{enrichedTickets.length}</div>
            </div>
          </div>
        </div>

        {/* VENUE CATEGORY PILLS + VENUE SELECT */}
        <div className="dti-filter-bar">
          <div className="dti-pill-group" role="group" aria-label="Filter by venue category">
            <button
              type="button"
              className={`dti-pill ${ticketVenueCategory === 'all' ? 'is-active' : ''}`}
              aria-pressed={ticketVenueCategory === 'all'}
              onClick={() => setTicketVenueCategory('all')}
            >
              All Categories
            </button>
            <button
              type="button"
              className={`dti-pill ${ticketVenueCategory === 'hotel' ? 'is-active' : ''}`}
              aria-pressed={ticketVenueCategory === 'hotel'}
              onClick={() => setTicketVenueCategory('hotel')}
            >
              <Building2 size={15} aria-hidden="true" />
              <span>Hotels</span>
            </button>
            <button
              type="button"
              className={`dti-pill ${ticketVenueCategory === 'restaurant' ? 'is-active' : ''}`}
              aria-pressed={ticketVenueCategory === 'restaurant'}
              onClick={() => setTicketVenueCategory('restaurant')}
            >
              <UtensilsCrossed size={15} aria-hidden="true" />
              <span>Restaurants</span>
            </button>
          </div>

          <div className="dti-venue-select-wrap">
            <label htmlFor="dti-venue-select" className="dti-sr-only">
              Filter by venue
            </label>
            <select
              id="dti-venue-select"
              className="dti-control dti-select"
              value={ticketVenueFilter}
              onChange={(e) => setTicketVenueFilter(e.target.value)}
            >
              <option value="all">All Venues ({enrichedTickets.length})</option>
              {allVenues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name || v.id} ({enrichedTickets.filter((t) => t.venueId === v.id).length})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* STATUS FILTER PILLS */}
        <div className="dti-pill-group dti-status-pills" role="group" aria-label="Filter by ticket status">
          {statusFilters.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`dti-pill dti-num ${ticketStatusFilter === st.id ? 'is-active' : ''}`}
              aria-pressed={ticketStatusFilter === st.id}
              onClick={() => setTicketStatusFilter(st.id)}
            >
              {st.id === 'photos' && <Camera size={14} aria-hidden="true" />}
              <span>{st.label}</span>
            </button>
          ))}
        </div>

        {/* SEARCH INPUT + RESULT COUNT */}
        <div className="dti-search-row">
          <div className="dti-search-field">
            <Search size={16} className="dti-search-icon" aria-hidden="true" />
            <label htmlFor="dti-search-input" className="dti-sr-only">
              Search tickets
            </label>
            <input
              id="dti-search-input"
              type="text"
              placeholder="Search plate, ticket ID, PIN, car ID, VIP code, venue, spot, valet, or customer..."
              className="dti-control dti-search-input"
              value={ticketSearch}
              onChange={(e) => setTicketSearch(e.target.value)}
              autoComplete="off"
            />
          </div>

          <div className="dti-result-meta">
            <span className="dti-result-count dti-num">
              Showing {filtered.length} of {enrichedTickets.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                className="dti-btn dti-btn--neutral"
                onClick={resetFilters}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* TICKETS TABLE */}
      <section className="dti-table-card" aria-label="Tickets list">
        {filtered.length === 0 ? (
          <div className="dti-empty-state">
            <p className="dti-empty-text">No tickets match the current filters.</p>
            {hasActiveFilters && (
              <button
                type="button"
                className="dti-btn dti-btn--neutral"
                onClick={resetFilters}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        ) : (
          <div className="dti-table-scroll">
            <table className="dti-table">
              <thead>
                <tr>
                  <th scope="col">Status &amp; Place</th>
                  <th scope="col">Vehicle</th>
                  <th scope="col">Customer &amp; Email</th>
                  <th scope="col">Valet Custody</th>
                  <th scope="col">Key Timeline</th>
                  <th scope="col">Arrival Photos</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tk) => {
                  const st = getTicketStatusMeta(tk.status);
                  const parkedDt = formatTxDateTime(tk.timestamps?.parkedAt || tk.timestamps?.created);
                  const reqDt = formatTxDateTime(tk.timestamps?.requestedAt);
                  const retDt = formatTxDateTime(tk.timestamps?.retrievedAt);
                  return (
                    <tr key={tk.id}>
                      {/* STATUS & PLACE */}
                      <td>
                        <div className="dti-cell-stack">
                          <span className={`dti-chip dti-chip--${st.tone}`}>
                            {st.label}
                          </span>
                          <div className="dti-primary-text">{tk._venueName}</div>
                          <div className="dti-muted-text dti-inline-meta">
                            <span>Spot</span>
                            <span dir="ltr" className="dti-ltr dti-num">{tk.parkingSpot || '-'}</span>
                            {tk.keyHook && (
                              <>
                                <span aria-hidden="true">&bull;</span>
                                <span dir="ltr" className="dti-ltr dti-num">Hook #{tk.keyHook}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* VEHICLE */}
                      <td>
                        <div className="dti-cell-stack">
                          <div className="dti-primary-text">
                            {tk.vehicle?.make || 'Draft'} {tk.vehicle?.model || ''}
                          </div>
                          <div className="dti-badge-wrap">
                            <span dir="ltr" className="dti-plate dti-ltr dti-num">
                              {tk.vehicle?.licensePlate || 'NO PLATE'}
                            </span>
                            {tk.handoverPin && (
                              <span
                                className="dti-chip dti-chip--sapphire"
                                title="4-digit anti-theft handover PIN"
                              >
                                <KeyRound size={11} aria-hidden="true" />
                                <span dir="ltr" className="dti-ltr dti-num">PIN {tk.handoverPin}</span>
                              </span>
                            )}
                          </div>
                          <div className="dti-badge-wrap">
                            <span className="dti-muted-text">{tk.vehicle?.color || '-'}</span>
                            {tk.wantsEvCharge && (
                              <span
                                className={`dti-chip ${tk.evStatus === 'completed' ? 'dti-chip--emerald' : 'dti-chip--amber'}`}
                              >
                                <Zap size={11} aria-hidden="true" />
                                <span>EV</span>
                              </span>
                            )}
                            {tk.wantsWash && (
                              <span
                                className={`dti-chip ${tk.washStatus === 'completed' ? 'dti-chip--emerald' : 'dti-chip--sapphire'}`}
                              >
                                <Droplets size={11} aria-hidden="true" />
                                <span>Wash</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* CUSTOMER & EMAIL */}
                      <td>
                        <div className="dti-cell-stack">
                          <div className="dti-primary-text">{tk._customerName}</div>
                          <div className="dti-email">{tk._customerEmail}</div>
                          <div dir="ltr" className="dti-muted-text dti-ltr dti-num">
                            {tk._customerPhone}
                          </div>
                        </div>
                      </td>

                      {/* VALET CUSTODY */}
                      <td>
                        <div className="dti-cell-stack">
                          <div className="dti-secondary-text">
                            <strong>In:</strong> {tk._parkedByName}
                          </div>
                          {tk._retrievedByName !== '-' && (
                            <div className="dti-text-emerald">
                              <strong>Out:</strong> {tk._retrievedByName}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* KEY TIMELINE */}
                      <td>
                        <div className="dti-cell-stack dti-timeline-cell">
                          <div dir="ltr" className="dti-primary-text dti-ltr dti-num">
                            {parkedDt.date}
                          </div>
                          <div className="dti-muted-text dti-inline-meta">
                            <span>Arrived:</span>
                            <span dir="ltr" className="dti-ltr dti-num">{parkedDt.time}</span>
                          </div>
                          {tk.timestamps?.requestedAt && (
                            <div className="dti-muted-text dti-inline-meta">
                              <span>Req:</span>
                              <span dir="ltr" className="dti-ltr dti-num">{reqDt.time}</span>
                            </div>
                          )}
                          {tk.timestamps?.retrievedAt && (
                            <div className="dti-text-emerald dti-inline-meta">
                              <span>Done:</span>
                              <span dir="ltr" className="dti-ltr dti-num">{retDt.time}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* ARRIVAL PHOTOS */}
                      <td>
                        {tk._photos.length > 0 ? (() => {
                          const allExpired = tk._photos.every((p) => isPhotoUrlExpired(tk, p.src));
                          return (
                            <button
                              type="button"
                              onClick={() => onInspectTicket(tk)}
                              className="dti-photo-trigger"
                              aria-label={`Inspect ${tk._photos.length} arrival photos for ${tk.vehicle?.licensePlate || tk.id}`}
                            >
                              <span className="dti-thumb-strip">
                                {tk._photos.slice(0, 3).map((p) => (
                                  <ArrivalPhotoImage
                                    key={p.angle}
                                    src={p.src}
                                    ticket={tk}
                                    alt={`${p.angle} arrival view`}
                                    variant="thumb"
                                    surface="auto"
                                    className="dti-thumb-img"
                                  />
                                ))}
                              </span>
                              <span className="dti-photo-meta dti-num">
                                <ShieldCheck size={13} aria-hidden="true" />
                                <span>
                                  {allExpired
                                    ? `${tk._photos.length}/4 Expired`
                                    : `${tk._photos.length}/4 ${tk.photosLocked ? 'Locked' : ''}`.trim()}
                                </span>
                              </span>
                            </button>
                          );
                        })() : (
                          <span className="dti-muted-text">No photos</span>
                        )}
                      </td>

                      {/* ACTIONS */}
                      <td>
                        <div className="dti-row-actions">
                          <button
                            type="button"
                            onClick={() => onInspectTicket(tk)}
                            className="dti-btn dti-btn--sapphire"
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>Inspect</span>
                          </button>
                          {tk.status !== 'retrieved' && (
                            <button
                              type="button"
                              onClick={() => onForceRelease(tk)}
                              className="dti-btn dti-btn--neutral"
                            >
                              Release
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTicket(tk)}
                            className="dti-btn dti-btn--crimson"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
