import { useCallback, useEffect, useRef, useState } from 'react';
import { api, applyTheme, getToken, setToken } from './api.js';
import AuthScreen from './components/AuthScreen.jsx';
import Hud from './components/Hud.jsx';
import DeckScreen from './components/DeckScreen.jsx';
import MatchesScreen from './components/MatchesScreen.jsx';
import ChatScreen from './components/ChatScreen.jsx';
import QuestScreen from './components/QuestScreen.jsx';
import ProfileScreen from './components/ProfileScreen.jsx';
import MatchOverlay from './components/MatchOverlay.jsx';
import Paywall from './components/Paywall.jsx';
import MapScreen from './components/MapScreen.jsx';
import WorldMapScreen from './components/WorldMapScreen.jsx';
import PhotoCapture from './components/PhotoCapture.jsx';

const TABS = [
  { id: 'deck', label: 'SWIPE', icon: '🃏' },
  { id: 'matches', label: 'MATCHES', icon: '💞' },
  { id: 'map', label: 'MAP', icon: '🗺️' },
  { id: 'quests', label: 'QUESTS', icon: '📜' },
  { id: 'profile', label: 'YOU', icon: '🎖️' },
];

const STATE_KEYS = ['player', 'quests', 'achievements', 'shop', 'billing', 'profile', 'activities', 'demo'];

function pickState(data) {
  const out = {};
  for (const key of STATE_KEYS) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  return out;
}

