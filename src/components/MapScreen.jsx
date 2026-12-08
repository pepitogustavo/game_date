import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';

const TILE = 256;

function project(lat, lon, z) {
  const scale = TILE * 2 ** z;
  const x = ((lon + 180) / 360) * scale;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
  return { x, y };
}

/**
 * Real slippy map built from OpenStreetMap raster tiles. Markers are placed with
 * the Web Mercator projection, so pins sit at their true coordinates.
 */
function MapCanvas({ center, zoom, venues, meetups, selectedId, onSelect }) {
  const [failed, setFailed] = useState(false);
  const centerPx = useMemo(() => project(center.lat, center.lon, zoom), [center.lat, center.lon, zoom]);
  const tileX = Math.floor(centerPx.x / TILE);
  const tileY = Math.floor(centerPx.y / TILE);

  const tiles = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      tiles.push({
        key: `${zoom}/${tileX + dx}/${tileY + dy}`,
        url: `https://tile.openstreetmap.org/${zoom}/${tileX + dx}/${tileY + dy}.png`,
        x: (tileX + dx) * TILE - centerPx.x,
        y: (tileY + dy) * TILE - centerPx.y,
      });
    }
  }

  function pin(lat, lon) {
    const p = project(lat, lon, zoom);
    return { x: p.x - centerPx.x, y: p.y - centerPx.y };
  }

  return (
    <div className="map">
      <div className="map-viewport" data-failed={failed ? 'true' : 'false'}>
        {tiles.map((t) => (
          <img
            key={t.key}
            className="map-tile"
            src={t.url}
            alt=""
            aria-hidden="true"
            draggable="false"
            onError={() => setFailed(true)}
            onLoad={() => setFailed(false)}
            style={{ transform: `translate(${t.x}px, ${t.y}px)` }}
          />
        ))}

        {venues.map((v) => {
          const p = pin(v.lat, v.lon);
          if (Math.abs(p.x) > 190 || Math.abs(p.y) > 150) return null;
          return (
            <button
              key={v.id}
              type="button"
              className={`map-pin ${selectedId === v.id ? 'is-active' : ''}`}
              style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
              onClick={() => onSelect(v)}
              title={`${v.name} · ${v.distanceKm} km`}
              aria-label={`Venue ${v.name}`}
            >
              {v.matching[0] === 'coffee' ? '☕' : v.matching[0] === 'hike' ? '🥾' : v.matching[0] === 'games' ? '🎲' : v.matching[0] === 'gallery' ? '🖼️' : v.matching[0] === 'live' ? '🎸' : v.matching[0] === 'climb' ? '🧗' : v.matching[0] === 'cook' ? '🍳' : '🔭'}
            </button>
          );
        })}

        {meetups.map((m) => {
          const p = pin(m.lat, m.lon);
          if (Math.abs(p.x) > 190 || Math.abs(p.y) > 150) return null;
          return (
            <span
              key={m.id}
              className="map-pin map-pin--date"
              style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
              title={`Date · ${m.venueName}`}
              aria-hidden="true"
            >
              💗
            </span>
          );
        })}

        <span className="map-center" aria-hidden="true">◆</span>
      </div>
      <p className="map-credit">
        © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors
        {failed ? ' · tiles blocked here, pins still accurate' : ''}
      </p>
    </div>
  );
}

