import { useState, useRef, useEffect } from 'react';
import {
  Check,
  Copy,
  Link2,
  Loader2,
  MessageCircle,
  QrCode,
  Share2,
  ShieldCheck
} from 'lucide-react';
import LocalQrCode from './LocalQrCode';
import { useLanguage } from '../../context/LanguageContext';
import { buildTicketShareUrl, copyTextSafely } from '../../utils/ticketLookup';

/**
 * Tapbring Dark-Luxury walk-in & recovery ticket handoff card.
 * Renders an offline-capable local QR code, selectable ticket ID, and >=44x44px
 * Copy Code / Copy Link / Share / WhatsApp handoff actions with EN/HE/AR RTL parity.
 */
export default function TicketHandoffCard({
  ticketId,
  baseDomain,
  guestPhone = '',
  title,
  subtitle,
  badgeLabel,
  vehicleLabel = '',
  qrSize = 210,
  compact = false,
  onClose,
  closeLabel
}) {
  const { t, dir } = useLanguage();
  const [feedback, setFeedback] = useState({ type: null, error: false });
  const [sharing, setSharing] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const cleanId = String(ticketId || '').trim();
  const shareUrl = buildTicketShareUrl(cleanId, baseDomain);
  const cleanPhoneDigits = String(guestPhone || '').replace(/\D/g, '');
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const whatsappMessage = t('handoffShareMessage', { url: shareUrl });
  const whatsappHref = cleanPhoneDigits
    ? `https://wa.me/${cleanPhoneDigits}?text=${encodeURIComponent(whatsappMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const showTransientFeedback = (type, error = false) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setFeedback({ type, error });
    timerRef.current = setTimeout(() => {
      setFeedback({ type: null, error: false });
    }, 2400);
  };

  const handleCopyCode = async () => {
    const ok = await copyTextSafely(cleanId);
    showTransientFeedback('code', !ok);
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(shareUrl);
    showTransientFeedback('link', !ok);
  };

  const handleNativeShare = async () => {
    if (!canNativeShare || sharing || !shareUrl) return;
    setSharing(true);
    try {
      await navigator.share({
        title: t('handoffShareTitle'),
        text: t('handoffShareText'),
        url: shareUrl
      });
      showTransientFeedback('share', false);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        const ok = await copyTextSafely(shareUrl);
        showTransientFeedback('link', !ok);
      }
    } finally {
      setSharing(false);
    }
  };

  if (!cleanId) return null;

  return (
    <div
      dir={dir}
      style={{
        background: '#0F172A',
        color: '#F8FAFC',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: compact ? '16px' : '20px',
        paddingBlock: compact ? '16px' : '22px',
        paddingInline: compact ? '16px' : '20px',
        boxShadow: compact
          ? '0 10px 28px rgba(7, 13, 25, 0.35)'
          : '0 22px 54px rgba(7, 13, 25, 0.55)',
        textAlign: 'center',
        fontFamily: 'var(--font-ui)',
        boxSizing: 'border-box',
        width: '100%'
      }}
    >
      {/* Header Badge & Copy */}
      {badgeLabel && (
        <div style={{ marginBottom: '10px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              paddingBlock: '5px',
              paddingInline: '11px',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.32)',
              color: '#6EE7B7',
              fontSize: '0.72rem',
              fontWeight: 800,
              letterSpacing: '0.05em',
              textTransform: 'uppercase'
            }}
          >
            <QrCode size={13} strokeWidth={2.4} aria-hidden="true" />
            <span>{badgeLabel}</span>
          </span>
        </div>
      )}

      {title && (
        <h2
          style={{
            margin: '0 0 6px 0',
            fontSize: compact ? '1.1rem' : '1.38rem',
            fontWeight: 800,
            color: '#F8FAFC',
            lineHeight: 1.25
          }}
        >
          {title}
        </h2>
      )}

      {subtitle && (
        <p
          style={{
            margin: '0 0 14px 0',
            fontSize: compact ? '0.82rem' : '0.88rem',
            color: '#CBD5E1',
            lineHeight: 1.5,
            fontWeight: 500
          }}
        >
          {subtitle}
        </p>
      )}

      {vehicleLabel && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '14px',
            paddingBlock: '5px',
            paddingInline: '12px',
            borderRadius: '999px',
            background: '#162036',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            color: '#E2E8F0',
            fontSize: '0.8rem',
            fontWeight: 700
          }}
        >
          <ShieldCheck size={14} color="#10B981" strokeWidth={2.4} aria-hidden="true" />
          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{vehicleLabel}</span>
        </div>
      )}

      {/* Local Offline QR Frame */}
      <div
        style={{
          background: '#FFFFFF',
          padding: compact ? '12px' : '16px',
          borderRadius: '16px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 14px auto',
          boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)'
        }}
      >
        <LocalQrCode
          value={shareUrl}
          size={qrSize}
          alt={t('handoffQrAlt')}
        />
      </div>

      {/* Selectable Ticket Code */}
      <div
        style={{
          background: '#162036',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '12px',
          paddingBlock: '10px',
          paddingInline: '12px',
          marginBottom: '14px',
          textAlign: 'start'
        }}
      >
        <div
          style={{
            fontSize: '0.7rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: '#94A3B8',
            marginBottom: '4px'
          }}
        >
          {t('handoffTicketCodeLabel')}
        </div>
        <div
          dir="ltr"
          style={{
            unicodeBidi: 'isolate',
            fontVariantNumeric: 'tabular-nums',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '0.82rem',
            fontWeight: 700,
            color: '#F8FAFC',
            wordBreak: 'break-all',
            userSelect: 'all',
            lineHeight: 1.4
          }}
        >
          {cleanId}
        </div>
      </div>

      {/* Transient Feedback Banner */}
      {feedback.type && (
        <div
          role="status"
          aria-live="polite"
          style={{
            marginBottom: '12px',
            paddingBlock: '8px',
            paddingInline: '12px',
            borderRadius: '10px',
            fontSize: '0.8rem',
            fontWeight: 700,
            background: feedback.error
              ? 'rgba(239, 68, 68, 0.16)'
              : 'rgba(16, 185, 129, 0.16)',
            border: feedback.error
              ? '1px solid rgba(248, 113, 113, 0.35)'
              : '1px solid rgba(52, 211, 153, 0.35)',
            color: feedback.error ? '#FCA5A5' : '#6EE7B7'
          }}
        >
          {feedback.error
            ? t('handoffCopyFailed')
            : feedback.type === 'code'
              ? t('handoffCodeCopied')
              : feedback.type === 'share'
                ? t('handoffShared')
                : t('handoffLinkCopied')}
        </div>
      )}

      {/* Action Buttons Grid (>= 44x44px tap targets) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '10px',
          marginBottom: onClose ? '14px' : 0
        }}
      >
        <button
          type="button"
          onClick={handleCopyLink}
          style={{
            minHeight: '46px',
            paddingBlock: '10px',
            paddingInline: '12px',
            borderRadius: '12px',
            border: 'none',
            background: '#10B981',
            color: '#070D19',
            fontWeight: 800,
            fontSize: '0.84rem',
            fontFamily: 'var(--font-ui)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            transition: 'transform 180ms ease-out, opacity 180ms ease-out'
          }}
        >
          {feedback.type === 'link' && !feedback.error ? (
            <Check size={16} strokeWidth={2.6} aria-hidden="true" />
          ) : (
            <Link2 size={16} strokeWidth={2.4} aria-hidden="true" />
          )}
          <span>{t('handoffCopyLink')}</span>
        </button>

        <button
          type="button"
          onClick={handleCopyCode}
          style={{
            minHeight: '46px',
            paddingBlock: '10px',
            paddingInline: '12px',
            borderRadius: '12px',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            background: '#162036',
            color: '#F8FAFC',
            fontWeight: 700,
            fontSize: '0.84rem',
            fontFamily: 'var(--font-ui)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            transition: 'transform 180ms ease-out, border-color 180ms ease-out'
          }}
        >
          {feedback.type === 'code' && !feedback.error ? (
            <Check size={16} color="#34D399" strokeWidth={2.6} aria-hidden="true" />
          ) : (
            <Copy size={16} strokeWidth={2.2} aria-hidden="true" />
          )}
          <span>{t('handoffCopyCode')}</span>
        </button>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            minHeight: '46px',
            paddingBlock: '10px',
            paddingInline: '12px',
            borderRadius: '12px',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            background: 'rgba(16, 185, 129, 0.12)',
            color: '#6EE7B7',
            fontWeight: 800,
            fontSize: '0.84rem',
            fontFamily: 'var(--font-ui)',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            boxSizing: 'border-box',
            gridColumn: canNativeShare ? 'auto' : '1 / -1',
            transition: 'transform 180ms ease-out, background 180ms ease-out'
          }}
        >
          <MessageCircle size={16} strokeWidth={2.3} aria-hidden="true" />
          <span>{t('handoffWhatsapp')}</span>
        </a>

        {canNativeShare && (
          <button
            type="button"
            disabled={sharing}
            onClick={handleNativeShare}
            style={{
              minHeight: '46px',
              paddingBlock: '10px',
              paddingInline: '12px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              background: '#162036',
              color: '#F8FAFC',
              fontWeight: 700,
              fontSize: '0.84rem',
              fontFamily: 'var(--font-ui)',
              cursor: sharing ? 'wait' : 'pointer',
              opacity: sharing ? 0.75 : 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'transform 180ms ease-out, opacity 180ms ease-out'
            }}
          >
            {sharing ? (
              <Loader2 size={16} strokeWidth={2.4} aria-hidden="true" style={{ animation: 'spin 0.9s linear infinite' }} />
            ) : (
              <Share2 size={16} strokeWidth={2.2} aria-hidden="true" />
            )}
            <span>{t('handoffShare')}</span>
          </button>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          style={{
            width: '100%',
            minHeight: '46px',
            paddingBlock: '11px',
            paddingInline: '16px',
            borderRadius: '12px',
            border: '1px solid rgba(148, 163, 184, 0.28)',
            background: 'rgba(255, 255, 255, 0.05)',
            color: '#E2E8F0',
            fontWeight: 700,
            fontSize: '0.9rem',
            fontFamily: 'var(--font-ui)',
            cursor: 'pointer',
            transition: 'background 180ms ease-out'
          }}
        >
          {closeLabel || t('close')}
        </button>
      )}
    </div>
  );
}
