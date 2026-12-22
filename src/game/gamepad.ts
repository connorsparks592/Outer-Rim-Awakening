export interface XboxGamepadInput {
  connected: boolean;
  name: string;
  moveX: number; // -1 left .. +1 right
  moveY: number; // -1 down/back .. +1 up/forward
  lookX: number; // -1 left .. +1 right
  lookY: number; // -1 down .. +1 up
  sprintHeld: boolean;
  fireHeld: boolean;
  justFired: boolean;
  justPressedA: boolean;
  justPressedB: boolean;
  justPressedX: boolean;
  justPressedY: boolean;
  justPressedLB: boolean;
  justPressedRB: boolean;
  justPressedLT: boolean;
  justPressedStart: boolean;
  justPressedSelect: boolean;
  justPressedL3?: boolean;
  justPressedR3: boolean;
  dpadDir: 'up' | 'down' | 'left' | 'right' | null;
}

export interface GamepadEdgeState {
  prevButtons: boolean[];
  prevDpadAtMs: number;
  prevDpadDir?: XboxGamepadInput['dpadDir'];
  dpadNextRepeatMs?: number;
  prevStickDir?: XboxGamepadInput['dpadDir'];
  stickNextRepeatMs?: number;
}

export function createGamepadEdgeState(): GamepadEdgeState {
  return {
    prevButtons: new Array(18).fill(false),
    prevDpadAtMs: 0,
    prevDpadDir: null,
    dpadNextRepeatMs: 0,
    prevStickDir: null,
    stickNextRepeatMs: 0,
  };
}

/**
 * Applies a smooth radial deadzone to a 2D analog stick vector so tiny stick
 * drift is eliminated while retaining fine slow-walk precision near center.
 */
export function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone = 0.16
): { x: number; y: number } {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) return { x: 0, y: 0 };
  const clamped = Math.min(1, mag);
  const scaled = (clamped - deadzone) / Math.max(0.001, 1 - deadzone);
  const factor = scaled / mag;
  return {
    x: x * factor,
    y: y * factor,
  };
}

function readButtonPressed(gp: Gamepad, idx: number, threshold = 0.4): boolean {
  const b = gp.buttons[idx];
  if (!b) return false;
  return b.pressed || b.value >= threshold;
}

const EMPTY_INPUT: XboxGamepadInput = {
  connected: false,
  name: '',
  moveX: 0,
  moveY: 0,
  lookX: 0,
  lookY: 0,
  sprintHeld: false,
  fireHeld: false,
  justFired: false,
  justPressedA: false,
  justPressedB: false,
  justPressedX: false,
  justPressedY: false,
  justPressedLB: false,
  justPressedRB: false,
  justPressedLT: false,
  justPressedStart: false,
  justPressedSelect: false,
  justPressedL3: false,
  justPressedR3: false,
  dpadDir: null,
};

const NAV_INITIAL_REPEAT_MS = 320;
const NAV_DPAD_REPEAT_MS = 135;
const NAV_STICK_REPEAT_MS = 155;

let gamepadPolicyBlocked = false;

/**
 * Polls the first active standard-mapped Xbox / Retroid Pocket 5 controller
 * using W3C Gamepad API without heap churn.
 */
