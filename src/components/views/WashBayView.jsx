import { useState, useEffect } from 'react';
import { db, auth } from '../../firebase';
import { ref, onValue, update } from 'firebase/database';
import { signOut } from 'firebase/auth';

export default function WashBayView({ venueId, venueName, userProfile }) {
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    const unsubscribe = onValue(ref(db, 'tickets'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const all = Object.keys(data).map(key => ({ id: key, ...data[key] }));
        setTickets(all.filter(t => t.venueId === venueId && t.status !== "retrieved"));
      } else { setTickets([]); }
    });
    return () => unsubscribe();
  }, [venueId]);

  const changeStatus = async (ticketId, field, newStatus) => {
    await update(ref(db, `tickets/${ticketId}`), { [field]: newStatus });
  };

  const washQueued = tickets.filter(t => t.wantsWash && t.washStatus === 'queued');
  const washWashing = tickets.filter(t => t.wantsWash && t.washStatus === 'washing');
  const washCompleted = tickets.filter(t => t.wantsWash && t.washStatus === 'completed' && t.status !== 'requested');

  return (
    <div className="app-container">
      <div className="dashboard-wrapper">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <span style={{ color: 'var(--accent-blue)', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
              Wash Bay Operations • {userProfile?.name || userProfile?.email || auth.currentUser?.email || 'Wash Team'}
            </span>
            <h1 className="heading-dashboard" style={{ color: 'var(--accent-blue)' }}>{venueName || venueId}</h1>
          </div>
          <button onClick={() => signOut(auth)} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px' }}>Logout</button>
        </div>

        <div className="wash-grid">
          <div className="queue-column">
            <h2 className="queue-title">Wash Queue ({washQueued.length})</h2>
            {washQueued.map(t => (
              <div key={t.id} className="ticket-card animate-slide-up" style={{ borderLeft: '6px solid var(--warning-yellow)' }}>
                <h3 style={{ margin: '0 0 4px 0', fontWeight: 800 }}>{t.vehicle?.make} <span style={{ color: 'var(--text-muted)' }}>{t.vehicle?.licensePlate}</span></h3>
                <p style={{ margin: '0 0 12px 0', fontWeight: 700 }}>Spot: {t.parkingSpot}</p>
                <button onClick={() => changeStatus(t.id, 'washStatus', 'washing')} className="btn-blue" style={{ boxShadow: 'none' }}>Bring to Wash Bay</button>
              </div>
            ))}
          </div>
          <div className="queue-column">
            <h2 className="queue-title">Currently Washing ({washWashing.length})</h2>
            {washWashing.map(t => (
              <div key={t.id} className="ticket-card animate-slide-up" style={{ borderLeft: '6px solid var(--accent-blue)' }}>
                <h3 style={{ margin: '0 0 4px 0', fontWeight: 800 }}>{t.vehicle?.make} <span style={{ color: 'var(--text-muted)' }}>{t.vehicle?.licensePlate}</span></h3>
                <button onClick={() => changeStatus(t.id, 'washStatus', 'completed')} className="btn-green" style={{ boxShadow: 'none' }}>Mark Wash Complete</button>
              </div>
            ))}
          </div>
          <div className="queue-column">
            <h2 className="queue-title">Completed ({washCompleted.length})</h2>
            {washCompleted.map(t => (
              <div key={t.id} className="ticket-card animate-slide-up" style={{ borderLeft: '6px solid var(--accent-green)' }}>
                <h3 style={{ margin: '0 0 4px 0', fontWeight: 800 }}>{t.vehicle?.make} <span style={{ color: 'var(--text-muted)' }}>{t.vehicle?.licensePlate}</span></h3>
                <p style={{ margin: 0, color: 'var(--accent-green)', fontWeight: 700 }}>✨ Cleaned & Ready</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}