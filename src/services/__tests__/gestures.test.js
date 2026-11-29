import { describe, it } from 'node:test';
import assert from 'node:assert';

import {
  classify,
  openness,
  pinched,
  PoseDebouncer,
  SnapDetector,
  STANDARD,
  FORGIVING,
  GESTURE_PROFILES,
  NONE,
  OPEN,
  FIST,
  POINT,
  PEACE,
} from '../gestures.js';
import { hand } from '../synthHand.js';
import GestureController from '../gestureController.js';
import { gestureAdapter } from '../gestureAdapter.js';

describe('WonderSnap Gesture Recognition Engine', () => {
  it('correctly classifies canonical poses across 4 rotation angles', () => {
    const angles = [0, 0.5, -0.6, 1.2];
    for (const angle of angles) {
      assert.strictEqual(classify(hand({ pose: 'open', angle })), OPEN);
      assert.strictEqual(classify(hand({ pose: 'fist', angle })), FIST);
      assert.strictEqual(classify(hand({ pose: 'point', angle })), POINT);
      assert.strictEqual(classify(hand({ pose: 'peace', angle })), PEACE);
    }
  });

  it('handles null landmarks and snap pressed state correctly', () => {
    assert.strictEqual(classify(null), NONE);
    const snapPressedPose = classify(hand({ pose: 'snap_pressed' }));
    assert.notStrictEqual(snapPressedPose, FIST, 'Snap-pressed must not be confused with a closed fist');
  });

  it('computes monotonic continuous hand openness from fist (0.0) to open hand (1.0)', () => {
    const fractions = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1.0];
    const openValues = fractions.map((f) => openness(hand({ pose: 'partial', f })));

    assert.ok(openValues[0] < 0.05, `Fist openness should be near 0, got ${openValues[0]}`);
    assert.ok(openValues[6] > 0.95, `Fully open hand openness should be near 1, got ${openValues[6]}`);

    // Check monotonic increase
    for (let i = 1; i < openValues.length; i++) {
      assert.ok(
        openValues[i] >= openValues[i - 1],
        `Openness at ${fractions[i]} (${openValues[i]}) should be >= at ${fractions[i - 1]} (${openValues[i - 1]})`
      );
    }

    // Check middle range
    assert.ok(openValues[3] > 0.3 && openValues[3] < 0.7, `Half-open value should be ~0.5, got ${openValues[3]}`);
  });

  it('verifies static gesture profiles (STANDARD vs FORGIVING) are immutable', () => {
    assert.ok(Object.isFrozen(STANDARD));
    assert.ok(Object.isFrozen(FORGIVING));
    assert.ok(Object.isFrozen(GESTURE_PROFILES));
  });

  it('debounces pose transitions and ignores transient 1-frame glitches', () => {
    const debouncer = new PoseDebouncer(4);
    const sequence = [...Array(5).fill('open'), 'fist', 'open', ...Array(4).fill('fist')];
    const transitions = [];

    for (const p of sequence) {
      const [stable, changed] = debouncer.update(p);
      if (changed) {
        transitions.push(stable);
      }
    }

    // 1-frame fist blip should be completely rejected; only stable open -> fist recorded
    assert.deepStrictEqual(transitions, ['open', 'fist']);

    // Peace pose requires a 6-frame hold threshold
    const peaceDebouncer = new PoseDebouncer(4);
    const peaceHoldResults = [...Array(7).fill('peace')].map((p) => peaceDebouncer.update(p)[1]);
    assert.deepStrictEqual(peaceHoldResults, [false, false, false, false, false, true, false]);
  });

  it('detects snap gesture with press, release, and cooldown dynamics', () => {
    const snap = new SnapDetector();
    let t = 1.0;

    // Normal open hand - no snap
    assert.strictEqual(snap.update(hand({ pose: 'open' }), t), false);

    // Thumb & middle finger pressed together (snap prime state)
    for (let i = 0; i < 5; i++) {
      t += 0.03;
      assert.strictEqual(snap.update(hand({ pose: 'snap_pressed' }), t), false);
    }

    // Sudden snap release
    t += 0.03;
    const snapped = snap.update(hand({ pose: 'snap_released' }), t);
    assert.strictEqual(snapped, true, 'Snap must trigger on snap release');

    // Second immediate release must be blocked by cooldown window
    t += 0.03;
    const doubleSnap = snap.update(hand({ pose: 'snap_released' }), t);
    assert.strictEqual(doubleSnap, false, 'Consecutive release within cooldown must not double-fire');
  });

  it('identifies pinch pose correctly', () => {
    assert.strictEqual(pinched(hand({ pose: 'pinch' })), true);
    assert.strictEqual(pinched(hand({ pose: 'open' })), false);
    assert.strictEqual(pinched(null), false);
  });
});

