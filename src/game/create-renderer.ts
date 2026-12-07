import type { GameRenderer } from "./renderer-types";
import { Renderer } from "./renderer";
import { Renderer3D, webglAvailable } from "./renderer3d";

export type ViewMode = "3d" | "2d";

/**
 * Builds the renderer for the requested view mode. The 3D renderer needs WebGL;
 * anything that goes wrong (no WebGL, a driver refusing a context, an exception
 * while booting the scene) falls back to the 2D canvas renderer so the game
 * always stays playable.
 */
export function createRenderer(canvas: HTMLCanvasElement, mode: ViewMode): GameRenderer {
  if (mode === "3d" && webglAvailable()) {
    try {
      return new Renderer3D(canvas);
    } catch (err) {
      console.warn("3D view unavailable, falling back to 2D:", err);
      // A canvas that already handed out a WebGL context cannot also give a 2D
      // one, so bail out and let the caller remount a fresh canvas in 2D mode.
      throw err instanceof Error ? err : new Error("3D view failed to start");
    }
  }
  return new Renderer(canvas);
}

export function canRender3D(): boolean {
  return webglAvailable();
}
