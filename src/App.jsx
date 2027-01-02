import NetworkStatusBanner from './components/common/NetworkStatusBanner';
import TopBannerStack from './components/common/TopBannerStack';
import { useState, useEffect } from 'react';
import { db, auth } from './firebase';
import { ref, onValue, set } from 'firebase/database';
import { onAuthStateChanged } from 'firebase/auth';
import { DEFAULT_PARKING_MAP } from './config/valetConfig';
import { vibrantStyles } from './styles/vibrantStyles';
import { LiveNotificationToast, consumePendingNotificationAction } from './utils/notifications';
import { initNativePushListeners } from './utils/fcm';
import { detectAppMode } from './utils/platform';
import { extractTicketInput } from './utils/ticketLookup';
import AppIntroSplash from './components/common/AppIntroSplash';
import LandingPageView from './components/views/LandingPageView';
import AppWelcomeView from './components/views/AppWelcomeView';
import LoginView from './components/views/LoginView';
import GuestTicketView from './components/views/GuestTicketView';
import CustomerGarageView from './components/views/CustomerGarageView';
import DeveloperView from './components/views/DeveloperView';
import MasterAdminView from './components/views/MasterAdminView';
import WashBayView from './components/views/WashBayView';
import ValetDashboardView from './components/views/ValetDashboardView';
import HostessView from './components/views/HostessView';
import PushPermissionBanner from './components/common/PushPermissionBanner';
import AppVersionGate from './components/common/AppVersionGate';


const ACTIVE_TICKET_SESSION_KEY = 'tapbring_active_ticket_id';

function readInitialTicketContext() {
  if (typeof window === 'undefined') {
    return { ticketId: null, fromDirectLink: false };
  }
  const params = new URLSearchParams(window.location.search);
  const urlTicket = extractTicketInput(params.get('ticket'));
  if (urlTicket) {
    try {
      sessionStorage.setItem(ACTIVE_TICKET_SESSION_KEY, urlTicket);
    } catch {
      // Ignore restricted WebView storage errors
    }
    return { ticketId: urlTicket, fromDirectLink: true };
  }
  try {
    const savedTicket = extractTicketInput(sessionStorage.getItem(ACTIVE_TICKET_SESSION_KEY));
    if (savedTicket) {
      return { ticketId: savedTicket, fromDirectLink: true };
    }
  } catch {
    // Ignore restricted WebView storage errors
  }
  return { ticketId: null, fromDirectLink: false };
}

