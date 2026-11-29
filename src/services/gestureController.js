/**
 * F.R.I.D.A.Y. Gesture Controller
 * Adapted from WonderSnap controller logic.
 * 
 * Bridges raw hand landmarks into normalized interaction events for the 3D Workspace.
 * Handles two-hand tracking, pose debouncing, continuous openness, snap detection,
 * wrist roll/tilt, pinch detection, and zoom spread.
 */

import {
  classify,
  openness,
  pinched,
  PoseDebouncer,
  SnapDetector,
  GESTURE_PROFILES,
  STANDARD,
  NONE,
  POINT,
} from './gestures.js';
import { gestureAdapter } from './gestureAdapter.js';

export class GestureController {
  constructor(holdFrames = 4) {
    this.debounce = new PoseDebouncer(holdFrames);
    this.snap = new SnapDetector();
    this.gestureSensitivity = 'standard';
    this.gestureProfile = STANDARD;

    this.pose = NONE;
    this.rawPose = NONE;
    this.openness = 0;
    this.smoothOpenness = 0;
    this.handX = 0.5;
    this.handY = 0.5;
    this.lastHandT = -1e9;
    this.landmarks = null;
    this.aspect = 1.0;
    this.roll = 0.0;
    this.prevRoll = 0.0;
    this.pinch = false;
    this.pinchStart = false;
    this._pinchCount = 0;

    // Two-hand tracking
    this.second = null;
    this.secondT = -1e9;
    this.primaryWrist = null;
    this.prevSpread = null;

    // Event throttling / state latching
    this.lastEmittedPose = NONE;
    this.wasHandVisible = false;
  }

  setGestureSensitivity(name) {
    this.gestureSensitivity = Object.hasOwn(GESTURE_PROFILES, name) ? name : 'standard';
    this.gestureProfile = GESTURE_PROFILES[this.gestureSensitivity];
    return this.gestureSensitivity;
  }

  /**
   * Calculates hand twist from wrist (0) to middle-finger knuckle (9).
   */
  static rollOf(lm, aspect = 1.0) {
    if (!lm || lm.length < 10) return 0.0;
    return Math.atan2((lm[9][0] - lm[0][0]) * aspect, -(lm[9][1] - lm[0][1]));
  }

  /**
   * Process all hands detected in a single camera frame.
   * Hands is an array of [21 [x, y]] landmark arrays.
   */
  onHands(hands, t = performance.now() / 1000) {
    let primary = hands[0] || null;
    let second = null;

    if (hands.length >= 2) {
      const ref = this.primaryWrist;
      const dist = (h) => (ref ? Math.hypot(h[0][0] - ref[0], h[0][1] - ref[1]) : 0);
      if (dist(hands[0]) <= dist(hands[1])) {
        primary = hands[0];
        second = hands[1];
      } else {
        primary = hands[1];
        second = hands[0];
      }
    }

    if (primary) {
      this.primaryWrist = primary[0];
    }
    this.second = second;
    if (second) {
      this.secondT = t;
    }

    return this.onHand(primary, t);
  }

  /**
   * Unified frame update method for one or multiple hands.
   */
  update(hands, t = performance.now() / 1000) {
    if (Array.isArray(hands) && hands.length > 0 && Array.isArray(hands[0]) && Array.isArray(hands[0][0])) {
      return this.onHands(hands, t);
    }
    return this.onHand(hands, t);
  }

  secondVisible(t = performance.now() / 1000) {
    return Boolean(this.second && t - this.secondT < 0.35);
  }

  handVisible(t = performance.now() / 1000) {
    return t - this.lastHandT < 0.35;
  }

