import { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  X,
  User,
  Car,
  Clock,
  ShieldCheck,
  Lock,
  FileText,
  Download,
  Trash2,
  KeyRound,
  Code2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Zap,
  Droplets,
  Hash
} from 'lucide-react';
import ArrivalPhotoImage from '../common/ArrivalPhotoImage';
import { downloadArrivalPhoto, isPhotoUrlExpired } from '../../utils/photoStorage';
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

function getServiceStatusLabel(status, t) {
  const normalized = String(status || 'queued').toLowerCase();
  if (normalized === 'washing') return t('dpSvcWashing');
  if (normalized === 'charging') return t('dpSvcCharging');
  if (normalized === 'completed') return t('dpSvcCompleted');
  return t('dpSvcQueued');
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

function sanitizeTicketForJson(ticket) {
  if (!ticket) return {};
  const clean = {};
  Object.entries(ticket).forEach(([key, value]) => {
    if (key.startsWith('_')) return;
    if (key === 'damagePhotos' && value && typeof value === 'object') {
      const photoSummary = {};
      Object.entries(value).forEach(([angle, src]) => {
        if (typeof src === 'string' && src.startsWith('data:')) {
          const approxKb = Math.max(1, Math.round((src.length * 3) / 4 / 1024));
          photoSummary[angle] = `[data-url: ~${approxKb} KB]`;
        } else {
          photoSummary[angle] = src;
        }
      });
      clean[key] = photoSummary;
    } else {
      clean[key] = value;
    }
  });
  return clean;
}

export default function DevTicketInspectorModal({
  ticket,
  onClose,
  onForceRelease,
  onDeleteTicket,
  formatTxDateTime
}) {
  const { t } = useLanguage();
  const [rawJsonTicketId, setRawJsonTicketId] = useState(null);
  const [copyState, setCopyState] = useState({ ticketId: null, status: 'idle' });
  const [unavailablePhotos, setUnavailablePhotos] = useState({});

  useEffect(() => {
    if (!ticket) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [ticket, onClose]);

  const rawJsonString = useMemo(() => {
    if (!ticket) return '';
    try {
      return JSON.stringify(sanitizeTicketForJson(ticket), null, 2);
    } catch {
      return '{}';
    }
  }, [ticket]);

  if (!ticket) return null;

  const tk = ticket;
  const showRawJson = rawJsonTicketId === tk.id;
  const copyStatus = copyState.ticketId === tk.id ? copyState.status : 'idle';
  const st = getTicketStatusMeta(tk.status, t);
  const carIdentifier = tk.carId || tk.garageCarId || '';
  const passCode = tk.vipCode || tk.rawCode || '';
  const washStatusText = getServiceStatusLabel(tk.washStatus, t);
  const evStatusText = getServiceStatusLabel(tk.evStatus, t);

  const timelineSteps = [
    { label: t('dpTimelineCreated'), ts: tk.timestamps?.created || tk.timestamps?.parkedAt },
    { label: t('dpTimelineParked'), ts: tk.timestamps?.parkedAt },
    ...(tk.wantsWash
      ? [{ label: t('dpTimelineWash', { status: washStatusText }), ts: tk.timestamps?.washRequestedAt }]
      : []),
    ...(tk.wantsEvCharge
      ? [{ label: t('dpTimelineEv', { status: evStatusText }), ts: tk.timestamps?.evRequestedAt }]
      : []),
    ...(tk.timestamps?.billSyncAt
      ? [{ label: t('dpTimelineBillSync', { table: tk.tableNumber || t('dpTableLabel') }), ts: tk.timestamps?.billSyncAt }]
      : []),
    {
      label: t('dpTimelineRequested', { location: tk.returnLocation || t('dpMainEntrance') }),
      ts: tk.timestamps?.requestedAt
    },
    { label: t('dpTimelineIncoming'), ts: tk.timestamps?.incomingAt },
    { label: t('dpTimelineReady'), ts: tk.timestamps?.readyAt },
    { label: t('dpTimelineDelivered'), ts: tk.timestamps?.retrievedAt }
  ];

  const handleCopyJson = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(rawJsonString);
      } else {
        const tempArea = document.createElement('textarea');
        tempArea.value = rawJsonString;
        tempArea.setAttribute('readonly', '');
        tempArea.style.position = 'fixed';
        tempArea.style.opacity = '0';
        document.body.appendChild(tempArea);
        tempArea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(tempArea);
        if (!copied) throw new Error('Clipboard command failed');
      }
      setCopyState({ ticketId: tk.id, status: 'copied' });
      window.setTimeout(() => {
        setCopyState((prev) =>
          prev.ticketId === tk.id && prev.status === 'copied'
            ? { ticketId: tk.id, status: 'idle' }
            : prev
        );
      }, 2200);
    } catch {
      setRawJsonTicketId(tk.id);
      setCopyState({ ticketId: tk.id, status: 'error' });
    }
  };

  return (
    <div
      className="modal-overlay dev-ticket-inspector dti-modal-overlay"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="dti-modal-dialog animate-scale-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dti-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="dti-modal-header">
          <div className="dti-modal-header-copy">
            <div className="dti-eyebrow">
              <MapPin size={14} aria-hidden="true" />
              <span>{tk._venueName || t('dpUnknownVenue')}</span>
              <span aria-hidden="true">&bull;</span>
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

            <div className="dti-modal-title-row">
              <h3 id="dti-modal-title" className="dti-modal-title">
                {tk.vehicle?.make || t('dpStatusDraft')} {tk.vehicle?.model || ''}
              </h3>
              <span dir="ltr" className="dti-plate dti-ltr dti-num">
                {tk.vehicle?.licensePlate || t('dpNoPlate')}
              </span>
            </div>

            <div className="dti-modal-submeta">
              <span className={`dti-chip dti-chip--${st.tone}`}>{st.label}</span>
              {tk.handoverPin && (
                <span className="dti-chip dti-chip--sapphire">
                  <KeyRound size={12} aria-hidden="true" />
                  <span>{t('dpHandoverPinLabel')}</span>
                  <strong dir="ltr" className="dti-ltr dti-num">{tk.handoverPin}</strong>
                </span>
              )}
              <span className="dti-id-inline">
                <span>{t('dpIdPrefix')}</span>
                <code dir="ltr" className="dti-ltr dti-num dti-inline-code">{tk.id}</code>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="dti-icon-close"
            aria-label={t('dpCloseInspectorAria')}
          >
            <X size={20} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        {/* CUSTOMER, VALET CUSTODY & IDENTIFIERS GRID */}
        <div className="dti-meta-grid">
          <div className="dti-panel">
            <div className="dti-panel-heading">
              <User size={14} aria-hidden="true" />
              <span>{t('dpCustomerDetails')}</span>
            </div>
            <div className="dti-primary-text">{tk._customerName || t('dpWalkInGuest')}</div>
            <div dir="ltr" className="dti-email dti-ltr">{tk._customerEmail}</div>
            <div dir="ltr" className="dti-muted-text dti-ltr dti-num">
              {tk._customerPhone}
            </div>
            {tk.customerId && (
              <div className="dti-kv-inline">
                <span className="dti-muted-text">{t('dpUidPrefix')}</span>
                <code dir="ltr" className="dti-ltr dti-num dti-inline-code">{tk.customerId}</code>
              </div>
            )}
          </div>

          <div className="dti-panel">
            <div className="dti-panel-heading">
              <Car size={14} aria-hidden="true" />
              <span>{t('dpValetChainCustody')}</span>
            </div>
            <div className="dti-custody-line">
              <span className="dti-muted-text">{t('dpParkedBy')}</span>{' '}
              <strong className="dti-primary-text">{tk._parkedByName}</strong>
              {tk._parkedByPhone && (
                <span dir="ltr" className="dti-muted-text dti-ltr dti-num"> ({tk._parkedByPhone})</span>
              )}
            </div>
            <div className="dti-custody-line">
              <span className="dti-muted-text">{t('dpDeliveredBy')}</span>{' '}
              <strong className="dti-text-emerald">{tk._retrievedByName}</strong>
              {tk._retrievedByPhone && (
                <span dir="ltr" className="dti-muted-text dti-ltr dti-num"> ({tk._retrievedByPhone})</span>
              )}
            </div>
          </div>

          <div className="dti-panel dti-panel--full">
            <div className="dti-panel-heading">
              <Hash size={14} aria-hidden="true" />
              <span>{t('dpIdentifiersServices')}</span>
            </div>
            <div className="dti-ident-grid">
              <div className="dti-ident-item">
                <span className="dti-ident-label">{t('dpTicketIdLabel')}</span>
                <code dir="ltr" className="dti-ltr dti-num dti-inline-code">{tk.id}</code>
              </div>
              <div className="dti-ident-item">
                <span className="dti-ident-label">{t('dpCarIdLabel')}</span>
                <code dir="ltr" className="dti-ltr dti-num dti-inline-code">
                  {carIdentifier || '-'}
                </code>
              </div>
              <div className="dti-ident-item">
                <span className="dti-ident-label">{t('dpVipPassCodeLabel')}</span>
                <code dir="ltr" className="dti-ltr dti-num dti-inline-code">
                  {passCode || '-'}
                </code>
              </div>
              <div className="dti-ident-item">
                <span className="dti-ident-label">{t('dpHandoverPinLabel')}</span>
                {tk.handoverPin ? (
                  <span className="dti-chip dti-chip--sapphire">
                    <KeyRound size={11} aria-hidden="true" />
                    <span dir="ltr" className="dti-ltr dti-num">{tk.handoverPin}</span>
                  </span>
                ) : (
                  <span className="dti-muted-text">-</span>
                )}
              </div>
              {(tk.roomNumber || tk.tableNumber) && (
                <div className="dti-ident-item">
                  <span className="dti-ident-label">
                    {tk.roomNumber ? t('dpRoomLabel') : t('dpTableLabel')}
                  </span>
                  <code dir="ltr" className="dti-ltr dti-num dti-inline-code">
                    {tk.roomNumber || tk.tableNumber}
                  </code>
                </div>
              )}
              {(tk.wantsWash || tk.wantsEvCharge) && (
                <div className="dti-ident-item">
                  <span className="dti-ident-label">{t('dpAddOnServices')}</span>
                  <div className="dti-badge-wrap">
                    {tk.wantsWash && (
                      <span
                        className={`dti-chip ${
                          tk.washStatus === 'completed'
                            ? 'dti-chip--emerald'
                            : tk.washStatus === 'washing'
                              ? 'dti-chip--sapphire'
                              : 'dti-chip--amber'
                        }`}
                      >
                        <Droplets size={11} aria-hidden="true" />
                        <span>{t('dpWashStatusBadge', { status: washStatusText })}</span>
                      </span>
                    )}
                    {tk.wantsEvCharge && (
                      <span
                        className={`dti-chip ${
                          tk.evStatus === 'completed' ? 'dti-chip--emerald' : 'dti-chip--amber'
                        }`}
                      >
                        <Zap size={11} aria-hidden="true" />
                        <span>{t('dpEvStatusBadge', { status: evStatusText })}</span>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* FULL TICKET TIMELINE */}
        <div className="dti-panel dti-section-gap">
          <div className="dti-panel-heading dti-panel-heading--strong">
            <Clock size={15} className="dti-icon-emerald" aria-hidden="true" />
            <span>{t('dpFullTimeline')}</span>
          </div>
          <ol className="dti-timeline-list">
            {timelineSteps.map((step, idx) => {
              const dt = formatTxDateTime(step.ts);
              const done = Boolean(step.ts);
              return (
                <li key={idx} className={`dti-timeline-row ${done ? 'is-done' : 'is-pending'}`}>
                  <span className="dti-timeline-label">
                    <span
                      className={`dti-timeline-dot ${done ? 'is-done' : 'is-pending'}`}
                      aria-hidden="true"
                    />
                    <span>{step.label}</span>
                  </span>
                  <span dir="ltr" className="dti-timeline-ts dti-ltr dti-num">
                    {done ? `${dt.date} • ${dt.time}` : t('dpPending')}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* ARRIVAL PHOTOS EVIDENCE */}
        <div className="dti-section-gap">
          <div className="dti-photos-header">
            <span className="dti-panel-heading dti-panel-heading--strong">
              <ShieldCheck size={15} className="dti-icon-emerald" aria-hidden="true" />
              <span className="dti-num">{t('dpArrivalPhotosCount', { count: tk._photos.length })}</span>
            </span>
            {tk.photosLocked && (
              <span className="dti-chip dti-chip--amber">
                <Lock size={11} aria-hidden="true" />
                <span>{t('dpLocked')}</span>
                {tk.photosLockedAt && (
                  <span dir="ltr" className="dti-ltr dti-num">
                    &bull; {formatTxDateTime(tk.photosLockedAt).time}
                  </span>
                )}
              </span>
            )}
          </div>

          {tk.damageNotes && (
            <div className="dti-callout dti-callout--amber">
              <FileText size={15} aria-hidden="true" />
              <span>
                <strong>{t('dpNotePrefix')}</strong> {tk.damageNotes}
              </span>
            </div>
          )}

          {tk._photos.length === 0 ? (
            <p className="dti-empty-photos">{t('dpNoArrivalPhotos')}</p>
          ) : (
            <div className="dti-photos-grid">
              {tk._photos.map(({ angle, src }) => {
                const angleLabel = getAngleLabel(angle, t);
                const safePlate = (tk.vehicle?.licensePlate || 'vehicle').replace(/[^a-zA-Z0-9_-]/g, '');
                const photoKey = `${tk.id}::${angle}::${src}`;
                const isUnavailable = isPhotoUrlExpired(tk, src) || Boolean(unavailablePhotos[photoKey]);
                return (
                  <div key={angle} className="dti-photo-card">
                    {isUnavailable ? (
                      <ArrivalPhotoImage
                        src={src}
                        ticket={tk}
                        alt={t('dpPhotoAltEvidence', { angle: angleLabel })}
                        variant="card"
                        surface="dark"
                        className="dti-photo-img"
                      />
                    ) : (
                      <a
                        href={src}
                        target="_blank"
                        rel="noreferrer"
                        className="dti-photo-img-link"
                        aria-label={t('dpOpenPhotoAria', { angle: angleLabel })}
                      >
                        <ArrivalPhotoImage
                          src={src}
                          ticket={tk}
                          alt={t('dpPhotoAltEvidence', { angle: angleLabel })}
                          variant="card"
                          surface="dark"
                          className="dti-photo-img"
                          onUnavailable={() =>
                            setUnavailablePhotos((prev) => ({ ...prev, [photoKey]: true }))
                          }
                        />
                      </a>
                    )}
                    <div className="dti-photo-footer">
                      <span className="dti-photo-angle">{angleLabel}</span>
                      {isUnavailable ? (
                        <span
                          style={{
                            color: '#fbbf24',
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            letterSpacing: '0.3px'
                          }}
                        >
                          {t('photoExpiredShort')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => downloadArrivalPhoto(src, `${safePlate}_${angle}_arrival.jpg`)}
                          className="dti-photo-save"
                          style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>{t('dpSave')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* COLLAPSIBLE RAW TICKET METADATA / JSON INSPECTOR */}
        <div className="dti-json-section dti-section-gap">
          <div className="dti-json-toolbar">
            <button
              type="button"
              className="dti-btn dti-btn--neutral dti-json-toggle"
              aria-expanded={showRawJson}
              onClick={() => setRawJsonTicketId((prev) => (prev === tk.id ? null : tk.id))}
            >
              <Code2 size={15} aria-hidden="true" />
              <span>{t('dpRawTicketJson')}</span>
              {showRawJson ? (
                <ChevronUp size={15} aria-hidden="true" />
              ) : (
                <ChevronDown size={15} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className="dti-btn dti-btn--sapphire"
              onClick={handleCopyJson}
            >
              {copyStatus === 'copied' ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>{t('dpCopied')}</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span>{t('dpCopyJson')}</span>
                </>
              )}
            </button>
          </div>

          {copyStatus === 'error' && (
            <div role="status" className="dti-callout dti-callout--crimson">
              {t('dpClipboardBlocked')}
            </div>
          )}

          {showRawJson && (
            <pre dir="ltr" className="dti-json-pre dti-ltr dti-num">
              <code>{rawJsonString}</code>
            </pre>
          )}
        </div>

        {/* MODAL FOOTER ACTIONS */}
        <div className="dti-modal-footer">
          {tk.status !== 'retrieved' && (
            <button
              type="button"
              onClick={() => onForceRelease(tk)}
              className="dti-btn dti-btn--emerald dti-modal-footer-btn"
            >
              {t('dpForceReleaseBtn')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteTicket(tk)}
            className="dti-btn dti-btn--crimson dti-modal-footer-btn"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>{t('dpDeleteTicketBtn')}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="dti-btn dti-btn--neutral dti-modal-footer-btn"
          >
            {t('dpClose')}
          </button>
        </div>
      </div>
    </div>
  );
}
