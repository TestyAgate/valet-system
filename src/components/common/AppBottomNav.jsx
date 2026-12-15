import { Car, Zap, ReceiptText, MapPin, Plus } from 'lucide-react';

const TAB_ICONS = {
  garage: <Car size={22} strokeWidth={2.1} />,
  live: <Zap size={22} strokeWidth={2.1} />,
  history: <ReceiptText size={22} strokeWidth={2.1} />,
  nearby: <MapPin size={22} strokeWidth={2.1} />
};

export default function AppBottomNav({ items, activeId, onChange, onQuickAction, quickActionOpen = false }) {
  return (
    <nav className="glass-dock-wrapper" aria-label="App Navigation">
      <div className="glass-dock-inner">
        <div className="glass-dock-pill">
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                className={`glass-dock-btn ${isActive ? 'active' : ''}`}
              >
                <span className="glass-dock-icon-wrap">
                  {TAB_ICONS[item.id] || item.icon}
                  {item.badge ? (
                    <span className="glass-dock-badge">{item.badge}</span>
                  ) : null}
                </span>
                <span className="glass-dock-label">{item.label}</span>
              </button>
            );
          })}
        </div>

        {onQuickAction && (
          <button
            type="button"
            onClick={onQuickAction}
            className={`glass-dock-fab ${quickActionOpen ? 'open' : ''}`}
            aria-label="Quick Actions"
          >
            <Plus size={26} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </nav>
  );
}