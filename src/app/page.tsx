import Game from "@/components/game";
import ErrorBoundary from "@/components/error-boundary";

export default function HomePage() {
  return (
    <main className="h-screen w-screen overflow-hidden">
      <noscript>
        <div className="grid h-full place-items-center p-6 text-center text-white">
          <div className="max-w-md rounded-3xl border border-amber-400/40 bg-black/60 p-6">
            <div className="text-4xl">🚜</div>
            <h1 className="title-font mt-2 text-2xl text-amber-300">African Farming Tycoon</h1>
            <p className="mt-2 text-sm text-white/70">
              This game runs entirely in your browser. Please enable JavaScript and reload to play.
            </p>
          </div>
        </div>
      </noscript>
      <ErrorBoundary>
        <Game />
      </ErrorBoundary>
    </main>
  );
}