  /**
   * Update tracking for the primary hand.
   */
  onHand(lm, t = performance.now() / 1000) {
    const isVisible = Boolean(lm);
    const raw = classify(lm, this.gestureProfile);
    const [stable, changed] = this.debounce.update(raw);
    const snapped = this.snap.update(lm, t);

    this.rawPose = raw;
    this.pose = stable;
    this.landmarks = lm;

    // Pinch debouncing
    const isPinchingNow = pinched(lm);
    this._pinchCount = isPinchingNow ? this._pinchCount + 1 : 0;
    const wasPinch = this.pinch;
    this.pinch = this._pinchCount >= 3;
    this.pinchStart = !wasPinch && this.pinch;

    // Visibility transition events
    if (isVisible && !this.wasHandVisible) {
      gestureAdapter.emitGesture({
        type: 'gesture:hand-detected',
        handCount: this.second ? 2 : 1,
        landmarks: lm,
      });
    } else if (!isVisible && this.wasHandVisible) {
      gestureAdapter.emitGesture({
        type: 'gesture:hand-lost',
      });
      this.prevSpread = null;
    }
    this.wasHandVisible = isVisible;

    if (lm) {
      // Roll calculation and smoothing
      const r = GestureController.rollOf(lm, this.aspect);
      if (t - this.lastHandT > 0.5) {
        this.roll = r;
      } else {
        // Angle wrapping & exponential smoothing
        this.roll += Math.atan2(Math.sin(r - this.roll), Math.cos(r - this.roll)) * 0.5;
      }

      // Continuous hand openness
      this.openness = openness(lm, this.gestureProfile);
      this.smoothOpenness += (this.openness - this.smoothOpenness) * 0.35;

      // Palm center
      const prevX = this.handX;
      const prevY = this.handY;
      this.handX = (lm[0][0] + lm[9][0]) / 2;
      this.handY = (lm[0][1] + lm[9][1]) / 2;
      this.lastHandT = t;

      // Delta emissions for position and roll
      const deltaX = this.handX - prevX;
      const deltaY = this.handY - prevY;
      const deltaRoll = Math.atan2(Math.sin(this.roll - this.prevRoll), Math.cos(this.roll - this.prevRoll));
      this.prevRoll = this.roll;

      // Emit continuous hand orientation / rotation
      gestureAdapter.emitGesture({
        type: 'gesture:hand-roll',
        roll: this.roll,
        deltaRoll,
        yaw: this.roll,
      });

      gestureAdapter.emitGesture({
        type: 'gesture:hand-position',
        x: this.handX,
        y: this.handY,
        deltaX,
        deltaY,
      });

      // Emit continuous openness
      gestureAdapter.emitGesture({
        type: 'gesture:openness',
        openness: this.openness,
        smoothOpenness: this.smoothOpenness,
      });

      // Two-hand zoom handling
      if (this.secondVisible(t) && this.second) {
        const p1 = lm[9];
        const p2 = this.second[9];
        const spread = Math.hypot((p1[0] - p2[0]) * this.aspect, p1[1] - p2[1]);
        if (this.prevSpread !== null) {
          const zoomDelta = spread - this.prevSpread;
          const zoomFactor = spread / Math.max(this.prevSpread, 0.01);
          gestureAdapter.emitGesture({
            type: 'gesture:two-hand-zoom',
            spread,
            zoomDelta,
            zoomFactor,
          });
        }
        this.prevSpread = spread;
      } else {
        this.prevSpread = null;
      }

      // Pointing index tip emission
      if (stable === POINT || raw === POINT) {
        const indexTip = lm[8];
        gestureAdapter.emitGesture({
          type: 'gesture:point',
          tip: indexTip,
          screenX: indexTip[0],
          screenY: indexTip[1],
        });
      }

      // Pinch edges
      if (this.pinchStart) {
        gestureAdapter.emitGesture({
          type: 'gesture:pinch-start',
          tip: lm[8],
        });
      } else if (wasPinch && !this.pinch) {
        gestureAdapter.emitGesture({
          type: 'gesture:pinch-end',
        });
      }
    }

    // Snap trigger
    if (snapped) {
      gestureAdapter.emitGesture({
        type: 'gesture:snap',
        timestamp: t,
      });
    }

    // Pose change transitions
    if (changed && stable !== this.lastEmittedPose) {
      this.lastEmittedPose = stable;
      gestureAdapter.emitGesture({
        type: 'gesture:pose-changed',
        pose: stable,
        rawPose: raw,
        handCount: this.second ? 2 : (lm ? 1 : 0),
      });

      // Specific named gesture events
      switch (stable) {
        case 'open':
          gestureAdapter.emitGesture({ type: 'gesture:open' });
          break;
        case 'fist':
          gestureAdapter.emitGesture({ type: 'gesture:fist' });
          break;
        case 'peace':
          gestureAdapter.emitGesture({ type: 'gesture:peace' });
          break;
        default:
          break;
      }
    }

    return snapped;
  }

  reset() {
    this.debounce.reset();
    this.snap.reset();
    this.pose = NONE;
    this.rawPose = NONE;
    this.landmarks = null;
    this.second = null;
    this.primaryWrist = null;
    this.prevSpread = null;
    this.wasHandVisible = false;
  }
}

export default GestureController;
