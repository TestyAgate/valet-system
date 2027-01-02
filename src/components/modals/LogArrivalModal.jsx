import { useState, useEffect, useRef } from 'react';
import {
  KeyRound, Crown, Zap, Lock, ShieldCheck, Camera, Check, AlertTriangle, MapPin, Building2
} from 'lucide-react';
import { db, auth } from '../../firebase';
import { ref, get, update, set, query, orderByChild, equalTo } from 'firebase/database';
import { CAR_DATABASE, COUNTRY_CODES } from '../../config/valetConfig';
import { useLanguage } from '../../context/LanguageContext';
import { doesTicketMatchCar, normalizePlateKey } from '../../utils/plateUtils';
import {
  compressArrivalPhoto,
  uploadArrivalPhoto,
  PHOTO_RETENTION_MS,
  isStoragePhotoUrl
} from '../../utils/photoStorage';
import Autocomplete from '../common/Autocomplete';
import ArrivalPhotoImage from '../common/ArrivalPhotoImage';
import TicketHandoffCard from '../common/TicketHandoffCard';
import { generateSecureTicketId } from '../../utils/secureRandom';

const TOTAL_KEY_HOOKS = 60;

const createSessionTicketId = () => generateSecureTicketId();

const getPhotoPreviewSrc = (entry) => {
  if (!entry) return null;
  if (typeof entry === 'string') return entry;
  return entry.uploadedUrl || entry.previewUrl || null;
};

