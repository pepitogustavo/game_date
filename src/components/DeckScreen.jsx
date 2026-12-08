import { useCallback, useEffect, useRef, useState } from 'react';
import { api, sleep, RARITY_LABEL } from '../api.js';

const SUPER_LIKE_COST = 25;

function stars(chance) {
  const n = Math.max(1, Math.min(5, Math.round(chance / 20)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

export default function DeckScreen({ me, applyState, toast, refreshMe, onMatch }) {
  const [deck, setDeck] = useState(null);
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [exit, setExit] = useState(null);
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const startRef = useRef(null);
  const cardRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/api/deck');
      setDeck(data);
      setCards(data.cards);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const current = cards[0] || null;
  const next = cards[1] || null;
  const hearts = me.player.energy;

  const doSwipe = useCallback(
    async (dir) => {
      if (!current || busy) return;
      if (hearts < 1) {
        toast('Out of hearts ❤️ — hearts refill over time or buy a refill in Quests.', 'error');
        return;
      }
      if (dir === 'super' && me.player.coins < SUPER_LIKE_COST) {
        toast(`Super Likes cost ${SUPER_LIKE_COST} coins 🪙`, 'error');
        return;
      }
      setBusy(true);
      setExit(dir);
      try {
        const res = await api('/api/swipe', { method: 'POST', body: { charId: current.id, dir } });
        await sleep(240);
        setCards((prev) => prev.slice(1));
        setExit(null);
        setDrag({ x: 0, y: 0, active: false });
        applyState(res);
        if (res.matched) {
          onMatch(res);
        } else if (dir !== 'pass') {
          toast(`${res.character.name} swiped left 😬 (${res.chance}% chance)`, 'miss');
        }
        if (res.player.energy < 1) toast('Hearts empty — they refill over time.', 'error');
      } catch (err) {
        setExit(null);
        setDrag({ x: 0, y: 0, active: false });
        if (err.code === 'no_energy') {
          toast('Out of hearts ❤️ — wait or refill.', 'error');
          refreshMe?.();
        } else if (err.code === 'already_swiped') {
          setCards((prev) => prev.slice(1));
        } else {
          toast(err.message, 'error');
        }
      } finally {
        setBusy(false);
      }
    },
    [applyState, busy, current, hearts, me.player.coins, onMatch, refreshMe, toast],
  );

  useEffect(() => {
    function onKey(event) {
      if (busy || !current) return;
      if (event.key === 'ArrowRight') doSwipe('like');
      if (event.key === 'ArrowLeft') doSwipe('pass');
      if (event.key === 'ArrowUp') doSwipe('super');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, current, doSwipe]);

  function onPointerDown(event) {
    if (busy || !current) return;
    startRef.current = { x: event.clientX, y: event.clientY };
    try {
      cardRef.current?.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    setDrag({ x: 0, y: 0, active: true });
  }

  function onPointerMove(event) {
    if (!startRef.current) return;
    setDrag({ x: event.clientX - startRef.current.x, y: event.clientY - startRef.current.y, active: true });
  }

  function onPointerUp() {
    if (!startRef.current) return;
    startRef.current = null;
    const { x, y } = drag;
    if (y < -110 && Math.abs(x) < 100) {
      doSwipe('super');
      return;
    }
    if (x > 95) {
      doSwipe('like');
      return;
    }
    if (x < -95) {
      doSwipe('pass');
      return;
    }
    setDrag({ x: 0, y: 0, active: false });
  }

  async function reshuffle() {
    try {
      const data = await api('/api/shop', { method: 'POST', body: { item: 'reshuffle' } });
      applyState(data);
      await load();
      toast('Deck reshuffled 🔀', 'info');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function toggleSimilar() {
    try {
      const next = !deck?.filters?.similarOnly;
      const data = await api('/api/settings', { method: 'PATCH', body: { similarOnly: next } });
      applyState(data);
      await load();
      toast(next ? 'Showing people who share your interests' : 'Showing everyone again', 'info');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  if (loading) {
    return (
      <div className="deck-loading">
        <p className="pixel">DEALING CARDS…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state">
        <p className="pixel">CONNECTION LOST</p>
        <p>{error}</p>
        <button type="button" className="btn btn--primary" onClick={load}>RETRY</button>
      </div>
    );
  }

  const cardStyle = exit
    ? { transform: exit === 'super' ? 'translate(0, -130%) scale(0.9)' : `translate(${exit === 'like' ? 140 : -140}%, 0) rotate(${exit === 'like' ? 18 : -18}deg)`, opacity: 0 }
    : { transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 22}deg)`, opacity: 1 };

  return (
    <div className="deck">
      <div className="deck-meta">
        <span className="pixel deck-count">{cards.length} CARDS LEFT</span>
        <span className="deck-hint">drag · ← pass · → like · ↑ super</span>
      </div>

      <div className="deck-filters">
        <button
          type="button"
          className={`filter-chip ${deck?.filters?.similarOnly ? 'is-on' : ''}`}
          onClick={toggleSimilar}
          aria-pressed={Boolean(deck?.filters?.similarOnly)}
        >
          ✦ SIMILAR TO YOU
        </button>
        <span className="deck-hint">
          {deck?.filters?.similarOnly
            ? `${cards.length} people share your interests`
            : 'filter to people who answered like you'}
        </span>
      </div>

      <div className="stack">
        {!current && (
          <div className="empty-state empty-state--deck">
            <p className="pixel">DECK EMPTY</p>
            <p>
              You have played all {deck?.total ?? 16} cards. Reshuffle to play them again — chemistry rolls
              are new every time.
            </p>
            <button type="button" className="btn btn--primary" onClick={reshuffle} disabled={me.player.coins < (deck?.reshuffleCost ?? 20)}>
              🔀 RESHUFFLE · {deck?.reshuffleCost ?? 20} 🪙
            </button>
            <p className="empty-state-note">You have {me.player.coins} 🪙</p>
          </div>
        )}

        {next && <div className="card card--behind" aria-hidden="true"><CardArt character={next} /></div>}

        {current && (
          <article
            ref={cardRef}
            className={`card ${drag.active ? 'is-dragging' : ''} ${exit ? 'is-flying' : ''}`}
            data-rarity={current.rarity}
            style={cardStyle}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            aria-label={`${current.name}, ${current.age}. ${current.tagline}`}
          >
            <CardArt character={current} />
            <div className="card-body">
              <div className="card-title">
                <h2>
                  {current.name} <span className="card-age">{current.age}</span>
                </h2>
                <span className={`rarity rarity--${current.rarity}`}>{RARITY_LABEL[current.rarity]}</span>
              </div>
              <p className="card-tagline">{current.tagline}</p>
              <p className="card-bio">{current.bio}</p>

              {current.sharedInterests?.length ? (
                <div className="shared-row">
                  <span className="shared-label">You both like</span>
                  {current.sharedInterests.map((interest) => (
                    <span key={interest.id} className="shared-chip">
                      {interest.icon} {interest.label}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="tags">
                {current.tags.map((tag) => (
                  <span key={tag} className="tag">#{tag}</span>
                ))}
              </div>

              <div className="card-stats">
                {Object.entries(current.stats).map(([key, value]) => (
                  <div key={key} className="stat">
                    <span className="stat-label">{key.slice(0, 3).toUpperCase()}</span>
                    <div className="stat-bar">
                      <div className="stat-fill" style={{ width: `${(value / 8) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="card-foot">
                <span className="chemistry">
                  CHEMISTRY <b>{stars(current.chance)}</b> <em>{current.chance}%</em>
                </span>
                <span className="ideal">IDEAL · {current.ideal.join(' + ')}</span>
              </div>
            </div>

            {drag.x > 40 && <span className="stamp stamp--like">LIKE</span>}
            {drag.x < -40 && <span className="stamp stamp--pass">PASS</span>}
            {drag.y < -60 && <span className="stamp stamp--super">SUPER</span>}
          </article>
        )}
      </div>

      {current && (
        <div className="deck-actions">
          <button
            type="button"
            className="action action--pass"
            onClick={() => doSwipe('pass')}
            disabled={busy || hearts < 1}
            aria-label="Pass"
          >
            ✕
          </button>
          <button
            type="button"
            className="action action--super"
            onClick={() => doSwipe('super')}
            disabled={busy || hearts < 1 || me.player.coins < SUPER_LIKE_COST}
            aria-label={`Super like, costs ${SUPER_LIKE_COST} coins`}
          >
            <span className="action-icon">★</span>
            <span className="action-cost">{SUPER_LIKE_COST} 🪙</span>
          </button>
          <button
            type="button"
            className="action action--like"
            onClick={() => doSwipe('like')}
            disabled={busy || hearts < 1}
            aria-label="Like"
          >
            ♥
          </button>
        </div>
      )}

      <p className="deck-energy">
        {hearts > 0
          ? `Each card costs 1 heart · ${hearts} left`
          : 'No hearts left — wait for the refill or buy one in Quests.'}
      </p>
    </div>
  );
}

function CardArt({ character }) {
  return (
    <div className={`card-art art--${character.rarity}`}>
      <div className="card-glow" aria-hidden="true" />
      <span className="card-emoji" aria-hidden="true">{character.emoji}</span>
      <span className="card-level pixel">LV {Math.round(character.stats.charm + character.stats.wit + character.stats.adventure)}</span>
    </div>
  );
}
