import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const FRAME_COUNT = 3;
const FRAME_GAP = 520;
const GRID_W = 32;
const GRID_H = 24;
const MAX_EDGE = 720;

function gridFromCanvas(ctx, w, h) {
  const { data } = ctx.getImageData(0, 0, w, h);
  const out = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    out[p] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
  }
  return out;
}

function meanDiff(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

/**
 * Real photo capture.
 *
 * There is no file picker by design: the photo has to come off the camera in
 * this session, which is why a saved picture, a screenshot or a generated image
 * has no route into a profile. The server issues a one-time challenge, the
 * frames have to show live movement, and the result is screened for AI and
 * screenshot fingerprints before the person confirms it is them.
 */
export default function PhotoCapture({ me, onDone, onLogout, compact = false }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [stage, setStage] = useState('intro');
  const [error, setError] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [preview, setPreview] = useState('');
  const [photo, setPhoto] = useState(me?.player?.photo || null);
  const [busy, setBusy] = useState(false);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => () => stopStream(), [stopStream]);

  const startCamera = async () => {
    setError('');
    setStage('starting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser cannot open a camera. Photos must be taken with a camera.');
      }
      const issued = await api('/api/photos/challenge', { method: 'POST' });
      setChallenge(issued);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setStage('live');
    } catch (err) {
      stopStream();
      setStage('intro');
      setError(
        err?.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow the camera to add your photo — there is no upload option.'
          : err?.message || 'The camera could not be opened.',
      );
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !challenge) return;
    setBusy(true);
    setError('');
    try {
      const edge = Math.min(MAX_EDGE, Math.max(video.videoWidth, video.videoHeight) || MAX_EDGE);
      const canvas = document.createElement('canvas');
      canvas.width = edge;
      canvas.height = edge;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const grids = [];
      let lastFrame = '';
      for (let i = 0; i < FRAME_COUNT; i += 1) {
        if (i > 0) await new Promise((resolve) => setTimeout(resolve, FRAME_GAP));
        const vw = video.videoWidth || edge;
        const vh = video.videoHeight || edge;
        const side = Math.min(vw, vh);
        ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, edge, edge);
        const small = document.createElement('canvas');
        small.width = GRID_W;
        small.height = GRID_H;
        small.getContext('2d', { willReadFrequently: true }).drawImage(canvas, 0, 0, GRID_W, GRID_H);
        grids.push(gridFromCanvas(small.getContext('2d', { willReadFrequently: true }), GRID_W, GRID_H));
        lastFrame = canvas.toDataURL('image/jpeg', 0.92);
      }

      let motion = 0;
      for (let i = 1; i < grids.length; i += 1) {
        motion = Math.max(motion, meanDiff(grids[i - 1], grids[i]));
      }

      const result = await api('/api/photos/capture', {
        method: 'POST',
        body: {
          challengeId: challenge.id,
          image: lastFrame,
          frames: grids.length,
          motion: Number(motion.toFixed(4)),
        },
      });

      stopStream();
      setPreview(lastFrame);
      setPhoto(result.photo);
      setStage('review');
    } catch (err) {
      setError(err?.message || 'The photo could not be verified. Try again.');
      setStage('live');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api('/api/photos/confirm', { method: 'POST' });
      setPhoto(result.photo);
      setStage('done');
      onDone?.();
    } catch (err) {
      setError(err?.message || 'Could not confirm that photo.');
    } finally {
      setBusy(false);
    }
  };

  const retake = async () => {
    setPreview('');
    setPhoto(null);
    await api('/api/photos', { method: 'DELETE' }).catch(() => {});
    await startCamera();
  };

  return (
    <div className={`photo-gate ${compact ? 'photo-gate--compact' : ''}`}>
      {!compact && (
        <>
          <p className="photo-kicker">VERIFIED PHOTOS ONLY</p>
          <h1 className="photo-title">
            Every person here is <em>a real photo</em>
          </h1>
          <p className="photo-lede">
            No avatars, no illustrations, no generated images. Your photo is taken with the camera in this
            session, checked for AI and screenshot fingerprints, and then confirmed by you.
          </p>
        </>
      )}

      {stage === 'intro' && (
        <div className="photo-stage">
          {photo?.hasPhoto && !photo?.confirmed ? (
            <p className="photo-note">You have a photo waiting — confirm it to start playing.</p>
          ) : null}
          <div className="photo-frame photo-frame--empty" aria-hidden="true">
            <span className="photo-frame-hint">camera</span>
          </div>
          <button type="button" className="btn btn--primary btn--wide" onClick={startCamera}>
            {photo?.hasPhoto ? 'TAKE A NEW PHOTO' : 'OPEN CAMERA & TAKE MY PHOTO'}
          </button>
          <ul className="photo-rules">
            <li>Live camera capture only — there is no upload button</li>
            <li>AI-generated and synthetic-media images are rejected</li>
            <li>Screenshots are rejected, and capture is disabled in the app</li>
            <li>One photo per person, confirmed by you</li>
          </ul>
        </div>
      )}

      {(stage === 'starting' || stage === 'live') && (
        <div className="photo-stage">
          <div className="photo-frame">
            <video ref={videoRef} className="photo-video" playsInline muted />
            <span className="photo-watermark">heart quest</span>
          </div>
          <p className="photo-hint">
            {stage === 'starting'
              ? 'Opening the camera…'
              : challenge?.gesture
                ? `Look at the camera and ${challenge.gesture}.`
                : 'Look at the camera.'}
          </p>
          <button type="button" className="btn btn--primary btn--wide" onClick={capture} disabled={busy || stage !== 'live'}>
            {busy ? 'CHECKING…' : 'CAPTURE PHOTO'}
          </button>
        </div>
      )}

      {stage === 'review' && (
        <div className="photo-stage">
          <div className="photo-frame">
            <img className="photo" src={preview} alt="Your captured photo" draggable="false" />
            <span className="photo-watermark">heart quest</span>
          </div>
          <p className="photo-hint">Passed the AI and screenshot checks. Is this really you?</p>
          <button type="button" className="btn btn--primary btn--wide" onClick={confirm} disabled={busy}>
            {busy ? 'CONFIRMING…' : 'YES — CONFIRM THIS IS ME'}
          </button>
          <button type="button" className="btn btn--ghost btn--wide" onClick={retake} disabled={busy}>
            RETAKE
          </button>
        </div>
      )}

      {stage === 'done' && (
        <div className="photo-stage">
          <p className="photo-note">Photo confirmed. You are verified.</p>
          <button type="button" className="btn btn--primary btn--wide" onClick={() => onDone?.()}>
            CONTINUE
          </button>
        </div>
      )}

      {error ? <p className="photo-error" role="alert">{error}</p> : null}

      {!compact && onLogout ? (
        <button type="button" className="link-btn" onClick={onLogout}>
          Sign out
        </button>
      ) : null}
    </div>
  );
}
