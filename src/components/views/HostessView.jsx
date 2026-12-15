import { useState, useEffect } from 'react';
import {
  UtensilsCrossed, Crown, QrCode, Car, ShieldCheck, Sparkles, ReceiptText
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, onValue, update } from 'firebase/database';
import { signOut } from 'firebase/auth';

export default function HostessView({ venueId, venueName, userProfile }) {
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState('');
  const [tableDrafts, setTableDrafts] = useState({});
  const [qrTicket, setQrTicket] = useState(null);
  const currentDomain = window.location.origin;

  useEffect(() => {
    const unsub = onValue(ref(db, 'tickets'), (snap) => {
      if (!snap.exists()) {
        setTickets([]);
        return;
      }
      const data = snap.val();
      const active = Object.keys(data)
        .map((id) => ({ id, ...data[id] }))
        .filter((t) => t.venueId === venueId && t.status !== 'retrieved' && t.status !== 'draft')
        .sort((a, b) => (b.timestamps?.parkedAt || 0) - (a.timestamps?.parkedAt || 0));
      setTickets(active);
    });
    return () => unsub();
  }, [venueId]);

  const handleSaveTable = async (ticketId) => {
    const val = (tableDrafts[ticketId] ?? '').trim();
    await update(ref(db, `tickets/${ticketId}`), { tableNumber: val || null });
  };

  const handleTriggerPreStage = async (ticket) => {
    const pendingTable = tableDrafts[ticket.id];
    const updates = {
      billSyncStatus: 'prestage_requested',
      'timestamps/billSyncAt': Date.now()
    };
    if (pendingTable !== undefined) {
      updates.tableNumber = pendingTable.trim() || null;
    }
    await update(ref(db, `tickets/${ticket.id}`), updates);
  };

  const handleCancelPreStage = async (ticketId) => {
    await update(ref(db, `tickets/${ticketId}`), {
      billSyncStatus: null
    });
  };

  const handleRequestCarNow = async (ticket) => {
    const pendingTable = tableDrafts[ticket.id];
    const handoverPin = ticket.handoverPin || String(Math.floor(1000 + Math.random() * 9000));
    const updates = {
      status: 'requested',
      returnLocation: ticket.returnLocation || 'Main Entrance',
      requestedBy: 'hostess',
      handoverPin,
      'timestamps/requestedAt': Date.now()
    };
    if (pendingTable !== undefined) {
      updates.tableNumber = pendingTable.trim() || null;
    }
    await update(ref(db, `tickets/${ticket.id}`), updates);
  };

  const q = search.trim().toLowerCase();
  const filtered = tickets.filter((t) => {
    if (!q) return true;
    return (
      (t.vehicle?.licensePlate || '').toLowerCase().includes(q) ||
      (t.vehicle?.make || '').toLowerCase().includes(q) ||
      (t.vehicle?.model || '').toLowerCase().includes(q) ||
      (t.guestPhone || '').toLowerCase().includes(q) ||
      (t.tableNumber || '').toLowerCase().includes(q)
    );
  });

  const parkedCount = tickets.filter((t) => t.status === 'parked').length;
  const preStagedCount = tickets.filter((t) => t.billSyncStatus === 'prestage_requested' || t.billSyncStatus === 'prestaged').length;

  return (
    <div className="app-container">
      <div className="dashboard-wrapper" style={{ maxWidth: '1050px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <span className="inline-icon-row" style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase' }}>
              <UtensilsCrossed size={14} strokeWidth={2.4} />
              <span>Hostess Stand • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Hostess'}</span>
            </span>
            <h1 className="heading-dashboard">{venueName || venueId}</h1>
          </div>
          <button onClick={() => signOut(auth)} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px', boxShadow: 'none', width: 'auto' }}>
            Logout
          </button>
        </div>

        <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', marginBottom: '22px', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
            <div>
              <h3 style={{ margin: 0, fontWeight: 800 }}>Restaurant Bill-Sync Control</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                Tap "Check Requested" when a guest asks for their bill so the valet can pre-stage their car up front.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <div style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '8px 14px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Parked</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>{parkedCount}</div>
              </div>
              <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: '12px', padding: '8px 14px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase' }}>Pre-Staging</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#b45309' }}>{preStagedCount}</div>
              </div>
            </div>
          </div>

          <input
            type="text"
            placeholder="Search by Table #, License Plate, Car Make, or Phone..."
            className="vibrant-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoComplete="off"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="editor-card" style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--text-muted)' }}>
            No parked guest vehicles match your search.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 310px), 1fr))', gap: '16px' }}>
            {filtered.map((t) => {
              const isPreStageRequested = t.billSyncStatus === 'prestage_requested';
              const isPreStaged = t.billSyncStatus === 'prestaged';
              const isAlreadyLeaving = t.status === 'requested' || t.status === 'incoming' || t.status === 'ready';
              const tableInputVal = tableDrafts[t.id] !== undefined ? tableDrafts[t.id] : (t.tableNumber || '');

              return (
                <div
                  key={t.id}
                  className="ticket-card"
                  style={{
                    marginBottom: 0,
                    borderLeft: `6px solid ${
                      isAlreadyLeaving ? 'var(--accent-green)'
                        : isPreStaged ? '#10b981'
                        : isPreStageRequested ? '#f59e0b'
                        : '#cbd5e1'
                    }`
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="plate-pill" style={{ fontSize: '0.88rem', padding: '4px 10px' }}>
                      {t.vehicle?.licensePlate || 'NO PLATE'}
                    </span>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {t.isVipMember && (
                        <span className="status-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #f59e0b', fontSize: '0.7rem', padding: '3px 8px' }}>
                          <Crown size={12} strokeWidth={2.4} />
                          <span>VIP</span>
                        </span>
                      )}
                      <span className="status-badge status-parked" style={{ fontSize: '0.72rem', padding: '4px 8px' }}>
                        {t.parkingSpot || 'Spot -'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQrTicket(t)}
                        className="btn-outline"
                        style={{ width: 'auto', padding: '4px 9px', fontSize: '0.74rem', boxShadow: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        title="Show Guest Ticket QR"
                      >
                        <QrCode size={13} strokeWidth={2.3} />
                        <span>QR</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 style={{ margin: '4px 0 2px 0', fontWeight: 800, fontSize: '1.1rem' }}>
                      {t.vehicle?.make || 'Vehicle'} {t.vehicle?.model || ''}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                      {t.vehicle?.color || '-'} {t.guestPhone ? `• ${t.guestPhone}` : ''}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder="Tag Table # (e.g. T-12)"
                      className="vibrant-input"
                      style={{ marginBottom: 0, padding: '8px 10px', fontSize: '0.85rem' }}
                      value={tableInputVal}
                      onChange={(e) => setTableDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      onBlur={() => handleSaveTable(t.id)}
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveTable(t.id)}
                      className="btn-outline"
                      style={{ width: 'auto', padding: '8px 12px', fontSize: '0.8rem', boxShadow: 'none' }}
                    >
                      Save
                    </button>
                  </div>

                  {isAlreadyLeaving ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div className="inline-icon-row" style={{ justifyContent: 'center', padding: '10px', borderRadius: '10px', background: '#ecfdf5', color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.84rem', border: '1px solid #a7f3d0' }}>
                        <Car size={15} strokeWidth={2.3} />
                        <span>Retrieval Active ({t.status.toUpperCase()})</span>
                      </div>
                      {t.handoverPin && (
                        <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#0f172a', color: '#ffffff', textAlign: 'center', border: '1.5px solid #10b981' }}>
                          <div className="inline-icon-row" style={{ justifyContent: 'center', fontSize: '0.68rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '1px' }}>
                            <ShieldCheck size={13} strokeWidth={2.4} />
                            <span>Tell Guest This Handover PIN</span>
                          </div>
                          <div style={{ fontSize: '1.45rem', fontWeight: 900, fontFamily: 'monospace', letterSpacing: '6px', marginTop: '2px' }}>
                            {t.handoverPin}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {isPreStaged ? (
                        <div className="inline-icon-row" style={{ justifyContent: 'center', padding: '9px 10px', borderRadius: '10px', background: '#ecfdf5', color: 'var(--accent-green)', fontWeight: 800, fontSize: '0.82rem', border: '1px solid #a7f3d0' }}>
                          <Sparkles size={14} strokeWidth={2.4} />
                          <span>Pre-Staged Up Front by Valet</span>
                        </div>
                      ) : isPreStageRequested ? (
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <div className="inline-icon-row" style={{ flex: 1, justifyContent: 'center', padding: '9px 10px', borderRadius: '10px', background: '#fffbeb', color: '#b45309', fontWeight: 800, fontSize: '0.8rem', border: '1px solid #fde68a' }}>
                            <ReceiptText size={14} strokeWidth={2.3} />
                            <span>Pre-Staging...</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCancelPreStage(t.id)}
                            className="btn-outline"
                            style={{ width: 'auto', padding: '9px 12px', fontSize: '0.78rem', color: 'var(--text-muted)', boxShadow: 'none' }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleTriggerPreStage(t)}
                          className="btn-green"
                          style={{
                            background: '#f59e0b',
                            color: '#0f172a',
                            boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)',
                            width: '100%',
                            boxSizing: 'border-box',
                            whiteSpace: 'normal',
                            lineHeight: 1.25,
                            padding: '10px 12px',
                            fontSize: '0.86rem'
                          }}
                        >
                          <ReceiptText size={16} strokeWidth={2.3} />
                          <span>Check Requested (Pre-Stage)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRequestCarNow(t)}
                        className="btn-green"
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          whiteSpace: 'normal',
                          lineHeight: 1.25,
                          padding: '10px 12px',
                          fontSize: '0.86rem'
                        }}
                      >
                        <Car size={16} strokeWidth={2.3} />
                        <span>Request Car Now</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {qrTicket && (
        <div className="modal-overlay" onClick={() => setQrTicket(null)}>
          <div className="vibrant-card animate-scale-in" style={{ width: '90%', maxWidth: '380px' }} onClick={(e) => e.stopPropagation()}>
            <h2 className="heading-brand" style={{ color: 'var(--accent-green)', fontSize: '1.45rem' }}>
              GUEST DIGITAL TICKET
            </h2>
            <p style={{ margin: '4px 0 0 0', fontWeight: 700, color: 'var(--text-main)' }}>
              {qrTicket.vehicle?.make} {qrTicket.vehicle?.model} ({qrTicket.vehicle?.licensePlate})
            </p>
            <p style={{ margin: '6px 0 0 0', fontSize: '0.86rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              Have the guest scan this QR code to track their vehicle, order a wash, or request retrieval.
            </p>
            <div style={{ background: '#fff', padding: '18px', borderRadius: '14px', display: 'inline-block', margin: '20px 0', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-lg)' }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=230x230&data=${encodeURIComponent(`${currentDomain}/?ticket=${qrTicket.id}`)}`}
                alt="Guest Ticket QR Code"
                style={{ display: 'block' }}
              />
            </div>
            <button type="button" onClick={() => setQrTicket(null)} className="btn-outline" style={{ width: '100%', padding: '14px' }}>
              Close Ticket QR
            </button>
          </div>
        </div>
      )}
    </div>
  );
}