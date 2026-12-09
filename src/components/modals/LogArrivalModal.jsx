import { useState, useEffect } from 'react';
import { db, auth } from '../../firebase';
import { ref, get, update, set } from 'firebase/database';
import { CAR_DATABASE, COUNTRY_CODES } from '../../config/valetConfig';
import Autocomplete from '../common/Autocomplete';

export default function LogArrivalModal({
  onClose,
  venueId,
  parkingMap,
  occupiedSpots,
  knownPlates,
  editingTicket = null,
  prefillVipData = null,
  lockDetails = false
}) {
  const [newlyCreatedTicket, setNewlyCreatedTicket] = useState(null);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState({ make: '', model: '', color: '', plate: '', spot: '', countryCode: '', phone: '', customerId: null });

  useEffect(() => {
    if (editingTicket && editingTicket.vehicle) {
      const phoneParts = (editingTicket.guestPhone || "").split(' ');
      setFormData({
        make: editingTicket.vehicle.make || '', model: editingTicket.vehicle.model || '',
        color: editingTicket.vehicle.color || '', plate: editingTicket.vehicle.licensePlate || '',
        spot: editingTicket.parkingSpot || '', countryCode: phoneParts[0] || '', phone: phoneParts.slice(1).join(' ') || '',
        customerId: editingTicket.customerId || null
      });
    } else if (prefillVipData) {
      const phoneParts = (prefillVipData.phone || "").split(' ');
      setFormData({
        make: prefillVipData.make || '', model: prefillVipData.model || '',
        color: prefillVipData.color || '', plate: prefillVipData.licensePlate || '',
        spot: '', countryCode: phoneParts[0] || '', phone: phoneParts.slice(1).join(' ') || '',
        customerId: prefillVipData.customerId || null,
        isVipMember: Boolean(prefillVipData.isVipMember)
      });
    }
  }, [editingTicket, prefillVipData]);

  const currentDomain = window.location.origin;
  const availableMakes = Object.keys(CAR_DATABASE);
  const availableModels = CAR_DATABASE[formData.make] || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (lockDetails) {
      if (!formData.spot) {
        setErrorMsg('⚠️ Please select a parking spot.');
        return;
      }
    } else if (!formData.plate || !formData.make || !formData.color || !formData.spot || !formData.countryCode || !formData.phone) {
      setErrorMsg('⚠️ Please fill in all details and select a parking spot.');
      return;
    }

    const normalizedPlate = formData.plate.trim().toUpperCase();

    const activeSnap = await get(ref(db, 'tickets'));
    if (activeSnap.exists()) {
      const allTickets = activeSnap.val();
      const duplicateId = Object.keys(allTickets).find(id => {
        const t = allTickets[id];
        const samePlate = t.vehicle?.licensePlate?.trim().toUpperCase() === normalizedPlate;
        const isStillParked = t.status !== 'retrieved';
        const isNotCurrentEdit = !editingTicket || id !== editingTicket.id;
        return samePlate && isStillParked && isNotCurrentEdit;
      });

      if (duplicateId) {
        const dup = allTickets[duplicateId];
        setErrorMsg(`⚠️ ${normalizedPlate} is already parked (${dup.parkingSpot || 'Draft'})!`);
        return;
      }
    }

    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim();

    if (editingTicket) {
      if (lockDetails) {
        await update(ref(db, `tickets/${editingTicket.id}`), {
          parkingSpot: formData.spot
        });
      } else {
        await update(ref(db, `tickets/${editingTicket.id}`), {
          guestPhone: fullPhone,
          customerId: formData.customerId || null,
          vehicle: { make: formData.make, model: formData.model, color: formData.color, licensePlate: normalizedPlate },
          parkingSpot: formData.spot,
          status: editingTicket.status === "draft" ? "parked" : editingTicket.status,
          "timestamps/parkedAt": editingTicket.status === "draft" ? Date.now() : (editingTicket.timestamps?.parkedAt || Date.now())
        });
      }
      onClose();
    } else {
      const ticketId = `ticket_${Date.now()}`;
      await set(ref(db, `tickets/${ticketId}`), {
        venueId: venueId,
        guestPhone: fullPhone,
        customerId: formData.customerId || null,
        isVipMember: Boolean(formData.isVipMember),
        vehicle: { make: formData.make, model: formData.model, color: formData.color, licensePlate: normalizedPlate },
        parkingSpot: formData.spot, status: "parked", parkedByUserId: auth.currentUser.uid,
        timestamps: { parkedAt: Date.now(), requestedAt: null, retrievedAt: null }
      });

      if (formData.customerId || prefillVipData) {
        onClose();
      } else {
        setNewlyCreatedTicket(ticketId);
      }
    }
  };

  const handlePlateBlur = (e) => {
    if (editingTicket && editingTicket.id !== 'new') return;
    const plate = e.target.value.toUpperCase();
    if (knownPlates && knownPlates[plate]) {
      const past = knownPlates[plate];
      const phoneParts = (past.guestPhone || "").split(' ');
      setFormData({
        ...formData, plate: plate, make: past.vehicle?.make || '', model: past.vehicle?.model || '',
        color: past.vehicle?.color || '', countryCode: phoneParts[0] || '', phone: phoneParts.slice(1).join(' ') || '',
        customerId: past.customerId || null
      });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="vibrant-card animate-scale-in" style={{ width: '94%', maxWidth: isMapOpen ? '850px' : '420px', padding: '24px 20px', maxHeight: '90vh', overflowY: 'auto', transition: 'max-width 0.4s cubic-bezier(0.16, 1, 0.3, 1)' }}>

        {newlyCreatedTicket ? (
          <div className="animate-slide-up">
            <h2 className="heading-brand" style={{ color: 'var(--accent-green)' }}>TICKET ACTIVE</h2>
            <p style={{ color: 'var(--text-muted)', fontWeight: 500 }}>If this guest is a registered VIP member, this ticket is already live in their app.</p>
            <div style={{ background: '#fff', padding: '16px', borderRadius: '12px', display: 'inline-block', margin: '20px 0', border: '2px solid var(--card-border)', boxShadow: 'var(--shadow-lg)' }}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(`${currentDomain}/?ticket=${newlyCreatedTicket}`)}`} alt="QR Code" style={{ display: 'block' }} />
            </div>
            <button onClick={onClose} className="btn-outline" style={{ width: '100%' }}>Return to Dashboard</button>
          </div>
        ) : isMapOpen ? (
          <div className="animate-slide-up" style={{ textAlign: 'left' }}>
            <h2 className="heading-brand" style={{ color: 'var(--text-main)', fontSize: '1.5rem', marginBottom: '8px' }}>SELECT PARKING SPOT</h2>
            <div className="parking-map" style={{ maxHeight: '60vh' }}>
              {parkingMap.map((section, idx) => (
                <div key={idx} style={{ display: 'contents' }}>
                  <div className="zone-title">{section.zone}</div>
                  {section.spots.map(spot => {
                    const isOccupied = occupiedSpots.includes(spot) && spot !== formData.spot;
                    return (
                      <div key={spot} className={`spot-box ${isOccupied ? 'spot-occupied' : 'spot-empty'}`}
                        style={formData.spot === spot ? { background: 'var(--accent-green)', color: 'white', borderColor: 'var(--accent-green)' } : {}}
                        onClick={() => { if (!isOccupied) { setFormData({ ...formData, spot: spot }); setIsMapOpen(false); } }}>
                        {spot}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <button onClick={() => setIsMapOpen(false)} className="btn-outline" style={{ width: '100%', marginTop: '24px' }}>Cancel Selection</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="animate-slide-up">
            <h2 className="heading-brand" style={{ color: 'var(--text-main)', fontSize: '1.5rem', marginBottom: '16px' }}>
              {editingTicket && editingTicket.id !== 'new'
                ? (lockDetails ? 'CHANGE PARKING SPOT' : 'EDIT DETAILS')
                : prefillVipData
                ? (prefillVipData.isVipMember ? '👑 VIP PASS SCANNED' : '⚡ GUEST PASS SCANNED')
                : 'LOG ARRIVAL'}
            </h2>

            {prefillVipData && (
              <div style={{
                background: prefillVipData.isVipMember ? '#fef3c7' : '#ecfdf5',
                color: prefillVipData.isVipMember ? '#b45309' : '#065f46',
                padding: '10px 12px', borderRadius: '10px', marginBottom: '14px', fontWeight: 700, fontSize: '0.85rem',
                border: prefillVipData.isVipMember ? '1px solid #f59e0b' : '1px solid #a7f3d0'
              }}>
                {prefillVipData.isVipMember ? '👑 VIP Black Card Member — ' : '✓ '}
                Auto-filled from {prefillVipData.ownerName || 'Guest'}'s Garage. Just pick a spot!
              </div>
            )}

            {errorMsg && <div style={{ background: '#fef2f2', color: 'var(--danger-red)', padding: '12px', borderRadius: '10px', marginBottom: '16px', fontSize: '0.9rem', fontWeight: 600, border: '1.5px solid #fecaca' }}>{errorMsg}</div>}

            {lockDetails ? (
              <>
                <div style={{ background: '#f8fafc', border: '1.5px solid var(--card-border)', borderRadius: '14px', padding: '16px', marginBottom: '16px', textAlign: 'left' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <span className="plate-pill" style={{ fontSize: '0.95rem', padding: '4px 10px' }}>{formData.plate}</span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>🔒 Verified Details</span>
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {formData.make} {formData.model}
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '4px' }}>
                    {formData.color} • {formData.countryCode} {formData.phone}
                  </div>
                </div>

                <input
                  readOnly
                  placeholder="Tap to Select Parking Spot"
                  className="vibrant-input"
                  style={{
                    marginBottom: '20px', textAlign: 'center', fontSize: '1rem', fontWeight: '800', cursor: 'pointer',
                    color: formData.spot ? 'var(--accent-green)' : 'var(--danger-red)',
                    border: formData.spot ? '2px solid var(--accent-green)' : '2px dashed var(--danger-red)',
                    background: formData.spot ? '#ecfdf5' : '#fef2f2'
                  }}
                  value={formData.spot ? `Spot: ${formData.spot} (Tap to Change)` : 'Tap to Select Spot'}
                  onClick={() => setIsMapOpen(true)}
                />
              </>
            ) : (
              <>
                <input placeholder="License Plate (Auto-fills if known)" className="vibrant-input" style={{ marginBottom: '12px', textTransform: 'uppercase', borderColor: 'var(--warning-yellow)', fontWeight: 700 }} value={formData.plate} onChange={e => setFormData({ ...formData, plate: e.target.value })} onBlur={handlePlateBlur} autoComplete="off" />

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <Autocomplete options={availableMakes} value={formData.make} onChange={(val) => setFormData({ ...formData, make: val, model: '' })} placeholder="Make" isObject={false} />
                  <Autocomplete options={availableModels} value={formData.model} onChange={(val) => setFormData({ ...formData, model: val })} placeholder="Model" isObject={false} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <input placeholder="Color" className="vibrant-input" style={{ marginBottom: '12px' }} value={formData.color} onChange={e => setFormData({ ...formData, color: e.target.value })} autoComplete="off" />
                  <input readOnly placeholder="Select Spot" className="vibrant-input"
                    style={{ marginBottom: '12px', textAlign: 'center', color: formData.spot ? 'var(--accent-green)' : 'var(--danger-red)', fontWeight: '700', cursor: 'pointer', border: formData.spot ? '1.5px solid var(--accent-green)' : '1.5px dashed var(--danger-red)' }}
                    value={formData.spot || "Select Spot"} onClick={() => setIsMapOpen(true)} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '12px', alignItems: 'start', marginBottom: '8px' }}>
                  <Autocomplete
                    options={COUNTRY_CODES}
                    value={formData.countryCode}
                    onChange={(val) => setFormData({ ...formData, countryCode: val })}
                    placeholder="Code"
                    isObject={true}
                    prefix="+"
                    dropUp={true}
                    style={{ marginBottom: 0 }}
                  />
                  <input type="tel" placeholder="Guest Phone" className="vibrant-input" style={{ marginBottom: '12px' }} value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} autoComplete="off" />
                </div>
              </>
            )}

            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="submit" className="btn-green" style={{ flex: 2 }}>
                {editingTicket && editingTicket.id !== 'new'
                  ? (lockDetails ? 'Update Spot' : 'Save Update')
                  : (prefillVipData || formData.customerId) ? 'Park Vehicle' : 'Generate Ticket'}
              </button>
              <button type="button" onClick={onClose} className="btn-outline" style={{ flex: 1 }}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}