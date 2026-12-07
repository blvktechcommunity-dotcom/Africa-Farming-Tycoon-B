"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Last line of defence: if anything in the game throws while rendering, show the
 * error and a reload button instead of a blank screen with dead buttons.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("African Farming Tycoon crashed:", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="grid h-screen w-screen place-items-center bg-[#0d150d] p-6 text-center text-white">
        <div className="w-[min(92vw,520px)] rounded-3xl border border-red-400/40 bg-[#1a1210] p-6 shadow-2xl">
          <div className="text-5xl">🚧</div>
          <h1 className="title-font mt-2 text-2xl text-amber-300">The farm hit a snag</h1>
          <p className="mt-2 text-sm text-white/70">
            The game stopped unexpectedly. Your saves are still in this browser — reload to keep playing.
          </p>
          <pre className="mt-3 max-h-40 overflow-auto rounded-xl bg-black/50 p-3 text-left text-[11px] leading-snug text-red-200">
            {error.message}
          </pre>
          <button
            onClick={() => window.location.reload()}
            className="btn-juicy mt-4 w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 font-black text-black"
          >
            ↻ Reload the game
          </button>
        </div>
      </div>
    );
  }
}