export function pollXboxGamepad(
  edge: GamepadEdgeState,
  nowMs = performance.now(),
  pads?: readonly (Gamepad | null)[] | null
): XboxGamepadInput {
  let list: readonly (Gamepad | null)[] | null = pads ?? null;
  if (!list && !gamepadPolicyBlocked) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
        list = navigator.getGamepads();
      }
    } catch {
      gamepadPolicyBlocked = true;
      list = null;
    }
  }

  let active: Gamepad | null = null;
  if (list) {
    for (let i = 0; i < list.length; i++) {
      const candidate = list[i];
      if (candidate && candidate.connected) {
        active = candidate;
        break;
      }
    }
  }

  if (!active) {
    for (let i = 0; i < edge.prevButtons.length; i++) edge.prevButtons[i] = false;
    edge.prevDpadDir = null;
    edge.dpadNextRepeatMs = 0;
    edge.prevStickDir = null;
    edge.stickNextRepeatMs = 0;
    return EMPTY_INPUT;
  }

  const left = applyRadialDeadzone(active.axes[0] ?? 0, active.axes[1] ?? 0, 0.16);
  const right = applyRadialDeadzone(active.axes[2] ?? 0, active.axes[3] ?? 0, 0.18);

  const cur: boolean[] = [];
  for (let i = 0; i < 16; i++) {
    cur[i] = readButtonPressed(active, i, i === 6 || i === 7 ? 0.35 : 0.45);
  }

  const rising = (idx: number) => Boolean(cur[idx] && !edge.prevButtons[idx]);

  // Support both D-pad buttons (12..15) and left-stick edge flick inside menus,
  // with crisp immediate edge press and comfortable hold-to-repeat.
  let heldDpad: XboxGamepadInput['dpadDir'] = null;
  if (cur[12]) heldDpad = 'up';
  else if (cur[13]) heldDpad = 'down';
  else if (cur[14]) heldDpad = 'left';
  else if (cur[15]) heldDpad = 'right';

  let heldStick: XboxGamepadInput['dpadDir'] = null;
  const absLX = Math.abs(left.x);
  const absLY = Math.abs(left.y);
  if (absLY >= absLX && absLY > 0.62) {
    heldStick = left.y < 0 ? 'up' : 'down';
  } else if (absLX > 0.62) {
    heldStick = left.x < 0 ? 'left' : 'right';
  }

  let dpadDir: XboxGamepadInput['dpadDir'] = null;
  if (heldDpad) {
    if (heldDpad !== edge.prevDpadDir) {
      dpadDir = heldDpad;
      edge.prevDpadDir = heldDpad;
      edge.dpadNextRepeatMs = nowMs + NAV_INITIAL_REPEAT_MS;
      edge.prevDpadAtMs = nowMs;
    } else if (nowMs >= (edge.dpadNextRepeatMs ?? 0)) {
      dpadDir = heldDpad;
      edge.dpadNextRepeatMs = nowMs + NAV_DPAD_REPEAT_MS;
      edge.prevDpadAtMs = nowMs;
    }
  } else {
    edge.prevDpadDir = null;
    edge.dpadNextRepeatMs = 0;
  }

  if (!dpadDir) {
    if (heldStick) {
      if (heldStick !== edge.prevStickDir) {
        dpadDir = heldStick;
        edge.prevStickDir = heldStick;
        edge.stickNextRepeatMs = nowMs + NAV_INITIAL_REPEAT_MS;
        edge.prevDpadAtMs = nowMs;
      } else if (nowMs >= (edge.stickNextRepeatMs ?? 0)) {
        dpadDir = heldStick;
        edge.stickNextRepeatMs = nowMs + NAV_STICK_REPEAT_MS;
        edge.prevDpadAtMs = nowMs;
      }
    } else {
      edge.prevStickDir = null;
      edge.stickNextRepeatMs = 0;
    }
  }

  const justFired = rising(7);
  const justPressedA = rising(0);
  const justPressedB = rising(1);
  const justPressedX = rising(2);
  const justPressedY = rising(3);
  const justPressedLB = rising(4);
  const justPressedRB = rising(5);
  const justPressedLT = rising(6);
  const justPressedStart = rising(9);
  const justPressedSelect = rising(8);
  const justPressedL3 = rising(10);
  const justPressedR3 = rising(11);

  for (let i = 0; i < 16; i++) {
    edge.prevButtons[i] = cur[i];
  }

  return {
    connected: true,
    name: active.id || 'Xbox Controller',
    moveX: left.x,
    moveY: -left.y, // Gamepad Y axis up is -1; convert to +1 forward
    lookX: right.x,
    lookY: right.y,
    sprintHeld: Boolean(cur[10]),
    fireHeld: Boolean(cur[7]),
    justFired,
    justPressedA,
    justPressedB,
    justPressedX,
    justPressedY,
    justPressedLB,
    justPressedRB,
    justPressedLT,
    justPressedStart,
    justPressedSelect,
    justPressedL3,
    justPressedR3,
    dpadDir,
  };
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [role="tab"]:not([disabled]), [role="button"]:not([disabled])';

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * Returns the topmost visible dialog or title overlay so nested modals
 * (e.g. Droid Picker over Datapad Menu) always receive controller focus.
 */
