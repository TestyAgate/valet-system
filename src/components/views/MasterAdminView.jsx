import { useState, useEffect } from 'react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { DEFAULT_VENUE_SETTINGS, getZonePrefix } from '../../config/valetConfig';
import CustomConfirmWidget from '../common/CustomConfirmWidget';
import LogArrivalModal from '../modals/LogArrivalModal';

const PHOTO_RETENTION_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const getLocalDateKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export default function MasterAdminView({ parkingMap, venueId, venueName, userProfile }) {
  const [history, setHistory] = useState([]);
  const [parkedCars, setParkedCars] = useState([]);
  const [activeTab, setActiveTab] = useState('operations');
  const [draftToEdit, setDraftToEdit] = useState(null);
  const [editingMap, setEditingMap] = useState([]);
  const [qrModalTicket, setQrModalTicket] = useState(null);
  const [inspectTicket, setInspectTicket] = useState(null);
  const [knownPlates, setKnownPlates] = useState({});
  const [confirmConfig, setConfirmConfig] = useState({ isOpen: false, title: '', message: '', onConfirm: null, isDanger: true });

  const [venueSettings, setVenueSettings] = useState(DEFAULT_VENUE_SETTINGS);
  const [newLocationInput, setNewLocationInput] = useState('');
  const [registeredPlates, setRegisteredPlates] = useState([]);
  const [staffDirectory, setStaffDirectory] = useState({});
  const [selectedPayoutDate, setSelectedPayoutDate] = useState(() => getLocalDateKey(Date.now()));
  const [showAllMetricsDates, setShowAllMetricsDates] = useState(false);

  const currentDomain = window.location.origin;

  useEffect(() => { setEditingMap(JSON.parse(JSON.stringify(parkingMap || []))); }, [parkingMap]);

  useEffect(() => {
    const unsubscribeTickets = onValue(ref(db, 'tickets'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const allTickets = Object.keys(data).map(key => ({ id: key, ...data[key] })).filter(t => t.venueId === venueId);

        setParkedCars(allTickets.filter(t => t.status !== "retrieved").sort((a, b) => ((b.timestamps && b.timestamps.parkedAt) || 0) - ((a.timestamps && a.timestamps.parkedAt) || 0)));
        setHistory(allTickets.filter(t => t.status === "retrieved").sort((a, b) => ((b.timestamps && b.timestamps.retrievedAt) || 0) - ((a.timestamps && a.timestamps.retrievedAt) || 0)));

        const memory = {};
        allTickets.forEach(t => {
          if (t.vehicle?.licensePlate && typeof t.vehicle.licensePlate === 'string') {
            memory[t.vehicle.licensePlate.toUpperCase()] = t;
          }
        });
        setKnownPlates(memory);

        const now = Date.now();
        allTickets.forEach(t => {
          const refTime = t.timestamps?.retrievedAt || t.timestamps?.parkedAt || 0;
          if (t.status === 'retrieved' && t.damagePhotos && refTime > 0 && (now - refTime) > PHOTO_RETENTION_MS) {
            update(ref(db, `tickets/${t.id}`), { damagePhotos: null });
          }
        });
      } else {
        setParkedCars([]);
        setHistory([]);
      }
    });

    const unsubscribeSettings = onValue(ref(db, `venues/${venueId}/settings`), (snapshot) => {
      if (snapshot.exists()) setVenueSettings(snapshot.val());
      else { set(ref(db, `venues/${venueId}/settings`), DEFAULT_VENUE_SETTINGS); setVenueSettings(DEFAULT_VENUE_SETTINGS); }
    });

    const unsubscribeUsers = onValue(ref(db, 'users'), (snap) => {
      if (snap.exists()) {
        const usersObj = snap.val();
        const plates = [];
        const staffMap = {};
        Object.entries(usersObj).forEach(([uid, u]) => {
          staffMap[uid] = { name: u.name || '', email: u.email || '', role: u.role || '' };
          if (u.garage) {
            Object.values(u.garage).forEach(car => {
              if (car.licensePlate) plates.push(car.licensePlate.trim().toUpperCase());
            });
          }
        });
        setRegisteredPlates(plates);
        setStaffDirectory(staffMap);
      } else {
        setRegisteredPlates([]);
        setStaffDirectory({});
      }
    });

    return () => { unsubscribeTickets(); unsubscribeSettings(); unsubscribeUsers(); };
  }, [venueId]);

  const formatDateTime = (timestamp) => {
    if (!timestamp) return { date: '-', time: '-' };
    const dateObj = new Date(timestamp);
    return { date: dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }), time: dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
  };

  const occupiedSpots = parkedCars.map(t => t.parkingSpot);

  const handleSaveMap = async () => {
    setConfirmConfig({
      isOpen: true, title: "Save Floor Plan", message: "Push these changes to the live database?", isDanger: false,
      onConfirm: async () => { await set(ref(db, `venues/${venueId}/parkingMap`), editingMap); setConfirmConfig({ ...confirmConfig, isOpen: false }); },
      onCancel: () => setConfirmConfig({ ...confirmConfig, isOpen: false })
    });
  };

  const moveZone = (index, direction) => {
    const newMap = [...editingMap];
    if (direction === 'up' && index > 0) [newMap[index - 1], newMap[index]] = [newMap[index], newMap[index - 1]];
    else if (direction === 'down' && index < newMap.length - 1) [newMap[index + 1], newMap[index]] = [newMap[index], newMap[index + 1]];
    setEditingMap(newMap);
  };

  const addZone = () => {
    let nextZoneName = "Zone A";
    if (editingMap.length > 0) {
      const lastZone = editingMap[editingMap.length - 1].zone.trim();
      const match = lastZone.match(/^(Zone\s+)([A-Y])$/i);
      if (match) nextZoneName = match[1] + String.fromCharCode(match[2].charCodeAt(0) + 1);
      else nextZoneName = lastZone + " (New)";
    }
    setEditingMap([...editingMap, { zone: nextZoneName, spots: [] }]);
  };

  const removeZone = (index) => {
    setConfirmConfig({
      isOpen: true, title: "Delete Zone", message: "Delete this entire zone? All parking spots inside will be lost.", isDanger: true,
      onConfirm: () => { const newMap = [...editingMap]; newMap.splice(index, 1); setEditingMap(newMap); setConfirmConfig({ ...confirmConfig, isOpen: false }); },
      onCancel: () => setConfirmConfig({ ...confirmConfig, isOpen: false })
    });
  };

  const updateSpotName = (zoneIdx, spotIdx, val) => { const newMap = [...editingMap]; newMap[zoneIdx].spots[spotIdx] = val; setEditingMap(newMap); };

  const removeSpot = (zoneIdx, spotIdx) => {
    setConfirmConfig({
      isOpen: true, title: "Remove Spot", message: "Delete this parking spot from the floor plan?", isDanger: true,
      onConfirm: () => { const newMap = [...editingMap]; newMap[zoneIdx].spots.splice(spotIdx, 1); setEditingMap(newMap); setConfirmConfig({ ...confirmConfig, isOpen: false }); },
      onCancel: () => setConfirmConfig({ ...confirmConfig, isOpen: false })
    });
  };

  const addSpotToZone = (zoneIdx) => {
    const newMap = [...editingMap];
    const prefix = getZonePrefix(newMap[zoneIdx].zone);
    let newNum = newMap[zoneIdx].spots.length + 1;
    let newSpotName = `${prefix}-${newNum}`;
    while (newMap[zoneIdx].spots.includes(newSpotName)) { newNum++; newSpotName = `${prefix}-${newNum}`; }
    newMap[zoneIdx].spots.push(newSpotName);
    setEditingMap(newMap);
  };

  const handleToggleWash = async (e) => { await update(ref(db, `venues/${venueId}/settings`), { carWashEnabled: e.target.checked }); };
  const handleToggleEv = async (e) => { await update(ref(db, `venues/${venueId}/settings`), { evChargingEnabled: e.target.checked }); };
  const handleAddLocation = async () => {
    if (!newLocationInput.trim()) return;
    const locs = [...(venueSettings.returnLocations || []), newLocationInput.trim()];
    await update(ref(db, `venues/${venueId}/settings`), { returnLocations: locs });
    setNewLocationInput('');
  };
  const handleRemoveLocation = async (index) => {
    const locs = [...(venueSettings.returnLocations || [])];
    locs.splice(index, 1);
    await update(ref(db, `venues/${venueId}/settings`), { returnLocations: locs });
  };

  const handleAdminDelete = (id) => {
    setConfirmConfig({
      isOpen: true, title: "Delete Ticket?", message: "Are you sure you want to permanently delete this active ticket from the system?", isDanger: true,
      onConfirm: async () => { await set(ref(db, `tickets/${id}`), null); setConfirmConfig({ ...confirmConfig, isOpen: false }); },
      onCancel: () => setConfirmConfig({ ...confirmConfig, isOpen: false })
    });
  };

  return (
    <div className="app-container">
      <div className="dashboard-wrapper">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <div>
              <span style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
                Management Overview • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Admin'}
              </span>
              <h1 className="heading-dashboard">{venueName || venueId}</h1>
            </div>
            <button onClick={() => signOut(auth)} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px', boxShadow: 'none', width: 'auto' }}>Logout</button>
          </div>
          <button onClick={() => setDraftToEdit({ id: 'new' })} className="btn-green" style={{ width: 'auto', padding: '12px 32px' }}>+ Add Vehicle</button>
        </div>

        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', overflowX: 'auto', paddingBottom: '8px' }}>
          <button className={activeTab === 'operations' ? 'btn-green' : 'btn-outline'} onClick={() => setActiveTab('operations')} style={{ padding: '12px 28px', whiteSpace: 'nowrap', width: 'auto' }}>Live Operations</button>
          <button className={activeTab === 'metrics' ? 'btn-green' : 'btn-outline'} onClick={() => setActiveTab('metrics')} style={{ padding: '12px 28px', whiteSpace: 'nowrap', width: 'auto' }}>Metrics</button>
          <button className={activeTab === 'map' ? 'btn-green' : 'btn-outline'} onClick={() => setActiveTab('map')} style={{ padding: '12px 28px', whiteSpace: 'nowrap', width: 'auto' }}>Map Editor</button>
          <button className={activeTab === 'settings' ? 'btn-green' : 'btn-outline'} onClick={() => setActiveTab('settings')} style={{ padding: '12px 28px', whiteSpace: 'nowrap', width: 'auto' }}>Settings</button>
        </div>

        <div>
          <div style={{ overflowX: 'auto' }}>

            {activeTab === 'operations' && (
              <table className="luxury-table animate-slide-up">
                <thead><tr><th>Vehicle</th><th>Plate</th><th>Spot</th><th>Valet Status</th><th>Wash Status</th><th>Time Parked</th><th>Actions</th></tr></thead>
                <tbody>
                  {parkedCars.map(t => {
                    const { time } = formatDateTime(t.timestamps?.parkedAt);
                    return (
                      <tr key={t.id}>
                        <td style={{ color: 'var(--text-main)', fontWeight: '700' }}>{t.vehicle?.make || 'Waiting for details'} {t.vehicle?.model || ''}</td>
                        <td style={{ fontWeight: 600 }}>{t.vehicle?.licensePlate || '-'}</td>
                        <td style={{ fontWeight: '800' }}>{t.parkingSpot || '-'}</td>
                        <td>
                          {t.status === 'draft' && <span className="status-badge status-draft">Draft</span>}
                          {t.status === 'parked' && <span className="status-badge status-parked">Parked</span>}
                          {t.status === 'requested' && <span className="status-badge status-requested">Requested</span>}
                          {t.status === 'incoming' && <span className="status-badge status-incoming">Transit</span>}
                          {t.status === 'ready' && <span className="status-badge status-ready">Ready</span>}
                        </td>
                        <td>
                          {!t.wantsWash && <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Not Ordered</span>}
                          {t.wantsWash && t.washStatus === 'queued' && <span className="status-badge wash-queued">Queued</span>}
                          {t.wantsWash && t.washStatus === 'washing' && <span className="status-badge wash-washing">Washing</span>}
                          {t.wantsWash && t.washStatus === 'completed' && <span className="status-badge wash-completed">Completed</span>}
                          {t.wantsEvCharge && (
                            <div style={{ marginTop: t.wantsWash ? '6px' : 0 }}>
                              <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', fontSize: '0.74rem', padding: '3px 8px' }}>
                                {t.evStatus === 'completed' ? '🔋 EV Done' : t.evStatus === 'charging' ? '⚡ Charging' : '⚡ EV Queued'}
                              </span>
                            </div>
                          )}
                        </td>
                        <td style={{ fontWeight: 500 }}>{t.status === 'draft' ? '-' : time}</td>
                        <td style={{ display: 'flex', gap: '8px' }}>
                          <button onClick={() => setDraftToEdit(t)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>Edit</button>
                          <button onClick={() => setQrModalTicket(t.id)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>QR</button>
                          {t.damagePhotos && Object.keys(t.damagePhotos).length > 0 && (
                            <button onClick={() => setInspectTicket(t)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.8rem', boxShadow: 'none', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }}>🛡️</button>
                          )}
                          <button onClick={() => handleAdminDelete(t.id)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>Del</button>
                        </td>
                      </tr>
                    );
                  })}
                  {parkedCars.length === 0 && <tr><td colSpan="7" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>No cars currently on site.</td></tr>}
                </tbody>
              </table>
            )}

            {activeTab === 'metrics' && (() => {
              const tipFeePct = Number(venueSettings.tipFeePercent ?? 5);
              const washFeePct = Number(venueSettings.washFeePercent ?? 5);
              const evFeePct = Number(venueSettings.evFeePercent ?? 5);

              const filteredHistory = showAllMetricsDates
                ? history
                : history.filter((t) => {
                    const refTs = t.timestamps?.retrievedAt || t.timestamps?.parkedAt;
                    return refTs ? getLocalDateKey(refTs) === selectedPayoutDate : false;
                  });

              let grossTipsTotal = 0;
              let grossWashTotal = 0;
              let grossEvTotal = 0;
              const valetBuckets = {};

              filteredHistory.forEach((t) => {
                const valetUid = t.retrievedByUserId || t.parkedByUserId || 'team';
                const staffRec = staffDirectory[valetUid];
                const valetName = staffRec?.name || staffRec?.email || t.retrievedByName || t.parkedByName || 'Valet Team';

                if (!valetBuckets[valetUid]) {
                  valetBuckets[valetUid] = { uid: valetUid, name: valetName, cars: 0, grossTips: 0, netTips: 0 };
                }
                valetBuckets[valetUid].cars += 1;

                if (t.tippedAmount) {
                  const gross = Number(t.tippedAmount) || 0;
                  const net = +(gross * (1 - tipFeePct / 100)).toFixed(2);
                  grossTipsTotal += gross;
                  valetBuckets[valetUid].grossTips += gross;
                  valetBuckets[valetUid].netTips = +(valetBuckets[valetUid].netTips + net).toFixed(2);
                }
                if (t.washPaid) grossWashTotal += Number(t.washTransaction?.amount ?? venueSettings.carWashPrice ?? 25);
                if (t.evPaid) grossEvTotal += Number(t.evTransaction?.amount ?? venueSettings.evChargingPrice ?? 20);
              });

              const netTipsTotal = +(grossTipsTotal * (1 - tipFeePct / 100)).toFixed(2);
              const netWashRev = +(grossWashTotal * (1 - washFeePct / 100)).toFixed(2);
              const netEvRev = +(grossEvTotal * (1 - evFeePct / 100)).toFixed(2);
              const valetRows = Object.values(valetBuckets).sort((a, b) => b.netTips - a.netTips);

              return (
                <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* DAILY PAYOUT & SETTLEMENT HEADER */}
                  <div className="editor-card" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
                      <div>
                        <h3 style={{ margin: 0, fontWeight: 900, fontSize: '1.35rem' }}>
                          💸 Daily Valet Tip Payouts & Settlement
                        </h3>
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                          Net tip amounts ready to distribute to your valets ({tipFeePct}% platform processing fee already deducted).
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          type="date"
                          className="vibrant-input"
                          style={{ width: 'auto', marginBottom: 0, padding: '8px 12px' }}
                          value={selectedPayoutDate}
                          onChange={(e) => { setSelectedPayoutDate(e.target.value); setShowAllMetricsDates(false); }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAllMetricsDates((prev) => !prev)}
                          className={showAllMetricsDates ? 'btn-green' : 'btn-outline'}
                          style={{ width: 'auto', padding: '9px 14px', fontSize: '0.82rem', boxShadow: 'none' }}
                        >
                          {showAllMetricsDates ? 'Showing: All Time' : 'View All Dates'}
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                      <div style={{ background: 'var(--bg-color)', border: '1.5px solid var(--accent-green)', borderRadius: '14px', padding: '14px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>Total Net Tips to Pay</div>
                        <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>${netTipsTotal.toFixed(2)}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Gross: ${grossTipsTotal.toFixed(2)}</div>
                      </div>
                      <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Cars Delivered</div>
                        <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>{filteredHistory.length}</div>
                      </div>
                      <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Venue Net Wash + EV</div>
                        <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--accent-blue)', marginTop: '4px' }}>${(netWashRev + netEvRev).toFixed(2)}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Wash ${netWashRev.toFixed(2)} • EV ${netEvRev.toFixed(2)}</div>
                      </div>
                    </div>

                    {valetRows.length > 0 && (
                      <div style={{ overflowX: 'auto', border: '1px solid var(--card-border)', borderRadius: '12px' }}>
                        <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                          <thead>
                            <tr><th>Valet Staff</th><th>Cars Handled</th><th>Gross Tips</th><th>Net Payout to Valet</th></tr>
                          </thead>
                          <tbody>
                            {valetRows.map((v) => (
                              <tr key={v.uid}>
                                <td style={{ fontWeight: 800 }}>{v.name}</td>
                                <td style={{ fontWeight: 600 }}>{v.cars}</td>
                                <td style={{ fontWeight: 600, color: 'var(--text-muted)' }}>${v.grossTips.toFixed(2)}</td>
                                <td style={{ fontWeight: 900, color: 'var(--accent-green)', fontSize: '1.02rem' }}>${v.netTips.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* INDIVIDUAL RETRIEVAL HISTORY */}
                  <table className="luxury-table">
                    <thead><tr><th>Vehicle</th><th>Plate</th><th>Valet</th><th>Date</th><th>Services</th><th>Net Tip</th><th>Retrieval Time</th><th>Inspection</th></tr></thead>
                    <tbody>
                      {filteredHistory.map(t => {
                        const { date } = formatDateTime(t.timestamps?.parkedAt);
                        const retrievedAt = t.timestamps?.retrievedAt || 0;
                        const requestedAt = t.timestamps?.requestedAt || 0;
                        const ms = (retrievedAt > requestedAt && requestedAt > 0) ? retrievedAt - requestedAt : 0;
                        const mins = Math.floor(ms / 60000);
                        const secs = ((ms % 60000) / 1000).toFixed(0);
                        const valetUid = t.retrievedByUserId || t.parkedByUserId;
                        const valetLabel = staffDirectory[valetUid]?.name || staffDirectory[valetUid]?.email || t.retrievedByName || t.parkedByName || '-';
                        const netTip = t.tippedAmount ? +(Number(t.tippedAmount) * (1 - tipFeePct / 100)).toFixed(2) : 0;

                        return (
                          <tr key={t.id}>
                            <td style={{ color: 'var(--text-main)', fontWeight: '700' }}>{t.vehicle?.make || 'Unknown'} {t.vehicle?.model || ''}</td>
                            <td style={{ fontWeight: 600 }}>{t.vehicle?.licensePlate || ''}</td>
                            <td style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.86rem' }}>{valetLabel}</td>
                            <td style={{ fontWeight: 500 }}>{date}</td>
                            <td style={{ fontWeight: 700, color: (t.washPaid || t.evPaid) ? '#0ea5e9' : 'var(--text-muted)' }}>
                              {t.washPaid ? 'Wash' : ''}{t.washPaid && t.evPaid ? ' + ' : ''}{t.evPaid ? '⚡ EV' : ''}{!t.washPaid && !t.evPaid ? 'No' : ''}
                            </td>
                            <td style={{ fontWeight: 800, color: 'var(--accent-green)' }}>
                              {t.tippedAmount ? `$${netTip.toFixed(2)}` : '-'}
                            </td>
                            <td style={{ color: mins > 5 ? 'var(--danger-red)' : 'var(--accent-green)', fontWeight: '800' }}>{mins}m {secs}s</td>
                            <td>
                              {t.damagePhotos && Object.keys(t.damagePhotos).length > 0 ? (() => {
                                const refTime = t.timestamps?.retrievedAt || t.timestamps?.parkedAt || Date.now();
                                const daysLeft = Math.max(1, Math.ceil((PHOTO_RETENTION_MS - (Date.now() - refTime)) / (24 * 60 * 60 * 1000)));
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setInspectTicket(t)}
                                    className="btn-outline"
                                    style={{ padding: '5px 10px', fontSize: '0.76rem', boxShadow: 'none', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', whiteSpace: 'nowrap' }}
                                  >
                                    🛡️ {Object.keys(t.damagePhotos).length}/4 ({daysLeft}d)
                                  </button>
                                );
                              })() : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredHistory.length === 0 && (
                        <tr><td colSpan="8" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>No completed retrievals for this date.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              );
            })()}

            {activeTab === 'settings' && (
              <div style={{ maxWidth: '800px', margin: '0 auto' }} className="animate-slide-up">

                <div className="editor-card" style={{ borderColor: venueSettings.tier === 1 ? 'var(--card-border)' : 'var(--warning-yellow)', borderWidth: venueSettings.tier === 2 ? '2px' : '1px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ margin: 0, fontWeight: 800, fontSize: '1.5rem' }}>Service Options</h3>
                    <span style={{ background: venueSettings.tier === 1 ? '#cbd5e1' : 'var(--warning-yellow)', color: venueSettings.tier === 1 ? '#475569' : '#fff', padding: '6px 12px', borderRadius: '8px', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1px', textTransform: 'uppercase' }}>
                      {venueSettings.tier === 1 ? 'Standard Tier' : 'Premium Tier'}
                    </span>
                  </div>

                  <div className="settings-row" style={{ opacity: venueSettings.tier === 1 ? 0.5 : 1 }}>
                    <div>
                      <p style={{ margin: '0 0 4px 0', fontWeight: 700 }}>🫧 Car Wash Available</p>
                      <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                        Turn off when the wash bay is closed or full. Rate: <strong>${venueSettings.carWashPrice ?? 25}</strong>
                      </p>
                      {venueSettings.tier === 1 && <p style={{ margin: '8px 0 0 0', fontSize: '0.85rem', color: 'var(--danger-red)', fontWeight: 700 }}>Please contact software provider to unlock.</p>}
                    </div>
                    <label className="toggle-switch">
                      <input type="checkbox" checked={venueSettings.tier === 1 ? false : Boolean(venueSettings.carWashEnabled)} onChange={handleToggleWash} disabled={venueSettings.tier === 1} />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>

                  <div className="settings-row" style={{ opacity: venueSettings.tier === 1 ? 0.5 : 1 }}>
                    <div>
                      <p style={{ margin: '0 0 4px 0', fontWeight: 700 }}>⚡ EV Charging Available</p>
                      <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                        Allow guests to order an EV battery top-up. Rate: <strong>${venueSettings.evChargingPrice ?? 20}</strong>
                      </p>
                      {venueSettings.tier === 1 && <p style={{ margin: '8px 0 0 0', fontSize: '0.85rem', color: 'var(--danger-red)', fontWeight: 700 }}>Please contact software provider to unlock.</p>}
                    </div>
                    <label className="toggle-switch">
                      <input type="checkbox" checked={venueSettings.tier === 1 ? false : Boolean(venueSettings.evChargingEnabled)} onChange={handleToggleEv} disabled={venueSettings.tier === 1} />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>

                  <div className="settings-row" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                    <div>
                      <p style={{ margin: '0 0 4px 0', fontWeight: 700 }}>🔒 Service Pricing (Managed by Sky Valet HQ)</p>
                      <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                        Car Wash: <strong>${venueSettings.carWashPrice ?? 25}</strong> • EV Charging: <strong>${venueSettings.evChargingPrice ?? 20}</strong> — Contact Sky Valet support to request a price change.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="editor-card">
                  <h3 style={{ marginTop: 0, fontWeight: 800, fontSize: '1.5rem' }}>Return Locations (Deliver To)</h3>
                  <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', marginBottom: '16px', fontWeight: 500 }}>These are the physical places a guest can request their car be brought to.</p>

                  {(venueSettings.returnLocations || []).map((loc, i) => (
                    <div key={i} className="settings-row" style={{ padding: '12px 0' }}>
                      <span style={{ fontWeight: 600 }}>{loc}</span>
                      <button onClick={() => handleRemoveLocation(i)} style={{ background: 'transparent', border: 'none', color: 'var(--danger-red)', cursor: 'pointer', fontWeight: 'bold' }}>Remove</button>
                    </div>
                  ))}

                  <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <input type="text" className="vibrant-input" placeholder="e.g. Back Entrance" value={newLocationInput} onChange={e => setNewLocationInput(e.target.value)} style={{ marginBottom: 0 }} />
                    <button onClick={handleAddLocation} className="btn-green" style={{ width: '120px' }}>Add</button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'map' && (
              <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
                <p style={{ color: 'var(--text-muted)', marginBottom: '32px', fontSize: '1rem', fontWeight: 500 }}>Changes made here will instantly update the interactive floor map for all valets. Tap a spot to rename it.</p>
                {editingMap.map((section, idx) => (
                  <div key={idx} className="editor-card" style={{ animationDelay: `${idx * 0.1}s` }}>
                    <div className="editor-zone-header">
                      <input type="text" value={section.zone} onChange={(e) => { const newMap = [...editingMap]; newMap[idx].zone = e.target.value; setEditingMap(newMap); }} className="vibrant-input editor-zone-input" />
                      <div className="editor-zone-actions">
                        <button onClick={() => moveZone(idx, 'up')} disabled={idx === 0} className="btn-outline" style={{ padding: '8px 16px' }}>↑</button>
                        <button onClick={() => moveZone(idx, 'down')} disabled={idx === editingMap.length - 1} className="btn-outline" style={{ padding: '8px 16px' }}>↓</button>
                        <button onClick={() => removeZone(idx)} className="btn-action" style={{ padding: '8px 16px', width: 'auto', boxShadow: 'none' }}>Delete</button>
                      </div>
                    </div>
                    <div className="parking-map" style={{ maxHeight: 'none', overflowY: 'visible', marginTop: '24px' }}>
                      {section.spots.map((spot, sIdx) => (
                        <div key={sIdx} style={{ position: 'relative' }}>
                          <input value={spot} onChange={(e) => updateSpotName(idx, sIdx, e.target.value)} className="spot-edit-input" />
                          <button onClick={() => removeSpot(idx, sIdx)} className="spot-delete-btn" title="Remove Spot">✕</button>
                        </div>
                      ))}
                      <div className="spot-add-btn" onClick={() => addSpotToZone(idx)} title="Add New Spot">+</div>
                    </div>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: '24px', marginTop: '40px' }}>
                  <button onClick={addZone} className="btn-outline" style={{ flex: 1, padding: '16px', fontSize: '1.05rem' }}>+ Add New Zone</button>
                  <button onClick={handleSaveMap} className="btn-green" style={{ flex: 2, padding: '16px', fontSize: '1.05rem' }}>Save Floor Plan to Live Database</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {draftToEdit && (
        <LogArrivalModal
          occupiedKeyHooks={parkedCars.map(t => t.keyHook).filter(Boolean).map(String)}
          onClose={() => setDraftToEdit(null)}
          venueId={venueId}
          parkingMap={parkingMap}
          occupiedSpots={occupiedSpots}
          knownPlates={knownPlates}
          editingTicket={draftToEdit.id === 'new' ? null : draftToEdit}
          lockDetails={
            draftToEdit.id !== 'new' &&
            Boolean(
              draftToEdit.customerId ||
              (draftToEdit.vehicle?.licensePlate &&
                registeredPlates.includes(draftToEdit.vehicle.licensePlate.trim().toUpperCase()))
            )
          }
        />
      )}

      {inspectTicket && (
        <div className="modal-overlay" onClick={() => setInspectTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '520px', textAlign: 'left', padding: '22px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>
                  🛡️ 360° Arrival Inspection (14-Day Archive)
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontWeight: 900 }}>
                  {inspectTicket.vehicle?.make} {inspectTicket.vehicle?.model} ({inspectTicket.vehicle?.licensePlate})
                </h3>
              </div>
              <button type="button" onClick={() => setInspectTicket(null)} style={{ background: 'transparent', border: 'none', fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-muted)', cursor: 'pointer' }}>✕</button>
            </div>

            {inspectTicket.damageNotes && (
              <div style={{ background: '#fef3c7', color: '#92400e', padding: '10px 12px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, marginBottom: '14px' }}>
                📝 Note: {inspectTicket.damageNotes}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
              {['front', 'back', 'left', 'right'].map((angle) => {
                const src = inspectTicket.damagePhotos?.[angle];
                if (!src) return null;
                const safePlate = (inspectTicket.vehicle?.licensePlate || 'vehicle').replace(/[^a-zA-Z0-9_-]/g, '');
                const fileName = `${safePlate}_${angle}_arrival.jpg`;
                return (
                  <div key={angle} style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--card-border)', background: '#0f172a' }}>
                    <img src={src} alt={angle} style={{ width: '100%', height: '130px', objectFit: 'cover', display: 'block' }} />
                    <div style={{ padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: '#fff', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase' }}>
                        {angle}
                      </span>
                      <a
                        href={src}
                        download={fileName}
                        style={{ color: '#34d399', fontSize: '0.74rem', fontWeight: 800, textDecoration: 'none' }}
                      >
                        ⬇ Save
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn-green"
                style={{ flex: 2 }}
                onClick={() => {
                  const safePlate = (inspectTicket.vehicle?.licensePlate || 'vehicle').replace(/[^a-zA-Z0-9_-]/g, '');
                  ['front', 'back', 'left', 'right'].forEach((angle, idx) => {
                    const src = inspectTicket.damagePhotos?.[angle];
                    if (!src) return;
                    setTimeout(() => {
                      const a = document.createElement('a');
                      a.href = src;
                      a.download = `${safePlate}_${angle}_arrival.jpg`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                    }, idx * 200);
                  });
                }}
              >
                ⬇ Download All Photos
              </button>
              <button type="button" onClick={() => setInspectTicket(null)} className="btn-outline" style={{ flex: 1 }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {qrModalTicket && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in" style={{ width: '90%' }}>
            <h2 className="heading-brand" style={{ color: 'var(--accent-green)' }}>DIGITAL TICKET</h2>
            <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', display: 'inline-block', margin: '24px 0', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-lg)' }}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(`${currentDomain}/?ticket=${qrModalTicket}`)}`} alt="QR Code" style={{ display: 'block' }} />
            </div>
            <button onClick={() => setQrModalTicket(null)} className="btn-outline" style={{ width: '100%', padding: '16px' }}>Close Ticket</button>
          </div>
        </div>
      )}
      <CustomConfirmWidget isOpen={confirmConfig.isOpen} title={confirmConfig.title} message={confirmConfig.message} onConfirm={confirmConfig.onConfirm} onCancel={confirmConfig.onCancel} isDanger={confirmConfig.isDanger} />
    </div>
  );
}