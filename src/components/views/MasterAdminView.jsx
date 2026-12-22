import { signOutAndUnbindPush } from '../../utils/fcm';
import { useState, useEffect } from 'react';
import {
  Droplets, Zap, BatteryCharging, ShieldCheck, Banknote, Lock, Unlock,
  ArrowUp, ArrowDown, X, Plus, FileText, Download, KeyRound, ShieldAlert,
  BarChart3, Map, Settings, User, Phone
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set, remove, query, orderByChild, equalTo } from 'firebase/database';
import { DEFAULT_VENUE_SETTINGS, getZonePrefix } from '../../config/valetConfig';
import CustomConfirmWidget from '../common/CustomConfirmWidget';
import LogArrivalModal from '../modals/LogArrivalModal';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import { useFocusedTicket } from '../../hooks/useFocusedTicket';

const PHOTO_RETENTION_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const DEFAULT_MANAGER_PIN = '123456';

const getLocalDateKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function MasterAdminView({ parkingMap, venueId, venueName, userProfile }) {
  const { t } = useLanguage();
  const focusedTicketId = useFocusedTicket();

  useEffect(() => {
    if (focusedTicketId) {
      setActiveTab('operations');
    }
  }, [focusedTicketId]);

  const [history, setHistory] = useState([]);
  const [parkedCars, setParkedCars] = useState([]);
  const [activeTab, setActiveTab] = useState('operations'); // 'operations' | 'manager'
  const [managerSubTab, setManagerSubTab] = useState('metrics'); // 'metrics' | 'map' | 'settings'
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

  // 6-Digit Manager Security PIN state
  const [managerPin, setManagerPin] = useState(DEFAULT_MANAGER_PIN);
  const [isDefaultPin, setIsDefaultPin] = useState(true);
  const [isManagerUnlocked, setIsManagerUnlocked] = useState(false);
  const [showManagerPinModal, setShowManagerPinModal] = useState(false);
  const [managerPinInput, setManagerPinInput] = useState('');
  const [managerPinError, setManagerPinError] = useState('');

  const [ticketPendingDelete, setTicketPendingDelete] = useState(null);
  const [deletePinInput, setDeletePinInput] = useState('');
  const [deletePinError, setDeletePinError] = useState('');

  // Settings PIN update form
  const [currentPinForm, setCurrentPinForm] = useState('');
  const [newPinForm, setNewPinForm] = useState('');
  const [pinUpdateMsg, setPinUpdateMsg] = useState({ type: '', text: '' });

  const currentDomain = window.Capacitor?.isNativePlatform?.() ? 'https://tapbring.com' : window.location.origin;

  useEffect(() => { setEditingMap(JSON.parse(JSON.stringify(parkingMap || []))); }, [parkingMap]);

  useEffect(() => {
    const unsubscribeTickets = onValue(query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(venueId)), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const allTickets = Object.keys(data).map(key => ({ id: key, ...data[key] })).filter(t => t.venueId === venueId);

        setParkedCars(allTickets.filter(t => t.status !== 'retrieved').sort((a, b) => ((b.timestamps && b.timestamps.parkedAt) || 0) - ((a.timestamps && a.timestamps.parkedAt) || 0)));
        setHistory(allTickets.filter(t => t.status === 'retrieved').sort((a, b) => ((b.timestamps && b.timestamps.retrievedAt) || 0) - ((a.timestamps && a.timestamps.retrievedAt) || 0)));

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

    const unsubscribeSecrets = onValue(ref(db, `venueSecrets/${venueId}/managerPin`), (snap) => {
      if (snap.exists() && /^\d{6}$/.test(String(snap.val()))) {
        const saved = String(snap.val());
        setManagerPin(saved);
        setIsDefaultPin(saved === DEFAULT_MANAGER_PIN);
      } else {
        setManagerPin(DEFAULT_MANAGER_PIN);
        setIsDefaultPin(true);
      }
    });

    const unsubscribeUsers = onValue(ref(db, 'users'), (snap) => {
      if (snap.exists()) {
        const usersObj = snap.val();
        const plates = [];
        const staffMap = {};
        Object.entries(usersObj).forEach(([uid, u]) => {
          staffMap[uid] = {
            uid,
            name: u.name || '',
            email: u.email || '',
            phone: u.phone || '',
            role: u.role || '',
            venueId: u.venueId || '',
            activeShift: u.activeShift || null,
            activeShifts: u.activeShifts || null
          };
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

    return () => {
      unsubscribeTickets();
      unsubscribeSettings();
      unsubscribeSecrets();
      unsubscribeUsers();
    };
  }, [venueId]);

  const formatDateTime = (timestamp) => {
    if (!timestamp) return { date: '-', time: '-' };
    const dateObj = new Date(timestamp);
    return { date: dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }), time: dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
  };

  const occupiedSpots = parkedCars.map(t => t.parkingSpot);

  const handleOpenOperations = () => {
    setActiveTab('operations');
    setIsManagerUnlocked(false);
  };

  const handleOpenManagerTab = () => {
    if (isManagerUnlocked) {
      setActiveTab('manager');
      return;
    }
    setManagerPinInput('');
    setManagerPinError('');
    setShowManagerPinModal(true);
  };

  const handleUnlockManagerPanel = (e) => {
    e.preventDefault();
    if (managerPinInput.trim() !== managerPin) {
      setManagerPinError('Incorrect 6-digit Manager PIN.');
      return;
    }
    setIsManagerUnlocked(true);
    setShowManagerPinModal(false);
    setManagerPinInput('');
    setManagerPinError('');
    setActiveTab('manager');
  };

  const handleSaveMap = async () => {
    setConfirmConfig({
      isOpen: true, title: 'Save Floor Plan', message: 'Push these changes to the live database?', isDanger: false,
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
    let nextZoneName = 'Zone A';
    if (editingMap.length > 0) {
      const lastZone = editingMap[editingMap.length - 1].zone.trim();
      const match = lastZone.match(/^(Zone\s+)([A-Y])$/i);
      if (match) nextZoneName = match[1] + String.fromCharCode(match[2].charCodeAt(0) + 1);
      else nextZoneName = lastZone + ' (New)';
    }
    setEditingMap([...editingMap, { zone: nextZoneName, spots: [] }]);
  };

  const removeZone = (index) => {
    setConfirmConfig({
      isOpen: true, title: 'Delete Zone', message: 'Delete this entire zone? All parking spots inside will be lost.', isDanger: true,
      onConfirm: () => { const newMap = [...editingMap]; newMap.splice(index, 1); setEditingMap(newMap); setConfirmConfig({ ...confirmConfig, isOpen: false }); },
      onCancel: () => setConfirmConfig({ ...confirmConfig, isOpen: false })
    });
  };

  const updateSpotName = (zoneIdx, spotIdx, val) => { const newMap = [...editingMap]; newMap[zoneIdx].spots[spotIdx] = val; setEditingMap(newMap); };

  const removeSpot = (zoneIdx, spotIdx) => {
    setConfirmConfig({
      isOpen: true, title: 'Remove Spot', message: 'Delete this parking spot from the floor plan?', isDanger: true,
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

  const handleAdminDelete = (ticket) => {
    setDeletePinInput('');
    setDeletePinError('');
    setTicketPendingDelete(ticket);
  };

  const handleConfirmPinDelete = async (e) => {
    e.preventDefault();
    if (!ticketPendingDelete) return;
    if (deletePinInput.trim() !== managerPin) {
      setDeletePinError('Incorrect 6-digit Manager PIN. Deletion blocked.');
      return;
    }
    await set(ref(db, `tickets/${ticketPendingDelete.id}`), null);
    setTicketPendingDelete(null);
    setDeletePinInput('');
    setDeletePinError('');
  };

  const handleUpdateManagerPin = async (e) => {
    e.preventDefault();
    setPinUpdateMsg({ type: '', text: '' });
    if (currentPinForm.trim() !== managerPin) {
      setPinUpdateMsg({ type: 'error', text: 'Current PIN is incorrect.' });
      return;
    }
    if (!/^\d{6}$/.test(newPinForm.trim())) {
      setPinUpdateMsg({ type: 'error', text: 'New PIN must be exactly 6 numeric digits.' });
      return;
    }
    await set(ref(db, `venueSecrets/${venueId}/managerPin`), newPinForm.trim());
    setCurrentPinForm('');
    setNewPinForm('');
    setPinUpdateMsg({ type: 'success', text: '6-digit Manager PIN updated and secured.' });
  };

  const handleClearStaffShift = async (staffUid, sessionId) => {
    if (!staffUid) return;
    try {
      const staffRec = staffDirectory[staffUid];
      if (sessionId && sessionId !== 'single') {
        await remove(ref(db, `users/${staffUid}/activeShifts/${sessionId}`));
        const remainingCount = Object.keys(staffRec?.activeShifts || {}).filter((k) => k !== sessionId).length;
        if (staffRec?.activeShift && (staffRec.activeShift.sessionId === sessionId || remainingCount === 0)) {
          await remove(ref(db, `users/${staffUid}/activeShift`));
        }
      } else {
        await remove(ref(db, `users/${staffUid}/activeShift`));
      }
    } catch (err) {
      console.error('Failed to clear shift:', err);
    }
  };

  return (
    <div className="app-container">
      <div className="dashboard-wrapper">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <div>
              <span style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
                {t('managementOverview')} • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Admin'}
              </span>
              <h1 className="heading-dashboard">{venueName || venueId}</h1>
            </div>
            <LanguageSwitcher /><button onClick={() => signOutAndUnbindPush()} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px', boxShadow: 'none', width: 'auto' }}>{t('logout')}</button>
          </div>
          <button onClick={() => setDraftToEdit({ id: 'new' })} className="btn-green" style={{ width: 'auto', padding: '12px 32px' }}>
            <Plus size={18} strokeWidth={2.5} />
            <span>{t('addVehicleShort')}</span>
          </button>
        </div>

        {/* TOP NAVIGATION: LIVE OPERATIONS + PIN-LOCKED MANAGER PANEL */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              className={activeTab === 'operations' ? 'btn-green' : 'btn-outline'}
              onClick={handleOpenOperations}
              style={{ padding: '12px 26px', whiteSpace: 'nowrap', width: 'auto' }}
            >
              {t('liveOperations')} ({parkedCars.length})
            </button>
            <button
              className={activeTab === 'manager' ? 'btn-green' : 'btn-outline'}
              onClick={handleOpenManagerTab}
              style={{ padding: '12px 26px', whiteSpace: 'nowrap', width: 'auto', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              {isManagerUnlocked ? <Unlock size={16} strokeWidth={2.3} /> : <Lock size={16} strokeWidth={2.3} />}
              <span>{t('managerPanel')}</span>
            </button>
          </div>

          {activeTab === 'manager' && isManagerUnlocked && (
            <button
              type="button"
              onClick={handleOpenOperations}
              className="btn-outline"
              style={{ padding: '10px 16px', fontSize: '0.84rem', width: 'auto', boxShadow: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Lock size={14} strokeWidth={2.3} />
              <span>{t('lockPanel')}</span>
            </button>
          )}
        </div>

        <div>
          {/* ===================== TAB 1: LIVE OPERATIONS (MAIN PAGE) ===================== */}
          {activeTab === 'operations' && (() => {
            const SHIFT_TTL_MS = 12 * 60 * 60 * 1000;
            const nowMs = Date.now();
            const onShiftStaff = Object.entries(staffDirectory).flatMap(([staffUid, s]) => {
              if (s.venueId !== venueId) return [];
              const multi =
                s.activeShifts && typeof s.activeShifts === 'object'
                  ? Object.entries(s.activeShifts)
                      .filter(([, sh]) => sh && sh.name && (!sh.startedAt || nowMs - sh.startedAt < SHIFT_TTL_MS))
                      .map(([sid, sh]) => ({
                        ...s,
                        staffUid,
                        sessionId: sid,
                        shiftKey: `${staffUid}_${sid}`,
                        activeShift: sh
                      }))
                  : [];
              if (multi.length > 0) return multi;
              if (s.activeShift?.name && (!s.activeShift.startedAt || nowMs - s.activeShift.startedAt < SHIFT_TTL_MS)) {
                return [{ ...s, staffUid, sessionId: 'single', shiftKey: `${staffUid}_single` }];
              }
              return [];
            });
            return (
            <div>
              {onShiftStaff.length > 0 && (
                <div style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '12px 16px', marginBottom: '16px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <span className="inline-icon-row" style={{ fontSize: '0.78rem', fontWeight: 900, color: 'var(--accent-green)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                    <User size={14} strokeWidth={2.5} />
                    <span>{t('onShiftNow')}:</span>
                  </span>
                  {onShiftStaff.map((s) => (
                    <span
                      key={s.shiftKey}
                      className="inline-icon-row"
                      style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', padding: '5px 11px', borderRadius: '999px', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}
                    >
                      <span>{s.activeShift.name}</span>
                      {s.activeShift.phone && (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }} dir="ltr">• {s.activeShift.phone}</span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleClearStaffShift(s.staffUid, s.sessionId)}
                        title="Remove from shift"
                        aria-label="Remove from shift"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--text-muted)',
                          padding: 0,
                          marginInlineStart: '2px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center'
                        }}
                      >
                        <X size={13} strokeWidth={2.5} />
                      </button>

                    </span>
                  ))}
                </div>
              )}
              <div style={{ overflowX: 'auto' }}>
                <table className="luxury-table animate-slide-up">
                  <thead><tr><th>{t('vehicle')}</th><th>{t('plateCol')}</th><th>{t('spot')}</th><th>{t('valetStaffCol')}</th><th>{t('valetStatus')}</th><th>{t('servicesCol')}</th><th>{t('timeParkedCol')}</th><th>{t('actionsCol')}</th></tr></thead>
                <tbody>
                  {parkedCars.map(tk => {
                    const { time } = formatDateTime(tk.timestamps?.parkedAt);
                    return (
                      <tr
                        key={tk.id}
                        data-ticket-id={tk.id}
                        style={
                          focusedTicketId === tk.id
                            ? { background: 'rgba(52, 211, 153, 0.18)', outline: '2px solid #34d399', outlineOffset: '-2px' }
                            : undefined
                        }
                      >
                        <td style={{ color: 'var(--text-main)', fontWeight: '700' }}>{tk.vehicle?.make || 'Waiting for details'} {tk.vehicle?.model || ''}</td>
                        <td style={{ fontWeight: 600 }}>{tk.vehicle?.licensePlate || '-'}</td>
                        <td style={{ fontWeight: '800' }}>{tk.parkingSpot || '-'}</td>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                            {tk.parkedByName || staffDirectory[tk.parkedByUserId]?.name || staffDirectory[tk.parkedByUserId]?.email || '-'}
                          </div>
                          {tk.parkedByPhone && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }} dir="ltr">
                              {tk.parkedByPhone}
                            </div>
                          )}
                        </td>
                        <td>
                          {tk.status === 'draft' && <span className="status-badge status-draft">Draft</span>}
                          {tk.status === 'parked' && <span className="status-badge status-parked">Parked</span>}
                          {tk.status === 'requested' && <span className="status-badge status-requested">Requested</span>}
                          {tk.status === 'incoming' && <span className="status-badge status-incoming">Transit</span>}
                          {tk.status === 'ready' && <span className="status-badge status-ready">Ready</span>}
                        </td>
                        <td>
                          {!tk.wantsWash && !tk.wantsEvCharge && <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('notOrdered')}</span>}
                          {tk.wantsWash && tk.washStatus === 'queued' && <span className="status-badge wash-queued">Queued</span>}
                          {tk.wantsWash && tk.washStatus === 'washing' && <span className="status-badge wash-washing">Washing</span>}
                          {tk.wantsWash && tk.washStatus === 'completed' && <span className="status-badge wash-completed">Completed</span>}
                          {tk.wantsEvCharge && (
                            <div style={{ marginTop: tk.wantsWash ? '6px' : 0 }}>
                              <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', fontSize: '0.74rem', padding: '3px 8px' }}>
                                {tk.evStatus === 'completed' ? (
                                  <><BatteryCharging size={13} strokeWidth={2.4} /><span>EV Done</span></>
                                ) : tk.evStatus === 'charging' ? (
                                  <><Zap size={13} strokeWidth={2.4} /><span>Charging</span></>
                                ) : (
                                  <><Zap size={13} strokeWidth={2.4} /><span>EV Queued</span></>
                                )}
                              </span>
                            </div>
                          )}
                        </td>
                        <td style={{ fontWeight: 500 }}>{tk.status === 'draft' ? '-' : time}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <button onClick={() => setDraftToEdit(tk)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>{t('editBtn')}</button>
                            <button onClick={() => setQrModalTicket(tk.id)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>QR</button>
                            {tk.damagePhotos && Object.keys(tk.damagePhotos).length > 0 && (
                              <button
                                onClick={() => setInspectTicket(tk)}
                                className="btn-outline"
                                title="View Arrival Inspection"
                                style={{ padding: '6px 10px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', display: 'inline-flex', alignItems: 'center' }}
                              >
                                <ShieldCheck size={15} strokeWidth={2.3} />
                              </button>
                            )}
                            <button onClick={() => handleAdminDelete(tk)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none', width: 'auto' }}>{t('delBtn')}</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {parkedCars.length === 0 && <tr><td colSpan="8" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{t('noCarsOnSite')}</td></tr>}
                </tbody>
              </table>
              </div>
            </div>
            );
          })()}

          {/* ===================== TAB 2: PIN-PROTECTED MANAGER PANEL ===================== */}
          {activeTab === 'manager' && isManagerUnlocked && (
            <div className="animate-slide-up">
              <div className="segmented-tabs" style={{ maxWidth: '520px', marginBottom: '24px' }}>
                <button
                  type="button"
                  onClick={() => setManagerSubTab('metrics')}
                  className={`segmented-tab-btn ${managerSubTab === 'metrics' ? 'active' : ''}`}
                >
                  <BarChart3 size={16} strokeWidth={2.2} />
                  <span>{t('metricsTab')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManagerSubTab('map')}
                  className={`segmented-tab-btn ${managerSubTab === 'map' ? 'active' : ''}`}
                >
                  <span>{t('mapEditorTab')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManagerSubTab('settings')}
                  className={`segmented-tab-btn ${managerSubTab === 'settings' ? 'active' : ''}`}
                >
                  <Settings size={16} strokeWidth={2.2} />
                  <span>{t('settingsTab')}</span>
                </button>
              </div>

              {/* SUB-TAB 1: METRICS */}
              {managerSubTab === 'metrics' && (() => {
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

                filteredHistory.forEach((tk) => {
                  const valetUid = tk.retrievedByUserId || tk.parkedByUserId || 'team';
                  const staffRec = staffDirectory[valetUid];
                  const valetName = tk.retrievedByName || tk.parkedByName || staffRec?.name || staffRec?.email || 'Valet Team';
                  const bucketKey = valetName.trim().toLowerCase();

                  if (!valetBuckets[bucketKey]) {
                    valetBuckets[bucketKey] = { uid: bucketKey, name: valetName, cars: 0, grossTips: 0, netTips: 0 };
                  }
                  valetBuckets[bucketKey].cars += 1;

                  if (tk.tippedAmount) {
                    const gross = Number(tk.tippedAmount) || 0;
                    const net = +(gross * (1 - tipFeePct / 100)).toFixed(2);
                    grossTipsTotal += gross;
                    valetBuckets[bucketKey].grossTips += gross;
                    valetBuckets[bucketKey].netTips = +(valetBuckets[bucketKey].netTips + net).toFixed(2);
                  }
                  if (tk.washPaid || tk.wantsWash) grossWashTotal += Number(tk.washTransaction?.amount ?? venueSettings.carWashPrice ?? 25);
                  if (tk.evPaid || tk.wantsEvCharge) grossEvTotal += Number(tk.evTransaction?.amount ?? venueSettings.evChargingPrice ?? 20);
                });

                const netTipsTotal = +(grossTipsTotal * (1 - tipFeePct / 100)).toFixed(2);
                const netWashRev = +(grossWashTotal * (1 - washFeePct / 100)).toFixed(2);
                const netEvRev = +(grossEvTotal * (1 - evFeePct / 100)).toFixed(2);
                const valetRows = Object.values(valetBuckets).sort((a, b) => b.netTips - a.netTips);

                return (
                  <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div className="editor-card" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
                        <div>
                          <h3 className="inline-icon-row" style={{ margin: 0, fontWeight: 900, fontSize: '1.35rem' }}>
                            <Banknote size={22} strokeWidth={2.2} color="var(--accent-green)" />
                            <span>{t('dailyTipPayouts')}</span>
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
                            {showAllMetricsDates ? t('showingAllTime') : t('viewAllDates')}
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                        <div style={{ background: 'var(--bg-color)', border: '1.5px solid var(--accent-green)', borderRadius: '14px', padding: '14px' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>{t('totalNetTipsToPay')}</div>
                          <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>${netTipsTotal.toFixed(2)}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Gross: ${grossTipsTotal.toFixed(2)}</div>
                        </div>
                        <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('carsDelivered')}</div>
                          <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>{filteredHistory.length}</div>
                        </div>
                        <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '14px', padding: '14px' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('venueNetWashEv')}</div>
                          <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--accent-blue)', marginTop: '4px' }}>${(netWashRev + netEvRev).toFixed(2)}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Wash ${netWashRev.toFixed(2)} • EV ${netEvRev.toFixed(2)}</div>
                        </div>
                      </div>

                      {valetRows.length > 0 && (
                        <div style={{ overflowX: 'auto', border: '1px solid var(--card-border)', borderRadius: '12px' }}>
                          <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                            <thead>
                              <tr><th>{t('valetStaffCol')}</th><th>{t('carsHandledCol')}</th><th>{t('grossTipsCol')}</th><th>{t('netPayoutCol')}</th></tr>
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

                    <div style={{ overflowX: 'auto' }}>
                      <table className="luxury-table">
                        <thead><tr><th>{t('vehicle')}</th><th>{t('plateCol')}</th><th>{t('valetStaffCol')}</th><th>{t('date')}</th><th>{t('servicesCol')}</th><th>{t('netTipCol')}</th><th>{t('retrievalTimeCol')}</th><th>{t('inspectionCol')}</th></tr></thead>
                        <tbody>
                          {filteredHistory.map((tk) => {
                            const { date } = formatDateTime(tk.timestamps?.parkedAt);
                            const retrievedAt = tk.timestamps?.retrievedAt || 0;
                            const requestedAt = tk.timestamps?.requestedAt || 0;
                            const ms = (retrievedAt > requestedAt && requestedAt > 0) ? retrievedAt - requestedAt : 0;
                            const mins = Math.floor(ms / 60000);
                            const secs = ((ms % 60000) / 1000).toFixed(0);
                            const parkedName = tk.parkedByName || staffDirectory[tk.parkedByUserId]?.name || staffDirectory[tk.parkedByUserId]?.email || '-';
                            const deliveredName = tk.retrievedByName || staffDirectory[tk.retrievedByUserId]?.name || '';
                            const netTip = tk.tippedAmount ? +(Number(tk.tippedAmount) * (1 - tipFeePct / 100)).toFixed(2) : 0;

                            return (
                              <tr key={tk.id}>
                                <td style={{ color: 'var(--text-main)', fontWeight: '700' }}>{tk.vehicle?.make || 'Unknown'} {tk.vehicle?.model || ''}</td>
                                <td style={{ fontWeight: 600 }}>{tk.vehicle?.licensePlate || ''}</td>
                                <td style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                  <div><strong style={{ color: 'var(--text-main)' }}>{parkedName}</strong></div>
                                  {deliveredName && deliveredName !== parkedName && (
                                    <div style={{ fontSize: '0.75rem' }}>{t('deliveredByLabel')}: {deliveredName}</div>
                                  )}
                                </td>
                                <td style={{ fontWeight: 500 }}>{date}</td>
                                <td style={{ fontWeight: 700, color: (tk.washPaid || tk.wantsWash || tk.evPaid || tk.wantsEvCharge) ? '#0ea5e9' : 'var(--text-muted)' }}>
                                  {!(tk.washPaid || tk.wantsWash) && !(tk.evPaid || tk.wantsEvCharge) ? 'No' : (
                                    <span className="inline-icon-row" style={{ gap: '6px' }}>
                                      {(tk.washPaid || tk.wantsWash) && <><Droplets size={13} /><span>Wash</span></>}
                                      {(tk.washPaid || tk.wantsWash) && (tk.evPaid || tk.wantsEvCharge) && <span>+</span>}
                                      {(tk.evPaid || tk.wantsEvCharge) && <><Zap size={13} color="#f59e0b" /><span style={{ color: '#d97706' }}>EV</span></>}
                                    </span>
                                  )}
                                </td>
                                <td style={{ fontWeight: 800, color: 'var(--accent-green)' }}>
                                  {tk.tippedAmount ? `$${netTip.toFixed(2)}` : '-'}
                                </td>
                                <td style={{ color: mins > 5 ? 'var(--danger-red)' : 'var(--accent-green)', fontWeight: '800' }}>{mins}m {secs}s</td>
                                <td>
                                  {tk.damagePhotos && Object.keys(tk.damagePhotos).length > 0 ? (() => {
                                    const refTime = tk.timestamps?.retrievedAt || tk.timestamps?.parkedAt || Date.now();
                                    const daysLeft = Math.max(1, Math.ceil((PHOTO_RETENTION_MS - (Date.now() - refTime)) / (24 * 60 * 60 * 1000)));
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => setInspectTicket(tk)}
                                        className="btn-outline"
                                        style={{ padding: '5px 10px', fontSize: '0.76rem', boxShadow: 'none', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                      >
                                        <ShieldCheck size={14} strokeWidth={2.3} />
                                        <span>{Object.keys(tk.damagePhotos).length}/4 ({daysLeft}d)</span>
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
                            <tr><td colSpan="8" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{t('noCompletedRetrievals')}</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* SUB-TAB 2: MAP EDITOR */}
              {managerSubTab === 'map' && (
                <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '28px', fontSize: '1rem', fontWeight: 500 }}>Changes made here will instantly update the interactive floor map for all valets. Tap a spot to rename it.</p>
                  {editingMap.map((section, idx) => (
                    <div key={idx} className="editor-card" style={{ animationDelay: `${idx * 0.1}s` }}>
                      <div className="editor-zone-header">
                        <input type="text" value={section.zone} onChange={(e) => { const newMap = [...editingMap]; newMap[idx].zone = e.target.value; setEditingMap(newMap); }} className="vibrant-input editor-zone-input" />
                        <div className="editor-zone-actions">
                          <button onClick={() => moveZone(idx, 'up')} disabled={idx === 0} className="btn-outline" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center' }} aria-label="Move Zone Up">
                            <ArrowUp size={16} strokeWidth={2.4} />
                          </button>
                          <button onClick={() => moveZone(idx, 'down')} disabled={idx === editingMap.length - 1} className="btn-outline" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center' }} aria-label="Move Zone Down">
                            <ArrowDown size={16} strokeWidth={2.4} />
                          </button>
                          <button onClick={() => removeZone(idx)} className="btn-action" style={{ padding: '8px 16px', width: 'auto', boxShadow: 'none' }}>Delete</button>
                        </div>
                      </div>
                      <div className="parking-map" style={{ maxHeight: 'none', overflowY: 'visible', marginTop: '24px' }}>
                        {section.spots.map((spot, sIdx) => (
                          <div key={sIdx} style={{ position: 'relative' }}>
                            <input value={spot} onChange={(e) => updateSpotName(idx, sIdx, e.target.value)} className="spot-edit-input" />
                            <button onClick={() => removeSpot(idx, sIdx)} className="spot-delete-btn" title="Remove Spot">
                              <X size={13} strokeWidth={3} />
                            </button>
                          </div>
                        ))}
                        <div className="spot-add-btn" onClick={() => addSpotToZone(idx)} title="Add New Spot">
                          <Plus size={22} strokeWidth={2.4} />
                        </div>
                      </div>
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: '24px', marginTop: '40px' }}>
                    <button onClick={addZone} className="btn-outline" style={{ flex: 1, padding: '16px', fontSize: '1.05rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                      <Plus size={18} strokeWidth={2.4} />
                      <span>{t('addNewZone')}</span>
                    </button>
                    <button onClick={handleSaveMap} className="btn-green" style={{ flex: 2, padding: '16px', fontSize: '1.05rem' }}>{t('saveFloorPlan')}</button>
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: SETTINGS */}
              {managerSubTab === 'settings' && (
                <div style={{ maxWidth: '800px', margin: '0 auto' }} className="animate-slide-up">
                  <div className="editor-card" style={{ borderColor: venueSettings.tier === 1 ? 'var(--card-border)' : 'var(--warning-yellow)', borderWidth: venueSettings.tier === 2 ? '2px' : '1px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                      <h3 style={{ margin: 0, fontWeight: 800, fontSize: '1.5rem' }}>{t('serviceOptions')}</h3>
                      <span style={{ background: venueSettings.tier === 1 ? '#cbd5e1' : 'var(--warning-yellow)', color: venueSettings.tier === 1 ? '#475569' : '#fff', padding: '6px 12px', borderRadius: '8px', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1px', textTransform: 'uppercase' }}>
                        {venueSettings.tier === 1 ? t('standardTier') : t('premiumTier')}
                      </span>
                    </div>

                    <div className="settings-row" style={{ opacity: venueSettings.tier === 1 ? 0.5 : 1 }}>
                      <div>
                        <p className="inline-icon-row" style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
                          <Droplets size={16} strokeWidth={2.3} color="var(--accent-blue)" />
                          <span>{t('carWashAvailable')}</span>
                        </p>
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
                        <p className="inline-icon-row" style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
                          <Zap size={16} strokeWidth={2.3} color="#f59e0b" />
                          <span>{t('evChargingAvailable')}</span>
                        </p>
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
                        <p className="inline-icon-row" style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
                          <Lock size={15} strokeWidth={2.3} color="var(--text-muted)" />
                          <span>Service Pricing (Managed by {BRAND_CONFIG.appName} HQ)</span>
                        </p>
                        <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                          Car Wash: <strong>${venueSettings.carWashPrice ?? 25}</strong> • EV Charging: <strong>${venueSettings.evChargingPrice ?? 20}</strong> — Contact {BRAND_CONFIG.appName} support to request a price change.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 6-DIGIT MANAGER SECURITY PIN */}
                  <div className="editor-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
                      <h3 className="inline-icon-row" style={{ margin: 0, fontWeight: 800, fontSize: '1.45rem' }}>
                        <KeyRound size={20} strokeWidth={2.3} color="var(--accent-green)" />
                        <span>{t('managerPinSection')}</span>
                      </h3>
                      {isDefaultPin && (
                        <span style={{ background: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: '8px', fontWeight: 800, fontSize: '0.74rem' }}>
                          Default PIN Active (123456)
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: 0, marginBottom: '16px', fontWeight: 500 }}>
                      Locks the Manager Panel (Metrics, Map Editor, Settings) and active ticket deletion. Stored privately and hidden from valet runners.
                    </p>

                    {pinUpdateMsg.text && (
                      <div
                        style={{
                          padding: '10px 14px',
                          borderRadius: '10px',
                          marginBottom: '14px',
                          fontSize: '0.86rem',
                          fontWeight: 700,
                          background: pinUpdateMsg.type === 'success' ? '#ecfdf5' : '#fef2f2',
                          color: pinUpdateMsg.type === 'success' ? 'var(--accent-green)' : 'var(--danger-red)',
                          border: `1px solid ${pinUpdateMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`
                        }}
                      >
                        {pinUpdateMsg.text}
                      </div>
                    )}

                    <form onSubmit={handleUpdateManagerPin} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }} autoComplete="off">
                      <input
                        type="text"
                        name="sky_pin_curr"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        spellCheck={false}
                        autoCorrect="off"
                        autoComplete="off"
                        placeholder={t('currentPinPlaceholder')}
                        className="vibrant-input pin-mask-input"
                        style={{ flex: 1, minWidth: '170px', marginBottom: 0, letterSpacing: '3px', fontWeight: 800 }}
                        value={currentPinForm}
                        onChange={(e) => setCurrentPinForm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      />
                      <input
                        type="text"
                        name="sky_pin_new"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        spellCheck={false}
                        autoCorrect="off"
                        autoComplete="off"
                        placeholder={t('newPinPlaceholder')}
                        className="vibrant-input pin-mask-input"
                        style={{ flex: 1, minWidth: '170px', marginBottom: 0, letterSpacing: '3px', fontWeight: 800 }}
                        value={newPinForm}
                        onChange={(e) => setNewPinForm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      />
                      <button type="submit" className="btn-green" style={{ width: 'auto', padding: '12px 22px', whiteSpace: 'nowrap' }}>
                        {t('updatePinBtn')}
                      </button>
                    </form>
                  </div>

                  <div className="editor-card">
                    <h3 style={{ marginTop: 0, fontWeight: 800, fontSize: '1.5rem' }}>{t('returnLocationsTitle')}</h3>
                    <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', marginBottom: '16px', fontWeight: 500 }}>These are the physical places a guest can request their car be brought to.</p>

                    {(venueSettings.returnLocations || []).map((loc, i) => (
                      <div key={i} className="settings-row" style={{ padding: '12px 0' }}>
                        <span style={{ fontWeight: 600 }}>{loc}</span>
                        <button onClick={() => handleRemoveLocation(i)} style={{ background: 'transparent', border: 'none', color: 'var(--danger-red)', cursor: 'pointer', fontWeight: 'bold' }}>{t('remove')}</button>
                      </div>
                    ))}

                    <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                      <input type="text" className="vibrant-input" placeholder="e.g. Back Entrance" value={newLocationInput} onChange={e => setNewLocationInput(e.target.value)} style={{ marginBottom: 0 }} />
                      <button onClick={handleAddLocation} className="btn-green" style={{ width: '120px' }}>{t('addBtn')}</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 6-DIGIT MANAGER PIN GATE FOR MANAGER PANEL */}
      {showManagerPinModal && (
        <div className="modal-overlay" onClick={() => setShowManagerPinModal(false)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '410px', textAlign: 'left', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="inline-icon-row" style={{ margin: '0 0 8px 0', fontSize: '1.3rem', fontWeight: 900, color: 'var(--text-main)' }}>
              <Lock size={20} strokeWidth={2.4} color="var(--accent-green)" />
              <span>{t('unlockManagerPanel')}</span>
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.5 }}>
              {t('unlockManagerDesc')}
            </p>

            {managerPinError && (
              <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '10px 12px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, marginBottom: '12px', border: '1px solid #fecaca' }}>
                {managerPinError}
              </div>
            )}

            <form onSubmit={handleUnlockManagerPanel} autoComplete="off">
              <input
                type="text"
                name="sky_pin_unlock"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                spellCheck={false}
                autoCorrect="off"
                autoComplete="off"
                placeholder="••••••"
                className="vibrant-input pin-mask-input"
                style={{ marginBottom: '16px', textAlign: 'center', fontSize: '1.4rem', letterSpacing: '10px', fontWeight: 900, fontFamily: 'monospace' }}
                value={managerPinInput}
                onChange={(e) => {
                  setManagerPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setManagerPinError('');
                }}
              />
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>
                  {t('unlockPanelBtn')}
                </button>
                <button type="button" onClick={() => setShowManagerPinModal(false)} className="btn-outline" style={{ flex: 1 }}>
                  {t('cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6-DIGIT MANAGER PIN GATE FOR TICKET DELETION */}
      {ticketPendingDelete && (
        <div className="modal-overlay" onClick={() => setTicketPendingDelete(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '410px', textAlign: 'left', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="inline-icon-row" style={{ margin: '0 0 8px 0', fontSize: '1.3rem', fontWeight: 900, color: 'var(--danger-red)' }}>
              <ShieldAlert size={20} strokeWidth={2.4} />
              <span>{t('managerPinRequired')}</span>
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500, lineHeight: 1.5 }}>
              Enter your 6-digit Manager PIN to permanently delete{' '}
              <strong style={{ color: 'var(--text-main)' }}>
                {ticketPendingDelete.vehicle?.make || 'Draft Ticket'} ({ticketPendingDelete.vehicle?.licensePlate || ticketPendingDelete.id})
              </strong>.
            </p>

            {deletePinError && (
              <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '10px 12px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700, marginBottom: '12px', border: '1px solid #fecaca' }}>
                {deletePinError}
              </div>
            )}

            <form onSubmit={handleConfirmPinDelete} autoComplete="off">
              <input
                type="text"
                name="sky_pin_del"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                spellCheck={false}
                autoCorrect="off"
                autoComplete="off"
                placeholder="••••••"
                className="vibrant-input pin-mask-input"
                style={{ marginBottom: '16px', textAlign: 'center', fontSize: '1.4rem', letterSpacing: '10px', fontWeight: 900, fontFamily: 'monospace' }}
                value={deletePinInput}
                onChange={(e) => {
                  setDeletePinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setDeletePinError('');
                }}
              />
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="submit" className="btn-action" style={{ flex: 2 }}>
                  {t('verifyDeleteTicket')}
                </button>
                <button type="button" onClick={() => setTicketPendingDelete(null)} className="btn-outline" style={{ flex: 1 }}>
                  {t('cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {draftToEdit && (
        <LogArrivalModal
        valetName={userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Manager'}
          valetPhone={userProfile?.phone || ''}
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
                <span className="inline-icon-row" style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase' }}>
                  <ShieldCheck size={14} strokeWidth={2.4} />
                  <span>{t('arrivalInspectionTitle')}</span>
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontWeight: 900 }}>
                  {inspectTicket.vehicle?.make} {inspectTicket.vehicle?.model} ({inspectTicket.vehicle?.licensePlate})
                </h3>
              </div>
              <button type="button" onClick={() => setInspectTicket(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                <X size={20} strokeWidth={2.4} />
              </button>
            </div>

            {inspectTicket.damageNotes && (
              <div className="inline-icon-row" style={{ width: '100%', boxSizing: 'border-box', background: '#fef3c7', color: '#92400e', padding: '10px 12px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, marginBottom: '14px' }}>
                <FileText size={15} strokeWidth={2.3} />
                <span>Note: {inspectTicket.damageNotes}</span>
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
                        className="inline-icon-row"
                        style={{ color: '#34d399', fontSize: '0.74rem', fontWeight: 800, textDecoration: 'none' }}
                      >
                        <Download size={13} strokeWidth={2.4} />
                        <span>{t('save')}</span>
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
                <Download size={16} strokeWidth={2.4} />
                <span>{t('downloadAllPhotos')}</span>
              </button>
              <button type="button" onClick={() => setInspectTicket(null)} className="btn-outline" style={{ flex: 1 }}>
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {qrModalTicket && (
        <div className="modal-overlay">
          <div className="vibrant-card animate-scale-in" style={{ width: '90%' }}>
            <h2 className="heading-brand" style={{ color: 'var(--accent-green)' }}>{t('digitalTicket')}</h2>
            <div style={{ background: '#fff', padding: '20px', borderRadius: '12px', display: 'inline-block', margin: '24px 0', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-lg)' }}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(`${currentDomain}/?ticket=${qrModalTicket}`)}`} alt="QR Code" style={{ display: 'block' }} />
            </div>
            <button onClick={() => setQrModalTicket(null)} className="btn-outline" style={{ width: '100%', padding: '16px' }}>{t('closeTicket')}</button>
          </div>
        </div>
      )}
      <CustomConfirmWidget isOpen={confirmConfig.isOpen} title={confirmConfig.title} message={confirmConfig.message} onConfirm={confirmConfig.onConfirm} onCancel={confirmConfig.onCancel} isDanger={confirmConfig.isDanger} />
    </div>
  );
}