export default function App() {
  const [me, setMe] = useState(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState('deck');
  // null = the live world map, otherwise the city map for that city.
  const [mapCity, setMapCity] = useState(null);
  // Signed-out visitors can browse the live world map before creating a player.
  const [publicWorld, setPublicWorld] = useState(false);
  const [chatId, setChatId] = useState(null);
  const [overlay, setOverlay] = useState(null);
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);
  // Ids of achievements already known to be unlocked, so a full state refresh
  // does not re-announce badges the player earned in an earlier session.
  const knownAchievements = useRef(null);

  const pushToast = useCallback((text, tone = 'info') => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }, []);

  const applyState = useCallback(
    (data) => {
      if (!data) return;
      const next = pickState(data);
      if (Object.keys(next).length) setMe((prev) => ({ ...(prev || {}), ...next }));
      if (data.levelUp) pushToast(`⬆️ LEVEL UP — you are now level ${data.levelUp}!`, 'level');
      if (Array.isArray(data.achievements) && data.achievements.length) {
        // Two shapes arrive here: a full achievement state list (every item carries
        // a boolean `unlocked`) and an event list of badges unlocked by this action.
        const isFullState = data.achievements.every((a) => typeof a.unlocked === 'boolean');
        if (isFullState) {
          const unlockedIds = data.achievements.filter((a) => a.unlocked).map((a) => a.id);
          const firstHydration = knownAchievements.current === null;
          const previous = knownAchievements.current || new Set();
          knownAchievements.current = new Set(unlockedIds);
          if (!firstHydration) {
            for (const a of data.achievements) {
              if (a.unlocked && !previous.has(a.id)) {
                pushToast(`${a.icon} ${a.name} unlocked · +${a.reward.coins} coins`, 'badge');
              }
            }
          }
        } else {
          for (const a of data.achievements) {
            if (knownAchievements.current) knownAchievements.current.add(a.id);
            pushToast(`${a.icon} ${a.name} unlocked · +${a.reward.coins} coins`, 'badge');
          }
        }
      }
      if (data.daily) pushToast(`🔥 Day ${data.daily.streak} streak · +${data.daily.coins} coins`, 'daily');
    },
    [pushToast],
  );

  const [billingBusy, setBillingBusy] = useState(false);

  const startCheckout = useCallback(async () => {
    setBillingBusy(true);
    try {
      const data = await api('/api/billing/checkout', { method: 'POST' });
      if (data?.url) {
        window.location.href = data.url;
        return;
      }
      pushToast('Could not open checkout. Please try again.', 'error');
    } catch (err) {
      pushToast(err.message, 'error');
    } finally {
      setBillingBusy(false);
    }
  }, [pushToast]);

  const openPortal = useCallback(async () => {
    setBillingBusy(true);
    try {
      const data = await api('/api/billing/portal', { method: 'POST' });
      if (data?.url) {
        window.location.href = data.url;
        return;
      }
      pushToast('Could not open the billing portal.', 'error');
    } catch (err) {
      pushToast(err.message, 'error');
    } finally {
      setBillingBusy(false);
    }
  }, [pushToast]);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api('/api/me');
      applyState(data);
      return data;
    } catch (err) {
      if (err.status === 401) {
        setToken('');
        setMe(null);
      }
      return null;
    }
  }, [applyState]);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (getToken()) {
        const data = await refreshMe();
        if (!alive) return;
        if (!data) setMe(null);
      }
      if (alive) setBooting(false);
    })();
    return () => {
      alive = false;
    };
  }, [refreshMe]);

  // Returning from Stripe Checkout: confirm the subscription with the server.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const flag = params.get('billing');
    if (!flag) return;
    const sessionId = params.get('session_id');
    params.delete('billing');
    params.delete('session_id');
    const qs = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);

    if (flag === 'cancel') {
      pushToast('Checkout cancelled — you were not charged.', 'error');
      return;
    }
    if (!getToken()) return;

    (async () => {
      try {
        await api('/api/billing/refresh', { method: 'POST', body: sessionId ? { sessionId } : {} });
        const data = await refreshMe();
        if (data?.billing?.entitled) pushToast('Subscription active — welcome to Heart Quest Unlimited!', 'level');
        else pushToast('Payment received — activating your subscription…', 'info');
      } catch (err) {
        pushToast(err.message, 'error');
        await refreshMe();
      }
    })();
  }, [pushToast, refreshMe]);

  const handleAuthed = useCallback(
    async (data) => {
      setToken(data.token);
      applyState(data);
      await refreshMe();
      setTab('deck');
    },
    [applyState, refreshMe],
  );

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      /* ignore */
    }
    setToken('');
    setMe(null);
    setChatId(null);
    setTab('deck');
  }, []);

  useEffect(() => {
    if (!me?.player) return;
    const s = me.player.settings || {};
    applyTheme(s.theme || 'neon');
    document.documentElement.dataset.motion = s.motion === false ? 'off' : 'on';
  }, [me?.player?.settings?.theme, me?.player?.settings?.motion]);

  if (booting) {
    return (
      <div className="app-shell">
        <div className="frame frame--boot">
          <div className="boot">
            <div className="boot-heart">💗</div>
            <p className="pixel boot-text">LOADING HEART QUEST…</p>
          </div>
        </div>
      </div>
    );
  }

  const billing = me?.billing;
  const locked = Boolean(billing?.enforced && !billing?.entitled);

  if (!me?.player) {
    return (
      <div className="app-shell">
        <div className="frame">
          {publicWorld ? (
            <>
              <button type="button" className="world-ghost" onClick={() => setPublicWorld(false)}>
                ← BACK TO SIGN IN
              </button>
              <WorldMapScreen variant="public" toast={pushToast} />
            </>
          ) : (
            <AuthScreen
              onAuthed={handleAuthed}
              toast={pushToast}
              onExplore={() => setPublicWorld(true)}
            />
          )}
        </div>
        <Toasts toasts={toasts} />
      </div>
    );
  }

  if (locked) {
    return (
      <div className="app-shell">
        <div className="frame">
          <Paywall
            me={me}
            busy={billingBusy}
            onCheckout={startCheckout}
            onLogout={logout}
            toast={pushToast}
            refreshMe={refreshMe}
          />
        </div>
        <Toasts toasts={toasts} />
      </div>
    );
  }

  const photo = me.player.photo || { hasPhoto: false, confirmed: false };

  if (!photo.confirmed && !me.demo) {
    return (
      <div className="app-shell">
        <div className="frame">
          <PhotoCapture me={me} onDone={refreshMe} onLogout={logout} />
        </div>
        <Toasts toasts={toasts} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="frame">
        <Hud me={me} refreshMe={refreshMe} onOpenQuests={() => setTab('quests')} onOpenBilling={() => setTab('profile')} />

        {me.demo && (
          <div className="banner banner--demo">
            <span>
              🎟️ <strong>DEMO PASS</strong> — every screen is unlocked and nothing is saved.
            </span>
            <button type="button" className="btn btn--ghost btn--small" onClick={logout}>
              EXIT DEMO
            </button>
          </div>
        )}

        {billing && !billing.configured && !me.demo && (
          <p className="banner banner--warn">
            🔓 Payments not connected — <strong>preview mode</strong>. Add Stripe keys to charge{' '}
            {billing.priceLabel}/{billing.interval}.
          </p>
        )}

        <main className="screen">
          {chatId ? (
            <ChatScreen
              matchId={chatId}
              onBack={() => setChatId(null)}
              applyState={applyState}
              toast={pushToast}
              playerCoins={me.player.coins}
              giftCost={me.shop?.gift?.cost ?? 50}
              refreshMe={refreshMe}
            />
          ) : (
            <>
              {tab === 'deck' && (
                <DeckScreen
                  me={me}
                  applyState={applyState}
                  toast={pushToast}
                  refreshMe={refreshMe}
                  onMatch={(payload) => setOverlay(payload)}
                />
              )}
              {tab === 'matches' && (
                <MatchesScreen
                  onOpen={(id) => setChatId(id)}
                  toast={pushToast}
                  playerName={me.player.name}
                />
              )}
              {tab === 'quests' && <QuestScreen me={me} applyState={applyState} toast={pushToast} />}
              {tab === 'map' &&
                (mapCity ? (
                  <MapScreen
                    me={me}
                    applyState={applyState}
                    toast={pushToast}
                    initialCityId={mapCity}
                    onBackToWorld={() => setMapCity(null)}
                  />
                ) : (
                  <WorldMapScreen
                    me={me}
                    toast={pushToast}
                    onOpenCity={(cityId) => setMapCity(cityId)}
                  />
                ))}
              {tab === 'profile' && (
                <ProfileScreen
                  me={me}
                  onLogout={logout}
                  toast={pushToast}
                  applyState={applyState}
                  onCheckout={startCheckout}
                  onOpenPortal={openPortal}
                  billingBusy={billingBusy}
                  refreshMe={refreshMe}
                />
              )}
            </>
          )}
        </main>

        {!chatId && (
          <nav className="nav" aria-label="Main navigation">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`nav-btn ${tab === t.id ? 'is-active' : ''}`}
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
              >
                <span className="nav-icon" aria-hidden="true">{t.icon}</span>
                <span className="nav-label">{t.label}</span>
              </button>
            ))}
          </nav>
        )}
      </div>

      {overlay && (
        <MatchOverlay
          payload={overlay}
          onClose={() => setOverlay(null)}
          onMessage={(id) => {
            setOverlay(null);
            setTab('matches');
            setChatId(id);
          }}
        />
      )}

      <Toasts toasts={toasts} />
    </div>
  );
}

function Toasts({ toasts }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.tone}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