export function getActiveOverlayElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const overlays = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"], [data-gamepad-overlay="true"]')
  ).filter(isElementVisible);
  if (overlays.length === 0) return null;

  let best = overlays[overlays.length - 1];
  let bestZ = parseFloat(window.getComputedStyle(best).zIndex);
  if (!Number.isFinite(bestZ)) bestZ = 0;

  for (let i = overlays.length - 2; i >= 0; i--) {
    const candidate = overlays[i];
    const z = parseFloat(window.getComputedStyle(candidate).zIndex);
    const zVal = Number.isFinite(z) ? z : 0;
    if (zVal > bestZ) {
      best = candidate;
      bestZ = zVal;
    }
  }
  return best;
}

function getFocusableCandidates(overlay: HTMLElement): HTMLElement[] {
  return Array.from(overlay.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => {
      if (el.getAttribute('aria-hidden') === 'true') return false;
      if (el.getAttribute('tabindex') === '-1') return false;
      return isElementVisible(el);
    }
  );
}

/** Removes the visible controller focus ring (e.g. on mouse/touch interaction). */
export function clearGamepadFocusHighlight() {
  if (typeof document === 'undefined') return;
  const prev = document.querySelectorAll('[data-gp-focus="true"]');
  prev.forEach((el) => el.removeAttribute('data-gp-focus'));
}

/** Focuses an interactive element and stamps an unmistakable controller highlight. */
export function focusElementWithHighlight(el: HTMLElement) {
  clearGamepadFocusHighlight();
  el.setAttribute('data-gp-focus', 'true');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/**
 * Ensures focus lands cleanly inside the topmost open overlay when it appears
 * or when a menu tab changes while a controller is active.
 */
export function ensureFocusInActiveOverlay(
  preferSelector?: string,
  force = false
): boolean {
  const overlay = getActiveOverlayElement();
  if (!overlay) return false;

  const activeEl = document.activeElement as HTMLElement | null;
  if (
    !force &&
    activeEl &&
    overlay.contains(activeEl) &&
    activeEl.matches(FOCUSABLE_SELECTOR) &&
    isElementVisible(activeEl)
  ) {
    if (activeEl.getAttribute('data-gp-focus') !== 'true') {
      clearGamepadFocusHighlight();
      activeEl.setAttribute('data-gp-focus', 'true');
    }
    return true;
  }

  const candidates = getFocusableCandidates(overlay);
  if (candidates.length === 0) return false;

  let target: HTMLElement | null = null;
  if (preferSelector) {
    const preferred = overlay.querySelector<HTMLElement>(preferSelector);
    if (preferred && candidates.includes(preferred)) {
      target = preferred;
    }
  }
  if (!target) {
    const auto = overlay.querySelector<HTMLElement>('[data-gp-autofocus="true"]');
    if (auto && candidates.includes(auto)) target = auto;
  }
  if (!target) {
    const selected = overlay.querySelector<HTMLElement>('[data-gp-selected="true"]');
    if (selected && candidates.includes(selected)) target = selected;
  }
  if (!target) {
    const tab = overlay.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (tab && candidates.includes(tab)) target = tab;
  }
  if (!target) target = candidates[0];

  focusElementWithHighlight(target);
  return true;
}

/**
 * Smoothly scrolls the topmost open overlay's `.modal-scroll` container
 * (or the overlay itself if scrollable) using the right analog stick.
 */
export function scrollActiveOverlay(deltaY: number): boolean {
  if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 0.1) return false;
  const overlay = getActiveOverlayElement();
  if (!overlay) return false;

  const scrollEl =
    overlay.querySelector<HTMLElement>('.modal-scroll') ??
    (overlay.scrollHeight > overlay.clientHeight + 2 ? overlay : null);
  if (!scrollEl || scrollEl.scrollHeight <= scrollEl.clientHeight + 2) return false;

  scrollEl.scrollTop += deltaY;
  return true;
}

