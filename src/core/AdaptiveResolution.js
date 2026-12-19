/**
 * Adaptive render resolution with frame-time averaging, hysteresis and a
 * cooldown, so quality steps are rare and never oscillate.
 *
 * The old logic stepped down only below 24 FPS and up at 50 FPS, checked
 * on a 0.5 s FPS counter. A phone running at ~38 FPS (the Galaxy A17 in
 * the audit screenshot) therefore never adapted at all. This controller
 * instead tracks an exponential moving average of frame time against the
 * frame budget the display pacing is aiming for (22.2 ms when capped to
 * 45 FPS on a 90 Hz screen, otherwise 16.7 ms):
 *
 *  - sustained EMA above 112% of budget for 2 windows  -> step down
 *  - sustained EMA below 72% of budget for 4 windows   -> step up
 *  - at most one change per 2.5 s cooldown
 *  - steps of 0.15 down / 0.10 up, bounded by [minRatio, maxRatio]
 *
 * Pure and deterministic: feed it frame times and a clock, it returns the
 * new pixel ratio when a change is due, otherwise null.
 */
export class AdaptiveResolution {
  constructor({ minRatio = 0.9, maxRatio = 1.5, initialRatio = maxRatio } = {}) {
    this.minRatio = minRatio;
    this.maxRatio = maxRatio;
    this.ratio = Math.min(maxRatio, Math.max(minRatio, initialRatio));
    this.emaFrameMs = null;
    this.windowMs = 0;
    this.slowWindows = 0;
    this.fastWindows = 0;
    this.lastChangeAt = -Infinity;
  }

  /**
   * Sample one rendered frame. `budgetMs` is the target frame time.
   * Returns the new pixel ratio if a step is due, else null.
   */
  sample(frameMs, nowMs, budgetMs = 1000 / 60) {
    if (!(frameMs > 0) || frameMs > 250) return null; // tab switch / hitch
    // EMA with ~0.5 s time constant, independent of frame rate.
    const alpha = 1 - Math.exp(-frameMs / 500);
    this.emaFrameMs = this.emaFrameMs === null
      ? frameMs
      : this.emaFrameMs + (frameMs - this.emaFrameMs) * alpha;
    this.windowMs += frameMs;
    if (this.windowMs < 500) return null;
    this.windowMs = 0;

    if (this.emaFrameMs > budgetMs * 1.12) {
      this.slowWindows += 1;
      this.fastWindows = 0;
    } else if (this.emaFrameMs < budgetMs * 0.72) {
      this.fastWindows += 1;
      this.slowWindows = 0;
    } else {
      this.slowWindows = 0;
      this.fastWindows = 0;
    }

    if (nowMs - this.lastChangeAt < 2500) return null;

    if (this.slowWindows >= 2 && this.ratio > this.minRatio) {
      this.ratio = Math.max(this.minRatio, +(this.ratio - 0.15).toFixed(2));
      this.slowWindows = 0;
      this.lastChangeAt = nowMs;
      return this.ratio;
    }
    if (this.fastWindows >= 4 && this.ratio < this.maxRatio) {
      this.ratio = Math.min(this.maxRatio, +(this.ratio + 0.1).toFixed(2));
      this.fastWindows = 0;
      this.lastChangeAt = nowMs;
      return this.ratio;
    }
    return null;
  }
}
