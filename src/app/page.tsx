import Game from "@/components/game";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main className="h-screen w-screen overflow-hidden">
      <Game />
    </main>
  );
}
