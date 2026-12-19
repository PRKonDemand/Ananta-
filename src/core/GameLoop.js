/**
 * Render loop with frame pacing for high-refresh phones.
 *
 * A 90 Hz screen showing 60 FPS judders (frames alternate 11.1/22.2 ms)
 * even though average FPS looks fine. This loop measures the real rAF
 * cadence: if the display is ~90 Hz but frames cannot hold 11.1 ms, it
 * presents every second refresh — a stable 45 FPS with perfectly even
 * pacing, which feels smoother than uneven 60. On 60 Hz displays it
 * renders every refresh as before.
 */
export class GameLoop {
  #rafId = null;
  #lastTime = null;
  #gaps = [];
  #capEveryOther = false;
  #skipNext = false;
  #pendingDelta = 0;
  #decided = false;

  constructor(onFrame) {
    this.onFrame = onFrame;
    this.elapsed = 0;
    this.refreshHz = 60;
    this.cappedTo45 = false;
  }

  start() {
    if (this.#rafId !== null) return;
    const tick = (nowMs) => {
      this.#rafId = requestAnimationFrame(tick);
      if (this.#lastTime === null) this.#lastTime = nowMs;
      const gapMs = nowMs - this.#lastTime;
      this.#lastTime = nowMs;
      const delta = Math.min(gapMs / 1000, 0.25);

      if (!this.#decided && gapMs > 0 && gapMs < 50) {
        this.#gaps.push(gapMs);
        if (this.#gaps.length >= 90) {
          const sorted = [...this.#gaps].sort((a, b) => a - b);
          const median = sorted[Math.floor(sorted.length / 2)];
          this.refreshHz = Math.round(1000 / median);
          const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
          const holding90 = sorted[Math.floor(sorted.length * 0.75)] < 13;
          if (coarse && this.refreshHz >= 85 && !holding90) {
            this.#capEveryOther = true;
            this.cappedTo45 = true;
          }
          this.#decided = true;
        }
      }

      if (this.#capEveryOther) {
        this.#pendingDelta += delta;
        this.#skipNext = !this.#skipNext;
        if (this.#skipNext) return;
        const pacedDelta = Math.min(this.#pendingDelta, 0.25);
        this.#pendingDelta = 0;
        this.elapsed += pacedDelta;
        this.onFrame(pacedDelta, this.elapsed);
        return;
      }

      this.elapsed += delta;
      this.onFrame(delta, this.elapsed);
    };
    this.#rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.#rafId !== null) cancelAnimationFrame(this.#rafId);
    this.#rafId = null;
    this.#lastTime = null;
  }
}