/**
 * Moves focus between visible interactive elements inside the topmost open
 * dialog/title overlay using 2D spatial navigation (grids, tabs, cards, forms).
 */
export function moveFocusInActiveOverlay(dir: 'up' | 'down' | 'left' | 'right') {
  const overlay = getActiveOverlayElement();
  if (!overlay) return;

  const candidates = getFocusableCandidates(overlay);
  if (candidates.length === 0) return;

  const activeEl = document.activeElement as HTMLElement | null;
  const curIdx = activeEl ? candidates.indexOf(activeEl) : -1;
  if (curIdx === -1) {
    ensureFocusInActiveOverlay(undefined, true);
    return;
  }

  const originRect = candidates[curIdx].getBoundingClientRect();
  const ox = originRect.left + originRect.width * 0.5;
  const oy = originRect.top + originRect.height * 0.5;

  let bestEl: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    if (i === curIdx) continue;
    const cand = candidates[i];
    const r = cand.getBoundingClientRect();
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.5;
    const dx = cx - ox;
    const dy = cy - oy;

    let primary = 0;
    let perp = 0;
    let hasOverlap = false;

    if (dir === 'right') {
      if (dx <= 4) continue;
      primary = dx;
      perp = Math.abs(dy);
      hasOverlap = r.bottom > originRect.top + 4 && r.top < originRect.bottom - 4;
    } else if (dir === 'left') {
      if (dx >= -4) continue;
      primary = -dx;
      perp = Math.abs(dy);
      hasOverlap = r.bottom > originRect.top + 4 && r.top < originRect.bottom - 4;
    } else if (dir === 'down') {
      if (dy <= 4) continue;
      primary = dy;
      perp = Math.abs(dx);
      hasOverlap = r.right > originRect.left + 4 && r.left < originRect.right - 4;
    } else {
      if (dy >= -4) continue;
      primary = -dy;
      perp = Math.abs(dx);
      hasOverlap = r.right > originRect.left + 4 && r.left < originRect.right - 4;
    }

    // Favor items aligned on the same row/column so grids feel natural
    const perpWeight = hasOverlap ? 0.65 : 2.35;
    const score = primary + perp * perpWeight;
    if (score < bestScore) {
      bestScore = score;
      bestEl = cand;
    }
  }

  // Wrap cleanly along DOM order when reaching the edge of a menu or grid
  if (!bestEl) {
    const step = dir === 'down' || dir === 'right' ? 1 : -1;
    bestEl = candidates[(curIdx + step + candidates.length) % candidates.length];
  }

  focusElementWithHighlight(bestEl);
}

/**
 * Activates the currently focused interactive element inside the topmost overlay.
 * Text inputs stay focused for typing/room codes; buttons/tabs/links click cleanly.
 */
export function activateFocusedInOverlay(fallbackSelector?: string): boolean {
  const overlay = getActiveOverlayElement();
  if (!overlay) return false;

  const activeEl = document.activeElement as HTMLElement | null;
  if (activeEl && overlay.contains(activeEl) && activeEl.matches(FOCUSABLE_SELECTOR)) {
    const tag = activeEl.tagName.toLowerCase();
    if (tag === 'input') {
      const input = activeEl as HTMLInputElement;
      const t = input.type.toLowerCase();
      if (t === 'checkbox' || t === 'radio' || t === 'submit' || t === 'button') {
        input.click();
      } else {
        input.focus({ preventScroll: true });
      }
      return true;
    }
    if (tag === 'select' || tag === 'textarea') {
      activeEl.focus({ preventScroll: true });
      return true;
    }
    activeEl.click();
    return true;
  }

  if (fallbackSelector) {
    const fb = overlay.querySelector<HTMLElement>(fallbackSelector);
    if (fb && isElementVisible(fb)) {
      focusElementWithHighlight(fb);
      fb.click();
      return true;
    }
  }

  return ensureFocusInActiveOverlay(fallbackSelector, true);
}

