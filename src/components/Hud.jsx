import { useEffect, useRef, useState } from 'react';
import { formatSeconds, photoSrc } from '../api.js';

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

  const energyPct = Math.max(0, Math.min(100, Math.round((player.energy / player.energyMax) * 100)));

  return (
    <header className="hud">
      <div className="hud-top">
        <div className="hud-id">
          {player.photo?.url ? (
            <img className="hud-photo" src={photoSrc(player.photo.url)} alt="" draggable="false" />
          ) : (
            <span className="hud-avatar" aria-hidden="true">
              {player.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="hud-name-wrap">
            <span className="hud-name">{player.name}</span>
            <span className="hud-meta">
              Level {player.level} · {player.xpIntoLevel}/{player.xpForNext} XP
            </span>
          </div>
        </div>

        <div className="hud-stats">
          <button type="button" className="hud-chip hud-chip--btn" onClick={onOpenQuests} title="Coins">
            <span className="hud-chip-value">{player.coins}</span>
            <span className="hud-chip-label">coins</span>
          </button>
          <button type="button" className="hud-chip hud-chip--btn" onClick={onOpenQuests} title="Daily streak">
            <span className="hud-chip-value">{player.streak}</span>
            <span className="hud-chip-label">day streak</span>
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
                  ? `Trial · ${membership.trialDaysLeft}d`
                  : 'Member'
                : 'Subscribe'}
            </button>
          )}
        </div>
      </div>

      <div className="hud-bars">
        <div className="bar bar--xp" aria-label={`Experience ${player.xpIntoLevel} of ${player.xpForNext}`}>
          <div className="bar-fill" style={{ width: `${Math.min(100, Math.round((player.xpIntoLevel / player.xpForNext) * 100))}%` }} />
        </div>
      </div>

      <div className="hud-hearts">
        <div className="energy" aria-label={`Hearts ${player.energy} of ${player.energyMax}`}>
          <div className="energy-track">
            <div className="energy-fill" style={{ width: `${energyPct}%` }} />
          </div>
          <span className="energy-value">
            {player.energy}/{player.energyMax} hearts
          </span>
          {!full && <span className="energy-next">+1 in {formatSeconds(remaining)}</span>}
        </div>
      </div>
    </header>
  );
}
