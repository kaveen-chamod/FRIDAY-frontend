/**
 * F.R.I.D.A.Y. Gesture Recognition Engine
 * Adapted from WonderSnap gesture logic.
 * 
 * Computes hand pose (OPEN / FIST / PEACE / POINT / OTHER), continuous openness,
 * pinch detection, and finger-snap recognition from 21 MediaPipe normalized landmarks.
 */

export const WRIST = 0;
export const THUMB_TIP = 4;
export const INDEX_TIP = 8;
export const MIDDLE_MCP = 9;
export const MIDDLE_TIP = 12;

export const TIPS = [8, 12, 16, 20];
export const PIPS = [6, 10, 14, 18];
export const MCPS = [5, 9, 13, 17];

export const OPEN = 'open';
export const FIST = 'fist';
export const PEACE = 'peace';
export const POINT = 'point';
export const OTHER = 'other';
export const NONE = 'none';

export const STANDARD = Object.freeze({
  extendedFingerRatio: 1.15,
  curledFingerRatio: 1.25,
  openThumbRatio: 1.1,
  opennessFingerClosed: 1.05,
  opennessFingerOpen: 1.75,
  opennessThumbClosed: 0.9,
  opennessThumbOpen: 1.55,
});

export const FORGIVING = Object.freeze({
  extendedFingerRatio: 1.12,
  curledFingerRatio: 1.28,
  openThumbRatio: 1.07,
  opennessFingerClosed: 1.08,
  opennessFingerOpen: 1.72,
  opennessThumbClosed: 0.93,
  opennessThumbOpen: 1.52,
});

export const GESTURE_PROFILES = Object.freeze({
  standard: STANDARD,
  forgiving: FORGIVING,
});

export const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const handScale = (lm) => Math.max(d(lm[WRIST], lm[MIDDLE_MCP]), 1e-6);

/**
 * Instant pose classification.
 * Finger extended = tip clearly farther from wrist than its PIP joint (rotation-invariant).
 * Finger curled = tip clearly closer to wrist than its MCP joint.
 */
export function classify(lm, profile = STANDARD) {
  if (!lm || lm.length < 21) return NONE;
  const ext = TIPS.map((t, i) => d(lm[t], lm[WRIST]) > d(lm[PIPS[i]], lm[WRIST]) * profile.extendedFingerRatio);
  const curled = TIPS.map((t, i) => d(lm[t], lm[WRIST]) < d(lm[MCPS[i]], lm[WRIST]) * profile.curledFingerRatio);
  const thumbOut = d(lm[THUMB_TIP], lm[17]) > handScale(lm) * profile.openThumbRatio; // thumb tip far from pinky base

  if (ext.every(Boolean) && thumbOut) return OPEN;
  if (curled.every(Boolean)) return FIST;
  if (ext[0] && ext[1] && curled[2] && curled[3]) return PEACE;    // ✌ index + middle up
  if (ext[0] && curled[1] && curled[2] && curled[3]) return POINT; // ☝ index finger only
  return OTHER;
}

/**
 * Pinch detection: thumb tip touching the index tip (and not a closed fist).
 */
export function pinched(lm) {
  if (!lm || lm.length < 21) return false;
  return d(lm[THUMB_TIP], lm[INDEX_TIP]) / handScale(lm) < 0.32 && classify(lm) !== FIST;
}

export const middleExtended = (lm) => {
  if (!lm || lm.length < 21) return false;
  return d(lm[MIDDLE_TIP], lm[WRIST]) > d(lm[10], lm[WRIST]) * 1.15;
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/**
 * Continuous hand openness (0 = tight fist .. 1 = fully open hand).
 * Weighted 80% fingers, 20% thumb.
 */
export function openness(lm, profile = STANDARD) {
  if (!lm || lm.length < 21) return 0;
  let f = 0;
  for (let i = 0; i < 4; i++) {
    const ratio = d(lm[TIPS[i]], lm[WRIST]) / Math.max(d(lm[MCPS[i]], lm[WRIST]), 1e-6);
    f += clamp01((ratio - profile.opennessFingerClosed) / (profile.opennessFingerOpen - profile.opennessFingerClosed));
  }
  const thumbRatio = d(lm[THUMB_TIP], lm[17]) / handScale(lm);
  const thumb = clamp01((thumbRatio - profile.opennessThumbClosed) / (profile.opennessThumbOpen - profile.opennessThumbClosed));
  return 0.8 * (f / 4) + 0.2 * thumb;
}

/**
 * PoseDebouncer: a candidate pose must be observed for `hold` consecutive frames
 * before it transitions to the stable recognized pose.
 */
export class PoseDebouncer {
  constructor(hold = 4, holdFor = { [PEACE]: 6 }) {
    this.hold = hold;
    this.holdFor = holdFor;
    this.stable = NONE;
    this.cand = NONE;
    this.n = 0;
  }

  update(pose) {
    if (pose === this.cand) {
      this.n += 1;
    } else {
      this.cand = pose;
      this.n = 1;
    }
    let changed = false;
    const req = this.holdFor[pose] ?? this.hold;
    if (this.n >= req && pose !== this.stable) {
      this.stable = pose;
      changed = true;
    }
    return [this.stable, changed];
  }

  reset() {
    this.stable = NONE;
    this.cand = NONE;
    this.n = 0;
  }
}

/**
 * SnapDetector: thumb + middle finger tips pressed, then released fast.
 * The middle finger slams down into the palm upon snapping.
 */
export class SnapDetector {
  constructor({ close = 0.35, open = 0.75, maxReleaseS = 0.1, cooldownS = 0.8, dropoutS = 0.15 } = {}) {
    Object.assign(this, { close, open, maxReleaseS, cooldownS, dropoutS });
    this.pressedAt = null;
    this.hadDropout = false;
    this.lastFire = -1e9;
  }

  update(lm, t) {
    if (!lm || lm.length < 21) {
      if (this.pressedAt !== null) {
        if (t - this.pressedAt > this.maxReleaseS + this.dropoutS) {
          this.pressedAt = null;
        } else {
          this.hadDropout = true;
        }
      }
      return false;
    }

    const r = d(lm[THUMB_TIP], lm[MIDDLE_TIP]) / handScale(lm);
    if (r < this.close) {
      // Closed fist also brings thumb and middle tip together: not a snap press
      if (classify(lm) === FIST) {
        this.pressedAt = null;
      } else {
        this.pressedAt = t;
        this.hadDropout = false;
      }
      return false;
    }

    if (this.pressedAt === null) return false;

    if (t - this.pressedAt > this.maxReleaseS + (this.hadDropout ? this.dropoutS : 0)) {
      this.pressedAt = null;
      return false;
    }

    if (r > this.open) {
      this.pressedAt = null;
      if (middleExtended(lm)) return false; // Real snap: middle finger curls down into palm
      if (t - this.lastFire >= this.cooldownS) {
        this.lastFire = t;
        return true;
      }
    }

    return false;
  }

  reset() {
    this.pressedAt = null;
    this.hadDropout = false;
    this.lastFire = -1e9;
  }
}

