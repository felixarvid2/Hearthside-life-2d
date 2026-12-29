// Viewport and orientation tracking. Sets body classes `is-portrait` / `is-landscape` / `is-compact`
// and CSS variables --app-w / --app-h from the visible game area, and notifies subscribers after changes
// (debounced to one animation frame). Never locks orientation.

export interface LayoutInfo {
  width: number;
  height: number;
  portrait: boolean;
  /** Small screens (phone-sized in either orientation). */
  compact: boolean;
  /** Touch-first device (coarse pointer). */
  touch: boolean;
}

type Listener = (info: LayoutInfo) => void;

const listeners = new Set<Listener>();
let dynamicBounds: HTMLElement | undefined;
let smallBounds: HTMLElement | undefined;
let current: LayoutInfo = measure();
let scheduled = false;

// A browser may publish its new CSS viewport before VisualViewport catches up.
// Ignore zeroes during rotation, and never let a stale larger reading win.
function smallest(...sizes: (number | undefined)[]): number {
  const valid = sizes.filter((n): n is number => n !== undefined && Number.isFinite(n) && n > 0);
  return valid.length ? Math.max(1, Math.floor(Math.min(...valid))) : 0;
}

const samsungBrowser = /SamsungBrowser\//i.test(navigator.userAgent);

function samsungTab(): boolean {
  return samsungBrowser && !document.fullscreenElement &&
    !matchMedia('(display-mode: standalone)').matches &&
    !matchMedia('(display-mode: fullscreen)').matches &&
    !matchMedia('(display-mode: minimal-ui)').matches;
}

function measure(): LayoutInfo {
  const vv = window.visualViewport;
  const root = document.documentElement;
  const width = smallest(vv?.width, window.innerWidth, root.clientWidth) || window.innerWidth;
  let height = smallest(vv?.height, window.innerHeight, root.clientHeight,
    dynamicBounds?.getBoundingClientRect().height) || window.innerHeight;
  if (samsungTab() && Math.abs(screen.height - height) <= 2) {
    // A Samsung tab may lay out behind both bars. Only consult svh when
    // everything else claims the full display, so retracting bars still
    // gives the game more room on browsers with working dynamic units.
    height = smallest(height, smallBounds?.getBoundingClientRect().height);
    if (width < 560 && height > width && Math.abs(screen.height - height) <= 2 &&
        Math.abs(screen.width - width) <= 2 && (!vv || vv.scale === 1)) {
      // Last resort for a regular portrait tab. The reported 360 x 780
      // phone lost ~142 CSS pixels to the browser and Android bars.
      height -= Math.min(144, Math.round(height * 0.2));
    }
  }
  const portrait = width / Math.max(1, height) < 1;
  const compact = Math.min(width, height) < 560;
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  return { width, height, portrait, compact, touch };
}

function apply(info: LayoutInfo): void {
  const b = document.body;
  b.classList.toggle('is-portrait', info.portrait);
  b.classList.toggle('is-landscape', !info.portrait);
  b.classList.toggle('is-compact', info.compact);
  b.classList.toggle('is-touch', info.touch);
  const root = document.documentElement.style;
  root.setProperty('--app-w', `${info.width}px`);
  root.setProperty('--app-h', `${info.height}px`);
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    const next = measure();
    const changed = next.width !== current.width || next.height !== current.height || next.portrait !== current.portrait || next.touch !== current.touch;
    current = next;
    apply(next);
    if (changed) for (const fn of [...listeners]) fn(next);
  });
}

let installed = false;
/** Installs listeners once (window resize, orientationchange, visualViewport resize/scroll). */
export function installLayoutTracking(): void {
  if (installed) return;
  installed = true;
  // Measure independently of #app, whose height we set ourselves. Toolbar
  // transitions can change CSS viewport units without firing window.resize.
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
  function bounds(unit: string) {
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;inset:0 auto 0 0;width:1px;visibility:hidden;pointer-events:none';
    probe.style.height = unit;
    document.body.appendChild(probe);
    observer?.observe(probe);
    return probe;
  }
  dynamicBounds = bounds('100dvh');
  if (samsungBrowser && CSS.supports('height', '100svh')) {
    smallBounds = bounds('100svh');
  }
  current = measure();
  apply(current);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('fullscreenchange', schedule);
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
}

export function layout(): LayoutInfo { return current; }

export function onLayoutChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
