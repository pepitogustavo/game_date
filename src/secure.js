/**
 * In-app screenshot deterrents.
 *
 * Browsers cannot block an operating-system screenshot, so this makes casual
 * capture useless instead of claiming prevention: photos and profile surfaces
 * blur the moment the window loses focus or is printed, image dragging and
 * copying are refused, and the usual save/print shortcuts are intercepted.
 */

const SHORTCUT_BLOCK = new Set(['s', 'p', 'u']);

export function installScreenGuard() {
  if (typeof window === 'undefined' || window.__hqGuard) return;
  window.__hqGuard = true;

  const body = document.body;
  const hide = () => body.classList.add('is-screen-hidden');
  const show = () => body.classList.remove('is-screen-hidden');

  window.addEventListener('blur', hide);
  window.addEventListener('focus', show);
  document.addEventListener('visibilitychange', () => (document.hidden ? hide() : show()));
  window.addEventListener('beforeprint', hide);
  window.addEventListener('afterprint', show);

  document.addEventListener('contextmenu', (e) => {
    const inProtected = e.target instanceof Element && e.target.closest('.photo, .photo-frame, .world, .card-art');
    if (inProtected) e.preventDefault();
  });

  document.addEventListener('dragstart', (e) => {
    if (e.target instanceof Element && e.target.closest('img')) e.preventDefault();
  });

  document.addEventListener('copy', (e) => {
    const selection = window.getSelection?.()?.toString() || '';
    if (selection) {
      e.preventDefault();
      e.clipboardData?.setData('text/plain', 'Heart Quest — capture disabled');
    }
  });

  document.addEventListener(
    'keydown',
    (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (e.key === 'PrintScreen') {
        hide();
        setTimeout(show, 1200);
        try {
          e.preventDefault();
        } catch {
          /* some browsers refuse */
        }
        return;
      }
      if (mod && (SHORTCUT_BLOCK.has(key) || (e.shiftKey && key === 's'))) {
        e.preventDefault();
      }
    },
    { capture: true },
  );

  document.addEventListener('keyup', (e) => {
    if (e.key === 'PrintScreen') {
      hide();
      setTimeout(show, 1200);
    }
  });
}
