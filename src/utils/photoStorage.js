import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';

export const PHOTO_RETENTION_DAYS = 14;
export const PHOTO_RETENTION_MS = PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const VALID_PHOTO_ANGLES = ['front', 'back', 'left', 'right'];
export const MAX_PHOTO_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB (matches storage.rules)

const VENUE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const TICKET_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DEFAULT_MAX_DIMENSION = 1280;
const DEFAULT_JPEG_QUALITY = 0.78;
const DEFAULT_UPLOAD_TIMEOUT_MS = 25000;
const MAX_UPLOAD_ATTEMPTS = 2;

const inFlightUploads = new Map();

export function isLegacyDataPhotoUrl(src) {
  return typeof src === 'string' && src.trim().toLowerCase().startsWith('data:image/');
}

export function isStoragePhotoUrl(src) {
  return typeof src === 'string' && /^https?:\/\//i.test(src.trim());
}

export function getPhotoExpiresAt(ticket) {
  if (!ticket || typeof ticket !== 'object') return null;
  if (typeof ticket.photoExpiresAt === 'number' && Number.isFinite(ticket.photoExpiresAt) && ticket.photoExpiresAt > 0) {
    return ticket.photoExpiresAt;
  }
  const baseTs =
    ticket.photosLockedAt ||
    ticket.timestamps?.parkedAt ||
    ticket.timestamps?.created ||
    0;
  return baseTs > 0 ? baseTs + PHOTO_RETENTION_MS : null;
}

export function isPhotoUrlExpired(ticket, src, now = Date.now()) {
  if (!src || typeof src !== 'string') return false;
  // Legacy inline base64 strings stored in RTDB do not 404 from Cloud Storage lifecycle
  if (isLegacyDataPhotoUrl(src)) return false;
  if (!isStoragePhotoUrl(src)) return false;
  const expiresAt = getPhotoExpiresAt(ticket);
  return Boolean(expiresAt && now >= expiresAt);
}

