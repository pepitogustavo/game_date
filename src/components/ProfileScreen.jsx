import { useEffect, useState } from 'react';
import { api, RARITY_LABEL } from '../api.js';

export default function ProfileScreen({ me, onLogout, toast }) {
  const { player } = me;
  const [roster, setRoster] = useState([]);
  const [board, setBoard] = useState(null);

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

  return (
    <div className="profile">
      <div className="player-card">
        <div className="player-avatar" aria-hidden="true">{player.avatar}</div>
        <div className="player-id">
          <h2 className="pixel">{player.name}</h2>
          <span className="player-class">
            {player.archetype.toUpperCase()} · LV {player.level}
          </span>
          <div className="player-xp">
            <div className="bar bar--xp">
              <div className="bar-fill" style={{ width: `${Math.min(100, (player.xpIntoLevel / player.xpForNext) * 100)}%` }} />
            </div>
            <span>{player.xpIntoLevel}/{player.xpForNext} XP</span>
          </div>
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
