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
  @media (hover: hover) and (pointer: fine) {
    .spot-empty:hover { background: var(--accent-green); color: #fff; transform: scale(1.05); border-color: var(--accent-green); box-shadow: var(--shadow-md); }
  }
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
      padding: calc(14px + env(safe-area-inset-top, 0px)) 14px calc(28px + env(safe-area-inset-bottom, 0px)) 14px !important;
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

  .app-container.auth-scroll-shell {
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    padding: calc(16px + env(safe-area-inset-top, 0px)) 14px calc(44px + env(safe-area-inset-bottom, 0px)) 14px !important;
    box-sizing: border-box;
  }

  .reg-field-label {
    display: block;
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 0.55px;
    text-transform: uppercase;
    color: var(--text-muted);
    margin: 0 0 5px 0;
    text-align: start;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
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

  /* --- NATIVE STORE APP WELCOME SCREEN (ADAPTIVE LIGHT / DARK) --- */
  .app-welcome-shell {
    min-height: 100vh;
    width: 100%;
    background: linear-gradient(165deg, #ffffff 0%, #f1f5f9 55%, #f8fafc 100%);
    color: #0f172a;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: calc(18px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom)) 20px;
    box-sizing: border-box;
    position: relative;
    overflow: hidden;
  }
  [data-theme="dark"] .app-welcome-shell {
    background: linear-gradient(165deg, #080d1a 0%, #0f172a 55%, #080d1a 100%);
    color: #ffffff;
  }
  .app-welcome-glow {
    position: absolute;
    top: -90px;
    right: -70px;
    width: 280px;
    height: 280px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(16, 185, 129, 0.16) 0%, rgba(255, 255, 255, 0) 70%);
    pointer-events: none;
  }
  [data-theme="dark"] .app-welcome-glow {
    background: radial-gradient(circle, rgba(16, 185, 129, 0.24) 0%, rgba(8, 13, 26, 0) 70%);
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
    background: rgba(255, 255, 255, 0.85);
    border: 1px solid #e2e8f0;
    color: #0f172a;
    padding: 8px 14px;
    border-radius: 999px;
    font-weight: 700;
    font-size: 0.82rem;
    cursor: pointer;
    font-family: var(--font-ui);
    backdrop-filter: blur(8px);
    box-shadow: var(--shadow-sm);
  }
  [data-theme="dark"] .app-welcome-pill-btn {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.16);
    color: #f8fafc;
    box-shadow: none;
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
    background: rgba(255, 255, 255, 0.92);
    border: 1px solid #e2e8f0;
    border-radius: 26px;
    padding: 36px 24px;
    text-align: center;
    backdrop-filter: blur(12px);
    box-sizing: border-box;
    box-shadow: 0 20px 48px rgba(15, 23, 42, 0.08);
  }
  [data-theme="dark"] .app-welcome-card {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
  }
  .app-welcome-icon-orb {
    width: 82px;
    height: 82px;
    margin: 0 auto 22px auto;
    border-radius: 24px;
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(14, 165, 233, 0.12) 100%);
    border: 1px solid rgba(16, 185, 129, 0.28);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 2.3rem;
  }
  [data-theme="dark"] .app-welcome-icon-orb {
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(14, 165, 233, 0.18) 100%);
    border: 1px solid rgba(52, 211, 153, 0.4);
  }
  .app-welcome-badge {
    display: inline-block;
    color: #059669;
    font-size: 0.74rem;
    font-weight: 800;
    letter-spacing: 1.6px;
    text-transform: uppercase;
    margin-bottom: 10px;
  }
  [data-theme="dark"] .app-welcome-badge {
    color: #34d399;
  }
  .app-welcome-title {
    margin: 0 0 12px 0;
    font-size: 1.7rem;
    font-weight: 900;
    line-height: 1.15;
    color: #0f172a;
  }
  [data-theme="dark"] .app-welcome-title {
    color: #ffffff;
  }
  .app-welcome-desc {
    margin: 0;
    color: #475569;
    font-size: 0.96rem;
    line-height: 1.55;
    font-weight: 400;
  }
  [data-theme="dark"] .app-welcome-desc {
    color: #cbd5e1;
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
    background: #cbd5e1;
    cursor: pointer;
    transition: all 0.25s ease;
  }
  [data-theme="dark"] .app-welcome-dot {
    background: rgba(255, 255, 255, 0.25);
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
    border: 1.5px solid #cbd5e1;
    background: #ffffff;
    color: #0f172a;
    font-weight: 700;
    font-size: 0.98rem;
    cursor: pointer;
    font-family: var(--font-ui);
  }
  [data-theme="dark"] .app-welcome-secondary-btn {
    border: 1.5px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
  }
  .app-welcome-staff-link {
    background: transparent;
    border: none;
    color: #64748b;
    font-weight: 700;
    font-size: 0.85rem;
    padding: 8px;
    cursor: pointer;
    font-family: var(--font-ui);
  }
  [data-theme="dark"] .app-welcome-staff-link {
    color: #94a3b8;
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
    box-sizing: border-box;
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
  .lang-modal-card {
    background: #ffffff;
    border: 1.5px solid #94a3b8;
    color: #0f172a;
    text-align: start;
  }
  .lang-modal-close-btn {
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    border-radius: 10px;
    background: transparent;
    border: 1.5px solid transparent;
    color: #334155;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out;
  }
  .lang-modal-close-btn:hover {
    background: #f1f5f9;
    color: #0f172a;
  }
  .lang-modal-close-btn:focus-visible {
    outline: 2px solid #059669;
    outline-offset: 2px;
    border-color: #059669;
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
    gap: 8px;
    min-height: 44px;
    padding: 11px 14px;
    border-radius: 14px;
    border: 1.5px solid #64748b;
    background: #f8fafc;
    color: #0f172a;
    font-family: var(--font-ui);
    cursor: pointer;
    text-align: start;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out;
  }
  .lang-option-btn:hover {
    background: #f1f5f9;
    border-color: #334155;
  }
  .lang-option-btn:focus-visible {
    outline: 2px solid #059669;
    outline-offset: 2px;
    border-color: #059669;
  }
  .lang-option-btn.active {
    background: #ecfdf5;
    border-color: #059669;
    color: #065f46;
  }
  .lang-option-native {
    font-weight: 800;
    font-size: 0.96rem;
    unicode-bidi: isolate;
  }
  .lang-option-code {
    font-size: 0.74rem;
    font-weight: 800;
    color: #475569;
    letter-spacing: 0.5px;
    unicode-bidi: isolate;
  }
  .lang-option-btn.active .lang-option-code {
    color: #065f46;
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

  /* --- DARK MODE PALETTE (TAPBRING OBSIDIAN #080d1a) --- */
  [data-theme="dark"] {
    --bg-color: #080d1a;
    --card-bg: #111c33;
    --card-border: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --shadow-sm: 0 2px 6px rgba(0, 0, 0, 0.35);
    --shadow-md: 0 8px 20px rgba(0, 0, 0, 0.45);
    --shadow-lg: 0 20px 40px rgba(0, 0, 0, 0.55);
  }

  [data-theme="dark"] body,
  [data-theme="dark"] #root,
  [data-theme="dark"] .app-container {
    background-color: var(--bg-color);
    color: var(--text-main);
  }

  [data-theme="dark"] .vibrant-input {
    background-color: #162033;
    border-color: #334155;
    color: #f8fafc;
  }
  [data-theme="dark"] .vibrant-input:focus {
    background-color: #0f172a;
    border-color: var(--accent-green);
    color: #f8fafc;
  }
  [data-theme="dark"] .vibrant-input::placeholder {
    color: #94a3b8;
  }
  [data-theme="dark"] .vibrant-input option {
    background-color: #0f172a;
    color: #f8fafc;
  }

  [data-theme="dark"] .btn-outline {
    background: #1e293b;
    border-color: #334155;
    color: #f8fafc;
  }
  [data-theme="dark"] .lang-pill-light {
    background: #1e293b;
    border-color: #334155;
    color: #f8fafc;
  }
  [data-theme="dark"] .lang-modal-card {
    background: #111c33;
    border-color: #64748b;
    color: #f8fafc;
  }
  [data-theme="dark"] .lang-modal-close-btn {
    color: #cbd5e1;
  }
  [data-theme="dark"] .lang-modal-close-btn:hover {
    background: #1e293b;
    color: #ffffff;
  }
  [data-theme="dark"] .lang-modal-close-btn:focus-visible {
    outline: 2px solid #34d399;
    outline-offset: 2px;
    border-color: #34d399;
  }
  [data-theme="dark"] .lang-option-btn {
    background: #0f172a;
    border-color: #64748b;
    color: #f8fafc;
  }
  [data-theme="dark"] .lang-option-btn:hover {
    background: #1e293b;
    border-color: #94a3b8;
  }
  [data-theme="dark"] .lang-option-btn:focus-visible {
    outline: 2px solid #34d399;
    outline-offset: 2px;
    border-color: #34d399;
  }
  [data-theme="dark"] .lang-option-btn.active {
    background: rgba(16, 185, 129, 0.2);
    border-color: #34d399;
    color: #34d399;
  }
  [data-theme="dark"] .lang-option-code {
    color: #cbd5e1;
  }
  [data-theme="dark"] .lang-option-btn.active .lang-option-code {
    color: #34d399;
  }
  [data-theme="dark"] .segmented-tabs {
    background: #1e293b;
    border: 1px solid #334155;
  }
  [data-theme="dark"] .segmented-tab-btn.active {
    background: #0f172a;
    color: #34d399;
  }
  [data-theme="dark"] .luxury-table {
    background: var(--card-bg);
  }
  [data-theme="dark"] .luxury-table th {
    background: #0f172a;
    color: #94a3b8;
    border-bottom-color: #334155;
  }
  [data-theme="dark"] .luxury-table td {
    border-bottom-color: #334155;
    color: #f8fafc;
  }

  [data-theme="dark"] .editor-card,
  [data-theme="dark"] .ticket-card,
  [data-theme="dark"] .metric-card,
  [data-theme="dark"] .feature-card,
  [data-theme="dark"] .autocomplete-dropdown {
    background: var(--card-bg);
    border-color: var(--card-border);
    color: var(--text-main);
  }
  [data-theme="dark"] .editor-zone-input {
    background: transparent !important;
    border-color: transparent;
    border-bottom-color: var(--card-border);
    color: var(--text-main);
  }
  [data-theme="dark"] .spot-edit-input {
    background: #0f172a;
    border-color: #475569;
    color: #f8fafc;
  }
  [data-theme="dark"] .spot-edit-input:focus {
    background: #0f172a;
    border-color: var(--accent-green);
  }
  [data-theme="dark"] .spot-add-btn {
    background: #0f172a;
    border-color: #475569;
    color: #94a3b8;
  }
  [data-theme="dark"] .spot-add-btn:hover {
    background: #334155;
    color: #f8fafc;
  }

  [data-theme="dark"] .app-bottom-nav {
    background: rgba(15, 23, 42, 0.85);
    border-top-color: #334155;
  }
  [data-theme="dark"] .landing-nav {
    background: rgba(15, 23, 42, 0.9);
    border-bottom-color: #1e293b;
  }
  
  /* --- APPLE-STYLE SMOOTH TOGGLE SWITCH --- */
  .ios-switch {
    position: relative;
    width: 52px;
    height: 32px;
    border-radius: 999px;
    border: none;
    padding: 2px;
    background: #cbd5e1;
    cursor: pointer;
    transition: background-color 0.28s cubic-bezier(0.25, 0.8, 0.25, 1);
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
  }
  [data-theme="dark"] .ios-switch {
    background: #334155;
  }
  .ios-switch.on {
    background: var(--accent-green);
  }
  .ios-switch-thumb {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.22), 0 0 1px rgba(15, 23, 42, 0.12);
    transition: transform 0.28s cubic-bezier(0.34, 1.35, 0.64, 1), width 0.2s ease;
    transform: translateX(0);
  }
  .ios-switch.on .ios-switch-thumb {
    transform: translateX(20px);
  }
  [dir="rtl"] .ios-switch.on .ios-switch-thumb {
    transform: translateX(-20px);
  }
  .ios-switch:active .ios-switch-thumb {
    width: 31px;
  }
  .ios-switch.on:active .ios-switch-thumb {
    transform: translateX(17px);
  }
  [dir="rtl"] .ios-switch.on:active .ios-switch-thumb {
    transform: translateX(-17px);
  }

  /* --- LIQUID GLASS FLOATING DOCK & TOP ACTION CIRCLES --- */
  .has-bottom-nav {
    padding-bottom: calc(114px + env(safe-area-inset-bottom)) !important;
  }

  .glass-dock-wrapper {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 950;
    padding: 0 16px calc(16px + env(safe-area-inset-bottom)) 16px;
    pointer-events: none;
  }
  .glass-dock-inner {
    max-width: 460px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    gap: 12px;
    pointer-events: auto;
  }

  .glass-dock-pill {
    flex: 1;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 4px;
    padding: 6px;
    border-radius: 999px;
    background: linear-gradient(135deg, rgba(255, 255, 255, 0.88) 0%, rgba(244, 247, 246, 0.78) 100%);
    backdrop-filter: blur(24px) saturate(180%);
    -webkit-backdrop-filter: blur(24px) saturate(180%);
    border: 1px solid rgba(15, 23, 42, 0.1);
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16), inset 0 1.5px 1px rgba(255, 255, 255, 0.95);
  }
  [data-theme="dark"] .glass-dock-pill {
    background: linear-gradient(135deg, rgba(30, 41, 59, 0.62) 0%, rgba(15, 23, 42, 0.48) 100%);
    border: 1px solid rgba(255, 255, 255, 0.16);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.16);
  }

  .glass-dock-btn {
    position: relative;
    border: none;
    background: transparent;
    color: #334155;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 52px;
    padding: 6px 8px;
    border-radius: 999px;
    cursor: pointer;
    font-family: var(--font-ui);
    transition: background 0.22s ease, color 0.22s ease, transform 0.14s ease;
  }
  [data-theme="dark"] .glass-dock-btn {
    color: #cbd5e1;
  }
  .glass-dock-btn.active {
    background: rgba(16, 185, 129, 0.16);
    color: var(--accent-green);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
  }
  [data-theme="dark"] .glass-dock-btn.active {
    background: rgba(16, 185, 129, 0.22);
    color: #34d399;
  }
  .glass-dock-icon-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .glass-dock-label {
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.2px;
  }
  .glass-dock-badge {
    position: absolute;
    top: -6px;
    right: -10px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--accent-green);
    color: #fff;
    font-size: 0.66rem;
    font-weight: 900;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 8px rgba(16, 185, 129, 0.5);
  }

  /* Detached Circular Glass + Action Button */
  .glass-dock-fab {
    width: 62px;
    height: 62px;
    border-radius: 50%;
    flex-shrink: 0;
    border: 1px solid rgba(15, 23, 42, 0.1);
    background: linear-gradient(135deg, rgba(255, 255, 255, 0.9) 0%, rgba(244, 247, 246, 0.8) 100%);
    backdrop-filter: blur(24px) saturate(180%);
    -webkit-backdrop-filter: blur(24px) saturate(180%);
    color: #0f172a;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16), inset 0 1.5px 1px rgba(255, 255, 255, 0.95);
    transition: transform 0.24s cubic-bezier(0.34, 1.4, 0.64, 1), background 0.2s ease, color 0.2s ease;
  }
  [data-theme="dark"] .glass-dock-fab {
    background: linear-gradient(135deg, rgba(30, 41, 59, 0.52) 0%, rgba(15, 23, 42, 0.34) 100%);
    border: 1px solid rgba(255, 255, 255, 0.18);
    color: #f8fafc;
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.18);
  }
  .glass-dock-fab.open {
    background: var(--accent-green);
    color: #ffffff;
    border-color: rgba(255, 255, 255, 0.35);
    transform: rotate(45deg);
  }

  /* Top Bar Glass Icon Buttons (Notification Bell + Account) */
  .glass-icon-btn {
    position: relative;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 1px solid var(--card-border);
    background: rgba(255, 255, 255, 0.78);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    color: var(--text-main);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    box-shadow: var(--shadow-sm);
    padding: 0;
    font-family: var(--font-ui);
    font-weight: 800;
  }
  [data-theme="dark"] .glass-icon-btn {
    background: rgba(30, 41, 59, 0.75);
    border-color: rgba(255, 255, 255, 0.14);
    color: #f8fafc;
  }
  .glass-icon-btn.active {
    border-color: var(--accent-green);
    color: var(--accent-green);
    background: rgba(16, 185, 129, 0.14);
  }
  .glass-notif-dot {
    position: absolute;
    top: 9px;
    right: 10px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--danger-red);
    border: 2px solid var(--card-bg);
  }

  /* Thumb-Friendly Quick Action Bottom Sheet */
  .quick-sheet-backdrop {
    position: fixed;
    inset: 0;
    z-index: 960;
    background: rgba(15, 23, 42, 0.48);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 16px 16px calc(92px + env(safe-area-inset-bottom)) 16px;
    animation: fadeIn 0.18s ease-out;
  }
  .quick-sheet-card {
    width: 100%;
    max-width: 440px;
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(22px) saturate(180%);
    -webkit-backdrop-filter: blur(22px) saturate(180%);
    border: 1px solid rgba(255, 255, 255, 0.85);
    border-radius: 26px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    box-shadow: 0 24px 56px rgba(15, 23, 42, 0.25);
  }
  [data-theme="dark"] .quick-sheet-card {
    background: rgba(30, 41, 59, 0.9);
    border-color: rgba(255, 255, 255, 0.14);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  }
  .quick-sheet-action {
    width: 100%;
    box-sizing: border-box;
    min-height: 58px;
    padding: 12px 16px;
    border-radius: 18px;
    border: 1px solid var(--card-border);
    background: var(--card-bg);
    color: var(--text-main);
    display: flex;
    align-items: center;
    gap: 14px;
    cursor: pointer;
    font-family: var(--font-ui);
    text-align: start;
  }
  .quick-sheet-icon {
    width: 42px;
    height: 42px;
    border-radius: 13px;
    background: rgba(16, 185, 129, 0.14);
    color: var(--accent-green);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 1.25rem;
    flex-shrink: 0;
  }

  /* --- LUCIDE VECTOR ICON ALIGNMENT --- */
  .ui-icon {
    display: inline-block;
    vertical-align: -0.15em;
    flex-shrink: 0;
  }
  .inline-icon-row {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .status-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .segmented-tab-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  /* --- UNIVERSAL DARK MODE CONTRAST FIX --- */
  [data-theme="dark"] {
    color-scheme: dark;
  }

  /* Fix all outline buttons (Edit, QR, Cancel, Close, Logout, Tabs, Tip amounts) */
  [data-theme="dark"] .btn-outline {
    background: rgba(255, 255, 255, 0.06);
    border-color: #475569;
    color: #f8fafc;
    box-shadow: none;
  }
  [data-theme="dark"] .btn-outline:hover {
    background: rgba(255, 255, 255, 0.13);
    border-color: #64748b;
    color: #ffffff;
  }
  [data-theme="dark"] .btn-outline:disabled {
    opacity: 0.45;
  }

  /* Sleek danger buttons & dark dev buttons */
  [data-theme="dark"] .btn-action {
    background: rgba(239, 68, 68, 0.18);
    color: #fca5a5;
    border: 1px solid rgba(239, 68, 68, 0.35);
  }
  [data-theme="dark"] .btn-action:hover {
    background: #ef4444;
    color: #ffffff;
  }
  [data-theme="dark"] .btn-dev {
    background: #334155;
    color: #ffffff;
    border: 1px solid #475569;
  }

  /* Cards, modals, sheets, and menus */
  [data-theme="dark"] .vibrant-card,
  [data-theme="dark"] .editor-card,
  [data-theme="dark"] .ticket-card,
  [data-theme="dark"] .metric-card,
  [data-theme="dark"] .feature-card,
  [data-theme="dark"] .mobile-receipt-card,
  [data-theme="dark"] .account-menu-card,
  [data-theme="dark"] .quick-sheet-card {
    background: var(--card-bg);
    border-color: var(--card-border);
    color: var(--text-main);
  }
  [data-theme="dark"] .account-menu-row,
  [data-theme="dark"] .quick-sheet-action {
    color: var(--text-main);
    border-color: var(--card-border);
  }
  [data-theme="dark"] .settings-row {
    border-bottom-color: var(--card-border);
  }

  /* Inputs, selects, date pickers, and autocomplete dropdowns */
  [data-theme="dark"] .vibrant-input {
    background-color: #0f172a;
    border-color: #334155;
    color: #f8fafc;
  }
  [data-theme="dark"] .vibrant-input:focus {
    background-color: #0f172a;
    border-color: var(--accent-green);
    color: #f8fafc;
  }
  .vibrant-input.vibrant-input-error,
  [data-theme="dark"] .vibrant-input.vibrant-input-error {
    border-color: var(--danger-red);
  }
  .vibrant-input.vibrant-input-error:focus,
  [data-theme="dark"] .vibrant-input.vibrant-input-error:focus {
    border-color: var(--danger-red);
    box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.2);
  }
  .reg-field-error {
    margin: 6px 0 0 0;
    font-size: 0.78rem;
    font-weight: 600;
    line-height: 1.4;
    color: #dc2626;
    text-align: start;
  }
  [data-theme="dark"] .reg-field-error {
    color: #f87171;
  }
  .ltr-isolate-input {
    text-align: left;
    unicode-bidi: isolate;
  }
  [dir="rtl"] .ltr-isolate-input:placeholder-shown {
    text-align: right;
  }
  [data-theme="dark"] .vibrant-input::placeholder {
    color: #94a3b8;
  }
  [data-theme="dark"] .vibrant-input option {
    background-color: #0f172a;
    color: #f8fafc;
  }
  [data-theme="dark"] .autocomplete-dropdown {
    background: #1e293b;
    border-color: #334155;
    color: #f8fafc;
  }
  [data-theme="dark"] .autocomplete-item {
    color: #f8fafc;
    border-bottom-color: #334155;
  }
  [data-theme="dark"] .autocomplete-item:hover {
    background: #334155;
    color: #ffffff;
  }

  /* Parking spot & key-hook pickers + Map Editor */
  [data-theme="dark"] .zone-title {
    color: #94a3b8;
    border-bottom-color: #334155;
  }
  [data-theme="dark"] .spot-box.spot-empty {
    background: #0f172a;
    border-color: #334155;
    color: #f8fafc;
  }
  @media (hover: hover) and (pointer: fine) {
    [data-theme="dark"] .spot-box.spot-empty:hover {
      border-color: var(--accent-green);
      background: rgba(16, 185, 129, 0.14);
    }
  }
  [data-theme="dark"] .spot-box.spot-occupied {
    background: #1e293b;
    border-color: #334155;
    color: #64748b;
  }
  [data-theme="dark"] .edit-icon-btn {
    background: #0f172a;
    border-color: #334155;
    color: #cbd5e1;
  }

  /* Language picker, segmented tabs & pills */
  [data-theme="dark"] .lang-pill-light {
    background: rgba(255, 255, 255, 0.08);
    border-color: #334155;
    color: #f8fafc;
  }
  [data-theme="dark"] .vibrant-card.lang-modal-card {
    background: #111c33;
    border-color: #64748b;
    color: #f8fafc;
  }
  [data-theme="dark"] .lang-option-btn {
    background: #0f172a;
    border-color: #64748b;
    color: #f8fafc;
  }
  [data-theme="dark"] .lang-option-btn.active {
    background: rgba(16, 185, 129, 0.2);
    border-color: #34d399;
    color: #34d399;
  }
  [data-theme="dark"] .segmented-tabs {
    background: #1e293b;
    border-color: #334155;
  }
  [data-theme="dark"] .segmented-tab-btn {
    color: #94a3b8;
  }
  [data-theme="dark"] .segmented-tab-btn.active {
    background: #0f172a;
    color: #34d399;
  }
  [data-theme="dark"] .plate-pill {
    color: #0f172a;
  }
  [data-theme="dark"] .status-parked {
    color: #334155;
  }

  /* --- STRAIGHT TABLE ROW DIVIDERS --- */
  .luxury-table {
    border-collapse: collapse;
  }
  .luxury-table tbody tr {
    border-bottom: 1px solid var(--card-border);
  }
  .luxury-table tbody tr:last-child {
    border-bottom: none;
  }
  .luxury-table td {
    border-bottom: none !important;
  }

  /* Mask 6-digit Manager PIN visually without triggering Chrome Password Manager breach alerts */
  .pin-mask-input {
    -webkit-text-security: disc;
    text-security: disc;
  }

  /* --- VALET COMMAND CENTER LAYOUT --- */
  @keyframes urgentPulse {
    0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.35), var(--shadow-md); }
    50% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0), var(--shadow-lg); }
  }
  @keyframes liveDotPulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.45; transform: scale(0.82); }
  }
  .valet-live-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent-green);
    display: inline-block;
    animation: liveDotPulse 1.8s ease-in-out infinite;
    flex-shrink: 0;
  }
  .valet-actions-bar {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 18px;
  }
  @media (min-width: 768px) {
    .valet-actions-bar {
      display: flex;
      gap: 12px;
    }
    .valet-actions-bar > button {
      width: auto !important;
      padding-inline: 22px !important;
    }
  }
  .valet-command-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 18px;
  }
  @media (min-width: 768px) {
    .valet-command-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }
  }
  .valet-stat-tile {
    position: relative;
    background: var(--card-bg);
    border: 2px solid var(--card-border);
    border-radius: 18px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: start;
    cursor: pointer;
    font-family: var(--font-ui);
    box-shadow: var(--shadow-sm);
    transition: transform 0.16s ease, border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
  }
  .valet-stat-tile:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
  }
  .valet-stat-tile.urgent-pulse {
    border-color: rgba(239, 68, 68, 0.72);
    background: linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, var(--card-bg) 75%);
    animation: urgentPulse 2s ease-in-out infinite;
  }
  .valet-stat-count {
    font-size: 1.75rem;
    font-weight: 900;
    line-height: 1;
    letter-spacing: -0.5px;
    color: var(--text-main);
  }
  .valet-stat-label {
    font-size: 0.76rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--text-muted);
  }
  .valet-urgent-banner {
    width: 100%;
    box-sizing: border-box;
    margin-bottom: 16px;
    padding: 13px 16px;
    border-radius: 16px;
    border: 1.5px solid rgba(239, 68, 68, 0.45);
    background: linear-gradient(135deg, #dc2626 0%, #ef4444 100%);
    color: #ffffff;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    font-family: var(--font-ui);
    font-weight: 800;
    font-size: 0.9rem;
    box-shadow: 0 10px 26px rgba(239, 68, 68, 0.3);
  }
  .valet-cards-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 14px;
    align-items: start;
  }
  @media (min-width: 720px) {
    .valet-cards-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }
  }
  @media (min-width: 1120px) {
    .valet-cards-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .valet-empty-state {
    background: var(--card-bg);
    border: 1.5px dashed var(--card-border);
    border-radius: 20px;
    padding: 42px 20px;
    text-align: center;
    color: var(--text-muted);
    font-weight: 600;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }
    .valet-top-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: nowrap;
    gap: 10px;
    margin-bottom: 18px;
    width: 100%;
    box-sizing: border-box;
  }
  .valet-header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .valet-logout-btn {
    font-size: 0.84rem;
    padding: 9px 14px;
    box-shadow: none;
    width: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }
  @media (max-width: 640px) {
    .valet-header-actions .glass-icon-btn {
      width: 40px;
      height: 40px;
    }
    .valet-header-actions .lang-pill-light {
      height: 40px;
      padding: 0 10px;
      font-size: 0.78rem;
    }
    .valet-logout-btn {
      width: 40px !important;
      height: 40px;
      padding: 0 !important;
      border-radius: 50% !important;
    }
    .valet-logout-label {
      display: none;
    }
  }

  /* --- LUXURY CONCIERGE GARAGE HERO & FLEET CARDS --- */
  .garage-hero-wallet {
    position: relative;
    overflow: hidden;
    border-radius: 24px;
    padding: 22px;
    margin-bottom: 22px;
    background: linear-gradient(145deg, #0b1220 0%, #111c33 55%, #071917 100%);
    border: 1px solid rgba(52, 211, 153, 0.28);
    color: #ffffff;
    box-shadow: 0 20px 44px rgba(2, 6, 23, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.12);
    text-align: start;
  }
  .garage-hero-wallet.vip-wallet {
    background: linear-gradient(145deg, #0f172a 0%, #1c1917 55%, #1e1b12 100%);
    border-color: rgba(245, 158, 11, 0.5);
    box-shadow: 0 22px 48px rgba(2, 6, 23, 0.42), inset 0 1px 0 rgba(251, 191, 36, 0.28);
  }
  .garage-hero-glow {
    position: absolute;
    top: -65px;
    inset-inline-end: -55px;
    width: 220px;
    height: 220px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(16, 185, 129, 0.28) 0%, rgba(16, 185, 129, 0) 70%);
    pointer-events: none;
  }
  .garage-hero-wallet.vip-wallet .garage-hero-glow {
    background: radial-gradient(circle, rgba(245, 158, 11, 0.28) 0%, rgba(245, 158, 11, 0) 70%);
  }
  .garage-wallet-stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin: 16px 0 18px 0;
  }
  .garage-wallet-stat {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 14px;
    padding: 10px 12px;
    backdrop-filter: blur(8px);
  }
  .garage-wallet-stat-val {
    font-size: 1.35rem;
    font-weight: 900;
    line-height: 1.1;
    color: #ffffff;
  }
  .garage-wallet-stat-lbl {
    font-size: 0.7rem;
    font-weight: 700;
    color: #94a3b8;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    margin-top: 3px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .garage-wallet-actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .garage-car-card-pro {
    position: relative;
    overflow: hidden;
    border-radius: 22px;
    padding: 22px;
    background: linear-gradient(150deg, #0f172a 0%, #17253d 60%, #0d1b2a 100%);
    border: 1px solid rgba(255, 255, 255, 0.11);
    color: #ffffff;
    box-shadow: 0 16px 36px rgba(2, 6, 23, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.12);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 215px;
    text-align: start;
    transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
  }
  .garage-car-card-pro:hover {
    transform: translateY(-3px);
    border-color: rgba(52, 211, 153, 0.42);
    box-shadow: 0 22px 44px rgba(2, 6, 23, 0.36);
  }
  .garage-car-watermark {
    position: absolute;
    bottom: 52px;
    inset-inline-end: -14px;
    opacity: 0.06;
    color: #ffffff;
    pointer-events: none;
  }
  .plate-pill-pro {
    display: inline-flex;
    align-items: stretch;
    background: #fef08a;
    color: #0f172a;
    border: 2px solid #0f172a;
    border-radius: 9px;
    overflow: hidden;
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.28);
    font-family: monospace;
    font-weight: 900;
    font-size: 0.98rem;
    letter-spacing: 1.5px;
  }
  .plate-pill-stripe {
    width: 11px;
    background: #1d4ed8;
    flex-shrink: 0;
  }
  .plate-pill-text {
    padding: 5px 12px;
  }
  .car-color-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    border: 1.5px solid rgba(255, 255, 255, 0.55);
    display: inline-block;
    flex-shrink: 0;
  }

  /* --- VALET SCANNER LOAD BUTTON, SPINNER & ERROR BANNER --- */
  @keyframes tbSpinnerRotate {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  .scanner-lookup-form {
    display: flex;
    align-items: stretch;
    gap: 8px;
    margin-block-end: 16px;
  }
  .scanner-lookup-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 46px;
    border-radius: 12px !important;
    padding-inline: 14px !important;
    text-transform: uppercase;
    font-weight: 700 !important;
    font-variant-numeric: tabular-nums;
  }
  .scanner-lookup-input[dir="ltr"] {
    unicode-bidi: isolate;
  }
  .scanner-load-btn {
    width: auto !important;
    min-width: 124px;
    height: 46px;
    flex-shrink: 0;
    border-radius: 12px !important;
    padding-block: 0 !important;
    padding-inline: 18px !important;
    display: inline-flex !important;
    align-items: center;
    justify-content: center;
    gap: 8px;
    white-space: nowrap !important;
    border: 1.5px solid transparent !important;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out, box-shadow 180ms ease-out, transform 180ms ease-out !important;
  }
  .scanner-load-btn[aria-busy="true"],
  .scanner-load-btn:disabled {
    background: #070d19 !important;
    color: #f8fafc !important;
    border-color: rgba(16, 185, 129, 0.55) !important;
    box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
    cursor: not-allowed !important;
    transform: none !important;
  }
  .scanner-load-spinner {
    width: 15px;
    height: 15px;
    border-radius: 50%;
    border: 2px solid rgba(16, 185, 129, 0.25);
    border-top-color: #10b981;
    animation: tbSpinnerRotate 0.7s linear infinite;
    flex-shrink: 0;
    box-sizing: border-box;
  }
  .scanner-error-banner {
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding-block: 10px;
    padding-inline: 12px;
    border-radius: 12px;
    margin-block-end: 12px;
    font-size: 0.85rem;
    font-weight: 700;
    text-align: start;
    background: #fef2f2;
    color: #b91c1c;
    border: 1px solid rgba(239, 68, 68, 0.3);
  }
  [data-theme="dark"] .scanner-error-banner {
    background: rgba(239, 68, 68, 0.14);
    color: #fca5a5;
    border-color: rgba(239, 68, 68, 0.45);
  }

  /* --- VALET SCANNER DISAMBIGUATION LIST (TAPBRING DARK-LUXURY & LIGHT WCAG AA) --- */
  .scanner-disambig-panel {
    text-align: start;
    margin-block-end: 14px;
  }
  .scanner-disambig-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    margin-block-end: 10px;
  }
  .scanner-disambig-prompt {
    margin: 0;
    font-size: 0.8rem;
    font-weight: 800;
    color: #b45309;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }
  [data-theme="dark"] .scanner-disambig-prompt {
    color: #fbbf24;
  }
  .scanner-disambig-count {
    font-size: 0.72rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    padding-block: 3px;
    padding-inline: 9px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.12);
    color: #047857;
    border: 1px solid rgba(16, 185, 129, 0.32);
    white-space: nowrap;
  }
  [data-theme="dark"] .scanner-disambig-count {
    background: rgba(16, 185, 129, 0.16);
    color: #34d399;
    border-color: rgba(16, 185, 129, 0.38);
  }
  .scanner-disambig-count--blocked {
    background: rgba(220, 38, 38, 0.1);
    color: #b91c1c;
    border-color: rgba(220, 38, 38, 0.3);
  }
  [data-theme="dark"] .scanner-disambig-count--blocked {
    background: rgba(239, 68, 68, 0.16);
    color: #fca5a5;
    border-color: rgba(248, 113, 113, 0.4);
  }
  .scanner-match-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-height: 264px;
    overflow-y: auto;
    padding-block-end: 2px;
  }
  .scanner-match-item {
    margin: 0;
    padding: 0;
  }
  .scanner-match-card {
    width: 100%;
    box-sizing: border-box;
    text-align: start;
    min-height: 60px;
    padding-block: 12px;
    padding-inline: 14px;
    border-radius: 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-family: var(--font-ui);
    transition: background 180ms ease-out, border-color 180ms ease-out, box-shadow 180ms ease-out, transform 180ms ease-out;
  }
  .scanner-match-card--selectable {
    background: #ffffff;
    border: 1.5px solid #cbd5e1;
    color: #0f172a;
    cursor: pointer;
    box-shadow: var(--shadow-sm);
  }
  .scanner-match-card--selectable:hover,
  .scanner-match-card--selectable:focus-visible {
    outline: none;
    background: #f0fdf4;
    border-color: #10b981;
    box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.18);
  }
  [data-theme="dark"] .scanner-match-card--selectable {
    background: #0f172a;
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #f8fafc;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  }
  [data-theme="dark"] .scanner-match-card--selectable:hover,
  [data-theme="dark"] .scanner-match-card--selectable:focus-visible {
    background: #162036;
    border-color: rgba(16, 185, 129, 0.72);
    box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.22);
  }
  .scanner-match-card--blocked {
    background: #fef2f2;
    border: 1.5px solid rgba(220, 38, 38, 0.28);
    border-inline-start: 4px solid #dc2626;
    color: #0f172a;
    cursor: default;
    user-select: none;
  }
  [data-theme="dark"] .scanner-match-card--blocked {
    background: #070d19;
    border: 1px solid rgba(248, 113, 113, 0.34);
    border-inline-start: 4px solid #ef4444;
    color: #e2e8f0;
  }
  .scanner-match-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    width: 100%;
  }
  .scanner-match-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 800;
    font-size: 0.96rem;
    min-width: 0;
    flex: 1 1 auto;
    color: inherit;
  }
  .scanner-match-title-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .scanner-match-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    width: 100%;
  }
  .scanner-plate-chip {
    display: inline-flex;
    align-items: center;
    background: #fef08a;
    color: #0f172a;
    border: 1.5px solid #0f172a;
    border-radius: 7px;
    padding-block: 2px;
    padding-inline: 8px;
    font-family: monospace;
    font-weight: 900;
    font-size: 0.82rem;
    letter-spacing: 1px;
    font-variant-numeric: tabular-nums;
    unicode-bidi: isolate;
    line-height: 1.3;
  }
  .scanner-match-card--blocked .scanner-plate-chip {
    opacity: 0.82;
  }
  .scanner-meta-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding-block: 3px;
    padding-inline: 8px;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 700;
    background: rgba(15, 23, 42, 0.06);
    color: #334155;
    border: 1px solid rgba(15, 23, 42, 0.08);
    line-height: 1.25;
  }
  [data-theme="dark"] .scanner-meta-pill {
    background: rgba(255, 255, 255, 0.07);
    color: #e2e8f0;
    border-color: rgba(255, 255, 255, 0.09);
  }
  .scanner-code-pill {
    font-family: monospace;
    font-variant-numeric: tabular-nums;
    unicode-bidi: isolate;
  }
  .scanner-color-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 1.5px solid rgba(15, 23, 42, 0.28);
    display: inline-block;
    flex-shrink: 0;
  }
  [data-theme="dark"] .scanner-color-dot {
    border-color: rgba(255, 255, 255, 0.45);
  }
  .scanner-select-cta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding-block: 5px;
    padding-inline: 10px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 0.78rem;
    color: #047857;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(16, 185, 129, 0.35);
    white-space: nowrap;
    flex-shrink: 0;
  }
  [data-theme="dark"] .scanner-select-cta {
    color: #34d399;
    background: rgba(16, 185, 129, 0.16);
    border-color: rgba(16, 185, 129, 0.42);
  }
  .scanner-parked-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding-block: 4px;
    padding-inline: 9px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 0.72rem;
    background: rgba(220, 38, 38, 0.12);
    color: #b91c1c;
    border: 1px solid rgba(220, 38, 38, 0.32);
    white-space: nowrap;
    flex-shrink: 0;
  }
  [data-theme="dark"] .scanner-parked-chip {
    background: rgba(239, 68, 68, 0.2);
    color: #fca5a5;
    border-color: rgba(248, 113, 113, 0.45);
  }
  .scanner-blocked-reason {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    font-size: 0.78rem;
    font-weight: 700;
    line-height: 1.35;
    padding-block: 6px;
    padding-inline: 10px;
    border-radius: 9px;
    background: rgba(220, 38, 38, 0.08);
    color: #991b1b;
  }
  [data-theme="dark"] .scanner-blocked-reason {
    background: rgba(239, 68, 68, 0.12);
    color: #fca5a5;
  }
  .scanner-reset-btn {
    width: 100%;
    min-height: 44px;
    margin-block-start: 10px;
    padding-block: 10px;
    padding-inline: 14px;
    border-radius: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    font-family: var(--font-ui);
    font-size: 0.88rem;
    font-weight: 800;
    cursor: pointer;
    background: #f8fafc;
    color: #0f172a;
    border: 1.5px solid #cbd5e1;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out;
  }
  .scanner-reset-btn:hover,
  .scanner-reset-btn:focus-visible {
    outline: none;
    background: #e2e8f0;
    border-color: #94a3b8;
  }
  [data-theme="dark"] .scanner-reset-btn {
    background: #070d19;
    color: #f8fafc;
    border: 1px solid rgba(255, 255, 255, 0.14);
  }
  [data-theme="dark"] .scanner-reset-btn:hover,
  [data-theme="dark"] .scanner-reset-btn:focus-visible {
    background: #162036;
    border-color: rgba(16, 185, 129, 0.55);
  }
  .scanner-close-btn {
    width: 100%;
    min-height: 44px;
    padding-block: 12px;
    padding-inline: 16px;
    border-radius: 12px;
  }

  /* --- WEB APP STORE / GOOGLE PLAY BADGES (DARK LUXURY) --- */
  .store-badges-row {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: 12px;
    margin-block-start: 18px;
    width: 100%;
    max-width: 480px;
    box-sizing: border-box;
  }
  .store-badge-btn,
  .landing-light-lock .store-badge-btn {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding-block: 8px;
    padding-inline: 16px;
    border-radius: 12px;
    background: #0f172a !important;
    border: 1px solid rgba(255, 255, 255, 0.12) !important;
    color: #f8fafc !important;
    text-decoration: none;
    text-align: start;
    box-sizing: border-box;
    font-family: var(--font-ui);
    backdrop-filter: blur(10px);
    box-shadow: 0 8px 22px rgba(2, 6, 23, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.06);
    transition: border-color 180ms ease-out, box-shadow 180ms ease-out, background 180ms ease-out, transform 180ms ease-out;
  }
  .store-badge-btn--live {
    cursor: pointer;
  }
  .store-badge-btn--live:hover,
  .landing-light-lock .store-badge-btn--live:hover {
    background: #162036 !important;
    border-color: rgba(16, 185, 129, 0.65) !important;
    box-shadow: 0 10px 26px rgba(16, 185, 129, 0.18), 0 0 0 1px rgba(16, 185, 129, 0.25);
    transform: translateY(-1px);
  }
  .store-badge-btn--live:focus-visible,
  .landing-light-lock .store-badge-btn--live:focus-visible {
    outline: none;
    border-color: #10b981 !important;
    box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.32);
  }
  .store-badge-btn--live:active {
    transform: scale(0.98);
  }
  .store-badge-btn--soon,
  .landing-light-lock .store-badge-btn--soon {
    background: rgba(15, 23, 42, 0.72) !important;
    border-color: rgba(255, 255, 255, 0.08) !important;
    color: #94a3b8 !important;
    cursor: default;
    user-select: none;
    box-shadow: none;
  }
  .store-badge-icon {
    flex-shrink: 0;
    color: #f8fafc;
  }
  .store-badge-btn--soon .store-badge-icon {
    color: #94a3b8;
    opacity: 0.75;
  }
  .store-badge-copy {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    line-height: 1.15;
    min-width: 0;
  }
  .store-badge-eyebrow {
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.3px;
    color: #cbd5e1;
    white-space: nowrap;
  }
  .store-badge-eyebrow--soon {
    color: #fbbf24;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .store-badge-title {
    font-size: 0.98rem;
    font-weight: 800;
    letter-spacing: -0.2px;
    color: #f8fafc;
    white-space: nowrap;
    unicode-bidi: isolate;
  }
  .store-badge-title--soon {
    color: #cbd5e1;
    font-weight: 700;
  }
  @media (max-width: 768px) {
    .store-badges-row {
      max-width: 100%;
    }
    .store-badge-btn {
      flex: 1 1 155px;
      justify-content: center;
    }
  }

  /* --- DEV & SUPPORT PORTAL SHELL + DARK-LUXURY & LIGHT WCAG 2.2 AA SYSTEM --- */
  .dev-portal-scope,
  .support-portal-scope {
    --dp-canvas: #f1f5f9;
    --dp-surface: #ffffff;
    --dp-surface-elevated: #f8fafc;
    --dp-surface-hover: #f1f5f9;
    --dp-table-head-bg: #f8fafc;
    --dp-table-head-text: #334155;
    --dp-border-subtle: #cbd5e1;
    --dp-border-control: #64748b;
    --dp-text-primary: #0f172a;
    --dp-text-secondary: #334155;
    --dp-text-muted: #475569;
    --dp-link: #0369a1;
    --dp-eyebrow: #047857;
    --dp-focus: #047857;
    --dp-focus-glow: rgba(4, 120, 87, 0.22);

    --dp-emerald-bg: #ecfdf5;
    --dp-emerald-text: #065f46;
    --dp-emerald-border: #10b981;
    --dp-emerald-inline: #047857;
    --dp-emerald-cta-bg: #047857;
    --dp-emerald-cta-hover: #065f46;
    --dp-emerald-cta-text: #ffffff;

    --dp-amber-bg: #fef3c7;
    --dp-amber-text: #92400e;
    --dp-amber-border: #d97706;
    --dp-amber-inline: #b45309;

    --dp-crimson-bg: #fee2e2;
    --dp-crimson-text: #991b1b;
    --dp-crimson-border: #dc2626;
    --dp-crimson-hover-bg: #dc2626;
    --dp-crimson-hover-text: #ffffff;

    --dp-sapphire-bg: #dbeafe;
    --dp-sapphire-text: #1e40af;
    --dp-sapphire-border: #2563eb;
    --dp-sapphire-btn-bg: #eff6ff;

    --dp-violet-bg: #f3e8ff;
    --dp-violet-text: #5b21b6;
    --dp-violet-border: #7c3aed;

    --dp-neutral-chip-bg: #e2e8f0;
    --dp-neutral-chip-text: #334155;
    --dp-neutral-chip-border: #94a3b8;

    --dp-pill-bg: #f8fafc;
    --dp-pill-text: #334155;
    --dp-pill-active-bg: #0f172a;
    --dp-pill-active-text: #ffffff;
    --dp-pill-active-border: #047857;

    --dp-nav-bg: #ffffff;
    --dp-nav-text: #334155;
    --dp-nav-border: #94a3b8;
    --dp-nav-hover-bg: #f8fafc;
    --dp-nav-hover-text: #0f172a;
    --dp-nav-active-bg: #0f172a;
    --dp-nav-active-text: #ffffff;
    --dp-nav-active-border: #0f172a;

    --dp-header-btn-bg: #ffffff;
    --dp-header-btn-text: #0f172a;
    --dp-header-btn-border: #64748b;
    --dp-header-btn-hover-bg: #e2e8f0;
    --dp-header-btn-hover-border: #334155;

    --dp-input-bg: #f8fafc;
    --dp-input-focus-bg: #ffffff;
    --dp-chevron-color: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23334155' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
    --dp-shadow: 0 12px 32px rgba(15, 23, 42, 0.1);

    background-color: var(--dp-canvas) !important;
    color: var(--dp-text-primary);
    text-align: start;
  }

  [data-theme="dark"] .dev-portal-scope,
  [data-theme="dark"] .support-portal-scope {
    --dp-canvas: #070d19;
    --dp-surface: #0f172a;
    --dp-surface-elevated: #162036;
    --dp-surface-hover: #162036;
    --dp-table-head-bg: #070d19;
    --dp-table-head-text: #cbd5e1;
    --dp-border-subtle: rgba(255, 255, 255, 0.1);
    --dp-border-control: #64748b;
    --dp-text-primary: #f8fafc;
    --dp-text-secondary: #cbd5e1;
    --dp-text-muted: #94a3b8;
    --dp-link: #7dd3fc;
    --dp-eyebrow: #34d399;
    --dp-focus: #34d399;
    --dp-focus-glow: rgba(52, 211, 153, 0.24);

    --dp-emerald-bg: rgba(16, 185, 129, 0.16);
    --dp-emerald-text: #6ee7b7;
    --dp-emerald-border: rgba(52, 211, 153, 0.48);
    --dp-emerald-inline: #34d399;
    --dp-emerald-cta-bg: #10b981;
    --dp-emerald-cta-hover: #34d399;
    --dp-emerald-cta-text: #052e16;

    --dp-amber-bg: rgba(245, 158, 11, 0.16);
    --dp-amber-text: #fcd34d;
    --dp-amber-border: rgba(251, 191, 36, 0.48);
    --dp-amber-inline: #fbbf24;

    --dp-crimson-bg: #2d1117;
    --dp-crimson-text: #fca5a5;
    --dp-crimson-border: #f87171;
    --dp-crimson-hover-bg: #dc2626;
    --dp-crimson-hover-text: #ffffff;

    --dp-sapphire-bg: rgba(59, 130, 246, 0.18);
    --dp-sapphire-text: #93c5fd;
    --dp-sapphire-border: #60a5fa;
    --dp-sapphire-btn-bg: #13223d;

    --dp-violet-bg: rgba(139, 92, 246, 0.18);
    --dp-violet-text: #d8b4fe;
    --dp-violet-border: rgba(192, 132, 252, 0.5);

    --dp-neutral-chip-bg: rgba(148, 163, 184, 0.16);
    --dp-neutral-chip-text: #cbd5e1;
    --dp-neutral-chip-border: rgba(148, 163, 184, 0.45);

    --dp-pill-bg: #162036;
    --dp-pill-text: #cbd5e1;
    --dp-pill-active-bg: #064e3b;
    --dp-pill-active-text: #6ee7b7;
    --dp-pill-active-border: #10b981;

    --dp-nav-bg: #0f172a;
    --dp-nav-text: #cbd5e1;
    --dp-nav-border: rgba(255, 255, 255, 0.16);
    --dp-nav-hover-bg: #162036;
    --dp-nav-hover-text: #f8fafc;
    --dp-nav-active-bg: #10b981;
    --dp-nav-active-text: #052e16;
    --dp-nav-active-border: #34d399;

    --dp-header-btn-bg: #162036;
    --dp-header-btn-text: #f8fafc;
    --dp-header-btn-border: #64748b;
    --dp-header-btn-hover-bg: #1e293b;
    --dp-header-btn-hover-border: #94a3b8;

    --dp-input-bg: #162036;
    --dp-input-focus-bg: #0f172a;
    --dp-chevron-color: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23cbd5e1' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
    --dp-shadow: 0 20px 44px rgba(0, 0, 0, 0.5);
  }

  .dp-num {
    font-variant-numeric: tabular-nums;
  }
  .dp-ltr {
    direction: ltr;
    unicode-bidi: isolate;
  }
  .dp-mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }

  /* Header Bar */
  .dp-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-block-end: 24px;
    flex-wrap: wrap;
    gap: 16px;
    text-align: start;
  }
  .dp-header-eyebrow {
    color: var(--dp-eyebrow);
    font-weight: 800;
    font-size: 0.8rem;
    letter-spacing: 1px;
    text-transform: uppercase;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }
  .dp-header-title {
    margin: 2px 0 0 0;
    font-size: 2.1rem;
    font-weight: 800;
    letter-spacing: -0.8px;
    line-height: 1.15;
    color: var(--dp-text-primary);
  }
  .dp-header-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .dp-push-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding-block: 0;
    padding-inline: 14px;
    border-radius: 999px;
    font-size: 0.8rem;
    font-weight: 800;
    box-sizing: border-box;
  }
  .dp-push-badge--armed {
    background: var(--dp-emerald-bg);
    color: var(--dp-emerald-text);
    border: 1.5px solid var(--dp-emerald-border);
  }
  .dp-push-badge--unarmed {
    background: var(--dp-amber-bg);
    color: var(--dp-amber-text);
    border: 1.5px solid var(--dp-amber-border);
  }

  .dev-lang-toggle-btn,
  .dev-theme-toggle-btn,
  .dev-header-logout-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    min-width: 44px;
    padding-block: 0;
    padding-inline: 14px;
    border-radius: 12px;
    background: var(--dp-header-btn-bg);
    color: var(--dp-header-btn-text);
    border: 1.5px solid var(--dp-header-btn-border);
    font-family: var(--font-ui);
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, box-shadow 180ms ease-out, color 180ms ease-out !important;
  }
  .dev-lang-toggle-btn:hover,
  .dev-theme-toggle-btn:hover,
  .dev-header-logout-btn:hover {
    background: var(--dp-header-btn-hover-bg);
    border-color: var(--dp-header-btn-hover-border);
    color: var(--dp-text-primary);
  }
  .dev-lang-toggle-btn:focus-visible,
  .dev-theme-toggle-btn:focus-visible,
  .dev-header-logout-btn:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 2px;
    border-color: var(--dp-focus);
  }
  .dp-theme-icon-sun {
    color: #fcd34d;
  }
  .dp-theme-icon-moon {
    color: #1e40af;
  }
  [data-theme="dark"] .dp-theme-icon-moon {
    color: #93c5fd;
  }

  /* Primary Navigation Tabs */
  .dp-nav-tabs {
    display: flex;
    gap: 10px;
    margin-block-end: 24px;
    overflow-x: auto;
    padding-block-end: 6px;
    scrollbar-width: none;
  }
  .dp-nav-tabs::-webkit-scrollbar {
    display: none;
  }
  .dp-nav-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding-block: 0;
    padding-inline: 16px;
    border-radius: 12px;
    border: 1.5px solid var(--dp-nav-border);
    background: var(--dp-nav-bg);
    color: var(--dp-nav-text);
    font-family: var(--font-ui);
    font-size: 0.88rem;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
    flex: 0 0 auto;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out !important;
  }
  .dp-nav-tab:hover {
    background: var(--dp-nav-hover-bg);
    color: var(--dp-nav-hover-text);
    border-color: var(--dp-focus);
  }
  .dp-nav-tab.is-active {
    background: var(--dp-nav-active-bg);
    color: var(--dp-nav-active-text);
    border-color: var(--dp-nav-active-border);
  }
  .dp-nav-tab:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 2px;
  }
  .dp-nav-badge {
    background: #10b981;
    color: #052e16;
    font-size: 0.7rem;
    font-weight: 900;
    padding-block: 2px;
    padding-inline: 7px;
    border-radius: 999px;
    line-height: 1.2;
  }
  [data-theme="dark"] .dp-nav-tab.is-active .dp-nav-badge {
    background: #052e16;
    color: #6ee7b7;
  }

  /* Tab Stack, Surfaces & Cards */
  .dp-stack {
    display: grid;
    grid-template-columns: 1fr;
    gap: 20px;
  }
  .dp-card {
    background: var(--dp-surface);
    border: 1px solid var(--dp-border-subtle);
    border-radius: 16px;
    padding-block: 22px;
    padding-inline: 24px;
    box-shadow: var(--dp-shadow);
    box-sizing: border-box;
    text-align: start;
    color: var(--dp-text-primary);
  }
  .dp-card-title {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 900;
    color: var(--dp-text-primary);
    letter-spacing: -0.2px;
  }
  .dp-card-subtitle {
    margin-block: 6px 0;
    margin-inline: 0;
    font-size: 0.88rem;
    font-weight: 500;
    line-height: 1.45;
    color: var(--dp-text-muted);
  }
  .dp-card-header-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 16px;
    margin-block-end: 16px;
  }

  /* Responsive Forms, Micro-Labels & Non-Clipping Controls */
  .dp-form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 14px;
    align-items: end;
    margin-block-start: 16px;
  }
  .dp-form-grid--2col {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 12px;
    align-items: end;
  }
  .dp-form-grid--3col {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    align-items: end;
  }
  .dp-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .dp-field-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.55px;
    color: var(--dp-text-secondary);
    line-height: 1.25;
  }
  .dp-field-label--violet {
    color: var(--dp-violet-text);
  }
  .dp-field-optional {
    font-weight: 700;
    color: var(--dp-text-muted);
    text-transform: none;
    letter-spacing: 0;
  }
  .dp-input,
  .dp-select {
    width: 100%;
    min-height: 44px;
    padding-block: 10px;
    padding-inline: 14px;
    border-radius: 12px;
    border: 1.5px solid var(--dp-border-control);
    background-color: var(--dp-input-bg);
    color: var(--dp-text-primary);
    font-family: var(--font-ui);
    font-size: 0.94rem;
    font-weight: 600;
    box-sizing: border-box;
    transition: border-color 180ms ease-out, background-color 180ms ease-out, box-shadow 180ms ease-out;
  }
  .dp-input::placeholder {
    color: var(--dp-text-muted);
    opacity: 1;
  }
  .dp-input:focus,
  .dp-select:focus {
    outline: none;
    background-color: var(--dp-input-focus-bg);
    border-color: var(--dp-focus);
    box-shadow: 0 0 0 3px var(--dp-focus-glow);
  }
  .dp-input:focus-visible,
  .dp-select:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 1px;
  }
  .dp-select {
    appearance: none;
    -webkit-appearance: none;
    -moz-appearance: none;
    padding-inline-start: 14px;
    padding-inline-end: 38px;
    background-image: var(--dp-chevron-color);
    background-repeat: no-repeat;
    background-size: 16px 16px;
    background-position: right 12px center;
    cursor: pointer;
    text-overflow: ellipsis;
  }
  [dir="rtl"] .dp-select {
    background-position: left 12px center;
  }
  .dp-select option {
    background-color: var(--dp-surface);
    color: var(--dp-text-primary);
  }
  .dp-select--inline {
    width: auto;
    min-width: 185px;
    max-width: 100%;
  }

  .dp-checkbox-card {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding-block: 8px;
    padding-inline: 12px;
    border-radius: 12px;
    background: var(--dp-surface-elevated);
    border: 1.5px solid var(--dp-border-subtle);
    color: var(--dp-text-primary);
    font-size: 0.84rem;
    font-weight: 700;
    cursor: pointer;
    box-sizing: border-box;
    width: 100%;
  }
  .dp-checkbox-card--amber {
    background: var(--dp-amber-bg);
    border-color: var(--dp-amber-border);
    color: var(--dp-amber-text);
    align-items: flex-start;
    padding-block: 11px;
  }
  .dp-checkbox-card input[type="checkbox"] {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    accent-color: #10b981;
    cursor: pointer;
  }

  .dp-search-wrap {
    position: relative;
    width: 100%;
  }
  .dp-search-icon {
    position: absolute;
    inset-inline-start: 14px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--dp-text-muted);
    pointer-events: none;
  }
  .dp-search-input {
    padding-inline-start: 40px;
  }

  /* Filter Pills & Sub-Tabs */
  .dp-pill-group {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }
  .dp-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 40px;
    padding-block: 0;
    padding-inline: 14px;
    border-radius: 999px;
    border: 1.5px solid var(--dp-border-control);
    background: var(--dp-pill-bg);
    color: var(--dp-pill-text);
    font-family: var(--font-ui);
    font-size: 0.82rem;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out !important;
  }
  .dp-pill:hover {
    border-color: var(--dp-focus);
    color: var(--dp-text-primary);
  }
  .dp-pill.is-active {
    background: var(--dp-pill-active-bg);
    color: var(--dp-pill-active-text);
    border-color: var(--dp-pill-active-border);
  }
  .dp-pill:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 2px;
  }

  .dp-subtabs {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .dp-subtab {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 44px;
    padding-block: 0;
    padding-inline: 18px;
    border-radius: 12px;
    border: 1.5px solid var(--dp-nav-border);
    background: var(--dp-nav-bg);
    color: var(--dp-nav-text);
    font-family: var(--font-ui);
    font-size: 0.86rem;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out !important;
  }
  .dp-subtab:hover {
    border-color: var(--dp-focus);
    color: var(--dp-text-primary);
  }
  .dp-subtab.is-active {
    background: var(--dp-pill-active-bg);
    color: var(--dp-pill-active-text);
    border-color: var(--dp-pill-active-border);
  }
  .dp-subtab:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 2px;
  }

  /* Tables & Directory Cards */
  .dp-table-card {
    background: var(--dp-surface);
    border: 1px solid var(--dp-border-subtle);
    border-radius: 16px;
    overflow: hidden;
    box-shadow: var(--dp-shadow);
    text-align: start;
    color: var(--dp-text-primary);
  }
  .dp-table-card-toolbar {
    padding-block: 18px;
    padding-inline: 22px;
    border-bottom: 1px solid var(--dp-border-subtle);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .dp-table-card-bar {
    background: var(--dp-table-head-bg);
    padding-block: 14px;
    padding-inline: 22px;
    border-bottom: 1px solid var(--dp-border-subtle);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .dp-table-scroll {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .dp-table {
    width: 100%;
    border-collapse: collapse;
    text-align: start;
    color: var(--dp-text-primary);
  }
  .dp-table thead th {
    padding-block: 14px;
    padding-inline: 16px;
    background: var(--dp-table-head-bg);
    color: var(--dp-table-head-text);
    border-bottom: 1.5px solid var(--dp-border-subtle);
    font-size: 0.78rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.55px;
    text-align: start;
    white-space: nowrap;
  }
  .dp-table tbody tr {
    border-bottom: 1px solid var(--dp-border-subtle);
    transition: background 150ms ease-out;
  }
  .dp-table tbody tr:last-child {
    border-bottom: none;
  }
  .dp-table tbody tr:hover {
    background: var(--dp-surface-hover);
  }
  .dp-table tbody td {
    padding-block: 15px;
    padding-inline: 16px;
    vertical-align: top;
    color: var(--dp-text-primary);
  }
  .dp-empty-state {
    padding-block: 38px;
    padding-inline: 24px;
    text-align: center;
    color: var(--dp-text-muted);
    font-size: 0.92rem;
    font-weight: 600;
    margin: 0;
  }

  /* Typography Helpers */
  .dp-text-primary {
    color: var(--dp-text-primary);
    font-weight: 800;
  }
  .dp-text-secondary {
    color: var(--dp-text-secondary);
    font-weight: 600;
  }
  .dp-text-muted {
    color: var(--dp-text-muted);
    font-weight: 600;
  }
  .dp-text-link {
    color: var(--dp-link);
    font-weight: 700;
    word-break: break-word;
  }
  .dp-text-emerald {
    color: var(--dp-emerald-inline);
    font-weight: 800;
  }
  .dp-text-amber {
    color: var(--dp-amber-inline);
    font-weight: 800;
  }

  /* Semantic Chips, Badges & Plates */
  .dp-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding-block: 3px;
    padding-inline: 10px;
    border-radius: 999px;
    font-size: 0.74rem;
    font-weight: 800;
    letter-spacing: 0.3px;
    white-space: nowrap;
    line-height: 1.3;
  }
  .dp-chip--upper {
    text-transform: uppercase;
  }
  .dp-chip--emerald {
    background: var(--dp-emerald-bg);
    color: var(--dp-emerald-text);
    border: 1px solid var(--dp-emerald-border);
  }
  .dp-chip--sapphire {
    background: var(--dp-sapphire-bg);
    color: var(--dp-sapphire-text);
    border: 1px solid var(--dp-sapphire-border);
  }
  .dp-chip--amber {
    background: var(--dp-amber-bg);
    color: var(--dp-amber-text);
    border: 1px solid var(--dp-amber-border);
  }
  .dp-chip--crimson {
    background: var(--dp-crimson-bg);
    color: var(--dp-crimson-text);
    border: 1px solid var(--dp-crimson-border);
  }
  .dp-chip--violet {
    background: var(--dp-violet-bg);
    color: var(--dp-violet-text);
    border: 1px solid var(--dp-violet-border);
  }
  .dp-chip--neutral {
    background: var(--dp-neutral-chip-bg);
    color: var(--dp-neutral-chip-text);
    border: 1px solid var(--dp-neutral-chip-border);
  }

  .dp-plate {
    display: inline-flex;
    align-items: center;
    padding-block: 2px;
    padding-inline: 8px;
    border-radius: 6px;
    background: #fef08a;
    color: #0f172a;
    border: 1.5px solid #0f172a;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.82rem;
    font-weight: 900;
    letter-spacing: 0.7px;
    line-height: 1.3;
  }

  /* Quick Plan Selector (Theme-Aware per Tier) */
  .dp-plan-select {
    appearance: none;
    -webkit-appearance: none;
    -moz-appearance: none;
    min-height: 38px;
    padding-block: 6px;
    padding-inline-start: 11px;
    padding-inline-end: 34px;
    border-radius: 10px;
    font-family: var(--font-ui);
    font-size: 0.82rem;
    font-weight: 800;
    cursor: pointer;
    background-image: var(--dp-chevron-color);
    background-repeat: no-repeat;
    background-size: 14px 14px;
    background-position: right 10px center;
    box-sizing: border-box;
    transition: border-color 180ms ease-out, box-shadow 180ms ease-out;
  }
  [dir="rtl"] .dp-plan-select {
    background-position: left 10px center;
  }
  .dp-plan-select:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 1px;
  }
  .dp-plan-select option {
    background-color: var(--dp-surface);
    color: var(--dp-text-primary);
  }
  .dp-plan-select--essential {
    background-color: var(--dp-neutral-chip-bg);
    color: var(--dp-neutral-chip-text);
    border: 1.5px solid var(--dp-neutral-chip-border);
  }
  .dp-plan-select--boutique {
    background-color: var(--dp-sapphire-bg);
    color: var(--dp-sapphire-text);
    border: 1.5px solid var(--dp-sapphire-border);
  }
  .dp-plan-select--signature {
    background-color: var(--dp-emerald-bg);
    color: var(--dp-emerald-text);
    border: 1.5px solid var(--dp-emerald-border);
  }
  .dp-plan-select--elite {
    background-color: var(--dp-amber-bg);
    color: var(--dp-amber-text);
    border: 1.5px solid var(--dp-amber-border);
  }
  .dp-plan-select--enterprise {
    background-color: var(--dp-violet-bg);
    color: var(--dp-violet-text);
    border: 1.5px solid var(--dp-violet-border);
  }

  /* Buttons */
  .dp-row-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }
  .dp-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    padding-block: 0;
    padding-inline: 14px;
    border-radius: 12px;
    font-family: var(--font-ui);
    font-size: 0.84rem;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
    text-decoration: none;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out, opacity 180ms ease-out !important;
  }
  .dp-btn--sm {
    min-height: 36px;
    padding-inline: 11px;
    border-radius: 10px;
    font-size: 0.8rem;
  }
  .dp-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .dp-btn:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 2px;
  }
  .dp-btn--emerald {
    background: var(--dp-emerald-cta-bg);
    color: var(--dp-emerald-cta-text);
    border: 1.5px solid var(--dp-emerald-border);
  }
  .dp-btn--emerald:hover:not(:disabled) {
    background: var(--dp-emerald-cta-hover);
  }
  .dp-btn--sapphire {
    background: var(--dp-sapphire-btn-bg);
    color: var(--dp-sapphire-text);
    border: 1.5px solid var(--dp-sapphire-border);
  }
  .dp-btn--sapphire:hover:not(:disabled) {
    background: var(--dp-sapphire-bg);
  }
  .dp-btn--amber {
    background: var(--dp-amber-bg);
    color: var(--dp-amber-text);
    border: 1.5px solid var(--dp-amber-border);
  }
  .dp-btn--amber:hover:not(:disabled) {
    filter: brightness(0.96);
  }
  .dp-btn--violet {
    background: var(--dp-violet-bg);
    color: var(--dp-violet-text);
    border: 1.5px solid var(--dp-violet-border);
  }
  .dp-btn--neutral {
    background: var(--dp-surface-elevated);
    color: var(--dp-text-primary);
    border: 1.5px solid var(--dp-border-control);
  }
  .dp-btn--neutral:hover:not(:disabled) {
    border-color: var(--dp-focus);
  }
  .dp-btn--crimson {
    background: var(--dp-crimson-bg);
    color: var(--dp-crimson-text);
    border: 1.5px solid var(--dp-crimson-border);
  }
  .dp-btn--crimson:hover:not(:disabled) {
    background: var(--dp-crimson-hover-bg);
    color: var(--dp-crimson-hover-text);
  }

  /* KPI Boxes & Revenue Hero Cards */
  .dp-kpi-row {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .dp-kpi {
    min-width: 92px;
    padding-block: 10px;
    padding-inline: 14px;
    border-radius: 12px;
    text-align: center;
    box-sizing: border-box;
  }
  .dp-kpi--emerald {
    background: var(--dp-emerald-bg);
    border: 1px solid var(--dp-emerald-border);
    color: var(--dp-emerald-text);
  }
  .dp-kpi--amber {
    background: var(--dp-amber-bg);
    border: 1px solid var(--dp-amber-border);
    color: var(--dp-amber-text);
  }
  .dp-kpi--violet {
    background: var(--dp-violet-bg);
    border: 1px solid var(--dp-violet-border);
    color: var(--dp-violet-text);
  }
  .dp-kpi--neutral {
    background: var(--dp-surface-elevated);
    border: 1px solid var(--dp-border-subtle);
    color: var(--dp-text-primary);
  }
  .dp-kpi-label {
    font-size: 0.7rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.55px;
    color: inherit;
  }
  .dp-kpi--neutral .dp-kpi-label {
    color: var(--dp-text-secondary);
  }
  .dp-kpi-value {
    font-size: 1.28rem;
    font-weight: 900;
    line-height: 1.2;
    margin-block-start: 2px;
    color: inherit;
  }

  .dp-rev-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(205px, 1fr));
    gap: 14px;
  }
  .dp-rev-kpi {
    border-radius: 16px;
    padding-block: 18px;
    padding-inline: 20px;
    box-sizing: border-box;
    text-align: start;
  }
  .dp-rev-kpi--emerald {
    background: linear-gradient(135deg, #065f46 0%, #047857 100%);
    color: #ffffff;
    border: 1px solid rgba(52, 211, 153, 0.35);
    box-shadow: var(--dp-shadow);
  }
  .dp-rev-kpi--vip {
    background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%);
    color: #ffffff;
    border: 1px solid rgba(129, 140, 248, 0.45);
    box-shadow: var(--dp-shadow);
  }
  .dp-rev-kpi--surface {
    background: var(--dp-surface);
    color: var(--dp-text-primary);
    border: 1px solid var(--dp-border-subtle);
    box-shadow: var(--dp-shadow);
  }
  .dp-rev-kpi-eyebrow {
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.9px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .dp-rev-kpi-val {
    font-size: 1.85rem;
    font-weight: 900;
    margin-block-start: 6px;
    line-height: 1.15;
  }
  .dp-rev-kpi-sub {
    font-size: 0.78rem;
    font-weight: 600;
    margin-block-start: 4px;
  }

  /* Applications Lead Cards & Subpanels */
  .dp-lead-card {
    background: var(--dp-surface);
    border: 1px solid var(--dp-border-subtle);
    border-radius: 16px;
    padding: 22px;
    box-shadow: var(--dp-shadow);
    display: flex;
    flex-direction: column;
    gap: 16px;
    text-align: start;
  }
  .dp-lead-card--emerald { border-inline-start: 5px solid var(--dp-emerald-border); }
  .dp-lead-card--sapphire { border-inline-start: 5px solid var(--dp-sapphire-border); }
  .dp-lead-card--amber { border-inline-start: 5px solid var(--dp-amber-border); }
  .dp-lead-card--violet { border-inline-start: 5px solid var(--dp-violet-border); }
  .dp-lead-card--neutral { border-inline-start: 5px solid var(--dp-neutral-chip-border); }

  .dp-subpanel {
    background: var(--dp-surface-elevated);
    border: 1px solid var(--dp-border-subtle);
    border-radius: 14px;
    padding-block: 14px;
    padding-inline: 16px;
    box-sizing: border-box;
  }
  .dp-callout {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-block: 11px;
    padding-inline: 14px;
    border-radius: 12px;
    font-size: 0.85rem;
    font-weight: 600;
    line-height: 1.45;
  }
  .dp-callout--emerald {
    background: var(--dp-emerald-bg);
    border: 1px solid var(--dp-emerald-border);
    color: var(--dp-emerald-text);
  }
  .dp-callout--amber {
    background: var(--dp-amber-bg);
    border: 1px solid var(--dp-amber-border);
    color: var(--dp-amber-text);
  }
  .dp-callout--violet {
    background: var(--dp-violet-bg);
    border: 1px solid var(--dp-violet-border);
    color: var(--dp-violet-text);
  }

  /* Modals inside Dev / Support Portal */
  .dp-modal-card {
    width: 100%;
    max-width: 520px;
    max-height: 88vh;
    overflow-y: auto;
    background: var(--dp-surface);
    color: var(--dp-text-primary);
    border: 1px solid var(--dp-border-subtle);
    border-radius: 18px;
    padding: 24px;
    box-shadow: var(--dp-shadow);
    box-sizing: border-box;
    text-align: start;
  }
  .dp-modal-card--wide {
    max-width: 600px;
  }
  .dp-modal-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    margin-block-end: 16px;
  }
  .dp-modal-close {
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;
    border-radius: 12px;
    border: 1.5px solid var(--dp-border-control);
    background: var(--dp-surface-elevated);
    color: var(--dp-text-primary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    padding: 0;
    transition: border-color 180ms ease-out, background 180ms ease-out !important;
  }
  .dp-modal-close:hover {
    border-color: var(--dp-focus);
  }
  .dp-modal-close:focus-visible {
    outline: 2px solid var(--dp-focus);
    outline-offset: 2px;
  }
  .dp-modal-actions {
    display: flex;
    gap: 10px;
    margin-block-start: 14px;
  }

  /* Platform-wide / venue scope badges & indicators in Dev Staff tab */
  .dev-scope-input-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    width: 100%;
    padding-block: 10px;
    padding-inline: 14px;
    border-radius: 12px;
    background: var(--dp-emerald-bg);
    color: var(--dp-emerald-text);
    border: 1.5px solid var(--dp-emerald-border);
    font-family: var(--font-ui);
    font-size: 0.85rem;
    font-weight: 800;
    box-sizing: border-box;
  }
  .dev-scope-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding-block: 3px;
    padding-inline: 10px;
    border-radius: 999px;
    font-size: 0.74rem;
    font-weight: 800;
    white-space: nowrap;
    text-transform: none;
  }
  .dev-scope-badge--global {
    background: var(--dp-emerald-bg);
    color: var(--dp-emerald-text);
    border: 1px solid var(--dp-emerald-border);
  }
  .dev-scope-badge--portfolio {
    background: var(--dp-violet-bg);
    color: var(--dp-violet-text);
    border: 1px solid var(--dp-violet-border);
  }
  .dev-scope-badge--unassigned {
    background: var(--dp-amber-bg);
    color: var(--dp-amber-text);
    border: 1px solid var(--dp-amber-border);
  }
  @keyframes devSpin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  .dev-spinner {
    display: inline-block;
    width: 14px;
    height: 14px;
    border: 2px solid currentColor;
    border-top-color: transparent;
    border-radius: 50%;
    animation: devSpin 0.75s linear infinite;
    flex-shrink: 0;
  }

  @media (max-width: 768px) {
    .dp-header-title {
      font-size: 1.55rem;
    }
    .dp-card,
    .dp-lead-card {
      padding-block: 16px;
      padding-inline: 16px;
    }
    .dp-table-card-toolbar,
    .dp-table-card-bar {
      padding-block: 14px;
      padding-inline: 16px;
    }
    .dp-modal-card {
      padding: 18px;
      max-height: 92vh;
    }
    .dp-form-grid--3col {
      grid-template-columns: 1fr;
    }
    .dp-select--inline {
      width: 100%;
      min-width: 0;
    }
  }

  /* --- APP-WIDE WCAG 2.2 AA CONFIRM DIALOG (GLOBAL + DEV PORTAL SAFE) --- */
  .confirm-modal-overlay {
    z-index: 1100;
  }
  .confirm-modal-card {
    width: 100%;
    max-width: 420px;
    padding: 28px;
    border-radius: 20px;
    box-sizing: border-box;
    text-align: center;
    background: #ffffff;
    color: #0f172a;
    border: 1px solid #cbd5e1;
    box-shadow: 0 24px 56px rgba(2, 6, 23, 0.24);
  }
  [data-theme="dark"] .confirm-modal-card,
  [data-theme="dark"] .dev-portal-scope .confirm-modal-card {
    background: #0f172a;
    color: #f8fafc;
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 28px 64px rgba(0, 0, 0, 0.65);
  }
  .confirm-modal-title {
    margin: 0 0 12px 0;
    font-weight: 800;
    font-size: 1.35rem;
    letter-spacing: 0.3px;
    text-transform: uppercase;
  }
  .confirm-modal-title--danger {
    color: #b91c1c;
  }
  [data-theme="dark"] .confirm-modal-title--danger,
  [data-theme="dark"] .dev-portal-scope .confirm-modal-title--danger {
    color: #fca5a5;
  }
  .confirm-modal-title--ok {
    color: #047857;
  }
  [data-theme="dark"] .confirm-modal-title--ok,
  [data-theme="dark"] .dev-portal-scope .confirm-modal-title--ok {
    color: #34d399;
  }
  .confirm-modal-message {
    margin: 0 0 24px 0;
    line-height: 1.6;
    font-size: 0.96rem;
    font-weight: 500;
    color: #475569;
  }
  [data-theme="dark"] .confirm-modal-message,
  [data-theme="dark"] .dev-portal-scope .confirm-modal-message {
    color: #cbd5e1;
  }
  .confirm-modal-actions {
    display: flex;
    gap: 12px;
  }
  .confirm-modal-btn {
    flex: 1;
    min-height: 44px;
    padding-block: 10px;
    padding-inline: 16px;
    border-radius: 12px;
    font-family: var(--font-ui);
    font-size: 0.92rem;
    font-weight: 800;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, box-shadow 180ms ease-out, opacity 180ms ease-out !important;
  }
  .confirm-modal-btn:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
  .confirm-modal-btn:focus-visible {
    outline: 2px solid #047857;
    outline-offset: 2px;
  }
  [data-theme="dark"] .confirm-modal-btn:focus-visible {
    outline-color: #34d399;
  }
  .confirm-modal-btn--danger {
    background: #dc2626;
    color: #ffffff;
    border: 1.5px solid #b91c1c;
  }
  .confirm-modal-btn--danger:hover:not(:disabled) {
    background: #b91c1c;
  }
  .confirm-modal-btn--ok {
    background: #047857;
    color: #ffffff;
    border: 1.5px solid #065f46;
  }
  .confirm-modal-btn--ok:hover:not(:disabled) {
    background: #065f46;
  }
  [data-theme="dark"] .confirm-modal-btn--ok,
  [data-theme="dark"] .dev-portal-scope .confirm-modal-btn--ok {
    background: #10b981;
    color: #052e16;
    border-color: #34d399;
  }
  [data-theme="dark"] .confirm-modal-btn--ok:hover:not(:disabled),
  [data-theme="dark"] .dev-portal-scope .confirm-modal-btn--ok:hover:not(:disabled) {
    background: #34d399;
  }
  .confirm-modal-btn--cancel {
    background: #ffffff;
    color: #0f172a;
    border: 1.5px solid #64748b;
  }
  .confirm-modal-btn--cancel:hover:not(:disabled) {
    background: #f1f5f9;
  }
  [data-theme="dark"] .confirm-modal-btn--cancel,
  [data-theme="dark"] .dev-portal-scope .confirm-modal-btn--cancel {
    background: #162036;
    color: #f8fafc;
    border-color: #64748b;
  }
  [data-theme="dark"] .confirm-modal-btn--cancel:hover:not(:disabled),
  [data-theme="dark"] .dev-portal-scope .confirm-modal-btn--cancel:hover:not(:disabled) {
    background: #1e293b;
    border-color: #94a3b8;
  }
  .confirm-modal-spinner {
    width: 15px;
    height: 15px;
    border-radius: 50%;
    border: 2px solid currentColor;
    border-top-color: transparent;
    animation: tbSpinnerRotate 0.7s linear infinite;
    flex-shrink: 0;
  }

  /* --- DEV TICKET INSPECTOR (TAPBRING DARK-LUXURY & LIGHT WCAG 2.2 AA) --- */
  .dev-ticket-inspector {
    --dti-canvas: #f1f5f9;
    --dti-surface: #ffffff;
    --dti-surface-elevated: #f8fafc;
    --dti-surface-hover: #f8fafc;
    --dti-table-head-bg: #f1f5f9;
    --dti-table-head-text: #334155;
    --dti-border-subtle: #cbd5e1;
    --dti-border-control: #64748b;
    --dti-text-primary: #0f172a;
    --dti-text-secondary: #334155;
    --dti-text-muted: #475569;
    --dti-link: #0369a1;
    --dti-focus: #047857;
    --dti-focus-glow: rgba(4, 120, 87, 0.22);

    --dti-emerald-bg: #ecfdf5;
    --dti-emerald-text: #065f46;
    --dti-emerald-border: #10b981;
    --dti-emerald-inline: #047857;
    --dti-emerald-cta-bg: #047857;
    --dti-emerald-cta-hover: #065f46;
    --dti-emerald-cta-text: #ffffff;

    --dti-amber-bg: #fef3c7;
    --dti-amber-text: #92400e;
    --dti-amber-border: #d97706;

    --dti-crimson-bg: #fee2e2;
    --dti-crimson-text: #991b1b;
    --dti-crimson-border: #dc2626;
    --dti-crimson-hover-bg: #dc2626;
    --dti-crimson-hover-text: #ffffff;

    --dti-sapphire-bg: #dbeafe;
    --dti-sapphire-text: #1e40af;
    --dti-sapphire-border: #2563eb;
    --dti-sapphire-btn-bg: #eff6ff;

    --dti-violet-bg: #f3e8ff;
    --dti-violet-text: #5b21b6;
    --dti-violet-border: #7c3aed;

    --dti-neutral-chip-bg: #e2e8f0;
    --dti-neutral-chip-text: #334155;
    --dti-neutral-chip-border: #94a3b8;

    --dti-pill-bg: #f8fafc;
    --dti-pill-text: #334155;
    --dti-pill-active-bg: #0f172a;
    --dti-pill-active-text: #ffffff;
    --dti-pill-active-border: #047857;

    --dti-input-bg: #f8fafc;
    --dti-input-focus-bg: #ffffff;
    --dti-code-bg: #f8fafc;
    --dti-code-text: #0f172a;
    --dti-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);

    display: grid;
    grid-template-columns: 1fr;
    gap: 20px;
    text-align: start;
    color: var(--dti-text-primary);
  }

  [data-theme="dark"] .dev-ticket-inspector {
    --dti-canvas: #070d19;
    --dti-surface: #0f172a;
    --dti-surface-elevated: #162036;
    --dti-surface-hover: #162036;
    --dti-table-head-bg: #070d19;
    --dti-table-head-text: #cbd5e1;
    --dti-border-subtle: rgba(255, 255, 255, 0.12);
    --dti-border-control: #64748b;
    --dti-text-primary: #f8fafc;
    --dti-text-secondary: #cbd5e1;
    --dti-text-muted: #94a3b8;
    --dti-link: #7dd3fc;
    --dti-focus: #34d399;
    --dti-focus-glow: rgba(52, 211, 153, 0.25);

    --dti-emerald-bg: rgba(16, 185, 129, 0.16);
    --dti-emerald-text: #6ee7b7;
    --dti-emerald-border: rgba(52, 211, 153, 0.5);
    --dti-emerald-inline: #34d399;
    --dti-emerald-cta-bg: #10b981;
    --dti-emerald-cta-hover: #34d399;
    --dti-emerald-cta-text: #052e16;

    --dti-amber-bg: rgba(245, 158, 11, 0.16);
    --dti-amber-text: #fcd34d;
    --dti-amber-border: rgba(251, 191, 36, 0.5);

    --dti-crimson-bg: #2d1117;
    --dti-crimson-text: #fca5a5;
    --dti-crimson-border: #f87171;
    --dti-crimson-hover-bg: #dc2626;
    --dti-crimson-hover-text: #ffffff;

    --dti-sapphire-bg: rgba(59, 130, 246, 0.18);
    --dti-sapphire-text: #93c5fd;
    --dti-sapphire-border: #60a5fa;
    --dti-sapphire-btn-bg: #13223d;

    --dti-violet-bg: rgba(139, 92, 246, 0.18);
    --dti-violet-text: #d8b4fe;
    --dti-violet-border: rgba(192, 132, 252, 0.5);

    --dti-neutral-chip-bg: rgba(148, 163, 184, 0.16);
    --dti-neutral-chip-text: #cbd5e1;
    --dti-neutral-chip-border: rgba(148, 163, 184, 0.45);

    --dti-pill-bg: #162036;
    --dti-pill-text: #cbd5e1;
    --dti-pill-active-bg: #064e3b;
    --dti-pill-active-text: #6ee7b7;
    --dti-pill-active-border: #10b981;

    --dti-input-bg: #070d19;
    --dti-input-focus-bg: #070d19;
    --dti-code-bg: #070d19;
    --dti-code-text: #e2e8f0;
    --dti-shadow: 0 22px 48px rgba(0, 0, 0, 0.55);
  }

  .dti-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .dti-num {
    font-variant-numeric: tabular-nums;
  }
  .dti-ltr {
    direction: ltr;
    unicode-bidi: isolate;
  }

  .dti-card {
    background: var(--dti-surface);
    border: 1px solid var(--dti-border-subtle);
    border-radius: 16px;
    padding-block: 22px;
    padding-inline: 24px;
    box-shadow: var(--dti-shadow);
    box-sizing: border-box;
    text-align: start;
  }

  .dti-header-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 16px;
    margin-block-end: 18px;
  }
  .dti-header-copy {
    flex: 1 1 280px;
    min-width: 0;
  }
  .dti-title {
    margin: 0;
    font-size: 1.3rem;
    font-weight: 900;
    color: var(--dti-text-primary);
    letter-spacing: -0.2px;
  }
  .dti-subtitle {
    margin-block: 6px 0;
    margin-inline: 0;
    font-size: 0.9rem;
    font-weight: 500;
    line-height: 1.45;
    color: var(--dti-text-muted);
  }

  .dti-kpi-row {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .dti-kpi {
    min-width: 96px;
    padding-block: 10px;
    padding-inline: 14px;
    border-radius: 12px;
    text-align: center;
    box-sizing: border-box;
  }
  .dti-kpi--emerald {
    background: var(--dti-emerald-bg);
    border: 1px solid var(--dti-emerald-border);
    color: var(--dti-emerald-text);
  }
  .dti-kpi--sapphire {
    background: var(--dti-sapphire-bg);
    border: 1px solid var(--dti-sapphire-border);
    color: var(--dti-sapphire-text);
  }
  .dti-kpi--neutral {
    background: var(--dti-surface-elevated);
    border: 1px solid var(--dti-border-subtle);
    color: var(--dti-text-primary);
  }
  .dti-kpi-label {
    font-size: 0.7rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: inherit;
  }
  .dti-kpi--neutral .dti-kpi-label {
    color: var(--dti-text-secondary);
  }
  .dti-kpi-value {
    font-size: 1.3rem;
    font-weight: 900;
    line-height: 1.2;
    margin-block-start: 2px;
    color: inherit;
  }

  .dti-filter-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    margin-block-end: 12px;
  }
  .dti-pill-group {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .dti-status-pills {
    margin-block-end: 14px;
  }

  .dti-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    padding-block: 0;
    padding-inline: 14px;
    border-radius: 999px;
    border: 1.5px solid var(--dti-border-control);
    background: var(--dti-pill-bg);
    color: var(--dti-pill-text);
    font-family: var(--font-ui);
    font-size: 0.84rem;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out, box-shadow 180ms ease-out !important;
  }
  .dti-pill:hover {
    border-color: var(--dti-focus);
    color: var(--dti-text-primary);
  }
  .dti-pill.is-active {
    background: var(--dti-pill-active-bg);
    color: var(--dti-pill-active-text);
    border-color: var(--dti-pill-active-border);
  }
  .dti-pill:focus-visible {
    outline: 2px solid var(--dti-focus);
    outline-offset: 2px;
  }

  .dti-venue-select-wrap {
    flex: 0 1 260px;
    min-width: 210px;
  }
  .dti-control {
    width: 100%;
    min-height: 44px;
    padding-block: 10px;
    padding-inline: 14px;
    border-radius: 12px;
    border: 1.5px solid var(--dti-border-control);
    background: var(--dti-input-bg);
    color: var(--dti-text-primary);
    font-family: var(--font-ui);
    font-size: 0.94rem;
    font-weight: 600;
    box-sizing: border-box;
    transition: border-color 180ms ease-out, background 180ms ease-out, box-shadow 180ms ease-out;
  }
  .dti-control::placeholder {
    color: var(--dti-text-muted);
    opacity: 1;
  }
  .dti-control:focus {
    outline: none;
    background: var(--dti-input-focus-bg);
    border-color: var(--dti-focus);
    box-shadow: 0 0 0 3px var(--dti-focus-glow);
  }
  .dti-control:focus-visible {
    outline: 2px solid var(--dti-focus);
    outline-offset: 1px;
  }
  .dti-select {
    appearance: none;
    -webkit-appearance: none;
    -moz-appearance: none;
    padding-inline-start: 14px;
    padding-inline-end: 38px;
    background-image: var(--dp-chevron-color, url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23334155' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E"));
    background-repeat: no-repeat;
    background-size: 16px 16px;
    background-position: right 12px center;
    cursor: pointer;
    text-overflow: ellipsis;
  }
  [dir="rtl"] .dti-select {
    background-position: left 12px center;
  }
  .dti-select option {
    background: var(--dti-surface);
    color: var(--dti-text-primary);
  }

  .dti-search-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
  }
  .dti-search-field {
    position: relative;
    flex: 1 1 320px;
    min-width: 0;
  }
  .dti-search-icon {
    position: absolute;
    inset-inline-start: 14px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--dti-text-muted);
    pointer-events: none;
  }
  .dti-search-input {
    padding-inline-start: 40px;
  }
  .dti-result-meta {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }
  .dti-result-count {
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--dti-text-secondary);
    white-space: nowrap;
  }

  .dti-table-card {
    background: var(--dti-surface);
    border: 1px solid var(--dti-border-subtle);
    border-radius: 16px;
    overflow: hidden;
    box-shadow: var(--dti-shadow);
  }
  .dti-table-scroll {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .dti-table {
    width: 100%;
    border-collapse: collapse;
    text-align: start;
    color: var(--dti-text-primary);
  }
  .dti-table thead th {
    padding-block: 14px;
    padding-inline: 16px;
    background: var(--dti-table-head-bg);
    color: var(--dti-table-head-text);
    border-bottom: 1.5px solid var(--dti-border-subtle);
    font-size: 0.78rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    text-align: start;
    white-space: nowrap;
  }
  .dti-table tbody tr {
    border-bottom: 1px solid var(--dti-border-subtle);
    transition: background 150ms ease-out;
  }
  .dti-table tbody tr:last-child {
    border-bottom: none;
  }
  .dti-table tbody tr:hover {
    background: var(--dti-surface-hover);
  }
  .dti-table tbody td {
    padding-block: 16px;
    padding-inline: 16px;
    vertical-align: top;
    color: var(--dti-text-primary);
  }

  .dti-cell-stack {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
  }
  .dti-inline-meta {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
  }
  .dti-badge-wrap {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }
  .dti-timeline-cell {
    white-space: nowrap;
  }

  .dti-primary-text {
    font-size: 0.9rem;
    font-weight: 800;
    color: var(--dti-text-primary);
    line-height: 1.3;
  }
  .dti-secondary-text {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--dti-text-secondary);
    line-height: 1.35;
  }
  .dti-muted-text {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--dti-text-muted);
    line-height: 1.35;
  }
  .dti-email {
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--dti-link);
    word-break: break-word;
  }
  .dti-text-emerald {
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--dti-emerald-inline);
  }
  .dti-icon-emerald {
    color: var(--dti-emerald-inline);
    flex-shrink: 0;
  }

  .dti-plate {
    display: inline-flex;
    align-items: center;
    padding-block: 2px;
    padding-inline: 8px;
    border-radius: 6px;
    background: #fef08a;
    color: #0f172a;
    border: 1.5px solid #0f172a;
    font-family: monospace;
    font-size: 0.84rem;
    font-weight: 900;
    letter-spacing: 0.8px;
    line-height: 1.3;
  }

  .dti-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding-block: 3px;
    padding-inline: 10px;
    border-radius: 999px;
    font-size: 0.74rem;
    font-weight: 800;
    letter-spacing: 0.35px;
    text-transform: uppercase;
    white-space: nowrap;
    line-height: 1.3;
  }
  .dti-chip--emerald {
    background: var(--dti-emerald-bg);
    color: var(--dti-emerald-text);
    border: 1px solid var(--dti-emerald-border);
  }
  .dti-chip--amber {
    background: var(--dti-amber-bg);
    color: var(--dti-amber-text);
    border: 1px solid var(--dti-amber-border);
  }
  .dti-chip--crimson {
    background: var(--dti-crimson-bg);
    color: var(--dti-crimson-text);
    border: 1px solid var(--dti-crimson-border);
  }
  .dti-chip--sapphire {
    background: var(--dti-sapphire-bg);
    color: var(--dti-sapphire-text);
    border: 1px solid var(--dti-sapphire-border);
  }
  .dti-chip--violet {
    background: var(--dti-violet-bg);
    color: var(--dti-violet-text);
    border: 1px solid var(--dti-violet-border);
  }
  .dti-chip--neutral {
    background: var(--dti-neutral-chip-bg);
    color: var(--dti-neutral-chip-text);
    border: 1px solid var(--dti-neutral-chip-border);
  }

  .dti-photo-trigger {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
    min-height: 44px;
    min-width: 44px;
    padding: 6px;
    border-radius: 12px;
    background: transparent;
    border: 1.5px solid transparent;
    cursor: pointer;
    text-align: start;
    transition: background 180ms ease-out, border-color 180ms ease-out !important;
  }
  .dti-photo-trigger:hover {
    background: var(--dti-surface-elevated);
    border-color: var(--dti-border-control);
  }
  .dti-photo-trigger:focus-visible {
    outline: 2px solid var(--dti-focus);
    outline-offset: 2px;
  }
  .dti-thumb-strip {
    display: inline-flex;
    gap: 4px;
  }
  .dti-thumb-img {
    width: 36px;
    height: 36px;
    border-radius: 6px;
    object-fit: cover;
    border: 1px solid var(--dti-border-control);
  }
  .dti-photo-meta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 0.76rem;
    font-weight: 800;
    color: var(--dti-link);
  }

  .dti-row-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }
  .dti-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    padding-block: 0;
    padding-inline: 14px;
    border-radius: 12px;
    font-family: var(--font-ui);
    font-size: 0.84rem;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
    box-sizing: border-box;
    transition: background 180ms ease-out, border-color 180ms ease-out, color 180ms ease-out, box-shadow 180ms ease-out !important;
  }
  .dti-btn:focus-visible {
    outline: 2px solid var(--dti-focus);
    outline-offset: 2px;
  }
  .dti-btn--sapphire {
    background: var(--dti-sapphire-btn-bg);
    color: var(--dti-sapphire-text);
    border: 1.5px solid var(--dti-sapphire-border);
  }
  .dti-btn--sapphire:hover {
    background: var(--dti-sapphire-bg);
  }
  .dti-btn--neutral {
    background: var(--dti-surface-elevated);
    color: var(--dti-text-primary);
    border: 1.5px solid var(--dti-border-control);
  }
  .dti-btn--neutral:hover {
    border-color: var(--dti-focus);
  }
  .dti-btn--crimson {
    background: var(--dti-crimson-bg);
    color: var(--dti-crimson-text);
    border: 1.5px solid var(--dti-crimson-border);
  }
  .dti-btn--crimson:hover {
    background: var(--dti-crimson-hover-bg);
    color: var(--dti-crimson-hover-text);
  }
  .dti-btn--emerald {
    background: var(--dti-emerald-cta-bg);
    color: var(--dti-emerald-cta-text);
    border: 1.5px solid var(--dti-emerald-border);
  }
  .dti-btn--emerald:hover {
    background: var(--dti-emerald-cta-hover);
  }

  .dti-empty-state {
    padding-block: 44px;
    padding-inline: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    text-align: center;
  }
  .dti-empty-text {
    margin: 0;
    font-size: 0.94rem;
    font-weight: 600;
    color: var(--dti-text-muted);
  }

  /* --- DEV TICKET INSPECTOR MODAL --- */
  .dti-modal-overlay {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0;
  }
  .dti-modal-dialog {
    width: 100%;
    max-width: 720px;
    max-height: 88vh;
    overflow-y: auto;
    background: var(--dti-surface);
    color: var(--dti-text-primary);
    border: 1px solid var(--dti-border-subtle);
    border-radius: 18px;
    padding: 24px;
    box-shadow: var(--dti-shadow);
    box-sizing: border-box;
    text-align: start;
  }
  .dti-modal-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    padding-block-end: 16px;
    margin-block-end: 18px;
    border-bottom: 1px solid var(--dti-border-subtle);
  }
  .dti-modal-header-copy {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .dti-eyebrow {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 0.78rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.7px;
    color: var(--dti-emerald-inline);
  }
  .dti-modal-title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .dti-modal-title {
    margin: 0;
    font-size: 1.38rem;
    font-weight: 900;
    color: var(--dti-text-primary);
    line-height: 1.2;
  }
  .dti-modal-submeta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .dti-id-inline {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--dti-text-muted);
  }
  .dti-inline-code {
    font-family: monospace;
    font-size: 0.82rem;
    font-weight: 700;
    padding-block: 2px;
    padding-inline: 7px;
    border-radius: 6px;
    background: var(--dti-code-bg);
    color: var(--dti-code-text);
    border: 1px solid var(--dti-border-subtle);
    word-break: break-all;
  }
  .dti-icon-close {
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;
    border-radius: 12px;
    border: 1.5px solid var(--dti-border-control);
    background: var(--dti-surface-elevated);
    color: var(--dti-text-primary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    padding: 0;
    transition: background 180ms ease-out, border-color 180ms ease-out !important;
  }
  .dti-icon-close:hover {
    border-color: var(--dti-focus);
  }
  .dti-icon-close:focus-visible {
    outline: 2px solid var(--dti-focus);
    outline-offset: 2px;
  }

  .dti-meta-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 12px;
    margin-block-end: 18px;
  }
  .dti-panel {
    background: var(--dti-surface-elevated);
    border: 1px solid var(--dti-border-subtle);
    border-radius: 14px;
    padding-block: 14px;
    padding-inline: 16px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    box-sizing: border-box;
  }
  .dti-panel--full {
    grid-column: 1 / -1;
  }
  .dti-panel-heading {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.74rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.7px;
    color: var(--dti-text-secondary);
    margin-block-end: 4px;
  }
  .dti-panel-heading--strong {
    color: var(--dti-text-primary);
    font-size: 0.8rem;
  }
  .dti-kv-inline {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-block-start: 2px;
  }
  .dti-custody-line {
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--dti-text-secondary);
  }

  .dti-ident-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
  }
  .dti-ident-item {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
    min-width: 0;
  }
  .dti-ident-label {
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--dti-text-muted);
  }

  .dti-section-gap {
    margin-block-end: 18px;
  }

  .dti-timeline-list {
    list-style: none;
    margin: 4px 0 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .dti-timeline-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 0.86rem;
    line-height: 1.35;
  }
  .dti-timeline-row.is-done {
    color: var(--dti-text-primary);
    font-weight: 700;
  }
  .dti-timeline-row.is-pending {
    color: var(--dti-text-muted);
    font-weight: 600;
  }
  .dti-timeline-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .dti-timeline-dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    flex-shrink: 0;
    box-sizing: border-box;
  }
  .dti-timeline-dot.is-done {
    background: #10b981;
  }
  .dti-timeline-dot.is-pending {
    background: transparent;
    border: 2px solid var(--dti-border-control);
  }
  .dti-timeline-ts {
    font-family: monospace;
    font-size: 0.82rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .dti-photos-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-block-end: 10px;
  }
  .dti-callout {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    width: 100%;
    box-sizing: border-box;
    padding-block: 10px;
    padding-inline: 14px;
    border-radius: 12px;
    font-size: 0.86rem;
    font-weight: 700;
    line-height: 1.4;
    margin-block-end: 12px;
  }
  .dti-callout--amber {
    background: var(--dti-amber-bg);
    color: var(--dti-amber-text);
    border: 1px solid var(--dti-amber-border);
  }
  .dti-callout--crimson {
    background: var(--dti-crimson-bg);
    color: var(--dti-crimson-text);
    border: 1px solid var(--dti-crimson-border);
  }
  .dti-empty-photos {
    margin: 0;
    padding: 20px;
    text-align: center;
    background: var(--dti-surface-elevated);
    border: 1px solid var(--dti-border-subtle);
    border-radius: 12px;
    color: var(--dti-text-muted);
    font-size: 0.88rem;
    font-weight: 600;
  }
  .dti-photos-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px;
  }
  .dti-photo-card {
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--dti-border-subtle);
    background: #0f172a;
  }
  .dti-photo-img-link {
    display: block;
  }
  .dti-photo-img-link:focus-visible {
    outline: 2px solid #34d399;
    outline-offset: -2px;
  }
  .dti-photo-img {
    width: 100%;
    height: 156px;
    object-fit: cover;
    display: block;
  }
  .dti-photo-footer {
    padding-inline: 12px;
    min-height: 44px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: #0f172a;
  }
  .dti-photo-angle {
    color: #f8fafc;
    font-size: 0.78rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .dti-photo-save {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 44px;
    padding-inline: 8px;
    color: #34d399;
    font-size: 0.8rem;
    font-weight: 800;
    text-decoration: none;
    border-radius: 8px;
  }
  .dti-photo-save:hover {
    text-decoration: underline;
  }
  .dti-photo-save:focus-visible {
    outline: 2px solid #34d399;
    outline-offset: -2px;
  }

  .dti-json-section {
    border: 1px solid var(--dti-border-subtle);
    border-radius: 14px;
    padding: 14px;
    background: var(--dti-surface-elevated);
  }
  .dti-json-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .dti-json-toggle {
    flex: 1 1 180px;
    justify-content: space-between;
  }
  .dti-json-pre {
    margin: 12px 0 0 0;
    padding: 14px;
    border-radius: 12px;
    background: var(--dti-code-bg);
    color: var(--dti-code-text);
    border: 1px solid var(--dti-border-subtle);
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.8rem;
    line-height: 1.5;
    max-height: 300px;
    overflow: auto;
    text-align: left;
    white-space: pre;
    user-select: text;
    -webkit-user-select: text;
  }

  .dti-modal-footer {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    padding-block-start: 14px;
    border-top: 1px solid var(--dti-border-subtle);
  }
  .dti-modal-footer-btn {
    flex: 1 1 140px;
  }

  @media (max-width: 768px) {
    .dti-card {
      padding-block: 16px;
      padding-inline: 16px;
    }
    .dti-modal-dialog {
      padding: 18px;
      max-height: 92vh;
    }
    .dti-venue-select-wrap {
      flex: 1 1 100%;
      min-width: 0;
    }
  }

  /* =========================================================================
     ARRIVAL PHOTO 14-DAY RETENTION EXPIRED FALLBACKS (WCAG AA DARK & LIGHT)
     ========================================================================= */
  .tb-photo-expired {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    box-sizing: border-box;
    text-align: center;
    padding-block: 14px;
    padding-inline: 12px;
    transition: background 180ms ease-out, border-color 180ms ease-out !important;
  }

  .tb-photo-expired--auto {
    background: linear-gradient(155deg, #f8fafc 0%, #e2e8f0 100%);
    color: #0f172a;
    border: 1px solid #cbd5e1;
  }

  [data-theme="dark"] .tb-photo-expired--auto,
  .tb-photo-expired--dark {
    background: linear-gradient(155deg, #0f172a 0%, #162036 100%);
    color: #f1f5f9;
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .tb-photo-expired--card {
    height: 156px;
    border: none;
  }

  .tb-photo-expired--hero {
    min-height: 120px;
    border-radius: 16px;
    padding-block: 20px;
    padding-inline: 16px;
    margin-block-end: 18px;
  }

  .tb-photo-expired--tile {
    height: 100%;
    gap: 4px;
    padding-block: 6px;
    padding-inline: 6px;
    border: none;
  }

  .tb-photo-expired--thumb {
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border-radius: 6px;
    flex-shrink: 0;
  }

  .tb-photo-expired-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: #fef3c7;
    color: #b45309;
    border: 1px solid #f59e0b;
    flex-shrink: 0;
  }

  .tb-photo-expired-icon--sm {
    width: 24px;
    height: 24px;
  }

  [data-theme="dark"] .tb-photo-expired--auto .tb-photo-expired-icon,
  .tb-photo-expired--dark .tb-photo-expired-icon {
    background: rgba(245, 158, 11, 0.16);
    color: #fbbf24;
    border-color: rgba(251, 191, 36, 0.36);
  }

  .tb-photo-expired-text {
    font-size: 0.78rem;
    font-weight: 700;
    line-height: 1.35;
    max-width: 22ch;
    font-variant-numeric: tabular-nums;
  }

  .tb-photo-expired--tile .tb-photo-expired-text {
    font-size: 0.68rem;
  }
`;