export default function AppBottomNav({ items, activeId, onChange }) {
  return (
    <nav className="app-bottom-nav" aria-label="App Navigation">
      <div className="app-bottom-nav-inner">
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`app-bottom-nav-btn ${isActive ? 'active' : ''}`}
            >
              <span className="app-bottom-nav-icon-wrap">
                <span className="app-bottom-nav-icon">{item.icon}</span>
                {item.badge ? (
                  <span className="app-bottom-nav-badge">{item.badge}</span>
                ) : null}
              </span>
              <span className="app-bottom-nav-label">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}