export default function LogArrivalModal({
  onClose,
  venueId,
  venueCategory = 'hotel',
  parkingMap,
  occupiedSpots,
  occupiedKeyHooks = [],
  knownPlates,
  editingTicket = null,
  prefillVipData = null,
  lockDetails = false,
  valetName = '',
  valetPhone = ''
}) {
  const { t, isRtl } = useLanguage();
  const isHotel = String(venueCategory || 'hotel').toLowerCase() !== 'restaurant';
  const [newlyCreatedTicket, setNewlyCreatedTicket] = useState(null);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [isHookPickerOpen, setIsHookPickerOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [compressingAngles, setCompressingAngles] = useState({});
  const submittingRef = useRef(false);
  const sessionTicketIdRef = useRef(null);
  const objectUrlsRef = useRef(new Set());
  const [damagePhotos, setDamagePhotos] = useState({
    front: editingTicket?.damagePhotos?.front || null,
    back: editingTicket?.damagePhotos?.back || null,
    left: editingTicket?.damagePhotos?.left || null,
    right: editingTicket?.damagePhotos?.right || null
  });
  const [damageNotes, setDamageNotes] = useState(editingTicket?.damageNotes || '');

  useEffect(() => {
    const trackedUrls = objectUrlsRef.current;
    return () => {
      trackedUrls.forEach((url) => URL.revokeObjectURL(url));
      trackedUrls.clear();
    };
  }, []);

  const isCompressingAny = Object.values(compressingAngles).some(Boolean);

  const arePhotosLocked = Boolean(
    editingTicket &&
    editingTicket.id !== 'new' &&
    (editingTicket.photosLocked || editingTicket.status !== 'draft')
  );

  const damageAngles = [
    { key: 'front', label: t('angleFront') },
    { key: 'back', label: t('angleBack') },
    { key: 'left', label: t('angleLeft') },
    { key: 'right', label: t('angleRight') }
  ];

  const handlePhotoUpload = async (angleKey, file) => {
    if (!file || arePhotosLocked || submittingRef.current) return;
    setErrorMsg('');
    setCompressingAngles((prev) => ({ ...prev, [angleKey]: true }));
    try {
      const { blob } = await compressArrivalPhoto(file);
      const previewUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.add(previewUrl);
      setDamagePhotos((prev) => {
        const previous = prev[angleKey];
        if (previous && typeof previous === 'object' && previous.previewUrl) {
          URL.revokeObjectURL(previous.previewUrl);
          objectUrlsRef.current.delete(previous.previewUrl);
        }
        return {
          ...prev,
          [angleKey]: { blob, previewUrl, uploadedUrl: null }
        };
      });
    } catch {
      setErrorMsg(t('errPhotoProcess'));
    } finally {
      setCompressingAngles((prev) => {
        const next = { ...prev };
        delete next[angleKey];
        return next;
      });
    }
  };

  const getNextFreeHook = () => {
    for (let i = 1; i <= TOTAL_KEY_HOOKS; i++) {
      if (!occupiedKeyHooks.includes(String(i))) return String(i);
    }
    return '';
  };

  const [formData, setFormData] = useState({
    make: '',
    model: '',
    color: '',
    plate: '',
    spot: '',
    keyHook: getNextFreeHook(),
    countryCode: '',
    phone: '',
    roomNumber: '',
    guestName: '',
    noQrMode: false,
    customerId: null,
    carId: null,
    vipCode: null,
    isVipMember: false
  });

  useEffect(() => {
    if (editingTicket && editingTicket.vehicle) {
      const phoneParts = (editingTicket.guestPhone || '').split(' ');
      setFormData({
        make: editingTicket.vehicle.make || '',
        model: editingTicket.vehicle.model || '',
        color: editingTicket.vehicle.color || '',
        plate: editingTicket.vehicle.licensePlate || '',
        spot: editingTicket.parkingSpot || '',
        keyHook: editingTicket.keyHook ? String(editingTicket.keyHook) : getNextFreeHook(),
        countryCode: phoneParts[0] || '',
        phone: phoneParts.slice(1).join(' ') || '',
        roomNumber: editingTicket.roomNumber || '',
        guestName: editingTicket.guestName || '',
        noQrMode: Boolean(editingTicket.noQrMode),
        customerId: editingTicket.customerId || null,
        carId: editingTicket.carId || editingTicket.garageCarId || null,
        vipCode: editingTicket.vipCode || editingTicket.rawCode || null,
        isVipMember: Boolean(editingTicket.isVipMember)
      });
    } else if (prefillVipData) {
      const phoneParts = (prefillVipData.phone || '').split(' ');
      setFormData({
        make: prefillVipData.make || '',
        model: prefillVipData.model || '',
        color: prefillVipData.color || '',
        plate: prefillVipData.licensePlate || '',
        spot: '',
        keyHook: getNextFreeHook(),
        countryCode: phoneParts[0] || '',
        phone: phoneParts.slice(1).join(' ') || '',
        roomNumber: '',
        guestName: prefillVipData.ownerName || '',
        noQrMode: false,
        customerId: prefillVipData.customerId || null,
        carId: prefillVipData.id || prefillVipData.carId || null,
        vipCode: prefillVipData.vipCode || prefillVipData.rawCode || null,
        isVipMember: Boolean(prefillVipData.isVipMember)
      });
    }
  }, [editingTicket, prefillVipData]);

  const currentDomain = window.Capacitor?.isNativePlatform?.() ? 'https://tapbring.com' : window.location.origin;
  const availableMakes = Object.keys(CAR_DATABASE);
  const availableModels = CAR_DATABASE[formData.make] || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || isCompressingAny) return;
    setErrorMsg('');

    const cleanRoom = formData.roomNumber.trim();
    const cleanGuestName = formData.guestName.trim();
    const cleanPhoneNum = formData.phone.trim();

    if (lockDetails) {
      if (!formData.spot) {
        setErrorMsg(t('errSelectSpot'));
        return;
      }
    } else if (formData.noQrMode) {
      if (!formData.plate || !formData.make || !formData.color || !formData.spot) {
        setErrorMsg(t('errFillAllSpot'));
        return;
      }
      if (!cleanRoom && !cleanPhoneNum && !formData.keyHook) {
        setErrorMsg(t('errNoQrNeedInfo'));
        return;
      }
    } else if (!formData.plate || !formData.make || !formData.color || !formData.spot || !formData.countryCode || !cleanPhoneNum) {
      setErrorMsg(t('errFillAllSpot'));
      return;
    }

    const normalizedPlate = formData.plate.trim().toUpperCase();
    const candidateCar = {
      id: formData.carId || '',
      vipCode: formData.vipCode || '',
      customerId: formData.customerId || '',
      licensePlate: normalizedPlate,
      make: formData.make,
      model: formData.model
    };
    const hasVehicleIdentity = Boolean(
      String(candidateCar.id || '').trim() || String(candidateCar.vipCode || '').trim()
    );
    const normalizedCandidatePlate = normalizePlateKey(normalizedPlate);
    const candidateMake = String(formData.make || '').trim().toUpperCase();
    const candidateModel = String(formData.model || '').trim().toUpperCase();

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const venueSnap = await get(query(ref(db, 'tickets'), orderByChild('venueId'), equalTo(venueId)));
      const venueTickets = venueSnap.exists() ? venueSnap.val() : {};

      const duplicateId = Object.keys(venueTickets).find((id) => {
        const tk = venueTickets[id];
        if (!tk || tk.status === 'retrieved') return false;
        const isNotCurrentEdit = !editingTicket || id !== editingTicket.id;
        if (!isNotCurrentEdit) return false;

        if (hasVehicleIdentity) {
          return doesTicketMatchCar(tk, candidateCar);
        }

        // Manual walk-up arrival (no carId/vipCode): guard by normalized plate + make/model when present
        const tkPlate = normalizePlateKey(tk.vehicle?.licensePlate || tk.plateKey);
        if (!tkPlate || !normalizedCandidatePlate || tkPlate !== normalizedCandidatePlate) return false;
        const tkMake = String(tk.vehicle?.make || '').trim().toUpperCase();
        const tkModel = String(tk.vehicle?.model || '').trim().toUpperCase();
        if (tkMake && candidateMake && tkMake !== candidateMake) return false;
        if (tkModel && candidateModel && tkModel !== candidateModel) return false;
        return true;
      });

      if (duplicateId) {
        const dup = venueTickets[duplicateId];
        setErrorMsg(
          t('errAlreadyParkedHere', { car: normalizedPlate, spot: dup.parkingSpot || 'Draft' })
        );
        return;
      }

      const fullPhone = cleanPhoneNum ? `${formData.countryCode} ${cleanPhoneNum}`.trim() : '';
      const cleanedHook = formData.keyHook ? String(formData.keyHook).trim() : null;

      const targetTicketId =
        editingTicket && editingTicket.id && editingTicket.id !== 'new'
          ? editingTicket.id
          : (sessionTicketIdRef.current || (sessionTicketIdRef.current = createSessionTicketId()));

      const cleanedPhotos = {};
      if (!arePhotosLocked) {
        const entriesToUpload = [];
        Object.entries(damagePhotos).forEach(([angleKey, entry]) => {
          if (!entry) return;
          if (typeof entry === 'string') {
            cleanedPhotos[angleKey] = entry;
          } else if (entry.uploadedUrl) {
            cleanedPhotos[angleKey] = entry.uploadedUrl;
          } else if (entry.blob) {
            entriesToUpload.push({ angleKey, blob: entry.blob });
          }
        });

        if (entriesToUpload.length > 0) {
          let completed = 0;
          setUploadProgress({ done: 0, total: entriesToUpload.length });
          for (const { angleKey, blob } of entriesToUpload) {
            let downloadUrl;
            try {
              downloadUrl = await uploadArrivalPhoto({
                venueId,
                ticketId: targetTicketId,
                angle: angleKey,
                fileOrDataUrl: blob,
                precompressed: true
              });
            } catch (uploadErr) {
              console.error(`Failed to upload ${angleKey} arrival photo:`, uploadErr);
              setErrorMsg(
                uploadErr?.code === 'photo/offline'
                  ? t('errPhotoUploadOffline')
                  : t('errPhotoUploadFailed')
              );
              return;
            }
            cleanedPhotos[angleKey] = downloadUrl;
            setDamagePhotos((prev) => {
              const curr = prev[angleKey];
              if (curr && typeof curr === 'object') {
                return { ...prev, [angleKey]: { ...curr, uploadedUrl: downloadUrl } };
              }
              return { ...prev, [angleKey]: downloadUrl };
            });
            completed += 1;
            setUploadProgress({ done: completed, total: entriesToUpload.length });
          }
        }
      }

      const hasPhotos = Object.keys(cleanedPhotos).length > 0;
      const hasStoragePhotos = Object.values(cleanedPhotos).some((url) => isStoragePhotoUrl(url));

      const resolvedValetName = valetName || auth.currentUser?.email || 'Valet Staff';
      const resolvedValetPhone = (valetPhone || '').trim();
      const now = Date.now();
      const photoExpiresAt = hasStoragePhotos ? now + PHOTO_RETENTION_MS : null;

      if (editingTicket) {
        const baseUpdates = lockDetails
          ? {
              parkingSpot: formData.spot,
              keyHook: cleanedHook,
              roomNumber: cleanRoom || null
            }
          : {
              guestPhone: fullPhone,
              roomNumber: cleanRoom || null,
              guestName: cleanGuestName || null,
              noQrMode: Boolean(formData.noQrMode),
              customerId: formData.customerId || null,
              carId: formData.carId || null,
              vipCode: formData.vipCode || null,
              vehicle: { make: formData.make, model: formData.model, color: formData.color, licensePlate: normalizedPlate },
              parkingSpot: formData.spot,
              keyHook: cleanedHook,
              status: editingTicket.status === 'draft' ? 'parked' : editingTicket.status,
              'timestamps/parkedAt': editingTicket.status === 'draft' ? now : (editingTicket.timestamps?.parkedAt || now)
            };

        if (editingTicket.status === 'draft') {
          baseUpdates.parkedByUserId = auth.currentUser?.uid || editingTicket.parkedByUserId || null;
          baseUpdates.parkedByName = resolvedValetName;
          baseUpdates.parkedByPhone = resolvedValetPhone;
        }

        if (!arePhotosLocked) {
          baseUpdates.damagePhotos = hasPhotos ? cleanedPhotos : null;
          if (photoExpiresAt) {
            baseUpdates.photoExpiresAt = photoExpiresAt;
          }
          baseUpdates.damageNotes = damageNotes.trim() || null;
          baseUpdates.photosLocked = true;
          baseUpdates.photosLockedAt = now;
        }

        await update(ref(db, `tickets/${editingTicket.id}`), baseUpdates);
        onClose();
      } else {
        const ticketId = targetTicketId;
        const ticketPayload = {
          venueId: venueId,
          plateKey: normalizedPlate,
          guestPhone: fullPhone,
          roomNumber: cleanRoom || null,
          guestName: cleanGuestName || null,
          noQrMode: Boolean(formData.noQrMode),
          customerId: formData.customerId || null,
          carId: formData.carId || null,
          vipCode: formData.vipCode || null,
          isVipMember: Boolean(formData.isVipMember),
          vehicle: { make: formData.make, model: formData.model, color: formData.color, licensePlate: normalizedPlate },
          parkingSpot: formData.spot,
          keyHook: cleanedHook,
          damagePhotos: hasPhotos ? cleanedPhotos : null,
          damageNotes: damageNotes.trim() || null,
          photosLocked: true,
          photosLockedAt: now,
          status: 'parked',
          parkedByUserId: auth.currentUser?.uid || null,
          parkedByName: resolvedValetName,
          parkedByPhone: resolvedValetPhone,
          timestamps: { created: now, parkedAt: now, requestedAt: null, retrievedAt: null }
        };
        if (photoExpiresAt) {
          ticketPayload.photoExpiresAt = photoExpiresAt;
        }
        await set(ref(db, `tickets/${ticketId}`), ticketPayload);

        if (formData.customerId || prefillVipData || formData.noQrMode) {
          onClose();
        } else {
          const vehicleTitle = `${formData.make || ''} ${formData.model || ''}`.trim();
          setNewlyCreatedTicket({
            id: ticketId,
            guestPhone: fullPhone,
            vehicleLabel: vehicleTitle && normalizedPlate
              ? `${vehicleTitle} • ${normalizedPlate}`
              : (normalizedPlate || vehicleTitle)
          });
        }
      }
    } catch (err) {
      console.error('Failed to save arrival ticket:', err);
      setErrorMsg(err?.message || 'Could not park vehicle. Please try again.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  const isWidePicker = isMapOpen || isHookPickerOpen;

  return (
    <div className="modal-overlay">
      <div className="vibrant-card animate-scale-in" style={{ width: '94%', maxWidth: isWidePicker ? '850px' : '420px', padding: '24px 20px', maxHeight: '90vh', overflowY: 'auto', transition: 'max-width 0.4s cubic-bezier(0.16, 1, 0.3, 1)' }}>

        {newlyCreatedTicket ? (
          <div className="animate-slide-up">
            <TicketHandoffCard
              ticketId={typeof newlyCreatedTicket === 'string' ? newlyCreatedTicket : newlyCreatedTicket.id}
              baseDomain={currentDomain}
              guestPhone={typeof newlyCreatedTicket === 'object' ? newlyCreatedTicket.guestPhone : ''}
              badgeLabel={t('handoffWalkInBadge')}
              title={t('ticketActive')}
              subtitle={t('handoffWalkInDesc')}
              vehicleLabel={typeof newlyCreatedTicket === 'object' ? newlyCreatedTicket.vehicleLabel : ''}
              qrSize={210}
              onClose={onClose}
              closeLabel={t('returnToDashboard')}
            />
          </div>
        ) : isMapOpen ? (
          <div className="animate-slide-up" style={{ textAlign: isRtl ? 'right' : 'left' }}>
            <h2 className="heading-brand inline-icon-row" style={{ color: 'var(--text-main)', fontSize: '1.5rem', marginBottom: '8px' }}>
              <MapPin size={22} strokeWidth={2.4} color="var(--accent-green)" />
              <span>{t('selectParkingSpot')}</span>
            </h2>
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
            <button onClick={() => setIsMapOpen(false)} className="btn-outline" style={{ width: '100%', marginTop: '24px' }}>{t('cancelSelection')}</button>
          </div>
        ) : isHookPickerOpen ? (
          <div className="animate-slide-up" style={{ textAlign: isRtl ? 'right' : 'left' }}>
            <h2 className="heading-brand inline-icon-row" style={{ color: 'var(--text-main)', fontSize: '1.5rem', marginBottom: '4px' }}>
              <KeyRound size={22} strokeWidth={2.4} color="var(--accent-green)" />
              <span>{t('selectKeyHook')}</span>
            </h2>
            <p style={{ margin: '0 0 12px 0', color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: 500 }}>
              {t('selectKeyHookDesc')}
            </p>
            <div className="parking-map" style={{ maxHeight: '58vh' }}>
              {Array.from({ length: TOTAL_KEY_HOOKS }, (_, idx) => String(idx + 1)).map(hook => {
                const isOccupied = occupiedKeyHooks.includes(hook) && hook !== formData.keyHook;
                const isSelected = formData.keyHook === hook;
                return (
                  <div
                    key={hook}
                    className={`spot-box ${isOccupied ? 'spot-occupied' : 'spot-empty'}`}
                    style={isSelected ? { background: '#0f172a', color: '#34d399', borderColor: '#34d399' } : {}}
                    onClick={() => {
                      if (!isOccupied) {
                        setFormData({ ...formData, keyHook: hook });
                        setIsHookPickerOpen(false);
                      }
                    }}
                  >
                    #{hook}
                  </div>
                );
              })}
            </div>
            <button onClick={() => setIsHookPickerOpen(false)} className="btn-outline" style={{ width: '100%', marginTop: '24px' }}>{t('cancelSelection')}</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="animate-slide-up">
            <h2 className="heading-brand inline-icon-row" style={{ color: 'var(--text-main)', fontSize: '1.45rem', marginBottom: '16px', justifyContent: 'center' }}>
              {editingTicket && editingTicket.id !== 'new' ? (
                <span>{lockDetails ? t('changeSpotAndHook') : t('editDetails')}</span>
              ) : prefillVipData ? (
                prefillVipData.isVipMember ? (
                  <><Crown size={22} strokeWidth={2.4} color="#f59e0b" /><span>{t('vipPassScanned')}</span></>
                ) : (
                  <><Zap size={22} strokeWidth={2.4} color="var(--accent-green)" /><span>{t('guestPassScanned')}</span></>
                )
              ) : (
                <span>{t('logArrival')}</span>
              )}
            </h2>

            {prefillVipData && (
              <div
                className="inline-icon-row"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  justifyContent: 'center',
                  background: prefillVipData.isVipMember ? '#fef3c7' : '#ecfdf5',
                  color: prefillVipData.isVipMember ? '#b45309' : '#065f46',
                  padding: '10px 12px', borderRadius: '10px', marginBottom: '14px', fontWeight: 700, fontSize: '0.84rem',
                  border: prefillVipData.isVipMember ? '1px solid #f59e0b' : '1px solid #a7f3d0'
                }}
              >
                {prefillVipData.isVipMember ? <Crown size={15} strokeWidth={2.4} /> : <Check size={15} strokeWidth={2.6} />}
                <span>{t('autoFilledFromGarage', { owner: prefillVipData.ownerName || 'Guest' })}</span>
              </div>
            )}

            {errorMsg && (
              <div className="inline-icon-row" style={{ width: '100%', boxSizing: 'border-box', justifyContent: 'center', background: '#fef2f2', color: 'var(--danger-red)', padding: '12px', borderRadius: '10px', marginBottom: '16px', fontSize: '0.9rem', fontWeight: 600, border: '1.5px solid #fecaca' }}>
                <AlertTriangle size={16} strokeWidth={2.4} />
                <span>{errorMsg}</span>
              </div>
            )}

            {lockDetails ? (
              <>
                <div style={{ background: 'var(--bg-color)', border: '1.5px solid var(--card-border)', borderRadius: '14px', padding: '16px', marginBottom: '14px', textAlign: isRtl ? 'right' : 'left' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <span className="plate-pill" style={{ fontSize: '0.95rem', padding: '4px 10px' }}>{formData.plate}</span>
                    <span className="inline-icon-row" style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      <Lock size={13} strokeWidth={2.4} />
                      <span>{t('verifiedDetails')}</span>
                    </span>
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {formData.make} {formData.model}
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '4px' }}>
                    {formData.color} • {formData.countryCode} {formData.phone}
                  </div>
                </div>

                {isHotel && (
                  <input
                    type="text"
                    maxLength={30}
                    placeholder={t('roomNumberPlaceholder')}
                    className="vibrant-input"
                    style={{ marginBottom: '14px', fontWeight: 700 }}
                    value={formData.roomNumber}
                    onChange={(e) => setFormData({ ...formData, roomNumber: e.target.value })}
                    autoComplete="off"
                  />
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '20px' }}>
                  <button
                    type="button"
                    onClick={() => setIsMapOpen(true)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                      padding: '12px 10px', borderRadius: '10px', fontSize: '0.94rem', fontWeight: 800, cursor: 'pointer', fontFamily: 'var(--font-ui)',
                      color: formData.spot ? 'var(--accent-green)' : 'var(--danger-red)',
                      border: formData.spot ? '2px solid var(--accent-green)' : '2px dashed var(--danger-red)',
                      background: formData.spot ? '#ecfdf5' : '#fef2f2'
                    }}
                  >
                    <MapPin size={15} strokeWidth={2.4} />
                    <span>{formData.spot ? `${t('spot')}: ${formData.spot}` : t('selectSpot')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHookPickerOpen(true)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                      padding: '12px 10px', borderRadius: '10px', fontSize: '0.94rem', fontWeight: 800, cursor: 'pointer', fontFamily: 'var(--font-ui)',
                      color: '#34d399',
                      border: '2px solid #334155',
                      background: '#0f172a'
                    }}
                  >
                    <KeyRound size={15} strokeWidth={2.4} />
                    <span>{formData.keyHook ? `${t('hook')} #${formData.keyHook}` : t('pickHook')}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <input
                  placeholder={t('licensePlate')}
                  className="vibrant-input"
                  style={{ marginBottom: '12px', textTransform: 'uppercase', borderColor: 'var(--warning-yellow)', fontWeight: 700 }}
                  value={formData.plate}
                  onChange={e => setFormData({ ...formData, plate: e.target.value })}
                  autoComplete="off"
                />

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <Autocomplete options={availableMakes} value={formData.make} onChange={(val) => setFormData({ ...formData, make: val, model: '' })} placeholder={t('makeShort')} isObject={false} />
                  <Autocomplete options={availableModels} value={formData.model} onChange={(val) => setFormData({ ...formData, model: val })} placeholder={t('modelShort')} isObject={false} />
                </div>

                <input placeholder={t('colorShort')} className="vibrant-input" style={{ marginBottom: '12px' }} value={formData.color} onChange={e => setFormData({ ...formData, color: e.target.value })} autoComplete="off" />

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <button
                    type="button"
                    onClick={() => setIsMapOpen(true)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                      padding: '11px 10px', borderRadius: '10px', fontSize: '0.92rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-ui)',
                      background: 'var(--bg-color)',
                      color: formData.spot ? 'var(--accent-green)' : 'var(--danger-red)',
                      border: formData.spot ? '1.5px solid var(--accent-green)' : '1.5px dashed var(--danger-red)'
                    }}
                  >
                    <MapPin size={15} strokeWidth={2.3} />
                    <span>{formData.spot || t('selectSpot')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHookPickerOpen(true)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                      padding: '11px 10px', borderRadius: '10px', fontSize: '0.92rem', fontWeight: 800, cursor: 'pointer', fontFamily: 'var(--font-ui)',
                      color: '#34d399', background: '#0f172a', border: '1.5px solid #334155'
                    }}
                  >
                    <KeyRound size={15} strokeWidth={2.3} />
                    <span>{formData.keyHook ? `${t('hook')} #${formData.keyHook}` : t('pickHook')}</span>
                  </button>
                </div>

                {/* No-QR / Room Mode Toggle */}
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    background: formData.noQrMode ? 'rgba(139, 92, 246, 0.12)' : 'var(--bg-color)',
                    border: formData.noQrMode ? '1.5px solid rgba(139, 92, 246, 0.5)' : '1.5px solid var(--card-border)',
                    marginBottom: '12px',
                    cursor: 'pointer',
                    textAlign: isRtl ? 'right' : 'left'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(formData.noQrMode)}
                    onChange={(e) => setFormData({ ...formData, noQrMode: e.target.checked })}
                    style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: '#8b5cf6', flexShrink: 0 }}
                  />
                  <div>
                    <div className="inline-icon-row" style={{ fontSize: '0.82rem', fontWeight: 800, color: formData.noQrMode ? '#8b5cf6' : 'var(--text-main)' }}>
                      <Building2 size={14} strokeWidth={2.3} />
                      <span>{t('noQrModeToggle')}</span>
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontWeight: 500, marginTop: '2px', lineHeight: 1.35 }}>
                      {t('noQrModeDesc')}
                    </div>
                  </div>
                </label>

                {/* Guest Name & Hotel Room # */}
                {(isHotel || formData.noQrMode) && (
                  <div style={{ display: 'grid', gridTemplateColumns: isHotel ? '1fr 1fr' : '1fr', gap: '10px', marginBottom: '12px' }}>
                    <input
                      type="text"
                      maxLength={80}
                      placeholder={t('guestNamePlaceholder')}
                      className="vibrant-input"
                      style={{ marginBottom: 0 }}
                      value={formData.guestName}
                      onChange={(e) => setFormData({ ...formData, guestName: e.target.value })}
                      autoComplete="off"
                    />
                    {isHotel && (
                      <input
                        type="text"
                        maxLength={30}
                        placeholder={t('roomNumberPlaceholder')}
                        className="vibrant-input"
                        style={{ marginBottom: 0, fontWeight: 700 }}
                        value={formData.roomNumber}
                        onChange={(e) => setFormData({ ...formData, roomNumber: e.target.value })}
                        autoComplete="off"
                      />
                    )}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '12px', alignItems: 'start', marginBottom: '8px' }} dir="ltr">
                  <Autocomplete
                    options={COUNTRY_CODES}
                    value={formData.countryCode}
                    onChange={(val) => setFormData({ ...formData, countryCode: val })}
                    placeholder={t('code')}
                    isObject={true}
                    prefix="+"
                    dropUp={true}
                    style={{ marginBottom: 0 }}
                  />
                  <input
                    type="tel"
                    placeholder={formData.noQrMode ? `${t('guestPhone')} (${t('optional') || 'Optional'})` : t('guestPhone')}
                    className="vibrant-input"
                    style={{ marginBottom: '12px', textAlign: isRtl ? 'right' : 'left' }}
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    autoComplete="off"
                  />
                </div>
              </>
            )}

            <div style={{ background: 'var(--bg-color)', border: `1.5px solid ${arePhotosLocked ? 'rgba(245, 158, 11, 0.5)' : 'var(--card-border)'}`, borderRadius: '14px', padding: '12px', marginBottom: '16px', textAlign: isRtl ? 'right' : 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                <span className="inline-icon-row" style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-main)' }}>
                  <ShieldCheck size={15} strokeWidth={2.4} color="var(--accent-green)" />
                  <span>{t('arrivalDamageShield')}</span>
                </span>
                {arePhotosLocked ? (
                  <span className="inline-icon-row" style={{ fontSize: '0.72rem', fontWeight: 800, color: '#b45309', background: '#fef3c7', padding: '2px 8px', borderRadius: '999px' }}>
                    <Lock size={11} strokeWidth={2.5} />
                    <span>{t('photosLockedBadge')}</span>
                  </span>
                ) : (
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--accent-green)' }}>
                    {t('photosCount', { count: Object.values(damagePhotos).filter(Boolean).length })}
                  </span>
                )}
              </div>

              {arePhotosLocked && (
                <p style={{ margin: '0 0 10px 0', fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600, lineHeight: 1.4 }}>
                  {t('photosLockedNote')}
                </p>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
                {damageAngles.map(({ key, label }) => {
                  const preview = getPhotoPreviewSrc(damagePhotos[key]);
                  const isCompressing = Boolean(compressingAngles[key]);
                  if (arePhotosLocked) {
                    return (
                      <div
                        key={key}
                        style={{
                          position: 'relative',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          height: '76px',
                          borderRadius: '10px',
                          border: preview ? '1.5px solid var(--accent-green)' : '1.5px solid var(--card-border)',
                          background: preview ? '#0f172a' : 'var(--card-bg)',
                          overflow: 'hidden',
                          opacity: preview ? 1 : 0.65
                        }}
                      >
                        {preview ? (
                          <>
                            <ArrivalPhotoImage
                              src={preview}
                              ticket={editingTicket}
                              alt={label}
                              variant="tile"
                              surface="dark"
                              style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.9 }}
                            />
                            <span className="inline-icon-row" style={{ position: 'absolute', bottom: '4px', insetInlineStart: '6px', background: 'rgba(15,23,42,0.88)', color: '#fff', fontSize: '0.68rem', fontWeight: 800, padding: '2px 6px', borderRadius: '6px' }}>
                              <Lock size={10} strokeWidth={2.6} color="#fbbf24" />
                              <span>{label}</span>
                            </span>
                          </>
                        ) : (
                          <>
                            <Lock size={15} strokeWidth={2.2} color="var(--text-muted)" />
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', marginTop: '4px' }}>
                              {label} • {t('photoNotCaptured')}
                            </span>
                          </>
                        )}
                      </div>
                    );
                  }

                  return (
                    <label
                      key={key}
                      style={{
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '76px',
                        borderRadius: '10px',
                        border: preview ? '1.5px solid var(--accent-green)' : '1.5px dashed var(--card-border)',
                        background: preview ? '#0f172a' : 'var(--card-bg)',
                        cursor: isSubmitting || isCompressing ? 'wait' : 'pointer',
                        overflow: 'hidden',
                        opacity: isSubmitting ? 0.72 : 1
                      }}
                    >
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        disabled={isSubmitting || isCompressing}
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          handlePhotoUpload(key, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      {isCompressing ? (
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent-green)' }}>
                          {t('compressingPhoto')}
                        </span>
                      ) : preview ? (
                        <>
                          <img src={preview} alt={label} style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }} />
                          <span className="inline-icon-row" style={{ position: 'absolute', bottom: '4px', insetInlineStart: '6px', background: 'rgba(15,23,42,0.85)', color: '#fff', fontSize: '0.68rem', fontWeight: 800, padding: '2px 6px', borderRadius: '6px' }}>
                            <Check size={11} strokeWidth={3} color="#34d399" />
                            <span>{label}</span>
                          </span>
                        </>
                      ) : (
                        <>
                          <Camera size={18} strokeWidth={2} color="var(--text-muted)" />
                          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', marginTop: '4px' }}>{label}</span>
                        </>
                      )}
                    </label>
                  );
                })}
              </div>

              <input
                type="text"
                placeholder={t('damageNotesPlaceholder')}
                className="vibrant-input"
                style={{ marginBottom: 0, padding: '8px 12px', fontSize: '0.84rem', opacity: arePhotosLocked ? 0.75 : 1 }}
                value={damageNotes}
                disabled={arePhotosLocked}
                onChange={(e) => !arePhotosLocked && setDamageNotes(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="submit"
                className="btn-green"
                disabled={isSubmitting || isCompressingAny}
                aria-busy={isSubmitting || isCompressingAny ? 'true' : 'false'}
                style={{
                  flex: 2,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  opacity: isSubmitting || isCompressingAny ? 0.78 : 1,
                  cursor: isSubmitting || isCompressingAny ? 'wait' : 'pointer'
                }}
              >
                {(isSubmitting || isCompressingAny) && (
                  <span
                    aria-hidden="true"
                    style={{
                      width: '15px',
                      height: '15px',
                      borderRadius: '50%',
                      border: '2px solid rgba(255, 255, 255, 0.35)',
                      borderTopColor: '#ffffff',
                      animation: 'tbSpinnerRotate 0.7s linear infinite',
                      flexShrink: 0,
                      boxSizing: 'border-box'
                    }}
                  />
                )}
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {uploadProgress
                    ? t('uploadingPhotos', uploadProgress)
                    : isCompressingAny
                      ? t('compressingPhoto')
                      : editingTicket && editingTicket.id !== 'new'
                        ? (lockDetails ? t('updateSpotAndHook') : t('saveUpdate'))
                        : (prefillVipData || formData.customerId || formData.noQrMode) ? t('parkVehicle') : t('generateTicket')}
                </span>
              </button>
              <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-outline" style={{ flex: 1 }}>
                {t('cancel')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}