import { Lock, Crown, Check, Sparkles } from 'lucide-react';
import { getPlanById, getLocalizedPlan } from '../../config/planConfig';
import { BRAND_CONFIG } from '../../config/brandConfig';
import { useLanguage } from '../../context/LanguageContext';

export default function PlanGateCard({
  currentPlanId,
  requiredPlanId,
  featureTitle,
  featureDescription,
  highlights = []
}) {
  const { t, lang } = useLanguage();
  const currentPlan = getLocalizedPlan(getPlanById(currentPlanId), lang);
  const requiredPlan = getLocalizedPlan(getPlanById(requiredPlanId), lang);

  return (
    <div
      className="editor-card animate-scale-in"
      style={{
        maxWidth: '680px',
        margin: '16px auto',
        padding: '32px 28px',
        textAlign: 'center',
        border: '1.5px dashed var(--card-border)'
      }}
    >
      <div
        style={{
          width: '56px',
          height: '56px',
          borderRadius: '16px',
          margin: '0 auto 16px auto',
          background: 'rgba(16, 185, 129, 0.12)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          color: 'var(--accent-green)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <Lock size={24} strokeWidth={2.2} />
      </div>

      <div style={{ marginBottom: '10px' }}>
        <span
          className="inline-icon-row"
          style={{
            background: 'rgba(245, 158, 11, 0.14)',
            color: '#d97706',
            padding: '4px 12px',
            borderRadius: '999px',
            fontSize: '0.72rem',
            fontWeight: 900,
            letterSpacing: '0.8px',
            textTransform: 'uppercase'
          }}
        >
          <Crown size={12} />
          <span>
            {t('planGateBadge', {
              plan: requiredPlan.name,
              price: requiredPlan.price,
              period: requiredPlan.period
            })}
          </span>
        </span>
      </div>

      <h3 style={{ margin: '0 0 8px 0', fontSize: '1.45rem', fontWeight: 900, color: 'var(--text-main)' }}>
        {featureTitle}
      </h3>
      <p
        style={{
          margin: '0 auto 20px auto',
          maxWidth: '500px',
          color: 'var(--text-muted)',
          fontSize: '0.94rem',
          lineHeight: 1.55,
          fontWeight: 500
        }}
      >
        {featureDescription}
      </p>

      {highlights.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '8px',
            textAlign: 'start',
            background: 'var(--bg-color)',
            border: '1px solid var(--card-border)',
            borderRadius: '14px',
            padding: '14px 16px',
            marginBottom: '22px'
          }}
        >
          {highlights.map((item, idx) => (
            <div key={idx} className="inline-icon-row" style={{ fontSize: '0.83rem', fontWeight: 700, color: 'var(--text-main)' }}>
              <Check size={14} color="var(--accent-green)" style={{ flexShrink: 0 }} />
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          fontSize: '0.82rem',
          color: 'var(--text-muted)',
          fontWeight: 600,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: '6px'
        }}
      >
        <Sparkles size={14} color="var(--accent-green)" />
        <span>
          {t('planGateCurrent', {
            current: currentPlan.name,
            app: BRAND_CONFIG.appName,
            required: requiredPlan.name
          })}
        </span>
      </div>
    </div>
  );
}