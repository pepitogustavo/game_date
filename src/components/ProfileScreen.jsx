import { useEffect, useState } from 'react';
import { api, applyTheme, RARITY_LABEL, THEMES } from '../api.js';

export default function ProfileScreen({
  me,
  onLogout,
  toast,
  applyState,
  onCheckout,
  onOpenPortal,
  billingBusy,
}) {
  const { player, billing, profile } = me;
  const settings = player.settings || {};
  const [roster, setRoster] = useState([]);
  const [board, setBoard] = useState(null);
  const [bio, setBio] = useState(player.bio || '');
  const [avatar, setAvatar] = useState(player.avatar);
  const [saving, setSaving] = useState(false);
  const [theme, setTheme] = useState(settings.theme || 'neon');
  const [minChance, setMinChance] = useState(settings.minChance ?? 0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [chars, leaders] = await Promise.all([api('/api/characters'), api('/api/leaderboard')]);
        if (!alive) return;
        setRoster(chars.characters);
        setBoard(leaders);
      } catch (err) {
        if (alive) toast(err.message, 'error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [toast]);

  async function saveProfile() {
    setSaving(true);
    try {
      const data = await api('/api/profile', { method: 'PATCH', body: { avatar, bio } });
      applyState(data);
      toast('Profile saved.', 'level');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function saveSetting(patch) {
    try {
      const data = await api('/api/settings', { method: 'PATCH', body: patch });
      applyState(data);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function pickTheme(id) {
    setTheme(id);
    applyTheme(id);
    saveSetting({ theme: id });
  }

  const price = billing?.priceLabel || '$12.99';
  const interval = billing?.interval || 'month';
  const statusLabel = !billing?.entitled
    ? 'INACTIVE'
    : billing.status === 'trialing'
      ? `TRIAL · ${billing.trialDaysLeft} DAY${billing.trialDaysLeft === 1 ? '' : 'S'} LEFT`
      : billing.status === 'past_due'
        ? 'PAYMENT DUE'
        : 'ACTIVE';

  return (
    <div className="profile">
      <div className="player-card">
        <div className="player-avatar" aria-hidden="true">{player.avatar}</div>
        <div className="player-id">
          <h2 className="pixel">{player.name}</h2>
          <span className="player-class">
            {player.archetype.toUpperCase()} · LV {player.level}
          </span>
          {player.bio ? <p className="player-bio">{player.bio}</p> : null}
          <div className="player-xp">
            <div className="bar bar--xp">
              <div className="bar-fill" style={{ width: `${Math.min(100, (player.xpIntoLevel / player.xpForNext) * 100)}%` }} />
            </div>
            <span>{player.xpIntoLevel}/{player.xpForNext} XP</span>
          </div>
        </div>
      </div>

      <div className="section-head">
        <h2 className="pixel">MEMBERSHIP</h2>
        <span className="section-meta">{statusLabel}</span>
      </div>

      <div className="billing-card">
        <div className="billing-row">
          <span className="billing-plan">Heart Quest Unlimited</span>
          <span className="billing-price pixel">{price}<em>/{interval}</em></span>
        </div>
        <p className="billing-note">
          {billing?.configured
            ? billing.entitled
              ? billing.cancelAtPeriodEnd
                ? 'Cancels at the end of the current period.'
                : `Renews automatically. ${billing.currentPeriodEnd ? `Next charge ${new Date(billing.currentPeriodEnd).toLocaleDateString()}.` : ''}`
              : `Subscribe to keep playing — ${price}/${interval}.`
            : `Payments are not connected on this deployment yet, so play stays open and nobody is charged ${price}/${interval}.`}
        </p>
        <div className="billing-actions">
          {billing?.canManage ? (
            <button type="button" className="btn btn--primary btn--wide" onClick={onOpenPortal} disabled={billingBusy}>
              {billingBusy ? 'OPENING…' : 'MANAGE SUBSCRIPTION'}
            </button>
          ) : (
            <button type="button" className="btn btn--primary btn--wide" onClick={onCheckout} disabled={billingBusy}>
              {billingBusy ? 'OPENING…' : `SUBSCRIBE — ${price}/${interval.toUpperCase()}`}
            </button>
          )}
        </div>
      </div>

      <div className="section-head">
        <h2 className="pixel">YOUR PROFILE</h2>
        <span className="section-meta">PHOTO-FREE</span>
      </div>

      <div className="editor">
        <span className="editor-label">AVATAR</span>
        <div className="avatar-picker">
          {(profile?.avatars || []).map((emoji) => (
            <button
              key={emoji}
              type="button"
              className={`avatar-chip ${avatar === emoji ? 'is-active' : ''}`}
              onClick={() => setAvatar(emoji)}
              aria-label={`Use avatar ${emoji}`}
              aria-pressed={avatar === emoji}
            >
              {emoji}
            </button>
          ))}
        </div>

        <label className="editor-label" htmlFor="bio">BIO</label>
        <textarea
          id="bio"
          className="editor-input editor-textarea"
          value={bio}
          maxLength={profile?.bioMax || 160}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Two lines about you — what you'd do on a perfect Sunday."
        />
        <div className="editor-meta">
          <span>{bio.length}/{profile?.bioMax || 160}</span>
          <span className="editor-policy">{profile?.noPhotoPolicy}</span>
        </div>

        <button type="button" className="btn btn--primary btn--wide" onClick={saveProfile} disabled={saving}>
          {saving ? 'SAVING…' : 'SAVE PROFILE'}
        </button>
      </div>

      <div className="section-head">
        <h2 className="pixel">OPTIONS</h2>
        <span className="section-meta">TWEAK YOUR GAME</span>
      </div>

      <div className="options">
        <div className="option-row">
          <span className="option-label">Theme</span>
          <div className="theme-row">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`theme-chip ${theme === t.id ? 'is-active' : ''}`}
                onClick={() => pickTheme(t.id)}
                aria-pressed={theme === t.id}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="option-row">
          <span className="option-label">Hide cards you already matched</span>
          <button
            type="button"
            className={`toggle ${settings.hideSeen ? 'is-on' : ''}`}
            onClick={() => saveSetting({ hideSeen: !settings.hideSeen })}
            aria-pressed={Boolean(settings.hideSeen)}
          >
            {settings.hideSeen ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="option-row">
          <span className="option-label">Only show my activity types</span>
          <button
            type="button"
            className={`toggle ${settings.activityFilter ? 'is-on' : ''}`}
            onClick={() => saveSetting({ activityFilter: !settings.activityFilter })}
            aria-pressed={Boolean(settings.activityFilter)}
          >
            {settings.activityFilter ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="option-row option-row--stack">
          <span className="option-label">Minimum chemistry: <strong>{minChance}%</strong></span>
          <input
            className="range"
            type="range"
            min="0"
            max="80"
            step="5"
            value={minChance}
            onChange={(e) => setMinChance(Number(e.target.value))}
            onMouseUp={(e) => saveSetting({ minChance: Number(e.currentTarget.value) })}
            onTouchEnd={(e) => saveSetting({ minChance: Number(e.currentTarget.value) })}
            aria-label="Minimum chemistry"
          />
        </div>

        <div className="option-row">
          <span className="option-label">Animations &amp; toasts</span>
          <button
            type="button"
            className={`toggle ${settings.motion !== false ? 'is-on' : ''}`}
            onClick={() => saveSetting({ motion: settings.motion === false })}
            aria-pressed={settings.motion !== false}
          >
            {settings.motion !== false ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-tile">
          <span className="stat-tile-value">{player.stats.charm}</span>
          <span className="stat-tile-label">CHARM</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-value">{player.stats.wit}</span>
          <span className="stat-tile-label">WIT</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-value">{player.stats.adventure}</span>
          <span className="stat-tile-label">ADVENTURE</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-value">{player.totals.matches}</span>
          <span className="stat-tile-label">MATCHES</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-value">{player.totals.swipes}</span>
          <span className="stat-tile-label">CARDS</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-value">{player.totals.messages}</span>
          <span className="stat-tile-label">MESSAGES</span>
        </div>
      </div>

      <div className="section-head">
        <h2 className="pixel">LEADERBOARD</h2>
        <span className="section-meta">{board ? `${board.totalPlayers} players` : '…'}</span>
      </div>

      <ul className="board">
        {(board?.entries || []).map((entry) => (
          <li key={entry.id} className={`board-row ${entry.id === player.id ? 'is-you' : ''}`}>
            <span className="board-rank">#{entry.rank}</span>
            <span className="board-avatar" aria-hidden="true">{entry.avatar}</span>
            <span className="board-name">{entry.name}</span>
            <span className="board-level">LV {entry.level}</span>
            <span className="board-xp">{entry.xp} XP</span>
          </li>
        ))}
      </ul>
      {board?.you && (
        <p className="hint-line">You are rank #{board.you.rank} of {board.totalPlayers} with {board.you.xp} XP.</p>
      )}

      <div className="section-head">
        <h2 className="pixel">ROSTER</h2>
        <span className="section-meta">
          {roster.filter((c) => c.matched).length}/{roster.length} matched
        </span>
      </div>

      <ul className="roster">
        {roster.map((c) => (
          <li key={c.id} className={`roster-card ${c.matched ? 'is-matched' : c.seen ? 'is-seen' : ''}`}>
            <span className="roster-emoji" aria-hidden="true">{c.seen || c.matched ? c.emoji : '❓'}</span>
            <span className="roster-name">{c.seen || c.matched ? c.name : '???'}</span>
            <span className={`rarity rarity--${c.rarity}`}>{RARITY_LABEL[c.rarity]}</span>
          </li>
        ))}
      </ul>

      <button type="button" className="btn btn--ghost btn--wide" onClick={onLogout}>
        SIGN OUT
      </button>
      <p className="hint-line">
        Your save lives on the server. Sign back in with your player name and secret code.
      </p>
    </div>
  );
}