export default function MapScreen({ me, applyState, toast, initialCityId, onBackToWorld }) {
  const player = me.player;
  const [map, setMap] = useState(null);
  const [matches, setMatches] = useState([]);
  const [cityId, setCityId] = useState(player.home?.cityId || 'san-francisco');
  const [picked, setPicked] = useState(player.home?.prefs || []);
  const [zoom, setZoom] = useState(13);
  const [selectedVenue, setSelectedVenue] = useState(null);
  const [taskFor, setTaskFor] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [results, setResults] = useState(null);
  const [planFor, setPlanFor] = useState(null);
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  const firstLoad = useRef(true);

  async function loadMap(cityIdOverride) {
    const [m, mm] = await Promise.all([api('/api/map'), api('/api/matches')]);
    setMap(m);
    setMatches(mm.matches || []);
    setCityId(cityIdOverride || m.city.id);
    setPicked(m.prefs);
    setSelectedVenue((prev) => prev || m.venues[0] || null);
    return m;
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadMap();
      } catch (err) {
        if (alive) toast(err.message, 'error');
      } finally {
        firstLoad.current = false;
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activities = map?.activities || [];
  const completed = me.activities?.progress || {};

  function toggleActivity(id) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 5)));
  }

  async function savePrefs() {
    if (!picked.length) {
      toast('Pick at least one activity.', 'error');
      return;
    }
    setBusy(true);
    try {
      const data = await api('/api/activities/prefs', { method: 'POST', body: { cityId, activityIds: picked } });
      applyState(data);
      await loadMap();
      toast('Activity map updated.', 'level');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function openTask(activity) {
    setTaskFor(activity);
    setAnswers(new Array(activity.questions.length).fill(-1));
    setResults(completed[activity.id]?.completed ? me.activities?.similarity?.[activity.id] || [] : null);
    setPlanFor(null);
  }

  async function submitTask() {
    if (answers.some((a) => a < 0)) {
      toast('Answer every question.', 'error');
      return;
    }
    setBusy(true);
    try {
      const data = await api(`/api/activities/${taskFor.id}/task`, { method: 'POST', body: { answers } });
      applyState(data);
      setResults(data.results);
      if (data.reward) toast(`Task complete · +${data.reward.coins} coins, +${data.reward.xp} XP`, 'level');
      else toast('Answers updated.', 'info');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function startPlan(result) {
    const match = matches.find((m) => m.character?.id === result.charId);
    if (!match) {
      toast('Match with them in SWIPE first, then you can plan the date.', 'error');
      return;
    }
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    tomorrow.setHours(19, 0, 0, 0);
    const local = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setPlanFor({ ...result, matchId: match.id });
    setWhen(local);
  }

  async function sendMeetup() {
    if (!planFor) return;
    setBusy(true);
    try {
      const venue =
        selectedVenue && selectedVenue.matching.includes(planFor.activityId)
          ? selectedVenue
          : map.venues.find((v) => v.matching.includes(planFor.activityId));
      if (!venue) throw new Error('No venue for that activity in your city.');
      const data = await api('/api/meetups', {
        method: 'POST',
        body: {
          matchId: planFor.matchId,
          activityId: planFor.activityId,
          venueId: venue.id,
          when: new Date(when).toISOString(),
        },
      });
      setMap((prev) => ({ ...prev, meetups: data.meetups }));
      toast(`${data.character?.name || 'They'} said yes — date planned at ${data.meetup.venueName}.`, 'level');
      setPlanFor(null);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!map) {
    return <div className="map-screen"><p className="hint-line">Loading your activity map…</p></div>;
  }

  return (
    <div className="map-screen">
      <div className="section-head">
        <h2 className="pixel">ACTIVITY MAP</h2>
        <span className="section-meta">{map.city.name}, {map.city.country}</span>
        {onBackToWorld && (
          <button type="button" className="world-ghost" onClick={onBackToWorld}>
            ← WORLD MAP
          </button>
        )}
      </div>

      <div className="city-row">
        <label className="editor-label" htmlFor="city">YOUR CITY</label>
        <select
          id="city"
          className="editor-input"
          value={cityId}
          onChange={(e) => setCityId(e.target.value)}
        >
          {map.cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}, {c.country}</option>
          ))}
        </select>
      </div>

      <div className="activity-grid">
        {activities.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`activity-chip ${picked.includes(a.id) ? 'is-picked' : ''} ${completed[a.id]?.completed ? 'is-done' : ''}`}
            onClick={() => toggleActivity(a.id)}
            aria-pressed={picked.includes(a.id)}
          >
            <span aria-hidden="true">{a.icon}</span>
            <span className="activity-name">{a.label}</span>
            {completed[a.id]?.completed ? <span className="activity-done">✓</span> : null}
          </button>
        ))}
      </div>

      <button type="button" className="btn btn--primary btn--wide" onClick={savePrefs} disabled={busy}>
        {busy ? 'SAVING…' : 'SAVE MY ACTIVITIES'}
      </button>

      <MapCanvas
        center={map.city}
        zoom={zoom}
        venues={map.venues}
        meetups={map.meetups}
        selectedId={selectedVenue?.id}
        onSelect={setSelectedVenue}
      />

      <div className="map-controls">
        <button type="button" className="btn btn--ghost" onClick={() => setZoom((z) => Math.min(16, z + 1))} aria-label="Zoom in">＋</button>
        <button type="button" className="btn btn--ghost" onClick={() => setZoom((z) => Math.max(11, z - 1))} aria-label="Zoom out">−</button>
        <span className="map-zoom">ZOOM {zoom}</span>
      </div>

      {selectedVenue && (
        <div className="venue-card">
          <strong>{selectedVenue.name}</strong>
          <span className="venue-meta">
            {selectedVenue.distanceKm} km from centre · {selectedVenue.matching.map((id) => activities.find((a) => a.id === id)?.label || id).join(', ')}
          </span>
        </div>
      )}

      <div className="section-head">
        <h2 className="pixel">COMPATIBILITY TASKS</h2>
        <span className="section-meta">ANSWER · COMPARE · MEET</span>
      </div>

      <ul className="task-list">
        {activities.map((a) => (
          <li key={a.id} className="task-row">
            <span className="task-icon" aria-hidden="true">{a.icon}</span>
            <div className="task-body">
              <strong>{a.label}</strong>
              <em>{a.blurb}</em>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => openTask(a)}>
              {completed[a.id]?.completed ? 'RESULTS' : 'START'}
            </button>
          </li>
        ))}
      </ul>

      {taskFor && (
        <div className="task-sheet">
          <div className="task-sheet-head">
            <h3 className="pixel">{taskFor.icon} {taskFor.label}</h3>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setTaskFor(null)}>CLOSE</button>
          </div>

          {taskFor.questions.map((q, qi) => (
            <div key={q.id} className="question">
              <p className="question-prompt">{q.prompt}</p>
              <div className="option-col">
                {q.options.map((o, oi) => (
                  <button
                    key={o.tag}
                    type="button"
                    className={`option-btn ${answers[qi] === oi ? 'is-active' : ''}`}
                    onClick={() => setAnswers((prev) => prev.map((v, i) => (i === qi ? oi : v)))}
                    aria-pressed={answers[qi] === oi}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <button type="button" className="btn btn--primary btn--wide" onClick={submitTask} disabled={busy}>
            {busy ? 'CHECKING…' : 'SEE WHO MATCHES'}
          </button>

          {results && results.length > 0 && (
            <div className="results">
              <h4 className="pixel">SIMILARITY</h4>
              <ul className="result-list">
                {results.map((r) => (
                  <li key={r.charId} className="result-row">
                    <span className="result-emoji" aria-hidden="true">{r.character.emoji}</span>
                    <div className="result-body">
                      <strong>
                        {r.character.name}
                        {matches.some((m) => m.character?.id === r.charId) ? (
                          <span className="result-badge">MATCHED</span>
                        ) : null}
                      </strong>
                      <span className="result-verdict">{r.verdict} · {r.matched}/{r.total} answers</span>
                    </div>
                    <span className="result-score pixel">{r.score}%</span>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => startPlan(r)}>
                      PLAN DATE
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {planFor && (
            <div className="plan-form">
              <h4 className="pixel">DATE WITH {planFor.character.name.toUpperCase()}</h4>
              <label className="editor-label" htmlFor="when">WHEN</label>
              <input
                id="when"
                className="editor-input"
                type="datetime-local"
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
              <p className="hint-line">
                Venue: {selectedVenue?.name || map.venues.find((v) => v.matching.includes(planFor.activityId))?.name}
              </p>
              <div className="plan-actions">
                <button type="button" className="btn btn--primary" onClick={sendMeetup} disabled={busy || !when}>
                  {busy ? 'SENDING…' : 'SEND DATE INVITE'}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => setPlanFor(null)}>CANCEL</button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="section-head">
        <h2 className="pixel">YOUR DATES</h2>
        <span className="section-meta">{map.meetups.length} planned</span>
      </div>

      {map.meetups.length === 0 ? (
        <p className="hint-line">No dates yet. Finish a task, find someone on your wavelength, then plan the meetup.</p>
      ) : (
        <ul className="meetup-list">
          {map.meetups
            .slice()
            .sort((a, b) => a.when - b.when)
            .map((m) => {
              const act = activities.find((a) => a.id === m.activityId);
              const match = matches.find((x) => x.character?.id === m.charId);
              return (
                <li key={m.id} className="meetup-row">
                  <span className="meetup-icon" aria-hidden="true">{act?.icon || '💗'}</span>
                  <div className="meetup-body">
                    <strong>{match?.character?.name || 'Your date'} · {act?.label || m.activityId}</strong>
                    <span className="meetup-meta">
                      {new Date(m.when).toLocaleString()} · {m.venueName}
                      {m.similarity !== null ? ` · ${m.similarity}% similar` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => {
                      setSelectedVenue(map.venues.find((v) => v.id === m.venueId) || null);
                      setZoom(15);
                    }}
                  >
                    SHOW ON MAP
                  </button>
                </li>
              );
            })}
        </ul>
      )}
    </div>
  );
}
