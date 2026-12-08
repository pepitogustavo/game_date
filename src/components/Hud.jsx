import { useEffect, useRef, useState } from 'react';
import { formatSeconds } from '../api.js';

export default function Hud({ me, refreshMe, onOpenQuests, onOpenBilling }) {
  const { player, billing: membership } = me;
  const [tick, setTick] = useState(0);
  const refreshing = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const elapsed = tick * 1000;
  const remaining = Math.max(0, (player.nextEnergyIn || 0) - elapsed);
  const full = player.energy >= player.energyMax;

  useEffect(() => {
    if (full || remaining > 0) return;
    if (refreshing.current) return;
    refreshing.current = true;
    refreshMe?.().finally(() => {
      refreshing.current = false;
    });
  }, [full, remaining, refreshMe]);

  const xpPct = Math.min(100, Math.round((player.xpIntoLevel / player.xpForNext) * 100));
  const hearts = Array.from({ length: player.energyMax }, (_, i) => i < player.energy);

  return (
    <header className="hud">
      <div className="hud-top">
        <div className="hud-id">
          <span className="hud-avatar" aria-hidden="true">{player.avatar}</span>
          <div className="hud-name-wrap">
            <span className="hud-name">{player.name}</span>
            <span className="hud-level pixel">LV {player.level}</span>
          </div>
        </div>

        <div className="hud-stats">
          <span className="hud-chip" title="Coins">🪙 {player.coins}</span>
          <button type="button" className="hud-chip hud-chip--btn" onClick={onOpenQuests} title="Streak">
            🔥 {player.streak}
          </button>
          {membership && (
            <button
              type="button"
              className={`hud-chip hud-chip--btn ${membership.entitled ? 'hud-chip--pro' : 'hud-chip--locked'}`}
              onClick={onOpenBilling}
              title="Membership"
            >
              {membership.entitled
                ? membership.status === 'trialing'
                  ? `🎟️ TRIAL ${membership.trialDaysLeft}d`
                  : '⭐ MEMBER'
                : '🔒 SUBSCRIBE'}
            </button>
          )}
        </div>
      </div>

      <div className="hud-bars">
        <div className="bar bar--xp" aria-label={`Experience ${player.xpIntoLevel} of ${player.xpForNext}`}>
          <div className="bar-fill" style={{ width: `${xpPct}%` }} />
          <span className="bar-label pixel">
            {player.xpIntoLevel}/{player.xpForNext} XP
          </span>
        </div>
      </div>

      <div className="hud-hearts">
        <div className="hearts" aria-label={`Hearts ${player.energy} of ${player.energyMax}`}>
          {hearts.map((on, i) => (
            <span key={i} className={`pip ${on ? 'is-on' : ''}`} aria-hidden="true">♥</span>
          ))}
        </div>
        <span className="hearts-meta">
          {player.energy}/{player.energyMax}
          {!full && <em> · next in {formatSeconds(remaining)}</em>}
        </span>
      </div>
    </header>
  );
}