function App() {
  const [isAppMode] = useState(() => detectAppMode());
  const [showIntro, setShowIntro] = useState(() => detectAppMode());
  const [hardUpdateActive, setHardUpdateActive] = useState(false);

  const [initialTicketCtx] = useState(() => readInitialTicketContext());
  const [userRole, setUserRole] = useState(null);
  const [userVenueId, setUserVenueId] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [currentUid, setCurrentUid] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [activeTicketOverlay, setActiveTicketOverlay] = useState(() => initialTicketCtx.ticketId);
  const [openedFromDirectLink, setOpenedFromDirectLink] = useState(() => initialTicketCtx.fromDirectLink);
  const [customerInitialTab, setCustomerInitialTab] = useState('garage');
  const [authScreenMode, setAuthScreenMode] = useState(null);
  const [globalParkingMap, setGlobalParkingMap] = useState([]);
  const [globalVenueName, setGlobalVenueName] = useState('');
  const [globalVenueCategory, setGlobalVenueCategory] = useState('hotel');

  const closeTicketOverlay = () => {
    try {
      sessionStorage.removeItem(ACTIVE_TICKET_SESSION_KEY);
    } catch {
      // Ignore restricted WebView storage errors
    }
    setOpenedFromDirectLink(false);
    setActiveTicketOverlay(null);
  };

  // Scrub ?ticket=... from the browser URL immediately after capture so the bearer token
  // never lingers in browser history or leaks via Referer headers.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('ticket')) return;
    params.delete('ticket');
    const remaining = params.toString();
    const cleanUrl = remaining
      ? `${window.location.pathname}?${remaining}${window.location.hash || ''}`
      : `${window.location.pathname}${window.location.hash || ''}`;
    try {
      window.history.replaceState(window.history.state, '', cleanUrl);
    } catch {
      // Ignore history API restrictions
    }
  }, []);

  useEffect(() => {
    let unsubUserProfile = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (unsubUserProfile) { unsubUserProfile(); unsubUserProfile = null; }

      if (currentUser) {
        setCurrentUid(currentUser.uid);
        unsubUserProfile = onValue(ref(db, `users/${currentUser.uid}`), (snapshot) => {
          if (snapshot.exists()) {
            const userData = snapshot.val();
            setUserProfile(userData);
            setUserRole(userData.role || "customer");
            setUserVenueId(userData.venueId || null);
          } else {
            setUserProfile(null);
            setUserRole("customer");
            setUserVenueId(null);
          }
          setAuthLoading(false);
        });
      } else {
        setCurrentUid(null);
        setUserProfile(null);
        setUserRole(null);
        setUserVenueId(null);
        setAuthLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubUserProfile) unsubUserProfile();
    };
  }, []);

  useEffect(() => {
    if (!userVenueId || userRole === 'developer' || userRole === 'customer') return;

    const unsubscribeMap = onValue(ref(db, `venues/${userVenueId}/parkingMap`), (snapshot) => {
      if (snapshot.exists()) {
        setGlobalParkingMap(snapshot.val());
      } else {
        set(ref(db, `venues/${userVenueId}/parkingMap`), DEFAULT_PARKING_MAP);
        setGlobalParkingMap(DEFAULT_PARKING_MAP);
      }
    });

    const unsubscribeVenueName = onValue(ref(db, `venues/${userVenueId}/name`), (snapshot) => {
      setGlobalVenueName(snapshot.exists() ? snapshot.val() : userVenueId);
    });

    const unsubscribeVenueCategory = onValue(ref(db, `venues/${userVenueId}/category`), (snapshot) => {
      setGlobalVenueCategory(snapshot.exists() ? snapshot.val() : 'hotel');
    });

    return () => { unsubscribeMap(); unsubscribeVenueName(); unsubscribeVenueCategory(); };
  }, [userVenueId, userRole]);

  useEffect(() => {
    window.history.pushState({ skyValetInternal: true }, '');
    const handlePopState = () => {
      if (activeTicketOverlay && !openedFromDirectLink) {
        setCustomerInitialTab(isAppMode ? 'live' : 'garage');
        closeTicketOverlay();
        window.history.pushState({ skyValetInternal: true }, '');
      } else if (!userRole && authScreenMode) {
        setAuthScreenMode(null);
        window.history.pushState({ skyValetInternal: true }, '');
      } else if (userRole) {
        window.history.pushState({ skyValetInternal: true }, '');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeTicketOverlay, authScreenMode, userRole, openedFromDirectLink, isAppMode]);

  useEffect(() => {
    initNativePushListeners();
  }, []);

  useEffect(() => {
    window.__tapbringActiveRole = userRole;
    window.__tapbringActiveUid = currentUid;
  }, [userRole, currentUid]);

  useEffect(() => {
    if (authLoading) return;

    const applyAction = (action) => {
      if (!action) return;

      if (userRole === 'developer') {
        if (
          action.targetRole === 'developer' ||
          action.tab === 'applications' ||
          String(action.link || '').includes('tab=applications')
        ) {
          setActiveTicketOverlay(null);
          window.__tapbringFocusDevTab = 'applications';
          window.dispatchEvent(
            new CustomEvent('tapbring-navigate-tab', { detail: { tab: 'applications' } })
          );
        }
        return;
      }

      if (action.ticketId) {
        const isStaff =
          userRole &&
          userRole !== 'customer';

        if (isStaff) {
          setActiveTicketOverlay(null);
          window.__tapbringFocusTicket = { ticketId: action.ticketId, ts: Date.now() };
          window.dispatchEvent(
            new CustomEvent('tapbring-focus-ticket', { detail: { ticketId: action.ticketId } })
          );
        } else {
          setActiveTicketOverlay(action.ticketId);
        }
        return;
      }

      if (action.tab) {
        setActiveTicketOverlay(null);
        window.dispatchEvent(
          new CustomEvent('tapbring-navigate-tab', { detail: { tab: action.tab } })
        );
        return;
      }

      if (action.type === 'news' || action.type === 'patch_notes' || action.type === 'announcement') {
        setActiveTicketOverlay(null);
        window.dispatchEvent(
          new CustomEvent('tapbring-open-announcement', { detail: action })
        );
      }
    };

    const handleNotificationAction = (e) => {
      consumePendingNotificationAction();
      applyAction(e.detail || {});
    };

    // Flush any push tap that arrived while auth or splash was still loading
    const pending = consumePendingNotificationAction();
    if (pending) {
      applyAction(pending);
    }

    window.addEventListener('tapbring-notification-action', handleNotificationAction);
    return () => window.removeEventListener('tapbring-notification-action', handleNotificationAction);
  }, [authLoading, userRole]);

  if (authLoading && !showIntro) {
    return (
      <div className="app-container center-wrapper">
        <div className="animate-pulse" style={{ color: 'var(--accent-green)', letterSpacing: '2px', fontWeight: 800 }}>
          AUTHENTICATING...
        </div>
      </div>
    );
  }

  let activeScreen = null;

  if (!authLoading) {
    if (activeTicketOverlay) {
      activeScreen = (
        <GuestTicketView
          ticketId={activeTicketOverlay}
          userProfile={userProfile}
          onBack={
            !openedFromDirectLink
              ? () => {
                setCustomerInitialTab(isAppMode ? 'live' : 'garage');
                closeTicketOverlay();
              }
              : null
          }
        />
      );
    } else if (!userRole) {
      if (!authScreenMode) {
        activeScreen = isAppMode ? (
          <AppWelcomeView
            onNavigateAuth={(mode) => setAuthScreenMode(mode)}
          />
        ) : (
          <LandingPageView
            onNavigateAuth={(mode) => setAuthScreenMode(mode)}
          />
        );
      } else {
        activeScreen = (
          <LoginView
            initialMode={authScreenMode}
            onBackToLanding={() => setAuthScreenMode(null)}
          />
        );
      }
    } else if (userRole === "customer") {
      activeScreen = (
        <CustomerGarageView
          userProfile={userProfile}
          uid={currentUid}
          initialTab={customerInitialTab}
          onOpenLiveTicket={(id) => setActiveTicketOverlay(id)}
          isAppMode={isAppMode}
        />
      );
    } else if (userRole === "developer") {
      activeScreen = <DeveloperView userProfile={userProfile} />;
    } else if (userRole === "master_admin" || userRole === "group_admin") {
      activeScreen = <MasterAdminView parkingMap={globalParkingMap} venueId={userVenueId} venueName={globalVenueName} userProfile={userProfile} />;
    } else if (userRole === "wash_team") {
      activeScreen = <WashBayView venueId={userVenueId} venueName={globalVenueName} userProfile={userProfile} />;
    } else if (userRole === "hostess") {
      activeScreen = <HostessView parkingMap={globalParkingMap} venueId={userVenueId} venueName={globalVenueName} venueCategory={globalVenueCategory} userProfile={userProfile} />;
    } else {
      activeScreen = <ValetDashboardView parkingMap={globalParkingMap} venueId={userVenueId} venueName={globalVenueName} venueCategory={globalVenueCategory} userProfile={userProfile} />;
    }
  }

  return (
    <>
      <style>{vibrantStyles}</style>
      {showIntro && (
        <AppIntroSplash
          ready={!authLoading}
          onFinish={() => setShowIntro(false)}
        />
      )}
      <TopBannerStack>
        <NetworkStatusBanner enabled={!showIntro && !authLoading && Boolean(userRole || activeTicketOverlay)} stacked />
        {!authLoading && !hardUpdateActive && (
          <PushPermissionBanner uid={currentUid} ticketId={activeTicketOverlay} introDone={!showIntro} stacked />
        )}
      </TopBannerStack>
      <LiveNotificationToast isAppMode={isAppMode} />
      <AppVersionGate introDone={!showIntro} onHardGateChange={setHardUpdateActive} />
      {activeScreen}
    </>
  );
}

export default App;