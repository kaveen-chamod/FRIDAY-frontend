/**
 * F.R.I.D.A.Y. 3D Gesture Control Adapter Interface
 * 
 * Clean architectural integration boundary for Gesture Recognition Models.
 * Decouples MediaPipe / WonderSnap gesture tracking from Three.js and React rendering.
 * 
 * Supported normalized events:
 * - 'gesture:camera-ready': { delegate, timestamp }
 * - 'gesture:camera-stopped': { timestamp }
 * - 'gesture:hand-detected': { handCount, landmarks }
 * - 'gesture:hand-lost': {}
 * - 'gesture:pose-changed': { pose, rawPose, handCount }
 * - 'gesture:snap': { timestamp }
 * - 'gesture:openness': { openness, smoothOpenness }
 * - 'gesture:open': {}
 * - 'gesture:fist': {}
 * - 'gesture:peace': {}
 * - 'gesture:point': { tip, screenX, screenY }
 * - 'gesture:pinch-start': { tip }
 * - 'gesture:pinch-end': {}
 * - 'gesture:hand-roll': { roll, deltaRoll, yaw }
 * - 'gesture:hand-position': { x, y, deltaX, deltaY }
 * - 'gesture:two-hand-zoom': { spread, zoomDelta, zoomFactor }
 * - 'gesture:component-select': { componentId, componentName }
 * - 'gesture:component-pull': { componentId, isPulled }
 * - 'gesture:tracking-error': { error }
 * 
 * Legacy event compatibility:
 * - 'ROTATE': { deltaX, deltaY }
 * - 'ZOOM': { zoomDelta }
 * - 'VIEW_PRESET': { preset }
 * - 'SET_INSPECTION_MODE': { mode }
 * - 'TOGGLE_EXPLODED': { state }
 * - 'TOGGLE_WIREFRAME': { state }
 * - 'RESET': {}
 */

class GestureAdapter {
  constructor() {
    this.listeners = new Set();
    this.isConnected = true;
    this.modelName = "WonderSnap MediaPipe HandLandmarker";
    this.lastEvent = null;
  }

  /**
   * Register a listener callback to receive gesture events.
   * @param {Function} listener Callback receiving (event)
   * @returns {Function} Unsubscribe function
   */
  subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Emit a gesture event across all registered subscribers.
   * @param {Object} event Event object with .type
   */
  emitGesture(event) {
    if (!event || !event.type) return;
    const enriched = {
      ...event,
      timestamp: event.timestamp || Date.now(),
    };
    this.lastEvent = enriched;

    this.listeners.forEach((listener) => {
      try {
        listener(enriched);
      } catch (err) {
        console.warn("[GestureAdapter] Listener execution error:", err);
      }
    });
  }

  /**
   * Register connection of external model/engine.
   * @param {string} modelName Name of model provider
   * @param {Object} metadata Optional metadata
   */
  registerModel(modelName, metadata = {}) {
    this.isConnected = true;
    this.modelName = modelName;
    console.info(`[GestureAdapter] Registered gesture provider: ${modelName}`, metadata);
  }

  /**
   * Get current adapter status.
   * @returns {{ isConnected: boolean, modelName: string, activeSubscribers: number }}
   */
  getStatus() {
    return {
      isConnected: this.isConnected,
      modelName: this.modelName,
      activeSubscribers: this.listeners.size,
      lastEvent: this.lastEvent,
    };
  }
}

export const gestureAdapter = new GestureAdapter();
export default gestureAdapter;