export function getPhotoDaysRemaining(ticket, now = Date.now()) {
  if (!ticket || typeof ticket !== 'object') return null;
  const photos = ticket.damagePhotos && typeof ticket.damagePhotos === 'object'
    ? Object.values(ticket.damagePhotos).filter(Boolean)
    : [];
  const hasStorageUrl = photos.some((src) => isStoragePhotoUrl(src));

  let expiresAt;
  if (typeof ticket.photoExpiresAt === 'number' && Number.isFinite(ticket.photoExpiresAt) && ticket.photoExpiresAt > 0) {
    expiresAt = ticket.photoExpiresAt;
  } else if (hasStorageUrl) {
    expiresAt = getPhotoExpiresAt(ticket);
  } else {
    const refTime = ticket.timestamps?.retrievedAt || ticket.timestamps?.parkedAt || ticket.timestamps?.created || 0;
    expiresAt = refTime > 0 ? refTime + PHOTO_RETENTION_MS : null;
  }

  if (!expiresAt) return null;
  return Math.ceil((expiresAt - now) / (24 * 60 * 60 * 1000));
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not encode JPEG photo.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Resize and compress a File, Blob, or data:image/ URL into a JPEG Blob.
 * Uses URL.createObjectURL for File/Blob inputs and revokes it in finally
 * to prevent memory spikes on iOS/Android WebViews.
 */
export async function compressArrivalPhoto(
  fileOrDataUrl,
  { maxDimension = DEFAULT_MAX_DIMENSION, quality = DEFAULT_JPEG_QUALITY } = {}
) {
  if (!fileOrDataUrl) {
    throw new Error('No photo provided.');
  }

  let objectUrl = null;
  let imgSrc;

  if (typeof fileOrDataUrl === 'string') {
    imgSrc = fileOrDataUrl;
  } else if (fileOrDataUrl instanceof Blob) {
    objectUrl = URL.createObjectURL(fileOrDataUrl);
    imgSrc = objectUrl;
  } else {
    throw new Error('Unsupported photo input.');
  }

  const canvas = document.createElement('canvas');
  try {
    const img = await loadImageElement(imgSrc);
    const naturalW = img.naturalWidth || img.width || 1;
    const naturalH = img.naturalHeight || img.height || 1;
    const longestEdge = Math.max(naturalW, naturalH);
    const scale = longestEdge > maxDimension ? maxDimension / longestEdge : 1;

    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is unavailable in this browser.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let blob = await canvasToJpegBlob(canvas, quality);

    // Ensure the compressed JPEG always stays comfortably below the 2 MB Storage rule
    if (blob.size > 1.85 * 1024 * 1024) {
      blob = await canvasToJpegBlob(canvas, 0.62);
    }
    if (blob.size > MAX_PHOTO_UPLOAD_BYTES) {
      blob = await canvasToJpegBlob(canvas, 0.48);
    }
    if (blob.size > MAX_PHOTO_UPLOAD_BYTES) {
      throw new Error('Compressed photo exceeds the 2 MB limit.');
    }

    return {
      blob,
      mimeType: 'image/jpeg',
      width: targetW,
      height: targetH,
      sizeBytes: blob.size
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function withTimeout(promise, timeoutMs, message) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error(message || 'Photo upload timed out.');
      err.code = 'photo/timeout';
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

function isRetryableUploadError(err) {
  const code = String(err?.code || '');
  if (
    code === 'photo/offline' ||
    code === 'storage/canceled' ||
    code === 'storage/invalid-argument' ||
    code === 'storage/quota-exceeded' ||
    code === 'storage/unauthenticated'
  ) {
    return false;
  }
  return (
    code === 'photo/timeout' ||
    code === 'storage/retry-limit-exceeded' ||
    code === 'storage/unknown' ||
    code === 'storage/server-file-wrong-size' ||
    code === ''
  );
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Upload a single arrival photo to:
 *   arrival-photos/{venueId}/{ticketId}/{angle}.jpg
 *
 * Includes:
 * - Path & angle validation matching storage.rules
 * - Offline detection
 * - Double-upload deduplication per venueId/ticketId/angle
 * - Timeout + retry for transient network issues
 * - Write-once recovery: if a retry hits `storage/unauthorized` because the object
 *   was already created before `getDownloadURL` returned, falls back to `getDownloadURL`.
 */
export async function uploadArrivalPhoto({
  venueId,
  ticketId,
  angle,
  fileOrDataUrl,
  precompressed = false,
  timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS
}) {
  const cleanVenueId = String(venueId || '').trim();
  const cleanTicketId = String(ticketId || '').trim();
  const cleanAngle = String(angle || '').trim().toLowerCase();

  if (!VENUE_ID_RE.test(cleanVenueId)) {
    throw new Error('Invalid venue ID for arrival photo upload.');
  }
  if (!TICKET_ID_RE.test(cleanTicketId)) {
    throw new Error('Invalid ticket ID for arrival photo upload.');
  }
  if (!VALID_PHOTO_ANGLES.includes(cleanAngle)) {
    throw new Error(`Invalid arrival photo angle: ${cleanAngle}`);
  }

  // Already uploaded to Cloud Storage — idempotent no-op
  if (isStoragePhotoUrl(fileOrDataUrl)) {
    return fileOrDataUrl.trim();
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const offlineErr = new Error('You appear to be offline. Reconnect to upload arrival photos.');
    offlineErr.code = 'photo/offline';
    throw offlineErr;
  }

  const uploadPath = `arrival-photos/${cleanVenueId}/${cleanTicketId}/${cleanAngle}.jpg`;
  if (inFlightUploads.has(uploadPath)) {
    return inFlightUploads.get(uploadPath);
  }

  const task = (async () => {
    let uploadBlob;
    if (
      precompressed &&
      fileOrDataUrl instanceof Blob &&
      fileOrDataUrl.type === 'image/jpeg' &&
      fileOrDataUrl.size > 0 &&
      fileOrDataUrl.size <= MAX_PHOTO_UPLOAD_BYTES
    ) {
      uploadBlob = fileOrDataUrl;
    } else {
      const compressed = await compressArrivalPhoto(fileOrDataUrl);
      uploadBlob = compressed.blob;
    }

    const targetRef = storageRef(storage, uploadPath);
    const metadata = {
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=86400'
    };

    let lastError = null;
    for (let attempt = 1; attempt <= MAX_UPLOAD_ATTEMPTS; attempt += 1) {
      try {
        await withTimeout(
          uploadBytes(targetRef, uploadBlob, metadata),
          timeoutMs,
          'Photo upload timed out. Please try again.'
        );
        const downloadUrl = await withTimeout(
          getDownloadURL(targetRef),
          timeoutMs,
          'Could not finalize photo link. Please try again.'
        );
        return downloadUrl;
      } catch (err) {
        // Under write-once storage.rules (allow create; allow update: if false),
        // a retry after a transient network drop can receive storage/unauthorized
        // if the first attempt actually committed the file server-side.
        if (err?.code === 'storage/unauthorized') {
          try {
            const existingUrl = await withTimeout(
              getDownloadURL(targetRef),
              timeoutMs,
              'Could not verify uploaded photo.'
            );
            if (existingUrl) return existingUrl;
          } catch {
            // Fall through and surface the original unauthorized error
          }
        }

        lastError = err;
        if (attempt < MAX_UPLOAD_ATTEMPTS && isRetryableUploadError(err)) {
          await wait(1200 * attempt);
          continue;
        }
        throw err;
      }
    }

    throw lastError || new Error('Photo upload failed.');
  })().finally(() => {
    inFlightUploads.delete(uploadPath);
  });

  inFlightUploads.set(uploadPath, task);
  return task;
}

/**
 * Download an arrival photo cleanly for both legacy data: URLs and cross-origin
 * Firebase Storage https:// URLs (with safe new-tab fallback if CORS blocks fetch).
 */
export async function downloadArrivalPhoto(src, fileName = 'arrival_photo.jpg') {
  if (!src || typeof src !== 'string') return;

  if (isLegacyDataPhotoUrl(src)) {
    const a = document.createElement('a');
    a.href = src;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  try {
    const response = await fetch(src, { mode: 'cors' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    }
  } catch {
    window.open(src, '_blank', 'noopener,noreferrer');
  }
}
