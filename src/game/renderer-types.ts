import type { Fx, GameState } from "./engine";

/** Common surface implemented by the 2D canvas renderer and the 3D WebGL renderer. */
export interface GameRenderer {
  /** Re-read the canvas' parent size and rebuild camera/viewport. */
  resize(): void;
  /** Queue visual effects emitted by the simulation. */
  applyFx(list: Fx[]): void;
  /** Draw one frame. `now` is seconds since page load. */
  render(s: GameState, dt: number, now: number): void;
  /**
   * Convert a pointer position (CSS pixels relative to the canvas' top-left)
   * into world coordinates (the 1120×720 farm plane). `null` when outside.
   */
  screenToWorld(x: number, y: number): { x: number; y: number } | null;
  /** Release GPU resources. */
  dispose(): void;
}
