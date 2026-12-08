import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';

const TILE = 256;
const REFRESH_MS = 10000;
const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

function project(lat, lon, z) {
  const scale = TILE * 2 ** z;
  const x = ((lon + 180) / 360) * scale;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
  return { x, y };
}

function unproject(x, y, z) {
  const scale = TILE * 2 ** z;
  const lon = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lon };
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function whenLabel(ms) {
  if (!ms) return 'soon';
  const d = new Date(ms);
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function agoLabel(ms, now) {
  if (!ms) return 'just now';
  const secs = Math.max(0, Math.round((now - ms) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function localInputValue(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The live world map: real cities, real events, real activity — public to every visitor. */
export default function WorldMapScreen({ me, toast, onOpenCity, variant = 'app' }) {
  const isPublic = variant === 'public';
  const signedIn = Boolean(me?.player);

  const [world, setWorld] = useState(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState({ lat: 24, lon: 8 });
  const [selectedCity, setSelectedCity] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [composing, setComposing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({
    title: '',
    kind: 'game',
    cityId: '',
    venueId: '',
    when: localInputValue(Date.now() + 24 * 60 * 60 * 1000),
    notes: '',
    capacity: '',
    lat: null,
    lon: null,
  });

  const viewportRef = useRef(null);
  const dragRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api('/api/world');
      setWorld(data);
      setError('');
    } catch (err) {
      setError(err.message || 'The world map could not load.');
    }
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(load, REFRESH_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [load]);

  const cities = world?.cities || [];
  const events = world?.events || [];
  const feed = world?.feed || [];
  const totals = world?.totals || { players: 0, live: 0, matches: 0, dates: 0, tasks: 0, events: 0 };
  const you = world?.you || null;
  const yourCityId = you?.cityId || null;

  const centerPx = useMemo(() => project(center.lat, center.lon, zoom), [center.lat, center.lon, zoom]);

  const tiles = useMemo(() => {
    const tileX = Math.floor(centerPx.x / TILE);
    const tileY = Math.floor(centerPx.y / TILE);
    const out = [];
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const x = tileX + dx;
        const y = tileY + dy;
        const max = 2 ** zoom;
        out.push({
          key: `${zoom}/${x}/${y}`,
          url: `https://tile.openstreetmap.org/${zoom}/${((x % max) + max) % max}/${clamp(y, 0, max - 1)}.png`,
          left: x * TILE - centerPx.x,
          top: y * TILE - centerPx.y,
        });
      }
    }
    return out;
  }, [centerPx.x, centerPx.y, zoom]);

  const pinFor = useCallback(
    (lat, lon) => {
      const p = project(lat, lon, zoom);
      return { x: p.x - centerPx.x, y: p.y - centerPx.y };
    },
    [centerPx.x, centerPx.y, zoom],
  );

  function zoomBy(delta) {
    setZoom((z) => clamp(z + delta, MIN_ZOOM, MAX_ZOOM));
  }

  function resetWorld() {
    setZoom(1);
    setCenter({ lat: 24, lon: 8 });
  }

  function flyTo(lat, lon, z = 3) {
    setCenter({ lat, lon });
    setZoom(clamp(z, MIN_ZOOM, MAX_ZOOM));
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    dragRef.current = { x: e.clientX, y: e.clientY, cx: centerPx.x, cy: centerPx.y, moved: false };
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const next = unproject(drag.cx - dx, drag.cy - dy, zoom);
    setCenter({ lat: clamp(next.lat, -65, 78), lon: clamp(next.lon, -179, 179) });
  }

  function onPointerUp(e) {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (!drag || drag.moved) return;
    if (!composing) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = centerPx.x + (e.clientX - rect.left - rect.width / 2);
    const py = centerPx.y + (e.clientY - rect.top - rect.height / 2);
    const point = unproject(px, py, zoom);
    setDraft((d) => ({ ...d, lat: Number(point.lat.toFixed(4)), lon: Number(point.lon.toFixed(4)) }));
  }

  const activeCity = selectedCity ? cities.find((c) => c.id === selectedCity) : null;
  const cityEvents = activeCity ? events.filter((e) => e.cityId === activeCity.id) : [];
  const cityFeed = activeCity ? feed.filter((f) => f.cityId === activeCity.id).slice(0, 6) : [];

  function openComposer(cityId) {
    if (!signedIn) {
      toast?.('Create a free profile to place an event on the map.', 'info');
      return;
    }
    setComposing(true);
    setSelectedEvent(null);
    setDraft((d) => ({ ...d, cityId: cityId || d.cityId || yourCityId || cities[0]?.id || '' }));
  }

  async function submitEvent(e) {
    e.preventDefault();
    if (busy) return;
    if (!draft.cityId) {
      toast?.('Pick a city for your event.', 'warn');
      return;
    }
    setBusy(true);
    try {
      const when = new Date(draft.when).getTime();
      const payload = {
        title: draft.title,
        kind: draft.kind,
        cityId: draft.cityId,
        when,
        notes: draft.notes,
        capacity: draft.capacity === '' ? null : Number(draft.capacity),
      };
      if (draft.venueId) payload.venueId = draft.venueId;
      if (!draft.venueId && draft.lat !== null && draft.lon !== null) {
        payload.lat = draft.lat;
        payload.lon = draft.lon;
      }
      const res = await api('/api/events', { method: 'POST', body: payload });
      toast?.(`“${res.event.title}” is live on the world map.`, 'success');
      setComposing(false);
      setDraft((d) => ({ ...d, title: '', notes: '', capacity: '', venueId: '', lat: null, lon: null }));
      await load();
    } catch (err) {
      toast?.(err.message || 'That event could not be placed.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function toggleGoing(event) {
    if (!signedIn) {
      toast?.('Create a free profile to join events.', 'info');
      return;
    }
    try {
      const res = await api(`/api/events/${event.id}/join`, { method: 'POST' });
      setSelectedEvent(res.event);
      await load();
    } catch (err) {
      toast?.(err.message || 'Could not update your spot.', 'warn');
    }
  }

  async function removeEvent(event) {
    try {
      await api(`/api/events/${event.id}`, { method: 'DELETE' });
      toast?.('Event removed from the map.', 'info');
      setSelectedEvent(null);
      await load();
    } catch (err) {
      toast?.(err.message || 'Could not remove that event.', 'warn');
    }
  }

  const draftCity = draft.cityId ? cities.find((c) => c.id === draft.cityId) : null;
  const draftVenues = draftCity?.venues || [];

  return (
    <div className={`world ${isPublic ? 'world--public' : ''}`}>
      <header className="world-head">
        <div>
          <p className="world-kicker">
            <span className="world-pulse" aria-hidden="true" /> LIVE WORLD
          </p>
          <h2 className="world-title">
            {totals.players} {totals.players === 1 ? 'person' : 'people'} · {totals.events} open{' '}
            {totals.events === 1 ? 'event' : 'events'}
          </h2>
          <p className="world-sub">
            {totals.live} online now · {totals.matches} matches · {totals.tasks} tasks done ·{' '}
            {totals.dates} dates planned
          </p>
        </div>
        <div className="world-actions">
          <button type="button" className="world-cta" onClick={() => openComposer(activeCity?.id)}>
            + PLACE EVENT
          </button>
          <span className="world-updated">updated {agoLabel(world?.updatedAt, now)}</span>
        </div>
      </header>

      {error && <p className="world-error">{error}</p>}

      <div className="world-map-wrap">
        <div
          ref={viewportRef}
          className={`world-viewport ${dragging ? 'is-dragging' : ''} ${composing ? 'is-placing' : ''}`}
          role="application"
          aria-label="Interactive world map"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragRef.current = null;
            setDragging(false);
          }}
        >
          {tiles.map((t) => (
            <img
              key={t.key}
              className="world-tile"
              src={t.url}
              alt=""
              aria-hidden="true"
              draggable="false"
              style={{ transform: `translate(${t.left}px, ${t.top}px)` }}
            />
          ))}

          {cities.map((city) => {
            const p = pinFor(city.lat, city.lon);
            const weight = Math.min(46, 24 + (city.players + city.live) * 6 + city.events * 3);
            const isYou = city.id === yourCityId;
            const isActive = city.id === selectedCity;
            return (
              <button
                key={city.id}
                type="button"
                className={`world-pin ${isYou ? 'is-you' : ''} ${isActive ? 'is-active' : ''} ${city.live ? 'is-live' : ''}`}
                style={{ transform: `translate(${p.x}px, ${p.y}px)`, width: weight, height: weight }}
                onClick={() => {
                  setSelectedCity(city.id);
                  setSelectedEvent(null);
                  flyTo(city.lat, city.lon, Math.max(zoom, 3));
                }}
                aria-label={`${city.name}: ${city.players} people, ${city.events} events`}
              >
                <span className="world-pin-core" aria-hidden="true" />
                <span className="world-pin-label">{city.name}</span>
              </button>
            );
          })}

          {events.map((event) => {
            const p = pinFor(event.lat, event.lon);
            return (
              <button
                key={event.id}
                type="button"
                className={`world-event-pin kind--${event.kind} ${event.live ? 'is-live' : ''} ${
                  selectedEvent?.id === event.id ? 'is-active' : ''
                }`}
                style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
                onClick={() => {
                  setSelectedEvent(event);
                  setSelectedCity(event.cityId);
                  setComposing(false);
                }}
                title={`${event.kindIcon} ${event.title} · ${whenLabel(event.when)}`}
                aria-label={`${event.title} in ${event.city}, ${whenLabel(event.when)}`}
              >
                <span aria-hidden="true">{event.kindIcon}</span>
              </button>
            );
          })}

          {you?.meetups?.map((m) => {
            const p = pinFor(m.lat, m.lon);
            return (
              <span
                key={`date-${m.id}`}
                className="world-date-pin"
                style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
                title={`Your planned date at ${m.venueName}`}
                aria-hidden="true"
              />
            );
          })}
        </div>

        <div className="world-zoom">
          <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out">−</button>
          <button type="button" onClick={resetWorld} aria-label="Whole world">◍</button>
        </div>

        <p className="world-hint">
          {composing
            ? 'Tap the map to drop your pin · drag to pan · + / − to zoom'
            : 'Drag to pan · + / − to zoom · tap a pin for details'}
        </p>
      </div>

      {composing && (
        <form className="world-form" onSubmit={submitEvent}>
          <div className="world-form-head">
            <h3>Place an event on the map</h3>
            <button type="button" className="world-form-close" onClick={() => setComposing(false)}>
              Cancel
            </button>
          </div>

          <label className="world-field">
            <span>Title</span>
            <input
              value={draft.title}
              maxLength={60}
              placeholder="Rooftop game night"
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              required
            />
          </label>

          <div className="world-field-row">
            <label className="world-field">
              <span>Type</span>
              <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
                {(world?.eventKinds || []).map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.icon} {k.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="world-field">
              <span>City</span>
              <select
                value={draft.cityId}
                onChange={(e) => setDraft({ ...draft, cityId: e.target.value, venueId: '', lat: null, lon: null })}
                required
              >
                <option value="">Pick a city</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="world-field-row">
            <label className="world-field">
              <span>Place</span>
              <select
                value={draft.venueId}
                onChange={(e) => setDraft({ ...draft, venueId: e.target.value })}
              >
                <option value="">Use the pin I drop</option>
                {draftVenues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="world-field">
              <span>Date &amp; time</span>
              <input
                type="datetime-local"
                value={draft.when}
                onChange={(e) => setDraft({ ...draft, when: e.target.value })}
                required
              />
            </label>
          </div>

          <div className="world-field-row">
            <label className="world-field">
              <span>Spots (optional)</span>
              <input
                type="number"
                min="2"
                max="500"
                value={draft.capacity}
                placeholder="12"
                onChange={(e) => setDraft({ ...draft, capacity: e.target.value })}
              />
            </label>
            <label className="world-field">
              <span>Pin</span>
              <input
                readOnly
                value={draft.lat !== null ? `${draft.lat.toFixed(3)}, ${draft.lon.toFixed(3)}` : 'Tap the map'}
              />
            </label>
          </div>

          <label className="world-field">
            <span>Note (optional)</span>
            <input
              value={draft.notes}
              maxLength={140}
              placeholder="Beginners welcome — bring a deck"
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            />
          </label>

          <button type="submit" className="world-submit" disabled={busy}>
            {busy ? 'PLACING…' : 'PLACE ON WORLD MAP'}
          </button>
          <p className="world-policy">Text only — no photos or image links. Everyone sees your event.</p>
        </form>
      )}

      {selectedEvent && (
        <article className="world-detail">
          <div className="world-detail-head">
            <span className="world-detail-icon" aria-hidden="true">{selectedEvent.kindIcon}</span>
            <div>
              <h3>{selectedEvent.title}</h3>
              <p className="world-detail-meta">
                {selectedEvent.kindLabel} · {selectedEvent.city}
                {selectedEvent.venueName ? ` · ${selectedEvent.venueName}` : ''}
              </p>
            </div>
          </div>
          <p className="world-detail-when">{whenLabel(selectedEvent.when)}</p>
          {selectedEvent.notes && <p className="world-detail-notes">{selectedEvent.notes}</p>}
          <p className="world-detail-host">
            Hosted by {selectedEvent.host} · {selectedEvent.going} going
            {selectedEvent.capacity ? ` of ${selectedEvent.capacity}` : ''}
          </p>
          <div className="world-detail-actions">
            {signedIn && (
              <button type="button" className="world-cta" onClick={() => toggleGoing(selectedEvent)}>
                {selectedEvent.goingByMe ? 'LEAVE' : selectedEvent.full ? 'FULL' : 'JOIN'}
              </button>
            )}
            {selectedEvent.isHost && (
              <button type="button" className="world-ghost" onClick={() => removeEvent(selectedEvent)}>
                REMOVE
              </button>
            )}
            <button type="button" className="world-ghost" onClick={() => setSelectedEvent(null)}>
              CLOSE
            </button>
          </div>
        </article>
      )}

      {activeCity && (
        <section className="world-city">
          <div className="world-city-head">
            <h3>
              {activeCity.name}
              <span className="world-city-country">{activeCity.country}</span>
            </h3>
            {!isPublic && onOpenCity && (
              <button type="button" className="world-ghost" onClick={() => onOpenCity(activeCity.id)}>
                OPEN CITY MAP
              </button>
            )}
          </div>
          <ul className="world-city-stats">
            <li><strong>{activeCity.players}</strong><span>people</span></li>
            <li><strong>{activeCity.live}</strong><span>online</span></li>
            <li><strong>{activeCity.events}</strong><span>events</span></li>
            <li><strong>{activeCity.dates}</strong><span>dates</span></li>
            <li><strong>{activeCity.matches}</strong><span>matches</span></li>
          </ul>

          {cityEvents.length > 0 && (
            <ul className="world-events">
              {cityEvents.map((event) => (
                <li key={event.id}>
                  <button type="button" className="world-event-row" onClick={() => setSelectedEvent(event)}>
                    <span className="world-event-icon" aria-hidden="true">{event.kindIcon}</span>
                    <span className="world-event-body">
                      <strong>{event.title}</strong>
                      <span>{whenLabel(event.when)} · {event.going} going</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {cityFeed.length > 0 && (
            <ul className="world-feed">
              {cityFeed.map((item) => (
                <li key={item.id} className={item.live ? 'is-live' : ''}>
                  <span className="world-feed-who">{item.who}</span>
                  <span className="world-feed-what">
                    {item.type === 'join' && 'joined the world'}
                    {item.type === 'task' && 'finished a compatibility task'}
                    {item.type === 'match' && `matched with ${item.partner}`}
                    {item.type === 'date' && `planned a date at ${item.venue}`}
                    {item.type === 'event' && `placed “${item.title}” on the map`}
                  </span>
                  <span className="world-feed-when">{agoLabel(item.at, now)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!selectedCity && (
        <section className="world-city">
          <div className="world-city-head">
            <h3>Next up around the world</h3>
          </div>
          {events.length === 0 ? (
            <p className="world-empty">
              No events yet. {signedIn ? 'Be the first to place one.' : 'Create a profile to place the first one.'}
            </p>
          ) : (
            <ul className="world-events">
              {events.slice(0, 6).map((event) => (
                <li key={event.id}>
                  <button type="button" className="world-event-row" onClick={() => setSelectedEvent(event)}>
                    <span className="world-event-icon" aria-hidden="true">{event.kindIcon}</span>
                    <span className="world-event-body">
                      <strong>{event.title}</strong>
                      <span>{event.city} · {whenLabel(event.when)} · {event.going} going</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!signedIn && (
            <p className="world-empty">
              The world map is open to everyone — sign in to add your own events and games.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
