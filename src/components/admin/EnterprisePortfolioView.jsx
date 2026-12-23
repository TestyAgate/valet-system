import { useState, useEffect, useMemo } from 'react';
import {
  Building2, Clock, Star, Banknote, Car, CheckCircle2,
  AlertTriangle, ArrowRight, Sparkles, Sliders, Check
} from 'lucide-react';
import { db } from '../../firebase';
import { ref, onValue, update, query, orderByChild, equalTo } from 'firebase/database';

const getLocalDateKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function EnterprisePortfolioView({
  portfolioVenues = [],
  activeVenueId,
  activeVenueName,
  activeVenueSettings,
  portfolioId,
  onSwitchVenue
}) {
  const [ticketsByVenue, setTicketsByVenue] = useState({});
  const [dateScope, setDateScope] = useState('today'); // 'today' | 'all'

  // Bespoke SLA & Concierge Workflow form for active venue
  const [slaTarget, setSlaTarget] = useState(Number(activeVenueSettings?.slaTargetMinutes ?? 5));
  const [conciergeNote, setConciergeNote] = useState(activeVenueSettings?.conciergeWorkflowNote || '');
  const [savingWorkflow, setSavingWorkflow] = useState(false);
  const [workflowSavedMsg, setWorkflowSavedMsg] = useState('');

  useEffect(() => {
    setSlaTarget(Number(activeVenueSettings?.slaTargetMinutes ?? 5));
    setConciergeNote(activeVenueSettings?.conciergeWorkflowNote || '');
  }, [activeVenueId, activeVenueSettings?.slaTargetMinutes, activeVenueSettings?.conciergeWorkflowNote]);

  const venueIdsKey = useMemo(
    () => portfolioVenues.map((v) => v.id).sort().join('|'),
    [portfolioVenues]
  );

  useEffect(() => {
    if (!portfolioVenues.length) {
      setTicketsByVenue({});
      return undefined;
    }

    const unsubs = portfolioVenues.map((v) => {
      const q = query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(v.id));
      return onValue(
        q,
        (snap) => {
          const list = snap.exists()
            ? Object.entries(snap.val()).map(([id, val]) => ({ id, ...val }))
            : [];
          setTicketsByVenue((prev) => ({ ...prev, [v.id]: list }));
        },
        (err) => {
          console.error(`Portfolio ticket read failed for ${v.id}:`, err);
        }
      );
    });

    return () => {
      unsubs.forEach((u) => typeof u === 'function' && u());
    };
  }, [venueIdsKey]);

  const todayKey = getLocalDateKey(Date.now());

  const stats = useMemo(() => {
    let totalActiveCars = 0;
    let totalCapacity = 0;
    let totalRetrievalMs = 0;
    let totalRetrievalCount = 0;
    let totalWithinSla = 0;
    let totalStarSum = 0;
    let totalRatings = 0;
    let totalNetServiceRev = 0;
    let totalNetTips = 0;

    const rows = portfolioVenues.map((v) => {
      const allTickets = ticketsByVenue[v.id] || [];
      const activeCars = allTickets.filter((tk) => tk.status !== 'retrieved');
      const requestedNow = activeCars.filter(
        (tk) => tk.status === 'requested' || tk.status === 'incoming' || tk.status === 'ready'
      ).length;

      const completed = allTickets.filter((tk) => {
        if (tk.status !== 'retrieved') return false;
        if (dateScope === 'all') return true;
        const ts = tk.timestamps?.retrievedAt || tk.timestamps?.parkedAt;
        return ts ? getLocalDateKey(ts) === todayKey : false;
      });

      const capacity = Array.isArray(v.parkingMap)
        ? v.parkingMap.reduce((sum, z) => sum + (Array.isArray(z.spots) ? z.spots.length : 0), 0)
        : 0;

      const slaMins = Number(v.settings?.slaTargetMinutes ?? 5);
      const slaMs = slaMins * 60 * 1000;
      const tipFeePct = Number(v.settings?.tipFeePercent ?? 5);
      const washFeePct = Number(v.settings?.washFeePercent ?? 5);
      const evFeePct = Number(v.settings?.evFeePercent ?? 5);

      let vRetMs = 0;
      let vRetCount = 0;
      let vWithinSla = 0;
      let vStarSum = 0;
      let vRatings = 0;
      let vGrossWash = 0;
      let vGrossEv = 0;
      let vGrossTips = 0;

      completed.forEach((tk) => {
        const reqAt = tk.timestamps?.requestedAt || 0;
        const readyAt = tk.timestamps?.readyAt || 0;
        const retAt = tk.timestamps?.retrievedAt || 0;
        // Stop valet SLA clock once the car reaches the door; fall back to retrievedAt if readyAt wasn't logged
        const valetDoneAt = readyAt > reqAt ? readyAt : retAt;
        if (reqAt > 0 && valetDoneAt > reqAt) {
          const dur = valetDoneAt - reqAt;
          vRetMs += dur;
          vRetCount += 1;
          if (dur <= slaMs) vWithinSla += 1;
        }
        if (tk.valetRating && typeof tk.valetRating.stars === 'number') {
          vStarSum += Number(tk.valetRating.stars);
          vRatings += 1;
        }
        if (tk.washPaid || tk.wantsWash) {
          vGrossWash += Number(tk.washTransaction?.amount ?? v.settings?.carWashPrice ?? 25);
        }
        if (tk.evPaid || tk.wantsEvCharge) {
          vGrossEv += Number(tk.evTransaction?.amount ?? v.settings?.evChargingPrice ?? 20);
        }
        if (tk.tippedAmount) {
          vGrossTips += Number(tk.tippedAmount) || 0;
        }
      });

      const vNetService =
        +(vGrossWash * (1 - washFeePct / 100) + vGrossEv * (1 - evFeePct / 100)).toFixed(2);
      const vNetTips = +(vGrossTips * (1 - tipFeePct / 100)).toFixed(2);

      totalActiveCars += activeCars.length;
      totalCapacity += capacity;
      totalRetrievalMs += vRetMs;
      totalRetrievalCount += vRetCount;
      totalWithinSla += vWithinSla;
      totalStarSum += vStarSum;
      totalRatings += vRatings;
      totalNetServiceRev += vNetService;
      totalNetTips += vNetTips;

      return {
        id: v.id,
        name: v.name || v.id,
        activeCount: activeCars.length,
        requestedNow,
        capacity,
        occupancyPct: capacity > 0 ? Math.min(100, Math.round((activeCars.length / capacity) * 100)) : 0,
        completedCount: completed.length,
        avgSec: vRetCount > 0 ? Math.round(vRetMs / vRetCount / 1000) : null,
        slaTargetMins: slaMins,
        slaPct: vRetCount > 0 ? Math.round((vWithinSla / vRetCount) * 100) : null,
        avgRating: vRatings > 0 ? vStarSum / vRatings : null,
        netService: vNetService,
        netTips: vNetTips
      };
    });

    return {
      rows,
      totalActiveCars,
      totalCapacity,
      occupancyPct: totalCapacity > 0 ? Math.min(100, Math.round((totalActiveCars / totalCapacity) * 100)) : 0,
      avgRetrievalSec: totalRetrievalCount > 0 ? Math.round(totalRetrievalMs / totalRetrievalCount / 1000) : null,
      slaPct: totalRetrievalCount > 0 ? Math.round((totalWithinSla / totalRetrievalCount) * 100) : null,
      avgRating: totalRatings > 0 ? totalStarSum / totalRatings : null,
      totalRatings,
      totalNetServiceRev: +totalNetServiceRev.toFixed(2),
      totalNetTips: +totalNetTips.toFixed(2)
    };
  }, [portfolioVenues, ticketsByVenue, dateScope, todayKey]);

  const formatDuration = (sec) => {
    if (sec === null || sec === undefined) return '—';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  };

  const handleSaveWorkflow = async (e) => {
    e.preventDefault();
    if (savingWorkflow) return;
    setSavingWorkflow(true);
    try {
      const clampedSla = Math.max(1, Math.min(30, Number(slaTarget) || 5));
      await update(ref(db, `venues/${activeVenueId}/settings`), {
        slaTargetMinutes: clampedSla,
        conciergeWorkflowNote: conciergeNote.trim().slice(0, 300)
      });
      setSlaTarget(clampedSla);
      setWorkflowSavedMsg(`Saved SLA (${clampedSla}m) & concierge workflow for ${activeVenueName || activeVenueId}.`);
      setTimeout(() => setWorkflowSavedMsg(''), 3500);
    } finally {
      setSavingWorkflow(false);
    }
  };

  return (
    <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Portfolio Executive Header Banner */}
      <div
        className="editor-card"
        style={{
          marginBottom: 0,
          borderColor: '#8b5cf6',
          borderWidth: '1.5px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px'
        }}
      >
        <div>
          <span
            className="inline-icon-row"
            style={{
              background: '#ede9fe',
              color: '#6d28d9',
              padding: '4px 10px',
              borderRadius: '999px',
              fontSize: '0.7rem',
              fontWeight: 900,
              letterSpacing: '0.6px',
              textTransform: 'uppercase',
              marginBottom: '6px'
            }}
          >
            <Sparkles size={12} />
            <span>
              Enterprise Portfolio • {portfolioVenues.length}{' '}
              {portfolioVenues.length === 1 ? 'Property' : 'Properties'}
              {portfolioId ? ` • Group: ${portfolioId}` : ''}
            </span>
          </span>
          <h3 style={{ margin: '4px 0 4px 0', fontWeight: 900, fontSize: '1.35rem' }}>
            Group-Wide Executive Command &amp; SLA
          </h3>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
            {portfolioId
              ? 'Real-time occupancy, retrieval SLA compliance, guest ratings, and net revenue rolled up across your linked properties.'
              : 'Link additional branches by assigning the same portfolioId to your manager profile and partner venues in Firebase / Developer HQ.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '6px', background: 'var(--bg-color)', padding: '4px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
          <button
            type="button"
            onClick={() => setDateScope('today')}
            className={dateScope === 'today' ? 'btn-green' : 'btn-outline'}
            style={{ width: 'auto', padding: '7px 14px', fontSize: '0.8rem', boxShadow: 'none', border: 'none' }}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setDateScope('all')}
            className={dateScope === 'all' ? 'btn-green' : 'btn-outline'}
            style={{ width: 'auto', padding: '7px 14px', fontSize: '0.8rem', boxShadow: 'none', border: 'none' }}
          >
            All Time
          </button>
        </div>
      </div>

      {/* Group-Wide Rollup KPIs */}
      <div className="ma-kpi-grid" style={{ marginBottom: 0 }}>
        <div className="ma-kpi-card">
          <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            <Car size={13} color="var(--accent-green)" />
            <span>Group Active Fleet</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>
            {stats.totalActiveCars}{' '}
            <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 700 }}>
              ({stats.occupancyPct}% occ)
            </span>
          </div>
        </div>

        <div className="ma-kpi-card">
          <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            <Clock size={13} color="#8b5cf6" />
            <span>Group Speed &amp; SLA</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>
            {formatDuration(stats.avgRetrievalSec)}
          </div>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, color: stats.slaPct !== null && stats.slaPct < 85 ? 'var(--danger-red)' : 'var(--accent-green)' }}>
            {stats.slaPct !== null ? `${stats.slaPct}% within SLA target` : 'No retrievals in range'}
          </div>
        </div>

        <div className="ma-kpi-card">
          <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase' }}>
            <Star size={13} fill="#f59e0b" color="#f59e0b" />
            <span>Group Guest Score</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>
            {stats.avgRating !== null ? stats.avgRating.toFixed(2) : '—'}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            {stats.totalRatings} rated visits
          </div>
        </div>

        <div className="ma-kpi-card">
          <div className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-blue)', textTransform: 'uppercase' }}>
            <Banknote size={13} />
            <span>Group Net Wash &amp; EV</span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--accent-blue)', marginTop: '4px' }}>
            ${stats.totalNetServiceRev.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--accent-green)', fontWeight: 700 }}>
            Net Valet Tips: ${stats.totalNetTips.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Property-by-Property Comparison & Switcher Table */}
      <div className="editor-card" style={{ marginBottom: 0 }}>
        <h3 className="inline-icon-row" style={{ margin: '0 0 16px 0', fontWeight: 900, fontSize: '1.2rem' }}>
          <Building2 size={19} color="#8b5cf6" />
          <span>Properties Performance &amp; Live SLA</span>
        </h3>
        <div style={{ overflowX: 'auto' }}>
          <table className="luxury-table" style={{ boxShadow: 'none' }}>
            <thead>
              <tr>
                <th>Property</th>
                <th>Live Fleet</th>
                <th>Occupancy</th>
                <th>Avg Retrieval</th>
                <th>SLA Health</th>
                <th>Rating</th>
                <th>Net Wash/EV</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {stats.rows.map((r) => {
                const isCurrent = r.id === activeVenueId;
                const slaHealthy = r.slaPct === null || r.slaPct >= 85;
                return (
                  <tr
                    key={r.id}
                    style={isCurrent ? { background: 'rgba(139, 92, 246, 0.08)' } : undefined}
                  >
                    <td style={{ fontWeight: 800 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>{r.name}</span>
                        {isCurrent && (
                          <span style={{ background: '#ede9fe', color: '#6d28d9', padding: '2px 7px', borderRadius: '999px', fontSize: '0.66rem', fontWeight: 900 }}>
                            ACTIVE
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontWeight: 700 }}>
                      {r.activeCount}
                      {r.requestedNow > 0 && (
                        <span style={{ marginInlineStart: '6px', color: 'var(--danger-red)', fontSize: '0.76rem', fontWeight: 800 }}>
                          ({r.requestedNow} req)
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '105px' }}>
                        <div style={{ flex: 1, height: '7px', borderRadius: '999px', background: 'var(--card-border)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${r.occupancyPct}%`,
                              height: '100%',
                              background: r.occupancyPct > 85 ? 'var(--danger-red)' : 'var(--accent-green)'
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                          {r.activeCount}/{r.capacity}
                        </span>
                      </div>
                    </td>
                    <td style={{ fontWeight: 800 }}>{formatDuration(r.avgSec)}</td>
                    <td>
                      {r.slaPct === null ? (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                          Target ≤ {r.slaTargetMins}m
                        </span>
                      ) : (
                        <span
                          className="inline-icon-row"
                          style={{
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            background: slaHealthy ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                            color: slaHealthy ? 'var(--accent-green)' : 'var(--danger-red)'
                          }}
                        >
                          {slaHealthy ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                          <span>{r.slaPct}% (≤{r.slaTargetMins}m)</span>
                        </span>
                      )}
                    </td>
                    <td>
                      {r.avgRating !== null ? (
                        <span className="inline-icon-row" style={{ color: '#f59e0b', fontWeight: 900, fontSize: '0.86rem' }}>
                          <Star size={14} fill="#f59e0b" color="#f59e0b" />
                          <span>{r.avgRating.toFixed(2)}</span>
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td style={{ fontWeight: 800, color: 'var(--accent-blue)' }}>
                      ${r.netService.toFixed(2)}
                    </td>
                    <td>
                      {isCurrent ? (
                        <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--accent-green)' }}>
                          Viewing
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSwitchVenue?.(r.id)}
                          className="btn-outline"
                          style={{
                            width: 'auto',
                            padding: '6px 12px',
                            fontSize: '0.78rem',
                            boxShadow: 'none',
                            borderColor: '#8b5cf6',
                            color: '#8b5cf6',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <span>Switch</span>
                          <ArrowRight size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bespoke Concierge Workflow & Retrieval SLA Controls */}
      <div className="editor-card" style={{ marginBottom: 0 }}>
        <h3 className="inline-icon-row" style={{ margin: '0 0 6px 0', fontWeight: 900, fontSize: '1.2rem' }}>
          <Sliders size={18} color="#8b5cf6" />
          <span>Bespoke Concierge &amp; SLA Standards ({activeVenueName || activeVenueId})</span>
        </h3>
        <p style={{ margin: '0 0 16px 0', fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
          Set the guaranteed retrieval SLA threshold and arrival protocol for this property.
        </p>

        {workflowSavedMsg && (
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', fontSize: '0.84rem', fontWeight: 700, marginBottom: '14px' }}>
            {workflowSavedMsg}
          </div>
        )}

        <form onSubmit={handleSaveWorkflow} style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '640px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '6px' }}>
              Target Retrieval SLA (Minutes)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {[3, 5, 7, 10].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setSlaTarget(mins)}
                  className={Number(slaTarget) === mins ? 'btn-green' : 'btn-outline'}
                  style={{ width: 'auto', padding: '7px 14px', fontSize: '0.82rem', boxShadow: 'none' }}
                >
                  {mins} min
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={30}
                className="vibrant-input"
                style={{ width: '78px', marginBottom: 0, padding: '7px 10px', textAlign: 'center', fontWeight: 800 }}
                value={slaTarget}
                onChange={(e) => setSlaTarget(Number(e.target.value))}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '6px' }}>
              Bespoke Concierge / Arrival Protocol Note
            </label>
            <textarea
              rows={2}
              maxLength={300}
              className="vibrant-input"
              style={{ marginBottom: 0, resize: 'none' }}
              placeholder="e.g. Pre-stage VIP suite arrivals at Tower A porte-cochère and notify bell desk on arrival."
              value={conciergeNote}
              onChange={(e) => setConciergeNote(e.target.value)}
            />
          </div>

          <button type="submit" disabled={savingWorkflow} className="btn-green" style={{ width: 'auto', alignSelf: 'flex-start', padding: '10px 22px' }}>
            <Check size={16} />
            <span>{savingWorkflow ? 'Saving...' : 'Save SLA & Workflow'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}