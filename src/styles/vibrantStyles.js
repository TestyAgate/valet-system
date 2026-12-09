export const vibrantStyles = `
  @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap');

  :root {
    --bg-color: #f4f7f6;
    --card-bg: #ffffff;
    --card-border: #e2e8f0;
    --text-main: #0f172a;
    --text-muted: #64748b;
    
    --accent-green: #10b981;
    --accent-green-hover: #059669;
    --accent-blue: #0ea5e9;
    --accent-blue-hover: #0284c7;
    --danger-red: #ef4444;
    --warning-yellow: #f59e0b;
    --draft-purple: #8b5cf6;
    --dev-black: #0f172a;
    
    --font-ui: 'Outfit', sans-serif;
    
    --shadow-sm: 0 2px 4px rgba(0,0,0,0.05);
    --shadow-md: 0 4px 12px rgba(0,0,0,0.08);
    --shadow-lg: 0 12px 32px rgba(0,0,0,0.12);
    --shadow-btn: 0 4px 14px rgba(16, 185, 129, 0.3);
    --shadow-btn-blue: 0 4px 14px rgba(14, 165, 233, 0.3);
  }

  html, body, #root { margin: 0 !important; padding: 0 !important; width: 100% !important; max-width: 100vw !important; min-height: 100vh; display: block !important; background-color: var(--bg-color) !important; color: var(--text-main) !important; font-family: var(--font-ui); -webkit-font-smoothing: antialiased; overflow-x: clip !important; text-align: left; }
  h1, h2, h3, h4, h5, h6, p { color: inherit; }
  .app-container { min-height: 100vh; width: 100%; display: flex; flex-direction: column; padding: 24px; box-sizing: border-box; }
  .center-wrapper { display: flex; justify-content: center; align-items: center; min-height: calc(100vh - 48px); }
  .dashboard-wrapper { max-width: 1400px; margin: 0 auto; width: 100%; animation: fadeIn 0.4s ease-out; }

  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes scaleIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
  @keyframes scanLaser { 0% { top: 0; } 50% { top: 100%; } 100% { top: 0; } }
  @keyframes floatSlow { 0% { transform: translateY(0px); } 50% { transform: translateY(-8px); } 100% { transform: translateY(0px); } }
  
  .animate-slide-up { animation: slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .animate-scale-in { animation: scaleIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

  .vibrant-card { background: var(--card-bg); border: 1px solid var(--card-border); border-radius: 20px; padding: 32px; width: 100%; max-width: 420px; box-shadow: var(--shadow-lg); text-align: center; position: relative; overflow: hidden; box-sizing: border-box; }
  
  .heading-brand { color: var(--text-main); font-size: 2rem; font-weight: 800; margin: 0 0 8px 0; letter-spacing: -0.5px; }
  .heading-dashboard { color: var(--text-main); font-size: 2.25rem; margin: 0; font-weight: 700; letter-spacing: -1px; }

  .btn-green { background: var(--accent-green); color: #fff; border: none; padding: 12px 20px; border-radius: 10px; font-size: 0.98rem; font-weight: 700; width: 100%; cursor: pointer; transition: all 0.2s; box-shadow: var(--shadow-btn); display: flex; justify-content: center; align-items: center; gap: 8px; font-family: var(--font-ui); white-space: nowrap; }
  .btn-green:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(16, 185, 129, 0.4); background: var(--accent-green-hover); }
  .btn-green:disabled { background: #cbd5e1; color: #64748b; box-shadow: none; cursor: not-allowed; }
  
  .btn-blue { background: var(--accent-blue); color: #fff; border: none; padding: 12px 20px; border-radius: 10px; font-size: 0.98rem; font-weight: 700; width: 100%; cursor: pointer; transition: all 0.2s; box-shadow: var(--shadow-btn-blue); display: flex; justify-content: center; align-items: center; gap: 8px; font-family: var(--font-ui); white-space: nowrap; }
  .btn-blue:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(14, 165, 233, 0.4); background: var(--accent-blue-hover); }

  .btn-purple { background: var(--draft-purple); color: #fff; border: none; padding: 12px 20px; border-radius: 10px; font-size: 0.98rem; font-weight: 700; width: 100%; cursor: pointer; transition: all 0.2s; box-shadow: 0 4px 14px rgba(139, 92, 246, 0.3); font-family: var(--font-ui); white-space: nowrap; }
  .btn-purple:hover { transform: translateY(-2px); filter: brightness(1.1); }
  
  .btn-dev { background: var(--dev-black); color: #fff; border: none; padding: 12px 20px; border-radius: 10px; font-size: 0.98rem; font-weight: 700; width: 100%; cursor: pointer; transition: all 0.2s; box-shadow: var(--shadow-md); font-family: var(--font-ui); white-space: nowrap; }
  .btn-dev:hover { transform: translateY(-2px); filter: brightness(1.2); }

  .btn-action { background: #fee2e2; color: var(--danger-red); border: none; padding: 10px 14px; border-radius: 10px; font-weight: 700; cursor: pointer; transition: all 0.2s; box-shadow: var(--shadow-sm); font-family: var(--font-ui); white-space: nowrap; }
  .btn-action:hover { background: var(--danger-red); color: white; transform: translateY(-1px); box-shadow: var(--shadow-md); }

  .btn-outline { background: #fff; color: var(--text-main); border: 2px solid var(--card-border); padding: 11px 18px; border-radius: 10px; font-size: 0.95rem; font-weight: 700; cursor: pointer; transition: all 0.2s ease; box-shadow: var(--shadow-sm); font-family: var(--font-ui); white-space: nowrap; }
  .btn-outline:hover { background: #f8fafc; border-color: #cbd5e1; box-shadow: var(--shadow-md); transform: translateY(-1px); }
  
  .btn-apple-pay { background: #000; color: #fff; border: none; padding: 12px; border-radius: 10px; width: 100%; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; box-shadow: var(--shadow-md); }
  .btn-apple-pay:hover { background: #222; transform: translateY(-2px); }
  .btn-google-pay { background: #fff; color: #3c4043; border: 1px solid #dadce0; padding: 12px; border-radius: 10px; width: 100%; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; box-shadow: var(--shadow-md); }
  .btn-google-pay:hover { background: #f8f9fa; transform: translateY(-2px); }

  .vibrant-input { background: #f8fafc; border: 1.5px solid var(--card-border); color: var(--text-main); padding: 11px 14px; width: 100%; border-radius: 10px; box-sizing: border-box; font-family: var(--font-ui); font-size: 0.92rem; font-weight: 500; transition: all 0.2s ease; box-shadow: inset 0 1px 2px rgba(0,0,0,0.02); }
  .vibrant-input:focus { outline: none; border-color: var(--accent-green); background: #fff; box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.12); }
  .vibrant-input.dev-focus:focus { border-color: var(--dev-black); box-shadow: 0 0 0 3px rgba(15, 23, 42, 0.1); }
  
  .autocomplete-container { position: relative; width: 100%; margin-bottom: 12px; }
  .autocomplete-dropdown { position: absolute; top: calc(100% + 6px); left: 0; min-width: 100%; width: max-content; max-width: 260px; background: #fff; border: 1.5px solid var(--accent-green); border-radius: 12px; max-height: 175px; overflow-y: auto; z-index: 9999; box-shadow: var(--shadow-lg); list-style: none; padding: 6px; margin: 0; text-align: left; }
  .autocomplete-dropdown.drop-up { top: auto; bottom: calc(100% + 6px); }
  .autocomplete-item { padding: 10px 14px; cursor: pointer; color: var(--text-main); border-radius: 8px; font-weight: 600; font-size: 0.9rem; white-space: nowrap; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .autocomplete-item:hover { background: rgba(16, 185, 129, 0.1); color: var(--accent-green); }

  .parking-map { display: grid; grid-template-columns: repeat(auto-fill, minmax(70px, 1fr)); gap: 12px; margin-top: 16px; max-height: 50vh; overflow-y: auto; padding-right: 8px; }
  .spot-box { padding: 16px 4px; border-radius: 10px; text-align: center; font-size: 0.85rem; font-weight: 700; border: 2px solid var(--card-border); transition: all 0.2s; box-sizing: border-box; box-shadow: var(--shadow-sm); }
  .spot-empty { background: #ecfdf5; color: var(--accent-green); border-color: #a7f3d0; cursor: pointer; }
  .spot-empty:hover { background: var(--accent-green); color: #fff; transform: scale(1.05); border-color: var(--accent-green); box-shadow: var(--shadow-md); }
  .spot-occupied { background: #fef2f2; color: var(--danger-red); border-color: #fecaca; cursor: not-allowed; opacity: 0.7; }
  .zone-title { width: 100%; grid-column: 1 / -1; margin: 16px 0 8px 0; color: var(--text-main); font-weight: 800; font-size: 1.25rem; padding-bottom: 8px; border-bottom: 2px solid var(--card-border);}

  .editor-card { background: #fff; border: 1px solid var(--card-border); padding: 24px; border-radius: 16px; margin-bottom: 24px; box-shadow: var(--shadow-md); }
  .spot-edit-input { background: #f8fafc; color: var(--text-main); border: 2px dashed #cbd5e1; text-align: center; border-radius: 10px; padding: 16px 4px; font-size: 0.85rem; font-weight: 700; width: 100%; box-sizing: border-box; font-family: var(--font-ui); transition: all 0.2s;}
  .spot-edit-input:focus { outline: none; background: #fff; border-style: solid; border-color: var(--accent-green); box-shadow: var(--shadow-sm); }
  .spot-delete-btn { position: absolute; top: -6px; right: -6px; background: var(--danger-red); color: white; border: none; border-radius: 50%; width: 24px; height: 24px; font-size: 12px; font-weight: bold; cursor: pointer; display: flex; align-items: center; justify-content: center; z-index: 10; box-shadow: var(--shadow-md); transition: transform 0.2s; opacity: 0;}
  div[style*="position: relative"]:hover .spot-delete-btn { opacity: 1; }
  .spot-delete-btn:hover { transform: scale(1.15); background: #b91c1c; }
  .spot-add-btn { background: #f1f5f9; color: var(--text-muted); border: 2px dashed #cbd5e1; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; border-radius: 10px; min-height: 52px; transition: all 0.2s; box-sizing: border-box;}
  .spot-add-btn:hover { background: #e2e8f0; color: var(--text-main); border-style: solid; box-shadow: var(--shadow-sm);}
  
  .editor-zone-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; gap: 16px; }
  .editor-zone-input { width: 60%; margin-bottom: 0 !important; font-size: 1.35rem; color: var(--text-main); font-weight: 800; background: transparent; border: none; border-bottom: 2px solid var(--card-border); padding: 8px 0; border-radius: 0; }
  .editor-zone-input:focus { outline: none; border-color: var(--accent-green); background: transparent; box-shadow: none; }
  .editor-zone-actions { display: flex; gap: 12px; }

  .dashboard-grid { display: grid; grid-template-columns: 1fr; gap: 24px; margin-top: 32px; align-items: start; }
  @media (min-width: 1024px) { .dashboard-grid { grid-template-columns: 1fr 1fr 1fr 1fr; } }
  
  .queue-title { font-size: 1.35rem; margin: 0 0 20px 0; font-weight: 800; color: var(--text-main); }
  
  .ticket-card { background: #fff; border: 1px solid var(--card-border); padding: 20px; border-radius: 16px; margin-bottom: 16px; display: flex; flex-direction: column; gap: 12px; transition: all 0.2s ease; box-shadow: var(--shadow-md); position: relative; }
  .ticket-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-lg); }
  .edit-icon-btn { position: absolute; top: 16px; right: 16px; background: transparent; border: none; cursor: pointer; color: var(--text-muted); padding: 4px; border-radius: 4px; transition: all 0.2s; }
  .edit-icon-btn:hover { background: #f1f5f9; color: var(--accent-green); }

  .status-badge { display: inline-block; padding: 6px 12px; border-radius: 20px; font-size: 0.85rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; width: fit-content; box-shadow: var(--shadow-sm); }
  .status-draft { background: #f3e8ff; color: var(--draft-purple); border: 1px solid #d8b4fe; }
  .status-parked { background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }
  .status-requested { background: #fef2f2; color: var(--danger-red); border: 1px solid #fecaca; }
  .status-incoming { background: #fffbeb; color: var(--warning-yellow); border: 1px solid #fde68a; }
  .status-ready { background: #ecfdf5; color: var(--accent-green); border: 1px solid #a7f3d0; }
  
  .wash-queued { background: #fffbeb; color: var(--warning-yellow); border: 1px solid #fde68a; }
  .wash-washing { background: #e0f2fe; color: var(--accent-blue); border: 1px solid #bae6fd; }
  .wash-completed { background: #ecfdf5; color: var(--accent-green); border: 1px solid #a7f3d0; }

  .modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(8px); display: flex; justify-content: center; align-items: center; z-index: 1000; padding: 20px; animation: fadeIn 0.2s ease-out; overflow-y: auto;}
  
  .contact-bar { display: flex; gap: 12px; margin-top: 16px; }
  .btn-contact { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; border-radius: 12px; font-weight: 700; text-decoration: none; font-size: 0.95rem; transition: transform 0.2s; box-shadow: var(--shadow-sm); border: 1px solid var(--card-border); }
  .btn-contact:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }

  .luxury-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 0.95rem; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: var(--shadow-md); color: var(--text-main); }
  .luxury-table th { padding: 16px; border-bottom: 2px solid var(--card-border); color: var(--text-muted); font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; font-size: 0.85rem; background: #f8fafc;}
  .luxury-table td { padding: 20px 16px; border-bottom: 1px solid var(--card-border); color: var(--text-main); }
  
  .metric-card { background: #fff; border: 1px solid var(--card-border); border-radius: 16px; padding: 24px; box-shadow: var(--shadow-md); text-align: left; }
  .metric-value { font-size: 2.5rem; font-weight: 800; margin: 8px 0; color: var(--text-main); }
  
  .settings-row { display: flex; justify-content: space-between; align-items: center; padding: 16px 0; border-bottom: 1px solid var(--card-border); }
  .toggle-switch { position: relative; width: 54px; height: 28px; display: inline-block; flex-shrink: 0; }
  .toggle-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
  .toggle-slider { position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #cbd5e1; transition: .3s; border-radius: 34px; box-shadow: inset 0 2px 4px rgba(0,0,0,0.1); }
  .toggle-slider:before { position: absolute; content: ""; height: 20px; width: 20px; left: 4px; bottom: 4px; background-color: white; transition: .3s; border-radius: 50%; box-shadow: var(--shadow-sm); }
  .toggle-switch input:checked + .toggle-slider { background-color: var(--accent-green); }
  .toggle-switch input:checked + .toggle-slider:before { transform: translateX(26px); }
  .toggle-switch input:disabled + .toggle-slider { opacity: 0.5; cursor: not-allowed; }

  /* LANDING PAGE & VIP GARAGE STYLES */
  .landing-nav { display: flex; justify-content: space-between; align-items: center; padding: 20px 40px; max-width: 1400px; margin: 0 auto; width: 100%; box-sizing: border-box; gap: 12px; }
  .landing-hero { position: relative; border-radius: 28px; overflow: hidden; max-width: 1350px; width: 100%; margin: 0 auto 64px auto; min-height: 560px; display: flex; align-items: center; padding: 56px; box-sizing: border-box; background: #0f172a; color: white; box-shadow: 0 25px 60px rgba(15, 23, 42, 0.25); }
  .landing-hero-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.42; filter: contrast(1.1); }
  .landing-hero-gradient { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(15,23,42,0.96) 0%, rgba(15,23,42,0.8) 60%, rgba(15,23,42,0.35) 100%); }
  .landing-hero-content { position: relative; z-index: 2; width: 100%; max-width: 640px; min-width: 0; box-sizing: border-box; text-align: left; }
  .hero-badge { display: inline-flex; align-items: center; gap: 6px; background: rgba(16, 185, 129, 0.18); border: 1px solid rgba(16, 185, 129, 0.45); color: #34d399; padding: 6px 14px; border-radius: 999px; font-weight: 700; font-size: 0.78rem; letter-spacing: 0.5px; text-transform: uppercase; margin-bottom: 20px; backdrop-filter: blur(8px); max-width: 100%; box-sizing: border-box; }
  .hero-actions { display: flex; gap: 14px; flex-wrap: wrap; margin-bottom: 28px; width: 100%; }
  .hero-ticket-form { background: rgba(255,255,255,0.1); backdrop-filter: blur(12px); padding: 8px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.2); display: flex; gap: 8px; width: 100%; max-width: 480px; box-sizing: border-box; }
  .feature-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; width: 100%; max-width: 1350px; margin: 0 auto 80px auto; padding: 0 24px; box-sizing: border-box; }
  @media (min-width: 1180px) { .feature-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .feature-card { background: #fff; border: 1px solid var(--card-border); border-radius: 24px; overflow: hidden; box-shadow: var(--shadow-md); transition: all 0.3s ease; display: flex; flex-direction: column; text-align: left; }
  .feature-card:hover { transform: translateY(-6px); box-shadow: var(--shadow-lg); }
  .feature-img { width: 100%; height: 200px; object-fit: cover; }
  .garage-car-card { background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; border-radius: 22px; padding: 28px; position: relative; overflow: hidden; box-shadow: var(--shadow-lg); text-align: left; display: flex; flex-direction: column; justify-content: space-between; min-height: 210px; }
  .plate-pill { background: #fef08a; color: #0f172a; font-weight: 900; padding: 6px 14px; border-radius: 8px; font-family: monospace; font-size: 1.05rem; letter-spacing: 1.5px; border: 2px solid #0f172a; display: inline-block; box-shadow: var(--shadow-sm); }

  @media (max-width: 768px) {
    .app-container { padding: 14px; }
    .landing-nav { padding: 14px 16px; }
    .landing-hero { padding: 28px 20px; margin: 0 auto 36px auto; border-radius: 22px; min-height: auto; }
    .hero-badge { font-size: 0.7rem; padding: 6px 12px; white-space: normal; line-height: 1.3; }
    .hero-actions { flex-direction: column; gap: 10px; }
    .hero-actions button { width: 100% !important; justify-content: center; padding: 15px 20px !important; }
    .hero-ticket-form { flex-direction: column; padding: 10px; }
    .hero-ticket-form button { width: 100% !important; padding: 12px !important; }
    .feature-grid { grid-template-columns: 1fr !important; padding: 0 16px; margin-bottom: 48px; }
    .vibrant-card { padding: 24px 18px; }
    .heading-dashboard { font-size: 1.6rem; }
  }

  /* --- NATIVE MOBILE APP FEEL & RESPONSIVE OVERRIDES --- */
  html, body {
    overscroll-behavior-y: auto !important;
    overflow-y: auto !important;
    -webkit-overflow-scrolling: touch;
    -webkit-tap-highlight-color: transparent;
    touch-action: pan-y;
    -webkit-user-select: none;
    user-select: none;
  }
  input, textarea, select {
    -webkit-user-select: text;
    user-select: text;
    font-size: 16px !important;
  }
  button {
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.12s ease, opacity 0.15s ease, background 0.2s ease !important;
  }
  button:active:not(:disabled) {
    transform: scale(0.97) !important;
  }

  .segmented-tabs {
    display: flex;
    width: 100%;
    background: #e2e8f0;
    padding: 4px;
    border-radius: 14px;
    gap: 4px;
    margin-bottom: 20px;
    box-sizing: border-box;
  }
  .segmented-tab-btn {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-weight: 700;
    font-size: 0.88rem;
    padding: 11px 8px;
    border-radius: 10px;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .segmented-tab-btn.active {
    background: var(--text-main);
    color: #ffffff;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.18);
  }

  .scroll-tabs {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding-bottom: 4px;
    max-width: 100%;
  }
  .scroll-tabs::-webkit-scrollbar { display: none; }

  .wash-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 16px;
  }
  @media (min-width: 1024px) {
    .wash-grid { grid-template-columns: 1fr 1fr 1fr; gap: 24px; }
  }

  @media (max-width: 768px) {
    .app-container {
      padding: calc(14px + env(safe-area-inset-top)) 14px calc(28px + env(safe-area-inset-bottom)) 14px !important;
    }
    .vibrant-card {
      padding: 18px 16px !important;
      border-radius: 16px !important;
    }
    .heading-dashboard {
      font-size: 1.45rem !important;
      line-height: 1.2 !important;
    }
    .header-bar {
      gap: 12px !important;
      margin-bottom: 18px !important;
    }
    .garage-grid {
      grid-template-columns: minmax(0, 1fr) !important;
    }
  }

  /* --- FULL PHONE SLIDE & OVERFLOW FIX (ALL SCREENS) --- */
  .dashboard-wrapper {
    min-width: 0 !important;
    box-sizing: border-box !important;
  }
  .dashboard-wrapper > div,
  .animate-slide-up,
  .animate-slide-up > *,
  .queue-column,
  .editor-card {
    min-width: 0 !important;
    max-width: 100%;
    box-sizing: border-box;
  }
  input, select, textarea {
    min-width: 0;
    max-width: 100%;
  }

  [style*="overflow-x: auto"],
  [style*="overflow-x:auto"] {
    width: 100% !important;
    max-width: 100% !important;
    overflow-x: auto !important;
    -webkit-overflow-scrolling: touch !important;
    touch-action: pan-x pan-y !important;
    overscroll-behavior-x: contain;
    box-sizing: border-box;
    scrollbar-width: none;
  }
  [style*="overflow-x: auto"]::-webkit-scrollbar,
  [style*="overflow-x:auto"]::-webkit-scrollbar {
    display: none;
  }
  [style*="overflow-x: auto"] > button,
  [style*="overflow-x:auto"] > button {
    flex: 0 0 auto !important;
    white-space: nowrap !important;
  }

  @media (max-width: 768px) {
    .vibrant-card {
      max-width: 100% !important;
    }
    .modal-overlay {
      padding: 12px !important;
    }
    .wash-grid {
      grid-template-columns: minmax(0, 1fr) !important;
    }
    .luxury-table th,
    .luxury-table td {
      white-space: nowrap;
      padding: 12px 14px;
      font-size: 0.86rem;
    }
    .btn-green,
    .btn-blue,
    .btn-purple,
    .btn-dev,
    .btn-outline {
      white-space: normal;
      text-align: center;
    }
    .editor-zone-header {
      flex-wrap: wrap !important;
      gap: 10px !important;
    }
    .editor-zone-input {
      width: 100% !important;
      font-size: 1.15rem !important;
    }
    .editor-zone-actions {
      width: 100%;
      justify-content: flex-end;
    }
  }
    /* --- ANIMATED APP INTRO SPLASH --- */
  .intro-splash {
    position: fixed;
    inset: 0;
    z-index: 999999;
    background: #0f172a;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px;
    transition: opacity 0.42s ease, transform 0.42s ease;
    overflow: hidden;
  }
  .intro-splash-exit {
    opacity: 0;
    transform: scale(1.04);
    pointer-events: none;
  }
  .intro-ambient-glow {
    position: absolute;
    width: 340px;
    height: 340px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(15, 23, 42, 0) 70%);
    animation: introPulse 2.2s ease-in-out infinite;
    pointer-events: none;
  }
  .intro-logo-stage {
    position: relative;
    width: 132px;
    height: 132px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 24px;
    animation: introLogoPop 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .intro-ring {
    position: absolute;
    inset: -6px;
    border-radius: 34px;
    border: 1.5px solid rgba(16, 185, 129, 0.35);
    animation: introRingExpand 1.8s ease-out infinite;
  }
  .intro-logo-img {
    width: 124px;
    height: 124px;
    border-radius: 28px;
    object-fit: cover;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
  }
  .intro-wordmark {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    animation: slideUp 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.15s both;
  }
  .intro-title {
    color: #ffffff;
    font-size: 1.75rem;
    font-weight: 900;
    letter-spacing: 3px;
  }
  .intro-subtitle {
    color: #34d399;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 2.5px;
  }
  .intro-loader-track {
    position: absolute;
    bottom: calc(44px + env(safe-area-inset-bottom));
    width: 140px;
    height: 4px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 999px;
    overflow: hidden;
  }
  .intro-loader-bar {
    height: 100%;
    width: 45%;
    background: linear-gradient(90deg, #10b981, #34d399);
    border-radius: 999px;
    animation: introBarSlide 1.1s ease-in-out infinite;
  }

  @keyframes introLogoPop {
    0% { opacity: 0; transform: scale(0.72) translateY(14px); }
    100% { opacity: 1; transform: scale(1) translateY(0); }
  }
  @keyframes introPulse {
    0%, 100% { transform: scale(0.92); opacity: 0.75; }
    50% { transform: scale(1.12); opacity: 1; }
  }
  @keyframes introRingExpand {
    0% { transform: scale(0.96); opacity: 0.6; }
    100% { transform: scale(1.18); opacity: 0; }
  }
  @keyframes introBarSlide {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(260%); }
  }

  /* --- NATIVE STORE APP WELCOME SCREEN --- */
  .app-welcome-shell {
    min-height: 100vh;
    width: 100%;
    background: linear-gradient(165deg, #0f172a 0%, #162238 55%, #0f172a 100%);
    color: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: calc(18px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom)) 20px;
    box-sizing: border-box;
    position: relative;
    overflow: hidden;
  }
  .app-welcome-glow {
    position: absolute;
    top: -90px;
    right: -70px;
    width: 280px;
    height: 280px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(16, 185, 129, 0.24) 0%, rgba(15, 23, 42, 0) 70%);
    pointer-events: none;
  }
  .app-welcome-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    max-width: 480px;
    width: 100%;
    margin: 0 auto;
    position: relative;
    z-index: 2;
  }
  .app-welcome-pill-btn {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.16);
    color: #f8fafc;
    padding: 8px 14px;
    border-radius: 999px;
    font-weight: 700;
    font-size: 0.82rem;
    cursor: pointer;
    font-family: var(--font-ui);
    backdrop-filter: blur(8px);
  }
  .app-welcome-stage {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    max-width: 440px;
    width: 100%;
    margin: 24px auto;
    position: relative;
    z-index: 2;
  }
  .app-welcome-card {
    width: 100%;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 26px;
    padding: 36px 24px;
    text-align: center;
    backdrop-filter: blur(12px);
    box-sizing: border-box;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
  }
  .app-welcome-icon-orb {
    width: 82px;
    height: 82px;
    margin: 0 auto 22px auto;
    border-radius: 24px;
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(14, 165, 233, 0.18) 100%);
    border: 1px solid rgba(52, 211, 153, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 2.3rem;
  }
  .app-welcome-badge {
    display: inline-block;
    color: #34d399;
    font-size: 0.74rem;
    font-weight: 800;
    letter-spacing: 1.6px;
    text-transform: uppercase;
    margin-bottom: 10px;
  }
  .app-welcome-title {
    margin: 0 0 12px 0;
    font-size: 1.7rem;
    font-weight: 900;
    line-height: 1.15;
    color: #ffffff;
  }
  .app-welcome-desc {
    margin: 0;
    color: #cbd5e1;
    font-size: 0.96rem;
    line-height: 1.55;
    font-weight: 400;
  }
  .app-welcome-dots {
    display: flex;
    gap: 8px;
    margin-top: 22px;
  }
  .app-welcome-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    border: none;
    padding: 0;
    background: rgba(255, 255, 255, 0.25);
    cursor: pointer;
    transition: all 0.25s ease;
  }
  .app-welcome-dot.active {
    width: 26px;
    background: #10b981;
  }
  .app-welcome-dock {
    max-width: 440px;
    width: 100%;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    position: relative;
    z-index: 2;
  }
  .app-welcome-secondary-btn {
    width: 100%;
    padding: 15px;
    border-radius: 14px;
    border: 1.5px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
    font-weight: 700;
    font-size: 0.98rem;
    cursor: pointer;
    font-family: var(--font-ui);
  }
  .app-welcome-staff-link {
    background: transparent;
    border: none;
    color: #94a3b8;
    font-weight: 700;
    font-size: 0.85rem;
    padding: 8px;
    cursor: pointer;
    font-family: var(--font-ui);
  }
    /* --- NATIVE BOTTOM NAVIGATION BAR (APP MODE) --- */
  .has-bottom-nav {
    padding-bottom: calc(96px + env(safe-area-inset-bottom)) !important;
  }
  .app-bottom-nav {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 950;
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    border-top: 1px solid var(--card-border);
    padding: 8px 12px calc(10px + env(safe-area-inset-bottom)) 12px;
    box-shadow: 0 -8px 28px rgba(15, 23, 42, 0.08);
  }
  .app-bottom-nav-inner {
    max-width: 520px;
    margin: 0 auto;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 6px;
  }
  .app-bottom-nav-btn {
    position: relative;
    border: none;
    background: transparent;
    color: var(--text-muted);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    padding: 8px 4px;
    border-radius: 14px;
    cursor: pointer;
    font-family: var(--font-ui);
  }
  .app-bottom-nav-btn.active {
    background: rgba(16, 185, 129, 0.12);
    color: var(--accent-green);
  }
  .app-bottom-nav-icon-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .app-bottom-nav-icon {
    font-size: 1.3rem;
    line-height: 1;
  }
  .app-bottom-nav-label {
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.2px;
  }
  .app-bottom-nav-badge {
    position: absolute;
    top: -6px;
    right: -11px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--accent-green);
    color: #fff;
    font-size: 0.68rem;
    font-weight: 900;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 8px rgba(16, 185, 129, 0.45);
  }

  /* Native App Header & Mobile Receipt / Account Cards */
  .app-top-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 20px;
  }
  .mobile-receipt-card {
    background: var(--card-bg);
    border: 1px solid var(--card-border);
    border-radius: 18px;
    padding: 18px;
    box-shadow: var(--shadow-sm);
    display: flex;
    flex-direction: column;
    gap: 10px;
    text-align: left;
  }
  .account-menu-card {
    background: var(--card-bg);
    border: 1px solid var(--card-border);
    border-radius: 20px;
    overflow: hidden;
    box-shadow: var(--shadow-md);
    margin-bottom: 18px;
    text-align: left;
  }
  .account-menu-row {
    width: 100%;
    background: transparent;
    border: none;
    border-bottom: 1px solid var(--card-border);
    padding: 16px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    font-family: var(--font-ui);
    color: var(--text-main);
    text-align: left;
  }
  .account-menu-row:last-child {
    border-bottom: none;
  }
    /* --- MULTI-LANGUAGE SWITCHER & RTL SUPPORT --- */
  .lang-pill-light {
    background: var(--card-bg);
    border: 1.5px solid var(--card-border);
    color: var(--text-main);
    padding: 8px 12px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 0.82rem;
    cursor: pointer;
    font-family: var(--font-ui);
    display: inline-flex;
    align-items: center;
    gap: 5px;
    box-shadow: var(--shadow-sm);
    white-space: nowrap;
  }
  .lang-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .lang-option-btn {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 13px 14px;
    border-radius: 14px;
    border: 1.5px solid var(--card-border);
    background: #f8fafc;
    color: var(--text-main);
    font-family: var(--font-ui);
    cursor: pointer;
    text-align: start;
  }
  .lang-option-btn.active {
    background: rgba(16, 185, 129, 0.12);
    border-color: var(--accent-green);
    color: var(--accent-green);
  }
  .lang-option-native {
    font-weight: 800;
    font-size: 0.96rem;
  }
  .lang-option-code {
    font-size: 0.72rem;
    font-weight: 800;
    opacity: 0.7;
    letter-spacing: 0.5px;
  }

  /* Automatic RTL mirroring for Arabic, Hebrew & Urdu */
  [dir="rtl"] body,
  [dir="rtl"] #root,
  [dir="rtl"] .garage-car-card,
  [dir="rtl"] .mobile-receipt-card,
  [dir="rtl"] .account-menu-card,
  [dir="rtl"] .account-menu-row,
  [dir="rtl"] .feature-card,
  [dir="rtl"] .landing-hero-content,
  [dir="rtl"] .luxury-table {
    text-align: right;
  }

  .vibrant-card.no-pad { padding: 0 !important; }
`;