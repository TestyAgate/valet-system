import { useState, useEffect } from 'react';
import { db, auth } from '../../firebase';
import { ref, onValue, update, set, remove } from 'firebase/database';
import { signOut, getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { initializeApp, getApps } from 'firebase/app';
import CustomConfirmWidget from '../common/CustomConfirmWidget';

export default function DeveloperView({ userProfile }) {
  const [activeTab, setActiveTab] = useState('venues');
  const [allVenues, setAllVenues] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [allTickets, setAllTickets] = useState([]);

  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('valet_runner');
  const [newUserVenue, setNewUserVenue] = useState('');
  const [devConfirm, setDevConfirm] = useState({ isOpen: false, title: '', message: '', onConfirm: null, isDanger: true, singleButton: false, confirmText: 'Confirm' });

  const [newVenueId, setNewVenueId] = useState('');
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenueTier, setNewVenueTier] = useState(1);
  const [newVenueCategory, setNewVenueCategory] = useState('hotel');
  const [newVenueLocation, setNewVenueLocation] = useState('');
  const [editingVenue, setEditingVenue] = useState(null);
  const [vipTrackerUser, setVipTrackerUser] = useState(null);

  const parseCoords = (input = '') => {
    const str = String(input).trim();
    const match =
      str.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
      str.match(/[?&](?:q|ll|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/) ||
      str.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    return match ? { lat: parseFloat(match[1]), lng: parseFloat(match[2]) } : null;
  };
  const [customerSearch, setCustomerSearch] = useState('');

  useEffect(() => {
    const unsubVenues = onValue(ref(db, 'venues'), (snap) => {
      if (snap.exists()) setAllVenues(Object.keys(snap.val()).map(k => ({ id: k, ...snap.val()[k] })));
      else setAllVenues([]);
    });
    const unsubUsers = onValue(ref(db, 'users'), (snap) => {
      if (snap.exists()) setAllUsers(Object.keys(snap.val()).map(k => ({ uid: k, ...snap.val()[k] })));
      else setAllUsers([]);
    });
    const unsubTickets = onValue(ref(db, 'tickets'), (snap) => {
      if (snap.exists()) setAllTickets(Object.keys(snap.val()).map(k => ({ id: k, ...snap.val()[k] })));
      else setAllTickets([]);
    });
    return () => { unsubVenues(); unsubUsers(); unsubTickets(); };
  }, []);

  const showNotice = (title, message, isDanger = false) => {
    setDevConfirm({
      isOpen: true, title, message, isDanger, singleButton: true, confirmText: "OK",
      onConfirm: () => setDevConfirm(prev => ({ ...prev, isOpen: false })),
      onCancel: () => setDevConfirm(prev => ({ ...prev, isOpen: false }))
    });
  };

  const handleCreateVenue = async (e) => {
    e.preventDefault();
    const cleanId = newVenueId.trim();
    const coords = parseCoords(newVenueLocation);
    await set(ref(db, `venues/${cleanId}`), {
      name: newVenueName,
      category: newVenueCategory,
      type: newVenueCategory,
      location: newVenueLocation.trim(),
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      isActive: true,
      settings: { tier: newVenueTier, carWashEnabled: newVenueTier === 2, carWashPrice: 25, returnLocations: ["Main Entrance"] }
    });
    setNewVenueId(''); setNewVenueName(''); setNewVenueLocation('');
    showNotice("Venue Created", `${newVenueName} (${cleanId}) is now live in Nearby (${newVenueCategory}).`, false);
  };

  const handleSaveVenueEdit = async (e) => {
    e.preventDefault();
    if (!editingVenue) return;
    const coords = parseCoords(editingVenue.location);
    await update(ref(db, `venues/${editingVenue.id}`), {
      name: editingVenue.name,
      category: editingVenue.category,
      type: editingVenue.category,
      location: (editingVenue.location || '').trim(),
      lat: coords ? coords.lat : null,
      lng: coords ? coords.lng : null
    });
    setEditingVenue(null);
    showNotice("Venue Updated", "Location and category saved to Nearby.", false);
  };

  const handleProvisionUser = async (e) => {
    e.preventDefault();
    if (!newUserVenue) return showNotice("Venue Required", "Please select a venue to assign this staff account to.", true);

    try {
      const appOptions = auth.app.options;
      const secondaryApp = getApps().find(app => app.name === "StaffCreator") || initializeApp(appOptions, "StaffCreator");
      const secondaryAuth = getAuth(secondaryApp);

      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, newEmail, newPassword);
      const newUid = userCredential.user.uid;

      await set(ref(db, `users/${newUid}`), { role: newUserRole, venueId: newUserVenue, email: newEmail });
      await secondaryAuth.signOut();

      const createdEmail = newEmail;
      setNewEmail(''); setNewPassword('');
      showNotice("Account Created", `Staff login for ${createdEmail} has been provisioned and linked to ${newUserVenue}.`, false);
    } catch (error) {
      showNotice("Creation Error", error.message, true);
    }
  };

  const handleResetPassword = async (emailToReset) => {
    if (!emailToReset) return showNotice("Missing Email", "This legacy user has no email stored in the database. Delete the account and recreate it to enable password resets.", true);
    try {
      await sendPasswordResetEmail(auth, emailToReset);
      showNotice("Reset Email Sent", `A password reset link has been emailed to ${emailToReset}.`, false);
    } catch (err) {
      showNotice("Reset Failed", err.message, true);
    }
  };

  const promptToggleTier = (venueId, currentTier) => {
    setDevConfirm({
      isOpen: true, singleButton: false, confirmText: "Confirm Change",
      title: "Change SaaS Tier",
      message: `Are you sure you want to ${currentTier === 1 ? 'UPGRADE this venue to Premium (Tier 2)?' : 'DOWNGRADE this venue to Standard (Tier 1)?'}`,
      isDanger: currentTier === 2,
      onConfirm: async () => {
        await update(ref(db, `venues/${venueId}/settings`), { tier: currentTier === 1 ? 2 : 1 });
        setDevConfirm(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm(prev => ({ ...prev, isOpen: false }))
    });
  };

  const promptDeleteVenue = (venueId) => {
    setDevConfirm({
      isOpen: true, singleButton: false, confirmText: "Delete Venue",
      title: "Delete Venue?",
      message: `CRITICAL: Are you sure you want to completely delete ${venueId}? This will destroy all their settings and parking maps.`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `venues/${venueId}`));
        setDevConfirm(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm(prev => ({ ...prev, isOpen: false }))
    });
  };

  const promptDeleteStaff = (uid, email) => {
    setDevConfirm({
      isOpen: true, singleButton: false, confirmText: "Delete Account",
      title: "Delete Staff Account?",
      message: `Are you sure you want to remove access for ${email || uid}? They will immediately be locked out of the platform.`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `users/${uid}`));
        setDevConfirm(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm(prev => ({ ...prev, isOpen: false }))
    });
  };

  const promptDeleteCustomer = (uid, email) => {
    setDevConfirm({
      isOpen: true, singleButton: false, confirmText: "Delete Customer",
      title: "Delete Customer Account?",
      message: `Permanently delete ${email || uid} and their saved garage? This cannot be undone.`,
      isDanger: true,
      onConfirm: async () => {
        await remove(ref(db, `users/${uid}`));
        setDevConfirm(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm(prev => ({ ...prev, isOpen: false }))
    });
  };

  const promptToggleCustomerVip = (customer) => {
    const currentlyVip = Boolean(customer.isVipMember);
    setDevConfirm({
      isOpen: true, singleButton: false,
      confirmText: currentlyVip ? "Revoke VIP" : "Activate VIP",
      title: currentlyVip ? "Revoke Black Card?" : "Grant Black Card VIP?",
      message: currentlyVip
        ? `Remove VIP Black Card privileges for ${customer.email || customer.name}?`
        : `Manually activate VIP Black Card for ${customer.email || customer.name}?`,
      isDanger: currentlyVip,
      onConfirm: async () => {
        const now = Date.now();
        if (currentlyVip) {
          const revokeLog = {
            id: `pay_${now}`,
            plan: 'Sky Black Card',
            price: 0,
            method: 'Admin Action',
            last4: '----',
            date: now,
            status: 'Revoked'
          };
          await update(ref(db, `users/${customer.uid}`), {
            isVipMember: false,
            "vipSubscription/status": "Revoked",
            [`vipPayments/${revokeLog.id}`]: revokeLog
          });
        } else {
          const grantLog = {
            id: `pay_${now}`,
            plan: 'Sky Black Card',
            price: 49,
            method: customer.vipSubscription?.method || 'Admin Override',
            last4: customer.vipSubscription?.last4 || 'COMP',
            date: now,
            nextRenewal: now + 30 * 24 * 60 * 60 * 1000,
            status: 'Done'
          };
          await update(ref(db, `users/${customer.uid}`), {
            isVipMember: true,
            vipSubscription: grantLog,
            [`vipPayments/${grantLog.id}`]: grantLog
          });
        }
        setDevConfirm(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm(prev => ({ ...prev, isOpen: false }))
    });
  };

  const promptForceReleaseTicket = (ticket) => {
    setDevConfirm({
      isOpen: true, singleButton: false, confirmText: "Force Release",
      title: "Force Release Vehicle?",
      message: `Mark ${ticket.vehicle?.make} (${ticket.vehicle?.licensePlate}) as Delivered to clear it from ${ticket.parkingSpot || 'active queue'}?`,
      isDanger: false,
      onConfirm: async () => {
        await update(ref(db, `tickets/${ticket.id}`), {
          status: 'retrieved',
          "timestamps/retrievedAt": Date.now()
        });
        setDevConfirm(prev => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setDevConfirm(prev => ({ ...prev, isOpen: false }))
    });
  };

  const formatTxDateTime = (timestamp) => {
    if (!timestamp) return { date: '-', time: '-' };
    const d = new Date(timestamp);
    return { date: d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }), time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
  };

  return (
    <div className="app-container" style={{ backgroundColor: '#0f172a' }}>
      <div className="dashboard-wrapper">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <span style={{ color: '#34d399', fontWeight: 800, fontSize: '0.8rem', letterSpacing: '1.2px', textTransform: 'uppercase', display: 'block' }}>
              Sky Valet HQ • {userProfile?.email || auth.currentUser?.email || 'Super Admin'}
            </span>
            <h1 className="heading-dashboard" style={{ color: 'white' }}>SaaS Control Room</h1>
          </div>
          <button onClick={() => signOut(auth)} className="btn-outline" style={{ fontSize: '0.85rem', padding: '8px 16px', background: 'transparent', color: 'white', borderColor: 'rgba(255,255,255,0.2)', boxShadow: 'none' }}>Logout</button>
        </div>

        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', overflowX: 'auto', paddingBottom: '8px' }}>
          <button className={activeTab === 'venues' ? 'btn-dev' : 'btn-outline'} style={activeTab !== 'venues' ? { background: 'transparent', color: 'white', width: 'auto' } : { background: 'white', color: 'var(--dev-black)', width: 'auto' }} onClick={() => setActiveTab('venues')}>Client Venues</button>
          <button className={activeTab === 'users' ? 'btn-dev' : 'btn-outline'} style={activeTab !== 'users' ? { background: 'transparent', color: 'white', width: 'auto' } : { background: 'white', color: 'var(--dev-black)', width: 'auto' }} onClick={() => setActiveTab('users')}>Staff Creation</button>
          <button className={activeTab === 'finance' ? 'btn-dev' : 'btn-outline'} style={activeTab !== 'finance' ? { background: 'transparent', color: 'white', width: 'auto' } : { background: 'white', color: 'var(--dev-black)', width: 'auto' }} onClick={() => setActiveTab('finance')}>Global Revenue</button>
          <button className={activeTab === 'customers' ? 'btn-dev' : 'btn-outline'} style={activeTab !== 'customers' ? { background: 'transparent', color: 'white', width: 'auto' } : { background: 'white', color: 'var(--dev-black)', width: 'auto' }} onClick={() => setActiveTab('customers')}>Customers & Support</button>
        </div>

        <div>
          {activeTab === 'venues' && (
            <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '24px' }}>
              <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box' }}>
                <h3 style={{ marginTop: 0, fontWeight: 800, color: 'var(--dev-black)' }}>Add New Client Venue</h3>
                <form onSubmit={handleCreateVenue} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <input placeholder="Venue ID (e.g. venue_002)" required className="vibrant-input dev-focus" value={newVenueId} onChange={e => setNewVenueId(e.target.value.toLowerCase().replace(/\s+/g, '_'))} style={{ flex: 1, minWidth: '140px' }} />
                  <input placeholder="Display Name (e.g. Waldorf Astoria)" required className="vibrant-input dev-focus" value={newVenueName} onChange={e => setNewVenueName(e.target.value)} style={{ flex: 2, minWidth: '180px' }} />
                  <select className="vibrant-input dev-focus" value={newVenueCategory} onChange={e => setNewVenueCategory(e.target.value)} style={{ flex: 1, minWidth: '130px' }}>
                    <option value="hotel">🏨 Hotel</option>
                    <option value="restaurant">🍽️ Restaurant</option>
                  </select>
                  <input placeholder="Google Maps Link or Lat, Lng" className="vibrant-input dev-focus" value={newVenueLocation} onChange={e => setNewVenueLocation(e.target.value)} style={{ flex: 2, minWidth: '210px' }} />
                  <select className="vibrant-input dev-focus" value={newVenueTier} onChange={e => setNewVenueTier(Number(e.target.value))} style={{ flex: 1, minWidth: '140px' }}>
                    <option value={1}>Tier 1 (Standard)</option>
                    <option value={2}>Tier 2 (Premium Wash)</option>
                  </select>
                  <button type="submit" className="btn-dev" style={{ width: 'auto', whiteSpace: 'nowrap' }}>Create Venue</button>
                </form>
              </div>

              <div style={{ background: 'white', borderRadius: '16px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', boxShadow: 'var(--shadow-lg)' }}>
                <table className="luxury-table" style={{ boxShadow: 'none', margin: 0 }}>
                  <thead><tr><th>Venue ID</th><th>Display Name</th><th>Category</th><th>Location / GPS</th><th>SaaS Tier</th><th>Actions</th></tr></thead>
                  <tbody>
                    {allVenues.map(v => (
                      <tr key={v.id}>
                        <td style={{ fontWeight: '800', color: 'var(--dev-black)' }}>{v.id}</td>
                        <td style={{ fontWeight: '600', color: 'var(--dev-black)' }}>{v.name || 'Unnamed Venue'}</td>
                        <td style={{ fontWeight: '700', textTransform: 'capitalize', color: 'var(--dev-black)' }}>
                          {(v.category || v.type || 'hotel') === 'restaurant' ? '🍽️ Restaurant' : '🏨 Hotel'}
                        </td>
                        <td style={{ fontSize: '0.82rem', color: v.lat ? 'var(--accent-green)' : 'var(--text-muted)', fontWeight: 600 }}>
                          {v.lat && v.lng ? `📍 GPS Linked` : (v.location ? '📍 Address Set' : 'Not set')}
                        </td>
                        <td>
                          <span style={{ background: v.settings?.tier === 1 ? '#cbd5e1' : 'var(--warning-yellow)', color: v.settings?.tier === 1 ? '#475569' : '#fff', padding: '4px 12px', borderRadius: '6px', fontWeight: 800, fontSize: '0.8rem' }}>
                            Tier {v.settings?.tier || 1}
                          </span>
                        </td>
                        <td style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={() => setEditingVenue({ id: v.id, name: v.name || '', category: v.category || v.type || 'hotel', location: v.location || (v.lat && v.lng ? `${v.lat}, ${v.lng}` : '') })}
                            className="btn-outline"
                            style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}
                          >
                            Edit Location
                          </button>
                          <button onClick={() => promptToggleTier(v.id, v.settings?.tier || 1)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>Change Tier</button>
                          <button onClick={() => promptDeleteVenue(v.id)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '24px' }}>
              <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box' }}>
                <h3 style={{ marginTop: 0, fontWeight: 800, color: 'var(--dev-black)' }}>Create Staff Account</h3>
                <p style={{ color: 'var(--text-muted)', marginBottom: '16px', fontWeight: 500 }}>Generate logins for hotel managers and valets here. They cannot create accounts themselves.</p>

                <input type="email" style={{ display: 'none' }} />
                <input type="password" style={{ display: 'none' }} />

                <form onSubmit={handleProvisionUser} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }} autoComplete="off">
                  <input type="email" name="new-staff-email" placeholder="Staff Email" required className="vibrant-input dev-focus" value={newEmail} onChange={e => setNewEmail(e.target.value)} style={{ flex: 1, minWidth: '200px' }} autoComplete="off" />
                  <input type="password" name="new-staff-password" placeholder="Password (Min 6 chars)" required className="vibrant-input dev-focus" value={newPassword} onChange={e => setNewPassword(e.target.value)} style={{ flex: 1, minWidth: '200px' }} minLength={6} autoComplete="new-password" />

                  <select className="vibrant-input dev-focus" value={newUserRole} onChange={e => setNewUserRole(e.target.value)} style={{ flex: 1, minWidth: '200px' }}>
                    <option value="valet_runner">Valet Runner</option>
                    <option value="wash_team">Wash Team</option>
                    <option value="master_admin">Master Admin (Hotel Mgr)</option>
                    <option value="developer">SaaS Developer (Super Admin)</option>
                  </select>

                  <select className="vibrant-input dev-focus" value={newUserVenue} onChange={e => setNewUserVenue(e.target.value)} required style={{ flex: 1, minWidth: '200px' }}>
                    <option value="" disabled>Assign to Venue...</option>
                    {allVenues.map(v => <option key={v.id} value={v.id}>{v.name || v.id}</option>)}
                  </select>

                  <button type="submit" className="btn-dev" style={{ width: 'auto', whiteSpace: 'nowrap' }}>Create Account</button>
                </form>
              </div>

              {allVenues.map(venue => {
                const venueUsers = allUsers.filter(u => u.venueId === venue.id);
                return (
                  <div key={venue.id} className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', padding: '0', overflow: 'hidden', boxSizing: 'border-box' }}>
                    <div style={{ background: '#f8fafc', padding: '16px 24px', borderBottom: '1px solid var(--card-border)' }}>
                      <h3 style={{ margin: 0, fontWeight: 800, color: 'var(--dev-black)' }}>{venue.name} <span style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: 500 }}>({venue.id})</span></h3>
                    </div>
                    {venueUsers.length === 0 ? (
                      <p style={{ padding: '24px', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>No staff accounts active.</p>
                    ) : (
                      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                        <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                          <thead><tr><th>Email / UID</th><th>Assigned Role</th><th>Account Actions</th></tr></thead>
                          <tbody>
                            {venueUsers.map(u => (
                              <tr key={u.uid}>
                                <td>
                                  <div style={{ fontWeight: '800', color: 'var(--dev-black)' }}>{u.email || 'Unknown Email (Legacy)'}</div>
                                  <div style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{u.uid}</div>
                                </td>
                                <td style={{ fontWeight: '700', textTransform: 'capitalize', color: 'var(--dev-black)' }}>{(u.role || 'none').replace('_', ' ')}</td>
                                <td style={{ display: 'flex', gap: '8px' }}>
                                  <button onClick={() => handleResetPassword(u.email)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>Reset Pass</button>
                                  <button onClick={() => promptDeleteStaff(u.uid, u.email)} className="btn-action" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>Delete</button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'finance' && (
            <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '24px' }}>

              <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)', color: 'white', border: '1px solid #4f46e5', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                  <div>
                    <span style={{ color: '#f59e0b', fontWeight: 800, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '1px' }}>100% Platform Owner Revenue</span>
                    <h3 style={{ margin: '4px 0 0 0', fontSize: '1.6rem', fontWeight: 900 }}>VIP Black Card Subscriptions</h3>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.8rem', color: '#cbd5e1', fontWeight: 700 }}>ACTIVE SUBSCRIBERS: {allUsers.filter(u => u.isVipMember).length}</div>
                    <div style={{ fontSize: '2rem', fontWeight: 900, color: '#34d399' }}>
                      ${(allUsers.filter(u => u.isVipMember).length * 49).toLocaleString()} / mo
                    </div>
                  </div>
                </div>
              </div>

              {/* VIP BLACK CARD PAYMENT TRACKER LEDGER */}
              <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', padding: 0, overflow: 'hidden', boxSizing: 'border-box' }}>
                <div style={{ background: '#f8fafc', padding: '16px 24px', borderBottom: '1px solid var(--card-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <h3 style={{ margin: 0, fontWeight: 800, color: 'var(--dev-black)' }}>👑 VIP Membership Payment Ledger</h3>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    Total Collected: ${(allUsers.filter(u => u.vipSubscription).length * 49).toLocaleString()}.00
                  </span>
                </div>
                {allUsers.filter(u => u.vipSubscription || u.isVipMember).length === 0 ? (
                  <p style={{ padding: '24px', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>No VIP membership payments recorded yet.</p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                      <thead>
                        <tr><th>Date & Time</th><th>Customer</th><th>Email</th><th>Method</th><th>Card Info</th><th>Amount</th><th>Status</th><th>Action</th></tr>
                      </thead>
                      <tbody>
                        {allUsers
                          .filter(u => u.vipSubscription || u.isVipMember)
                          .sort((a, b) => (b.vipSubscription?.date || 0) - (a.vipSubscription?.date || 0))
                          .map(u => {
                            const sub = u.vipSubscription || {};
                            const { date, time } = formatTxDateTime(sub.date || u.createdAt);
                            const isDone = u.isVipMember && sub.status !== 'Revoked';
                            return (
                              <tr key={u.uid}>
                                <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>{date} <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginLeft: '4px' }}>{time}</span></td>
                                <td style={{ fontWeight: 800, color: 'var(--dev-black)' }}>{u.name || 'VIP Member'}</td>
                                <td style={{ fontWeight: 600, color: 'var(--text-muted)' }}>{u.email || 'No Email'}</td>
                                <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>{sub.method || 'Apple Pay'}</td>
                                <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>**** {sub.last4 || '0000'}</td>
                                <td style={{ fontWeight: 800, color: 'var(--dev-black)' }}>${sub.price || 49}.00</td>
                                <td>
                                  <span style={{ background: isDone ? '#ecfdf5' : '#fef2f2', color: isDone ? 'var(--accent-green)' : 'var(--danger-red)', padding: '4px 12px', borderRadius: '6px', fontWeight: 800, fontSize: '0.8rem' }}>
                                    {isDone ? (sub.status || 'Done') : 'Revoked'}
                                  </span>
                                </td>
                                <td>
                                  <button onClick={() => promptToggleCustomerVip(u)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.8rem', boxShadow: 'none' }}>
                                    {u.isVipMember ? 'Revoke' : 'Re-Activate'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {allVenues.map(venue => {
                const venueTransactions = allTickets.filter(t => t.venueId === venue.id && (t.washTransaction || t.tipTransaction));
                const washRev = venueTransactions.filter(t => t.washTransaction).reduce((acc, t) => acc + (t.washTransaction.amount || 0), 0);
                const tipRev = venueTransactions.filter(t => t.tipTransaction).reduce((acc, t) => acc + (t.tipTransaction.amount || 0), 0);

                let ledger = [];
                venueTransactions.forEach(t => {
                  if (t.washTransaction) ledger.push({ type: 'Car Wash', tx: t.washTransaction, vehicle: t.vehicle?.licensePlate || 'Unknown' });
                  if (t.tipTransaction) ledger.push({ type: 'Valet Tip', tx: t.tipTransaction, vehicle: t.vehicle?.licensePlate || 'Unknown' });
                });
                ledger.sort((a, b) => (b.tx?.date || 0) - (a.tx?.date || 0));

                return (
                  <div key={venue.id} className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', padding: '0', overflow: 'hidden', boxSizing: 'border-box' }}>
                    <div style={{ background: '#f8fafc', padding: '16px 24px', borderBottom: '1px solid var(--card-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                      <h3 style={{ margin: 0, fontWeight: 800, color: 'var(--dev-black)' }}>{venue.name} <span style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: 500 }}>({venue.id})</span></h3>
                      <div style={{ display: 'flex', gap: '24px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Wash Rev</div>
                          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-blue)' }}>${washRev.toLocaleString()}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Tips</div>
                          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-green)' }}>${tipRev.toLocaleString()}</div>
                        </div>
                      </div>
                    </div>

                    {ledger.length === 0 ? (
                      <p style={{ padding: '24px', color: 'var(--text-muted)', margin: 0, textAlign: 'center' }}>No transactions processed yet.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                          <thead><tr><th>Date & Time</th><th>Service Type</th><th>Plate</th><th>Method</th><th>Card Info</th><th>Amount</th><th>Status</th></tr></thead>
                          <tbody>
                            {ledger.map((row, i) => {
                              const { date, time } = formatTxDateTime(row.tx.date);
                              return (
                                <tr key={i}>
                                  <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>{date} <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginLeft: '4px' }}>{time}</span></td>
                                  <td style={{ fontWeight: 800, color: row.type === 'Car Wash' ? 'var(--accent-blue)' : 'var(--accent-green)' }}>{row.type}</td>
                                  <td style={{ fontWeight: 700, color: 'var(--dev-black)' }}>{row.vehicle}</td>
                                  <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>{row.tx.method}</td>
                                  <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>**** {row.tx.last4}</td>
                                  <td style={{ fontWeight: 800, color: 'var(--dev-black)' }}>${row.tx.amount}.00</td>
                                  <td><span style={{ background: row.tx.status === 'Done' ? '#ecfdf5' : '#fef2f2', color: row.tx.status === 'Done' ? 'var(--accent-green)' : 'var(--danger-red)', padding: '4px 12px', borderRadius: '6px', fontWeight: 800, fontSize: '0.8rem' }}>{row.tx.status}</span></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'customers' && (() => {
            const customerList = allUsers.filter(u => u.role === 'customer' || (!u.venueId && u.role !== 'developer'));
            const q = customerSearch.trim().toLowerCase();
            const filteredCustomers = customerList.filter(u => {
              if (!q) return true;
              const cars = u.garage ? Object.values(u.garage) : [];
              const carMatch = cars.some(c =>
                (c.licensePlate || '').toLowerCase().includes(q) ||
                (c.make || '').toLowerCase().includes(q) ||
                (c.vipCode || '').toLowerCase().includes(q)
              );
              return (
                (u.email || '').toLowerCase().includes(q) ||
                (u.name || '').toLowerCase().includes(q) ||
                (u.phone || '').toLowerCase().includes(q) ||
                (u.uid || '').toLowerCase().includes(q) ||
                carMatch
              );
            });

            return (
              <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '24px' }}>
                {/* Support Search & Quick Metrics */}
                <div className="vibrant-card" style={{ maxWidth: '100%', textAlign: 'left', boxSizing: 'border-box' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
                    <div>
                      <h3 style={{ margin: 0, fontWeight: 800, color: 'var(--dev-black)' }}>Customer Support & Account Directory</h3>
                      <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>
                        Search by email, name, phone, pass code, or license plate to recover passwords, manage VIP status, or fix stuck tickets.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '16px' }}>
                      <div style={{ background: '#f8fafc', padding: '10px 16px', borderRadius: '12px', border: '1px solid var(--card-border)', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Customers</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--dev-black)' }}>{customerList.length}</div>
                      </div>
                      <div style={{ background: '#fef3c7', padding: '10px 16px', borderRadius: '12px', border: '1px solid #fde68a', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase' }}>VIP Members</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#b45309' }}>{customerList.filter(c => c.isVipMember).length}</div>
                      </div>
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="🔍 Search customer email, name, phone, plate, or pass code..."
                    className="vibrant-input dev-focus"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    autoComplete="off"
                  />
                </div>

                {/* Customer Directory Table */}
                <div style={{ background: 'white', borderRadius: '16px', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>
                  {filteredCustomers.length === 0 ? (
                    <p style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', margin: 0 }}>No matching customer accounts found.</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="luxury-table" style={{ boxShadow: 'none', margin: 0 }}>
                        <thead>
                          <tr>
                            <th>Customer & Email</th>
                            <th>Phone</th>
                            <th>Saved Fleet & Pass</th>
                            <th>VIP & Payment</th>
                            <th>Live Ticket Status</th>
                            <th>Support Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCustomers.map(c => {
                            const cars = c.garage ? Object.values(c.garage) : [];
                            const cPlates = cars.map(car => (car.licensePlate || '').toUpperCase()).filter(Boolean);
                            const liveTicket = allTickets.find(t =>
                              t.status !== 'retrieved' &&
                              (t.customerId === c.uid || (t.vehicle?.licensePlate && cPlates.includes(t.vehicle.licensePlate.toUpperCase())))
                            );
                            const rawPass = String(c.vipCode || '0000').replace(/\D/g, '');

                            return (
                              <tr key={c.uid}>
                                <td>
                                  <div style={{ fontWeight: 800, color: 'var(--dev-black)' }}>{c.name || 'Unnamed Guest'}</div>
                                  <div style={{ fontWeight: 600, color: 'var(--accent-blue)', fontSize: '0.9rem' }}>{c.email || 'No Email Saved'}</div>
                                  <div style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.75rem' }}>UID: {c.uid}</div>
                                </td>
                                <td style={{ fontWeight: 600, color: 'var(--dev-black)' }}>{c.phone || '-'}</td>
                                <td>
                                  {cars.length === 0 ? (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No vehicles saved</span>
                                  ) : (
                                    cars.map((car, idx) => {
                                      const carDigits = String(car.vipCode || rawPass).replace(/\D/g, '');
                                      return (
                                        <div key={idx} style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '4px', color: 'var(--dev-black)' }}>
                                          🚘 {car.make} {car.model} <span style={{ fontFamily: 'monospace', background: '#fef08a', padding: '2px 6px', borderRadius: '4px' }}>{car.licensePlate}</span>
                                          <span style={{ marginLeft: '6px', color: c.isVipMember ? '#d97706' : 'var(--accent-green)', fontFamily: 'monospace' }}>
                                            ({c.isVipMember ? `VIP-${carDigits}` : carDigits})
                                          </span>
                                        </div>
                                      );
                                    })
                                  )}
                                </td>
                                <td>
                                  {c.isVipMember ? (
                                    <div>
                                      <span style={{ background: '#fef3c7', color: '#b45309', padding: '4px 10px', borderRadius: '6px', fontWeight: 800, fontSize: '0.78rem', display: 'inline-block', marginBottom: '4px' }}>
                                        👑 VIP Active ($49)
                                      </span>
                                      {c.vipSubscription && (
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                          {c.vipSubscription.method} • **** {c.vipSubscription.last4}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.85rem' }}>Standard Free</span>
                                  )}
                                </td>
                                <td>
                                  {liveTicket ? (
                                    <div>
                                      <span className="status-badge status-requested" style={{ fontSize: '0.75rem', padding: '4px 8px' }}>
                                        {liveTicket.status} • {liveTicket.parkingSpot || 'Draft'}
                                      </span>
                                      <div style={{ marginTop: '6px' }}>
                                        <button onClick={() => promptForceReleaseTicket(liveTicket)} className="btn-outline" style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--danger-red)', borderColor: '#fecaca' }}>
                                          Force Release Car
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Not Parked</span>
                                  )}
                                </td>
                                <td>
                                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    <button onClick={() => handleResetPassword(c.email)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto' }}>
                                      Reset Pass
                                    </button>
                                    <button
                                      onClick={() => setVipTrackerUser(c)}
                                      className="btn-outline"
                                      style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }}
                                    >
                                      Billing
                                    </button>
                                    <button onClick={() => promptToggleCustomerVip(c)} className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto', borderColor: '#f59e0b', color: '#b45309' }}>
                                      {c.isVipMember ? 'Revoke VIP' : 'Make VIP'}
                                    </button>
                                    <button onClick={() => promptDeleteCustomer(c.uid, c.email)} className="btn-action" style={{ padding: '6px 10px', fontSize: '0.78rem', boxShadow: 'none', width: 'auto' }}>
                                      Delete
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
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {vipTrackerUser && (() => {
        const liveUser = allUsers.find(u => u.uid === vipTrackerUser.uid) || vipTrackerUser;
        const paymentsObj = liveUser.vipPayments || {};
        let history = Object.values(paymentsObj);
        if (history.length === 0 && liveUser.vipSubscription) {
          history = [liveUser.vipSubscription];
        }
        history.sort((a, b) => (b.date || 0) - (a.date || 0));

        const totalPaid = history
          .filter(p => p.status === 'Done')
          .reduce((sum, p) => sum + (Number(p.price) || 0), 0);
        const latestPaid = history.find(p => p.status === 'Done');
        const nextRenewalTs = latestPaid?.nextRenewal || (latestPaid?.date ? latestPaid.date + 30 * 24 * 60 * 60 * 1000 : 0);
        const nextRenewalDate = nextRenewalTs
          ? new Date(nextRenewalTs).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
          : 'N/A';
        const isCurrentCyclePaid = Boolean(liveUser.isVipMember && nextRenewalTs > Date.now());
        
        const handleLogRenewal = async () => {
          if (isCurrentCyclePaid) return;
          const now = Date.now();
          const renewalRecord = {
            id: `pay_${now}`,
            plan: 'Sky Black Card',
            price: 49,
            method: 'Dev Manual Renewal',
            last4: 'ADMIN',
            date: now,
            nextRenewal: now + 30 * 24 * 60 * 60 * 1000,
            status: 'Done'
          };
          await update(ref(db, `users/${liveUser.uid}`), {
            isVipMember: true,
            vipSubscription: renewalRecord,
            [`vipPayments/${renewalRecord.id}`]: renewalRecord
          });
        };

        return (
          <div className="modal-overlay" onClick={() => setVipTrackerUser(null)}>
            <div className="vibrant-card animate-scale-in" style={{ maxWidth: '580px', textAlign: 'left', padding: '24px' }} onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '1px' }}>
                    👑 VIP Payment Tracker
                  </span>
                  <h3 style={{ margin: '4px 0 2px 0', fontWeight: 900, fontSize: '1.35rem' }}>{liveUser.name || 'Unnamed Guest'}</h3>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>{liveUser.email}</div>
                </div>
                <button type="button" onClick={() => setVipTrackerUser(null)} style={{ background: 'transparent', border: 'none', fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-muted)', cursor: 'pointer' }}>✕</button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '18px' }}>
                <div style={{ background: 'var(--bg-color)', padding: '12px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Status</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: liveUser.isVipMember ? 'var(--accent-green)' : 'var(--text-muted)', marginTop: '4px' }}>
                    {liveUser.isVipMember ? 'Active VIP' : 'Standard'}
                  </div>
                </div>
                <div style={{ background: 'var(--bg-color)', padding: '12px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Paid</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>${totalPaid}.00</div>
                </div>
                <div style={{ background: 'var(--bg-color)', padding: '12px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Next Renewal</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '4px' }}>
                    {liveUser.isVipMember ? nextRenewalDate : '-'}
                  </div>
                </div>
              </div>

              <div style={{ maxHeight: '38vh', overflowY: 'auto', marginBottom: '18px', border: '1px solid var(--card-border)', borderRadius: '12px' }}>
                {history.length === 0 ? (
                  <p style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', margin: 0 }}>No VIP payments recorded for this account yet.</p>
                ) : (
                  <table className="luxury-table" style={{ boxShadow: 'none', borderRadius: 0 }}>
                    <thead>
                      <tr><th>Date</th><th>Method</th><th>Amount</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {history.map((p, idx) => {
                        const { date, time } = formatTxDateTime(p.date);
                        return (
                          <tr key={p.id || idx}>
                            <td style={{ fontSize: '0.84rem', fontWeight: 600 }}>{date} <span style={{ color: 'var(--text-muted)' }}>{time}</span></td>
                            <td style={{ fontSize: '0.84rem', fontWeight: 600 }}>{p.method} {p.last4 && p.last4 !== '----' ? `•••• ${p.last4}` : ''}</td>
                            <td style={{ fontSize: '0.88rem', fontWeight: 800 }}>${p.price || 0}.00</td>
                            <td>
                              <span style={{ background: p.status === 'Done' ? '#ecfdf5' : '#fef2f2', color: p.status === 'Done' ? 'var(--accent-green)' : 'var(--danger-red)', padding: '3px 9px', borderRadius: '6px', fontWeight: 800, fontSize: '0.75rem' }}>
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleLogRenewal}
                  disabled={isCurrentCyclePaid}
                  className="btn-green"
                  style={{ flex: 2 }}
                >
                  {isCurrentCyclePaid ? `✓ Paid Until ${nextRenewalDate}` : '+ Log $49 Renewal'}
                </button>
                <button type="button" onClick={() => setVipTrackerUser(null)} className="btn-outline" style={{ flex: 1 }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {editingVenue && (
        <div className="modal-overlay" onClick={() => setEditingVenue(null)}>
          <div className="vibrant-card animate-scale-in" style={{ maxWidth: '440px', textAlign: 'left' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, fontWeight: 800 }}>Edit Venue Location</h3>
            <form onSubmit={handleSaveVenueEdit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input className="vibrant-input" placeholder="Display Name" required value={editingVenue.name} onChange={e => setEditingVenue({ ...editingVenue, name: e.target.value })} />
              <select className="vibrant-input" value={editingVenue.category} onChange={e => setEditingVenue({ ...editingVenue, category: e.target.value })}>
                <option value="hotel">🏨 Hotel</option>
                <option value="restaurant">🍽️ Restaurant</option>
              </select>
              <input className="vibrant-input" placeholder="Paste Google Maps Link or Lat, Lng" value={editingVenue.location} onChange={e => setEditingVenue({ ...editingVenue, location: e.target.value })} />
              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button type="submit" className="btn-green" style={{ flex: 2 }}>Save Location</button>
                <button type="button" onClick={() => setEditingVenue(null)} className="btn-outline" style={{ flex: 1 }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CustomConfirmWidget
        isOpen={devConfirm.isOpen}
        title={devConfirm.title}
        message={devConfirm.message}
        onConfirm={devConfirm.onConfirm}
        onCancel={devConfirm.onCancel}
        isDanger={devConfirm.isDanger}
        singleButton={devConfirm.singleButton}
        confirmText={devConfirm.confirmText}
      />
    </div>
  );
}