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
import { useLanguage } from '../../context/LanguageContext';

function getTicketStatusMeta(status, t) {
  const normalized = String(status || 'unknown').toLowerCase();
  if (normalized === 'requested') {
    return { tone: 'crimson', label: t('dpStatusRequested') };
  }
  if (normalized === 'incoming') {
    return { tone: 'amber', label: t('dpStatusOnWay') };
  }
  if (normalized === 'ready') {
    return { tone: 'emerald', label: t('dpStatusReady') };
  }
  if (normalized === 'parked') {
    return { tone: 'emerald', label: t('dpStatusParked') };
  }
  if (normalized === 'draft') {
    return { tone: 'violet', label: t('dpStatusDraft') };
  }
  if (normalized === 'retrieved') {
    return { tone: 'neutral', label: t('dpStatusDelivered') };
  }
  return { tone: 'neutral', label: status || t('dpUnknown') };
}

function getAngleLabel(angle, t) {
  const map = {
    front: t('dpAngleFront'),
    back: t('dpAngleBack'),
    left: t('dpAngleLeft'),
    right: t('dpAngleRight')
  };
  return map[angle] || angle;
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
  const { t } = useLanguage();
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

  const liveCount = enrichedTickets.filter((tk) => tk.status !== 'retrieved').length;
  const withPhotosCount = enrichedTickets.filter((tk) => tk._photos.length > 0).length;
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
    { id: 'all', label: `${t('dpAll')} (${enrichedTickets.length})` },
    { id: 'live', label: `${t('dpStatusLiveActive')} (${liveCount})` },
    { id: 'parked', label: `${t('dpStatusParked')} (${enrichedTickets.filter((tk) => tk.status === 'parked').length})` },
    { id: 'requested', label: `${t('dpStatusRequested')} (${enrichedTickets.filter((tk) => tk.status === 'requested').length})` },
    {
      id: 'transit',
      label: `${t('dpStatusTransit')} (${enrichedTickets.filter((tk) => tk.status === 'incoming' || tk.status === 'ready').length})`
    },
    { id: 'retrieved', label: `${t('dpStatusDelivered')} (${enrichedTickets.filter((tk) => tk.status === 'retrieved').length})` },
    { id: 'photos', label: `${t('dpStatusPhotosOnly')} (${withPhotosCount})` }
  ];

  return (
    <div className="dev-ticket-inspector animate-slide-up">
      {/* HEADER, KPI SUMMARY & FILTERS CARD */}
      <section className="dti-card" aria-label={t('dpTicketsControlsAria')}>
        <div className="dti-header-row">
          <div className="dti-header-copy">
            <h2 className="dti-title">{t('dpTicketsTitle')}</h2>
            <p className="dti-subtitle">{t('dpTicketsSubtitle')}</p>
          </div>

          <div className="dti-kpi-row" aria-label={t('dpTicketsCountsAria')}>
            <div className="dti-kpi dti-kpi--emerald">
              <div className="dti-kpi-label">{t('dpKpiLiveNow')}</div>
              <div className="dti-kpi-value dti-num">{liveCount}</div>
            </div>
            <div className="dti-kpi dti-kpi--sapphire">
              <div className="dti-kpi-label">{t('dpKpiWithPhotos')}</div>
              <div className="dti-kpi-value dti-num">{withPhotosCount}</div>
            </div>
            <div className="dti-kpi dti-kpi--neutral">
              <div className="dti-kpi-label">{t('dpKpiTotal')}</div>
              <div className="dti-kpi-value dti-num">{enrichedTickets.length}</div>
            </div>
          </div>
        </div>

        {/* VENUE CATEGORY PILLS + VENUE SELECT */}
        <div className="dti-filter-bar">
          <div className="dti-pill-group" role="group" aria-label={t('dpFilterCategoryAria')}>
            <button
              type="button"
              className={`dti-pill ${ticketVenueCategory === 'all' ? 'is-active' : ''}`}
              aria-pressed={ticketVenueCategory === 'all'}
              onClick={() => setTicketVenueCategory('all')}
            >
              {t('dpAllCategories')}
            </button>
            <button
              type="button"
              className={`dti-pill ${ticketVenueCategory === 'hotel' ? 'is-active' : ''}`}
              aria-pressed={ticketVenueCategory === 'hotel'}
              onClick={() => setTicketVenueCategory('hotel')}
            >
              <Building2 size={15} aria-hidden="true" />
              <span>{t('dpHotels')}</span>
            </button>
            <button
              type="button"
              className={`dti-pill ${ticketVenueCategory === 'restaurant' ? 'is-active' : ''}`}
              aria-pressed={ticketVenueCategory === 'restaurant'}
              onClick={() => setTicketVenueCategory('restaurant')}
            >
              <UtensilsCrossed size={15} aria-hidden="true" />
              <span>{t('dpRestaurants')}</span>
            </button>
          </div>

          <div className="dti-venue-select-wrap">
            <label htmlFor="dti-venue-select" className="dti-sr-only">
              {t('dpFilterVenueAria')}
            </label>
            <select
              id="dti-venue-select"
              className="dti-control dti-select"
              value={ticketVenueFilter}
              onChange={(e) => setTicketVenueFilter(e.target.value)}
            >
              <option value="all">{t('dpAllVenuesCount', { count: enrichedTickets.length })}</option>
              {allVenues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name || v.id} ({enrichedTickets.filter((tk) => tk.venueId === v.id).length})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* STATUS FILTER PILLS */}
        <div className="dti-pill-group dti-status-pills" role="group" aria-label={t('dpFilterStatusAria')}>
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
              {t('dpSearchTicketsAria')}
            </label>
            <input
              id="dti-search-input"
              type="text"
              placeholder={t('dpSearchTicketsPh')}
              className="dti-control dti-search-input"
              value={ticketSearch}
              onChange={(e) => setTicketSearch(e.target.value)}
              autoComplete="off"
            />
          </div>

          <div className="dti-result-meta">
            <span className="dti-result-count dti-num">
              {t('dpShowingOf', { shown: filtered.length, total: enrichedTickets.length })}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                className="dti-btn dti-btn--neutral"
                onClick={resetFilters}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>{t('dpReset')}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* TICKETS TABLE */}
      <section className="dti-table-card" aria-label={t('dpTicketsListAria')}>
        {filtered.length === 0 ? (
          <div className="dti-empty-state">
            <p className="dti-empty-text">{t('dpNoTicketsMatch')}</p>
            {hasActiveFilters && (
              <button
                type="button"
                className="dti-btn dti-btn--neutral"
                onClick={resetFilters}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>{t('dpClearFilters')}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="dti-table-scroll">
            <table className="dti-table">
              <thead>
                <tr>
                  <th scope="col">{t('dpColStatusPlace')}</th>
                  <th scope="col">{t('dpColVehicle')}</th>
                  <th scope="col">{t('dpColCustomerEmail')}</th>
                  <th scope="col">{t('dpColValetCustody')}</th>
                  <th scope="col">{t('dpColKeyTimeline')}</th>
                  <th scope="col">{t('dpColArrivalPhotos')}</th>
                  <th scope="col">{t('dpColActions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tk) => {
                  const st = getTicketStatusMeta(tk.status, t);
                  const parkedDt = formatTxDateTime(tk.timestamps?.parkedAt || tk.timestamps?.created);
                  const reqDt = formatTxDateTime(tk.timestamps?.requestedAt);
                  const retDt = formatTxDateTime(tk.timestamps?.retrievedAt);
                  const venueDisplay = tk._venueName || t('dpUnknownVenue');
                  const customerDisplay = tk._customerName || t('dpWalkInGuest');
                  return (
                    <tr key={tk.id}>
                      {/* STATUS & PLACE */}
                      <td>
                        <div className="dti-cell-stack">
                          <span className={`dti-chip dti-chip--${st.tone}`}>
                            {st.label}
                          </span>
                          <div className="dti-primary-text">{venueDisplay}</div>
                          <div className="dti-muted-text dti-inline-meta">
                            <span>{t('dpSpotLabel')}</span>
                            <span dir="ltr" className="dti-ltr dti-num">{tk.parkingSpot || '-'}</span>
                            {tk.keyHook && (
                              <>
                                <span aria-hidden="true">&bull;</span>
                                <span dir="ltr" className="dti-ltr dti-num">
                                  {t('dpHookLabel', { hook: tk.keyHook })}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* VEHICLE */}
                      <td>
                        <div className="dti-cell-stack">
                          <div className="dti-primary-text">
                            {tk.vehicle?.make || t('dpStatusDraft')} {tk.vehicle?.model || ''}
                          </div>
                          <div className="dti-badge-wrap">
                            <span dir="ltr" className="dti-plate dti-ltr dti-num">
                              {tk.vehicle?.licensePlate || t('dpNoPlate')}
                            </span>
                            {tk.handoverPin && (
                              <span
                                className="dti-chip dti-chip--sapphire"
                                title={t('dpPinTooltip')}
                              >
                                <KeyRound size={11} aria-hidden="true" />
                                <span dir="ltr" className="dti-ltr dti-num">
                                  {t('dpPinBadge', { pin: tk.handoverPin })}
                                </span>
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
                                <span>{t('dpEvShort')}</span>
                              </span>
                            )}
                            {tk.wantsWash && (
                              <span
                                className={`dti-chip ${tk.washStatus === 'completed' ? 'dti-chip--emerald' : 'dti-chip--sapphire'}`}
                              >
                                <Droplets size={11} aria-hidden="true" />
                                <span>{t('dpWashShort')}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* CUSTOMER & EMAIL */}
                      <td>
                        <div className="dti-cell-stack">
                          <div className="dti-primary-text">{customerDisplay}</div>
                          <div dir="ltr" className="dti-email dti-ltr">{tk._customerEmail}</div>
                          <div dir="ltr" className="dti-muted-text dti-ltr dti-num">
                            {tk._customerPhone}
                          </div>
                        </div>
                      </td>

                      {/* VALET CUSTODY */}
                      <td>
                        <div className="dti-cell-stack">
                          <div className="dti-secondary-text">
                            <strong>{t('dpCustodyIn')}</strong> {tk._parkedByName}
                          </div>
                          {tk._retrievedByName !== '-' && (
                            <div className="dti-text-emerald">
                              <strong>{t('dpCustodyOut')}</strong> {tk._retrievedByName}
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
                            <span>{t('dpTimeArrived')}</span>
                            <span dir="ltr" className="dti-ltr dti-num">{parkedDt.time}</span>
                          </div>
                          {tk.timestamps?.requestedAt && (
                            <div className="dti-muted-text dti-inline-meta">
                              <span>{t('dpTimeReq')}</span>
                              <span dir="ltr" className="dti-ltr dti-num">{reqDt.time}</span>
                            </div>
                          )}
                          {tk.timestamps?.retrievedAt && (
                            <div className="dti-text-emerald dti-inline-meta">
                              <span>{t('dpTimeDone')}</span>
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
                              aria-label={t('dpInspectPhotosAria', {
                                count: tk._photos.length,
                                target: tk.vehicle?.licensePlate || tk.id
                              })}
                            >
                              <span className="dti-thumb-strip">
                                {tk._photos.slice(0, 3).map((p) => (
                                  <ArrivalPhotoImage
                                    key={p.angle}
                                    src={p.src}
                                    ticket={tk}
                                    alt={t('dpPhotoAltArrival', { angle: getAngleLabel(p.angle, t) })}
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
                                    ? `${tk._photos.length}/4 ${t('photoExpiredShort')}`
                                    : `${tk._photos.length}/4 ${tk.photosLocked ? t('dpLocked') : ''}`.trim()}
                                </span>
                              </span>
                            </button>
                          );
                        })() : (
                          <span className="dti-muted-text">{t('dpNoPhotos')}</span>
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
                            <span>{t('dpInspectBtn')}</span>
                          </button>
                          {tk.status !== 'retrieved' && (
                            <button
                              type="button"
                              onClick={() => onForceRelease(tk)}
                              className="dti-btn dti-btn--neutral"
                            >
                              {t('dpReleaseBtn')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTicket(tk)}
                            className="dti-btn dti-btn--crimson"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>{t('dpDelete')}</span>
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