describe('GestureController & GestureAdapter Interaction', () => {
  it('calculates rotation roll from hand landmarks', () => {
    const h0 = hand({ pose: 'open', angle: 0 });
    const roll0 = GestureController.rollOf(h0, 1.0);
    assert.ok(Math.abs(roll0) < 0.2, `Expected ~0 rad for unrotated hand, got ${roll0}`);

    const hRot = hand({ pose: 'open', angle: 0.5 });
    const rollRot = GestureController.rollOf(hRot, 1.0);
    assert.ok(rollRot > 0.3, `Expected positive roll for rotated hand, got ${rollRot}`);
  });

  it('updates two-hand state and emits zoom events', () => {
    const controller = new GestureController({ aspect: 1.0 });
    const receivedEvents = [];

    const unsubscribe = gestureAdapter.subscribe((event) => {
      receivedEvents.push(event);
    });

    const hand1 = hand({ pose: 'open', angle: 0 });
    const hand2 = hand({ pose: 'open', angle: 0 }).map(([x, y, z]) => [x + 0.4, y, z]);

    let t = 10.0;
    // Frame 1: hands detected
    controller.update([hand1, hand2], t);
    assert.ok(controller.secondVisible(t));

    // Frame 2: hands spread apart
    t += 0.05;
    const hand2Spread = hand({ pose: 'open', angle: 0 }).map(([x, y, z]) => [x + 0.6, y, z]);
    controller.update([hand1, hand2Spread], t);

    unsubscribe();

    // Verify zoom event was emitted
    const zoomEvent = receivedEvents.find((e) => e.type === 'gesture:two-hand-zoom');
    assert.ok(zoomEvent, 'gesture:two-hand-zoom event should be published when two hands spread');
    assert.ok(zoomEvent.zoomDelta > 0, 'Zoom delta should be positive when spreading apart');
  });

  it('manages subscriber registration and lifecycle cleanly', () => {
    let callCount = 0;
    const sub = gestureAdapter.subscribe(() => {
      callCount += 1;
    });

    gestureAdapter.emitGesture({ type: 'gesture:open' });
    assert.strictEqual(callCount, 1);

    gestureAdapter.emitGesture({ type: 'gesture:fist' });
    assert.strictEqual(callCount, 2);

    // Unsubscribe
    sub();
    gestureAdapter.emitGesture({ type: 'gesture:snap' });
    assert.strictEqual(callCount, 2, 'Unsubscribed listener must not receive further events');
  });

  it('correctly reports adapter status and last emitted event', () => {
    gestureAdapter.emitGesture({ type: 'gesture:custom-test', value: 42 });
    const status = gestureAdapter.getStatus();
    assert.strictEqual(status.isConnected, true);
    assert.strictEqual(status.lastEvent.type, 'gesture:custom-test');
    assert.strictEqual(status.lastEvent.value, 42);
    assert.ok(status.lastEvent.timestamp > 0);
  });

  it('emits point gesture with index finger tip coordinates', () => {
    const controller = new GestureController();
    const emitted = [];
    const unsub = gestureAdapter.subscribe((e) => emitted.push(e));

    const pointingHand = hand({ pose: 'point', cx: 0.45, cy: 0.55 });
    // Run enough frames to overcome debouncer
    for (let i = 0; i < 6; i++) {
      controller.update(pointingHand, 20.0 + i * 0.033);
    }
    unsub();

    const pointEvent = emitted.find((e) => e.type === 'gesture:point');
    assert.ok(pointEvent, 'gesture:point event should be emitted when pointing');
    assert.ok(typeof pointEvent.screenX === 'number' && typeof pointEvent.screenY === 'number');
    assert.ok(Math.abs(pointEvent.screenX - 0.45) < 0.2);
  });

  it('tracks continuous openness smoothing across frames', () => {
    const controller = new GestureController();
    const fist = hand({ pose: 'fist' });
    const openHand = hand({ pose: 'open' });

    // Start with fist
    controller.update(fist, 1.0);
    const initialOpenness = controller.smoothOpenness;
    assert.ok(initialOpenness < 0.1, `Initial fist openness should be low, got ${initialOpenness}`);

    // Switch to open hand and observe exponential smoothing convergence
    let prev = initialOpenness;
    for (let i = 1; i <= 5; i++) {
      controller.update(openHand, 1.0 + i * 0.033);
      assert.ok(controller.smoothOpenness >= prev, 'Smooth openness should monotonically increase towards 1.0');
      prev = controller.smoothOpenness;
    }
    assert.ok(controller.smoothOpenness > 0.6, `After 5 frames smooth openness should rise significantly, got ${controller.smoothOpenness}`);
  });
});
