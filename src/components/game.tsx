"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CROPS, REGIONS, WEATHER, fmtGHS } from "@/game/data";
import {
  createGame, update, doPlotAction, nearestPlot, nearZone, contextFor, plotRect,
  buySeed, sellAll, buyAnimal, sellAnimal, feedAnimals, buyEquipment, takeLoan, repayLoan,
  sleep, checkMissions, netWorth, empireScore, serialize, deserialize,
  WORLD_W, WORLD_H, type GameState, type Fx,
} from "@/game/engine";
import { createRenderer, canRender3D, type ViewMode } from "@/game/create-renderer";
import type { GameRenderer } from "@/game/renderer-types";
import { sfx, setMuted } from "@/game/audio";
import { ShopPanel, MarketPanel, AnimalsPanel, FinancePanel, MissionsPanel, FarmPanel, type Api } from "./panels";

// ---------- helpers ----------
function playSounds(fx: Fx[]) {
  for (const f of fx) {
    if (f.kind !== "sound" || !f.sound) continue;
    const fn = (sfx as unknown as Record<string, () => void>)[f.sound];
    if (fn) { try { fn(); } catch { /* noop */ } }
  }
}

interface ScoreRow { id: number; playerName: string; score: number; netWorth: number; day: number; mode: string; }
interface SaveRow { id: number; slotName: string; playerName: string; mode: string; day: number; cash: number; updatedAt: string; data: unknown; }

// ---------- local storage (fully client-side — no backend/database) ----------
const SCORES_KEY = "aft_highscores";
const SAVES_KEY = "aft_saves";
const AUTOSAVE_KEY = "aft_autosave";
const NAME_KEY = "aft_name";
const VIEW_KEY = "aft_view";

function readScores(): ScoreRow[] {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as ScoreRow[];
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function writeScores(rows: ScoreRow[]) {
  try { localStorage.setItem(SCORES_KEY, JSON.stringify(rows.slice(0, 10))); } catch { /* noop */ }
}

function readSaves(): SaveRow[] {
  try {
    const raw = localStorage.getItem(SAVES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as SaveRow[];
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function writeSaves(rows: SaveRow[]) {
  try { localStorage.setItem(SAVES_KEY, JSON.stringify(rows.slice(0, 6))); } catch { /* noop */ }
}

type Tab = "farm" | "shop" | "market" | "animals" | "finance" | "missions";

export default function Game() {
  const [screen, setScreen] = useState<"menu" | "game">("menu");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<GameState["mode"]>("career");
  const [difficulty, setDifficulty] = useState<GameState["difficulty"]>("normal");
  const [scores, setScores] = useState<ScoreRow[]>([]);
  const [saves, setSaves] = useState<SaveRow[]>([]);
  const [showHelp, setShowHelp] = useState(false);

  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState<Tab>("farm");
  const [muted, setMut] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showPause, setShowPause] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  // The menu is server-rendered, so it is fully visible before the JS bundle has
  // loaded and hydrated. Until `ready` flips (right after hydration) the buttons
  // would swallow clicks, so they are disabled and labelled as loading.
  const [ready, setReady] = useState(false);
  const [threeD, setThreeD] = useState(true);
  const [has3D, setHas3D] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const stateRef = useRef<GameState | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ x: 0, y: 0 });
  const fxQueue = useRef<Fx[]>([]);
  const tapRef = useRef<{ x: number; y: number; plot: number } | null>(null);
  const submittedRef = useRef(false);
  const dayRef = useRef(1);
  const lastToastRef = useRef<string | null>(null);
  const bump = useCallback(() => setTick((t) => t + 1), []);

  const s = stateRef.current;

  // ---------- became interactive (hydration finished) ----------
  // Deliberate one-shot setState after mount: this is how we tell "server-rendered
  // markup that cannot respond to clicks yet" apart from "hydrated and live".
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    setHas3D(canRender3D());
    try {
      const saved = localStorage.getItem(VIEW_KEY) as ViewMode | null;
      if (saved === "3d" || saved === "2d") setThreeD(saved === "3d");
    } catch { /* noop */ }
  }, []);

  // ---------- never fail silently: surface any client-side crash ----------
  useEffect(() => {
    const onError = (e: ErrorEvent) => setClientError(e.message || "Unknown error");
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { message?: string } | undefined;
      setClientError(r?.message || String(e.reason ?? "Unknown error"));
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  // ---------- menu data (local storage only — no backend) ----------
  useEffect(() => {
    if (screen !== "menu") return;
    setScores(readScores());
    setSaves(readSaves());
    try {
      const n = localStorage.getItem(NAME_KEY);
      if (n) setName(n);
    } catch { /* noop */ }
  }, [screen]);

  const pushFx = useCallback((fx: Fx[]) => {
    fxQueue.current.push(...fx);
    playSounds(fx);
  }, []);

  // ---------- game lifecycle ----------
  const startNew = useCallback((m: GameState["mode"], d: GameState["difficulty"], player: string) => {
    try {
      sfx.unlock();
      sfx.buy();
      try { localStorage.setItem(NAME_KEY, player); } catch { /* noop */ }
      stateRef.current = createGame({ playerName: player || "Farmer", mode: m, difficulty: d });
      submittedRef.current = false;
      dayRef.current = 1;
      tapRef.current = null;
      fxQueue.current = [];
      setTab("farm");
      setShowPause(false);
      setScreen("game");
      setBanner(`🌅 Day 1 — Harvest the golden maize!`);
      setTimeout(() => setBanner(null), 3500);
      bump();
    } catch (err) {
      setClientError(err instanceof Error ? err.message : String(err));
    }
  }, [bump]);

  const continueSave = useCallback((id: number) => {
    try {
      const row = readSaves().find((sv) => sv.id === id);
      if (!row) return;
      const g = deserialize(JSON.stringify(row.data));
      if (!g) return;
      sfx.unlock();
      stateRef.current = g;
      submittedRef.current = false;
      dayRef.current = g.day;
      setTab("farm");
      setShowPause(false);
      setScreen("game");
      setBanner(`🌅 Day ${g.day} — Welcome back, ${g.playerName}!`);
      setTimeout(() => setBanner(null), 3000);
      bump();
    } catch { /* noop */ }
  }, [bump]);

  const quickContinue = useCallback(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return false;
      const g = deserialize(raw);
      if (!g) return false;
      stateRef.current = g;
      submittedRef.current = false;
      dayRef.current = g.day;
      setTab("farm");
      setScreen("game");
      bump();
      return true;
    } catch { return false; }
  }, [bump]);

  // ---------- actions ----------
  const interact = useCallback(() => {
    const st = stateRef.current;
    if (!st || st.gameOver || st.paused) return;
    const zone = nearZone(st);
    if (zone === "house") { pushFx(sleep(st)); setBanner(`😴 Day ${st.day} — ${WEATHER[st.weather].icon} ${WEATHER[st.weather].name}`); setTimeout(() => setBanner(null), 2800); bump(); return; }
    if (zone === "stall") { setTab("market"); pushFx(sellAll(st, "ALL")); bump(); return; }
    if (zone === "pen") { setTab("animals"); sfx.click(); bump(); return; }
    if (zone === "well") { st.energy = Math.min(100, st.energy + 30); pushFx([{ kind: "float", x: st.px, y: st.py - 30, text: "💧 +30 energy", color: "#74c0fc" }, { kind: "sound", sound: "water" }]); bump(); return; }
    const id = nearestPlot(st);
    if (id >= 0) { pushFx(doPlotAction(st, id)); bump(); }
  }, [bump, pushFx]);

  const api: Api = {
    buySeed: (id, qty) => { const st = stateRef.current; if (!st) return; if (buySeed(st, id, qty)) { st.selectedSeed = id; pushFx([{ kind: "sound", sound: "buy" }]); } else pushFx([{ kind: "sound", sound: "error" }]); bump(); },
    buyFert: (n) => { const st = stateRef.current; if (!st) return; const cost = 30 * n; if (st.cash >= cost) { st.cash -= cost; st.spent += cost; st.fertilizer += n; pushFx([{ kind: "sound", sound: "buy" }]); } else pushFx([{ kind: "sound", sound: "error" }]); bump(); },
    buyFeed: (n) => { const st = stateRef.current; if (!st) return; const cost = 3 * n; if (st.cash >= cost) { st.cash -= cost; st.spent += cost; st.feed += n; pushFx([{ kind: "sound", sound: "buy" }]); } else pushFx([{ kind: "sound", sound: "error" }]); bump(); },
    buyEquip: (id) => { const st = stateRef.current; if (!st) return; pushFx([{ kind: "sound", sound: buyEquipment(st, id) ? "levelup" : "error" }]); bump(); },
    hire: () => { const st = stateRef.current; if (!st) return; if (st.workers < 6) { st.workers++; pushFx([{ kind: "sound", sound: "buy" }]); } bump(); },
    fire: () => { const st = stateRef.current; if (!st) return; st.workers = Math.max(0, st.workers - 1); bump(); },
    sell: (id) => { const st = stateRef.current; if (!st) return; pushFx(sellAll(st, id)); bump(); },
    sellAll: () => { const st = stateRef.current; if (!st) return; pushFx(sellAll(st, "ALL")); bump(); },
    setBuyer: (id) => { const st = stateRef.current; if (!st) return; st.buyer = id; sfx.click(); bump(); },
    setSeed: (id) => { const st = stateRef.current; if (!st) return; st.selectedSeed = id; sfx.click(); bump(); },
    buyAnimal: (id) => { const st = stateRef.current; if (!st) return; pushFx([{ kind: "sound", sound: buyAnimal(st, id) ? "moo" : "error" }]); bump(); },
    sellAnimal: (uid) => { const st = stateRef.current; if (!st) return; if (sellAnimal(st, uid)) pushFx([{ kind: "sound", sound: "coin" }]); bump(); },
    feed: () => { const st = stateRef.current; if (!st) return; pushFx(feedAnimals(st)); bump(); },
    loan: (amt) => { const st = stateRef.current; if (!st) return; pushFx([{ kind: "sound", sound: takeLoan(st, amt) ? "coin" : "error" }]); bump(); },
    repay: (amt) => { const st = stateRef.current; if (!st) return; pushFx([{ kind: "sound", sound: repayLoan(st, amt) ? "coin" : "error" }]); bump(); },
    unlockRegion: (id) => {
      const st = stateRef.current; if (!st) return;
      const r = REGIONS.find((x) => x.id === id);
      if (r && st.cash >= r.unlockCost && !st.unlockedRegions.includes(id)) {
        st.cash -= r.unlockCost; st.spent += r.unlockCost; st.unlockedRegions.push(id); st.region = id;
        st.events.unshift(`🗺️ Moved farm to ${r.name}! ${r.blurb}`);
        pushFx([{ kind: "sound", sound: "levelup" }]);
      } else pushFx([{ kind: "sound", sound: "error" }]);
      bump();
    },
    setRegion: (id) => { const st = stateRef.current; if (!st) return; st.region = id; sfx.click(); bump(); },
    sleep: () => { const st = stateRef.current; if (!st) return; pushFx(sleep(st)); setBanner(`😴 Day ${st.day} — ${WEATHER[st.weather].icon} ${WEATHER[st.weather].name}`); setTimeout(() => setBanner(null), 2800); bump(); },
    setSpeed: (n) => { const st = stateRef.current; if (!st) return; st.speed = n; st.paused = false; setShowPause(false); bump(); },
    save: () => {
      const st = stateRef.current; if (!st) return;
      const data = JSON.parse(serialize(st));
      let ok = true;
      try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data)); } catch { ok = false; }
      // named slot so it shows up in the menu's "Saved Farms" list
      try {
        const slotName = "Save 1";
        const rows = readSaves().filter((sv) => !(sv.slotName === slotName && sv.playerName === st.playerName));
        rows.unshift({
          id: Date.now(), slotName, playerName: st.playerName, mode: st.mode, day: st.day,
          cash: st.cash, updatedAt: new Date().toISOString(), data,
        });
        writeSaves(rows);
      } catch { ok = false; }
      setSaveMsg(ok ? "💾 Saved!" : "Save failed");
      sfx.buy();
      setTimeout(() => setSaveMsg(null), 2200);
    },
    retire: () => {
      const st = stateRef.current; if (!st) return;
      const nw = netWorth(st);
      st.gameOver = { win: nw >= 8000, reason: `Retired after ${st.day} days with ${fmtGHS(nw)} net worth.` };
      bump();
    },
  };

  // ---------- main loop ----------
  useEffect(() => {
    if (screen !== "game") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: GameRenderer;
    try {
      renderer = createRenderer(canvas, threeD ? "3d" : "2d");
    } catch (err) {
      console.error("Could not start the farm view:", err);
      // Remount with a pristine canvas in 2D; if that fails too, stop trying.
      if (threeD) { setThreeD(false); setHas3D(false); }
      return;
    }
    rendererRef.current = renderer;
    const onResize = () => renderer.resize();
    window.addEventListener("resize", onResize);
    setTimeout(onResize, 50);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const st = stateRef.current;
      if (!st) return;
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.1) dt = 0.1;
      // keyboard input
      const k = keysRef.current;
      let ix = 0, iy = 0;
      if (k.has("a") || k.has("arrowleft")) ix -= 1;
      if (k.has("d") || k.has("arrowright")) ix += 1;
      if (k.has("w") || k.has("arrowup")) iy -= 1;
      if (k.has("s") || k.has("arrowdown")) iy += 1;
      ix += joyRef.current.x;
      iy += joyRef.current.y;
      // tap-to-move
      const tap = tapRef.current;
      if (tap && (Math.abs(ix) < 0.1 && Math.abs(iy) < 0.1)) {
        const dx = tap.x - st.px, dy = tap.y - st.py;
        const d = Math.hypot(dx, dy);
        if (d > 26) { ix = dx / d; iy = dy / d; }
        else {
          tapRef.current = null;
          // auto-act on arrival
          setTimeout(() => interact(), 0);
        }
      } else if (tap && (Math.abs(ix) > 0.1 || Math.abs(iy) > 0.1)) {
        tapRef.current = null;
      }
      st.inputX = ix; st.inputY = iy;
      st.sprint = k.has("shift");
      const fx = update(st, dt);
      if (fx.length > 0) { fxQueue.current.push(...fx); playSounds(fx); }
      if (fxQueue.current.length > 0) { renderer.applyFx(fxQueue.current); fxQueue.current = []; }
      renderer.render(st, dt, now / 1000);
      // day banner
      if (st.day !== dayRef.current) {
        dayRef.current = st.day;
        setBanner(`🌅 Day ${st.day} — ${WEATHER[st.weather].icon} ${WEATHER[st.weather].name}`);
        setTimeout(() => setBanner(null), 2800);
        setTick((t) => t + 1);
      }
      if (st.toast && st.toast !== lastToastRef.current) {
        lastToastRef.current = st.toast;
        setToast(st.toast);
        setTimeout(() => { setToast(null); if (stateRef.current) stateRef.current.toast = null; }, 2200);
      }
    };
    raf = requestAnimationFrame(loop);
    // UI refresh @ 6Hz for HUD/timers
    const iv = setInterval(() => setTick((t) => t + 1), 170);
    // autosave
    const save = setInterval(() => {
      const st = stateRef.current;
      if (st && !st.gameOver) { try { localStorage.setItem(AUTOSAVE_KEY, serialize(st)); } catch { /* noop */ } }
    }, 20000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(iv);
      clearInterval(save);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (rendererRef.current === renderer) rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, threeD]);

  // ---------- keyboard ----------
  useEffect(() => {
    if (screen !== "game") return;
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      keysRef.current.add(k === " " ? "space" : k);
      const st = stateRef.current;
      if (!st) return;
      if (k === "escape" || k === "p") { st.paused = !st.paused; setShowPause(st.paused); sfx.click(); }
      else if (k === "e" || k === " " || k === "f") interact();
      else if (k === "h") api.sleep();
      else if (k === "q") api.sellAll();
      else if (k === "b") setTab("shop");
      else if (k === "l") setTab("animals");
      else if (k === "m") setTab("market");
      else if (k === "tab") { e.preventDefault(); const order: Tab[] = ["farm", "shop", "market", "animals", "finance", "missions"]; setTab(order[(order.indexOf(tab) + 1) % order.length]); }
      else if (k === "1") api.setSpeed(1);
      else if (k === "2") api.setSpeed(2);
      else if (k === "3") api.setSpeed(3);
      setTick((t) => t + 1);
    };
    const up = (e: KeyboardEvent) => { keysRef.current.delete(e.key.toLowerCase() === " " ? "space" : e.key.toLowerCase()); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, tab]);

  // ---------- game over submit ----------
  useEffect(() => {
    const st = stateRef.current;
    if (screen === "game" && st?.gameOver && !submittedRef.current) {
      submittedRef.current = true;
      const payload = { playerName: st.playerName, score: empireScore(st), netWorth: netWorth(st), day: st.day, mode: st.mode, difficulty: st.difficulty, harvests: st.harvests };
      // leaderboard lives entirely in localStorage — no server needed
      const rows = readScores();
      rows.push({ id: Date.now(), ...payload });
      rows.sort((a, b) => b.score - a.score);
      writeScores(rows);
      setScores(rows.slice(0, 10));
      playSounds([{ kind: "sound", sound: st.gameOver.win ? "levelup" : "error" }]);
    }
  }, [screen, tick]);

  const toggleMute = () => { const m = !muted; setMut(m); setMuted(m); };
  const toggleView = () => {
    const next = !threeD;
    setThreeD(next);
    try { localStorage.setItem(VIEW_KEY, next ? "3d" : "2d"); } catch { /* noop */ }
    sfx.click();
  };

  // canvas tap
  const onCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    const renderer = rendererRef.current;
    const canvas = canvasRef.current;
    if (!st || !renderer || !canvas) return;
    sfx.unlock();
    const rect = canvas.getBoundingClientRect();
    const hit = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    if (!hit) return;
    const { x: wx, y: wy } = hit;
    // if tapping near player / current target plot, act immediately
    const d = Math.hypot(wx - st.px, wy - st.py);
    if (d < 70) { interact(); return; }
    let plot = -1;
    for (let i = 0; i < 24; i++) {
      const r = plotRect(i);
      if (wx > r.x - 10 && wx < r.x + r.w + 10 && wy > r.y - 10 && wy < r.y + r.h + 10) { plot = i; break; }
    }
    tapRef.current = { x: wx, y: wy, plot };
  };

  // ================= MENU =================
  if (screen === "menu") {
    return (
      <div className="h-full min-h-screen overflow-y-auto bg-gradient-to-b from-[#0d1f0d] via-[#142a12] to-[#2a1f0d] relative">
        <div className="kente-bar h-2.5 w-full" />
      {clientError && <ErrorBar message={clientError} onDismiss={() => setClientError(null)} />}
        {/* floating bg emojis */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-20 text-4xl">
          {["🌽", "🚜", "🐄", "🍅", "🌾", "🐔", "🍍", "🌻"].map((e, i) => (
            <span key={i} className="anim-floaty absolute" style={{ left: `${(i * 13 + 5) % 95}%`, top: `${(i * 17 + 8) % 90}%`, animationDelay: `${i * 0.4}s` }}>{e}</span>
          ))}
        </div>
        <div className="relative mx-auto max-w-5xl px-4 py-6 sm:py-10">
          <div className="text-center anim-pop">
            <div className="text-6xl sm:text-7xl anim-bounce-soft">🚜</div>
            <h1 className="title-font text-4xl sm:text-6xl text-amber-300 mt-2">AFRICAN FARMING<br className="sm:hidden" /> TYCOON</h1>
            <p className="mt-2 text-emerald-200 font-semibold tracking-wide text-sm sm:text-lg">🌱 From Small Seeds to Great Empires 🌱</p>
            <p className="mt-1 text-white/50 text-xs sm:text-sm">Till · Plant · Harvest · Trade · Raise livestock · Build your empire in Ghana 🇬🇭</p>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            {/* setup card */}
            <div className="anim-slide-up rounded-3xl bg-white/8 border border-white/10 p-4 sm:p-6 backdrop-blur" style={{ background: "rgba(255,255,255,0.06)" }}>
              <label className="text-xs font-bold text-white/60 tracking-wide">YOUR NAME</label>
              <input value={name} onChange={(e) => setName(e.target.value.slice(0, 18))} placeholder="e.g. Ama Serwaa" disabled={!ready}
                className="mt-1 w-full rounded-xl bg-black/40 border border-white/15 px-4 py-3 text-lg font-bold outline-none focus:border-amber-400 placeholder:text-white/25 disabled:opacity-60" />
              <label className="mt-4 block text-xs font-bold text-white/60 tracking-wide">GAME MODE</label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {([["career", "📈", "Career", "Empire to ₵60k"], ["challenge", "⏱️", "Challenge", "12 days sprint"], ["sandbox", "🏖️", "Sandbox", "₵15k free"]] as const).map(([m, icon, label, sub]) => (
                  <button key={m} onClick={() => { setMode(m); sfx.click(); }} disabled={!ready} className={`btn-juicy rounded-2xl p-2.5 text-center border ${mode === m ? "bg-amber-400/25 border-amber-400" : "bg-black/30 border-white/10"} disabled:cursor-wait`}>
                    <div className="text-2xl">{icon}</div>
                    <div className="text-sm font-black">{label}</div>
                    <div className="text-[10px] text-white/50">{sub}</div>
                  </button>
                ))}
              </div>
              <label className="mt-4 block text-xs font-bold text-white/60 tracking-wide">DIFFICULTY</label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {([["easy", "😌 Easy", "₵3,000"], ["normal", "🧑‍🌾 Normal", "₵2,000"], ["hard", "🔥 Hard", "₵1,400"]] as const).map(([d, label, cash]) => (
                  <button key={d} onClick={() => { setDifficulty(d); sfx.click(); }} disabled={!ready} className={`btn-juicy rounded-xl px-2 py-2 text-xs font-bold border ${difficulty === d ? "bg-emerald-400/25 border-emerald-400" : "bg-black/30 border-white/10"} disabled:cursor-wait`}>
                    {label}<div className="text-white/50 font-normal">{cash} start</div>
                  </button>
                ))}
              </div>
              <button onClick={() => startNew(mode, difficulty, name.trim() || "Farmer")} disabled={!ready} aria-busy={!ready}
                className={`mt-5 w-full rounded-2xl py-4 text-xl font-black text-black ${ready ? "btn-juicy anim-glow bg-gradient-to-r from-amber-400 via-orange-400 to-amber-400" : "cursor-wait bg-amber-400/40"}`}>
                {ready ? "▶ START FARMING" : "⏳ LOADING…"}
              </button>
              <div className="mt-2 flex gap-2">
                <button onClick={() => { if (!quickContinue()) setShowHelp(true); }} disabled={!ready} className="btn-juicy flex-1 rounded-xl bg-white/10 py-2.5 text-sm font-bold disabled:cursor-wait">⚡ Quick Continue</button>
                <button onClick={() => setShowHelp(!showHelp)} disabled={!ready} className="btn-juicy flex-1 rounded-xl bg-white/10 py-2.5 text-sm font-bold disabled:cursor-wait">❓ How to Play</button>
              </div>
              {showHelp && (
                <div className="anim-pop mt-3 rounded-2xl bg-black/40 border border-white/10 p-4 text-sm text-white/75 space-y-1.5">
                  <p>🌽 <b className="text-white">Harvest glowing crops</b> with <b className="text-amber-300">E / Space</b> or tap ⚡</p>
                  <p>🌱 Clear grass → till → plant seeds → water → harvest → <b className="text-white">sell at market (Q)</b></p>
                  <p>💧 Dry crops stall — water them! 🧪 Fertilize poor soil, clear weeds & pests.</p>
                  <p>🐄 Buy animals, feed them daily, sell eggs/milk/meat for steady income.</p>
                  <p>😴 <b className="text-white">Sleep (H)</b> to advance days. Crops grow while time flows — use 2x/3x speed!</p>
                  <p>📊 Buy low, sell high. Storms & drought move prices. Export via Accra for ×1.35!</p>
                  <p>🏆 Finish missions, grow net worth to <b className="text-amber-300">₵60,000</b> and become a legend!</p>
                  <p className="text-white/50">📱 Mobile: left stick to move, ⚡ button to work, tap a plot to walk there.</p>
                </div>
              )}
              {saves.length > 0 && (
                <div className="mt-4">
                  <div className="text-xs font-bold text-white/60 tracking-wide mb-1.5">💾 SAVED FARMS</div>
                  <div className="space-y-1.5">
                    {saves.map((sv) => (
                      <button key={sv.id} onClick={() => continueSave(sv.id)} className="btn-juicy w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 flex items-center gap-2 text-left">
                        <span className="text-xl">🚜</span>
                        <span className="flex-1 text-sm font-bold">{sv.playerName} <span className="text-white/40 font-normal">· Day {sv.day} · {sv.mode}</span></span>
                        <span className="text-xs text-emerald-300 font-bold">{fmtGHS(sv.cash)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* high scores */}
            <div className="anim-slide-up rounded-3xl border border-amber-400/25 p-4 sm:p-6" style={{ background: "rgba(0,0,0,0.35)", animationDelay: "0.1s" }}>
              <h2 className="text-lg font-black text-amber-300">🏆 HALL OF FAME</h2>
              <p className="text-[11px] text-white/45 mb-3">Top tycoons across all farms</p>
              {scores.length === 0 && <div className="rounded-xl bg-white/5 p-4 text-center text-sm text-white/40">No legends yet — be the first! 🌟</div>}
              <div className="space-y-1.5">
                {scores.slice(0, 10).map((sc, i) => (
                  <div key={sc.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${i === 0 ? "bg-amber-400/20 ring-1 ring-amber-400/50" : "bg-white/5"}`}>
                    <span className="text-lg w-7">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{sc.playerName}</div>
                      <div className="text-[10px] text-white/45">Day {sc.day} · {sc.mode} · {fmtGHS(sc.netWorth)}</div>
                    </div>
                    <div className="text-sm font-black text-amber-300">{sc.score.toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-2xl bg-white/5 p-3 text-[11px] text-white/55 leading-relaxed">
                <b className="text-white/80">🇬🇭 Real Ghanaian farming:</b> maize, cassava, cocoa, harmattan winds, rainy seasons, Kumasi markets & Accra exports. Prices react to weather, seasons & rival farmers!
              </div>
            </div>
          </div>
          <p className="mt-6 text-center text-[11px] text-white/30">African Farming Tycoon · runs smooth at 60fps · keyboard + touch · progress autosaves</p>
        </div>
      </div>
    );
  }

  // ================= GAME =================
  if (!s) return <div className="grid h-screen place-items-center">Loading farm… 🌱</div>;
  const wx = WEATHER[s.weather];
  const nw = netWorth(s);
  const score = empireScore(s);
  const pid = nearestPlot(s);
  const zone = nearZone(s);
  const ctx = pid >= 0 ? contextFor(s, s.plots[pid]) : null;
  const dayPct = Math.round(s.t * 100);
  const hint = s.harvests === 0 ? "🌽 Walk onto the GLOWING maize & press E (or tap ⚡) to harvest!" :
    s.plots.filter((p) => p.stage === "planted").length < 2 ? "🌱 Clear grass → plant seeds → water. Seeds in Shop (B)!" :
    s.soldKg < 1 ? "💰 Harvest ripe crops (✨) then SELL at the market (Q)!" :
    s.day <= 2 && s.workers === 0 ? "😴 Press H to sleep & grow crops. Time = money!" : null;
  void CROPS;

  const tabs: { id: Tab; icon: string; label: string }[] = [
    { id: "farm", icon: "🌾", label: "Farm" },
    { id: "shop", icon: "🛒", label: "Shop" },
    { id: "market", icon: "💰", label: "Market" },
    { id: "animals", icon: "🐄", label: "Animals" },
    { id: "finance", icon: "📊", label: "Money" },
    { id: "missions", icon: "🏆", label: "Goals" },
  ];

  return (
    <div className="flex h-full min-h-screen max-h-screen flex-col overflow-hidden bg-[#0d150d]">
      <div className="kente-bar h-1.5 w-full shrink-0" />
      {clientError && <ErrorBar message={clientError} onDismiss={() => setClientError(null)} />}
      {/* ===== HUD ===== */}
      <header className="shrink-0 border-b border-white/10 bg-black/50 backdrop-blur px-2 sm:px-3 py-1.5">
        <div className="flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto panel-scroll">
          <button onClick={() => { s.paused = true; setShowPause(true); try { localStorage.setItem(AUTOSAVE_KEY, serialize(s)); } catch { /* noop */ } }} className="btn-juicy text-xl" title="Menu">🚜</button>
          <div className="shrink-0 rounded-lg bg-emerald-500/20 px-2 py-0.5 ring-1 ring-emerald-400/40">
            <span className="text-sm sm:text-base font-black text-emerald-300">{fmtGHS(s.cash)}</span>
            {s.loan > 0 && <span className="ml-1 text-[10px] text-red-300 font-bold">−{fmtGHS(s.loan)}</span>}
          </div>
          <div className="shrink-0 rounded-lg bg-white/8 px-2 py-0.5 text-center min-w-[86px]" title={`Day progress ${dayPct}%`}>
            <div className="text-[11px] font-black leading-none">📅 Day {s.day}{s.mode === "challenge" ? `/${s.challengeDays}` : ""}</div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-black/50 overflow-hidden"><div className="h-full bg-gradient-to-r from-amber-300 to-orange-500" style={{ width: `${dayPct}%` }} /></div>
          </div>
          <div className="shrink-0 rounded-lg bg-white/8 px-2 py-1 text-center" title={`${wx.name}: ${wx.desc}`}>
            <span className="text-lg leading-none">{wx.icon}</span>
            <span className="ml-1 text-[11px] font-bold hidden sm:inline">{wx.name}</span>
          </div>
          <div className="shrink-0 rounded-lg bg-amber-400/15 px-2 py-1 ring-1 ring-amber-400/30" title={`Net worth ${fmtGHS(nw)}`}>
            <span className="text-[11px] font-black text-amber-300">⭐{score.toLocaleString()}</span>
          </div>
          <div className="shrink-0 hidden md:flex items-center gap-1 rounded-lg bg-white/8 px-2 py-1" title={`Energy ${Math.round(s.energy)}%`}>
            <span className="text-xs">⚡</span>
            <div className="h-2 w-16 rounded-full bg-black/50 overflow-hidden"><div className={`h-full ${s.energy < 25 ? "bg-red-400" : "bg-yellow-300"}`} style={{ width: `${s.energy}%` }} /></div>
          </div>
          <div className="flex-1" />
          <div className="shrink-0 flex rounded-lg overflow-hidden ring-1 ring-white/15">
            {[1, 2, 3].map((n) => (
              <button key={n} onClick={() => api.setSpeed(n)} className={`btn-juicy px-2.5 py-1 text-xs font-black ${s.speed === n && !s.paused ? "bg-amber-400 text-black" : "bg-white/10"}`}>{n}x</button>
            ))}
          </div>
          {has3D && (
            <button onClick={toggleView} className={`btn-juicy shrink-0 rounded-lg px-2 py-1 text-[11px] font-black ${threeD ? "bg-emerald-500/70" : "bg-white/10"}`} title="Switch between 3D and 2D view">
              {threeD ? "🧊 3D" : "🗺️ 2D"}
            </button>
          )}
          <button onClick={toggleMute} className="btn-juicy shrink-0 rounded-lg bg-white/10 px-2 py-1" title="Sound">{muted ? "🔇" : "🔊"}</button>
          <button onClick={() => { s.paused = !s.paused; setShowPause(s.paused); }} className="btn-juicy shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-black">{s.paused ? "▶" : "⏸"}</button>
        </div>
      </header>

      {/* ===== MAIN ===== */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* canvas */}
        <div className="relative min-h-0 flex-1 p-1.5 sm:p-2" style={{ minHeight: "38vh" }}>
          <div className="relative h-full w-full overflow-hidden rounded-2xl ring-1 ring-white/15 shadow-2xl">
            <canvas key={threeD ? "view-3d" : "view-2d"} ref={canvasRef} className="game-canvas" onPointerDown={onCanvasTap} />
            {/* context bar */}
            <div className="pointer-events-none absolute left-2 right-2 top-2 flex items-start justify-between gap-2">
              <div className="anim-slide-up max-w-[70%] rounded-xl bg-black/60 px-3 py-1.5 backdrop-blur ring-1 ring-white/15">
                {zone === "house" ? <div className="text-xs sm:text-sm font-bold">🏠 Farmhouse — <span className="text-indigo-300">press E to SLEEP to next day</span></div>
                  : zone === "stall" ? <div className="text-xs sm:text-sm font-bold">🏪 Market — <span className="text-emerald-300">press E to SELL harvest</span></div>
                    : zone === "pen" ? <div className="text-xs sm:text-sm font-bold">🐄 Pen — <span className="text-amber-300">open Animals tab to manage</span></div>
                      : zone === "well" ? <div className="text-xs sm:text-sm font-bold">💧 Well — <span className="text-sky-300">press E to drink (+30⚡)</span></div>
                        : ctx ? <div className="text-xs sm:text-sm font-bold">{ctx.canDo ? "✨" : "🌱"} {ctx.label} <span className="text-white/60 font-normal hidden sm:inline">· {ctx.detail}</span> <span className="text-amber-300">{ctx.cost}</span></div>
                          : <div className="text-xs sm:text-sm text-white/60">Walk to a glowing plot to farm…</div>}
              </div>
              {s.mode === "challenge" && (
                <div className="shrink-0 rounded-xl bg-red-500/70 px-3 py-1.5 text-xs font-black backdrop-blur">⏱️ {Math.max(0, s.challengeDays - s.day + 1)}d left · Goal ₵12k</div>
              )}
            </div>
            {/* banner */}
            {banner && <div className="anim-pop pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-2xl bg-black/70 px-5 py-2 text-sm sm:text-base font-black text-amber-300 ring-1 ring-amber-400/50 whitespace-nowrap">{banner}</div>}
            {toast && <div className="anim-pop pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 rounded-2xl bg-red-500/85 px-5 py-2 text-sm font-bold whitespace-nowrap">{toast}</div>}
            {saveMsg && <div className="anim-pop pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 rounded-xl bg-emerald-500/90 px-4 py-1.5 text-sm font-bold">{saveMsg}</div>}
            {hint && (
              <div className="absolute bottom-20 sm:bottom-24 left-1/2 -translate-x-1/2 w-max max-w-[92%] rounded-2xl bg-amber-400 px-4 py-2 text-center text-xs sm:text-sm font-black text-black shadow-xl anim-bounce-soft">{hint}</div>
            )}
            {/* touch controls */}
            <Joystick onMove={(x, y) => { joyRef.current = { x, y }; }} />
            <div className="absolute bottom-3 right-3 flex flex-col gap-2">
              <button onPointerDown={(e) => { e.preventDefault(); interact(); }} className="btn-juicy anim-glow h-16 w-16 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-2xl font-black text-black shadow-xl">⚡</button>
              <div className="flex gap-2 justify-end">
                <button onPointerDown={(e) => { e.preventDefault(); api.sleep(); }} className="btn-juicy h-11 w-11 rounded-full bg-indigo-500/90 text-lg" title="Sleep">😴</button>
                <button onPointerDown={(e) => { e.preventDefault(); api.sellAll(); }} className="btn-juicy h-11 w-11 rounded-full bg-emerald-500/90 text-lg" title="Sell">💰</button>
              </div>
            </div>
            {/* forecast strip */}
            <div className="absolute bottom-3 left-3 hidden sm:flex gap-1 rounded-xl bg-black/55 px-2 py-1.5 backdrop-blur ring-1 ring-white/10">
              {s.forecast.map((f, i) => (
                <div key={i} className="text-center px-1.5" title={WEATHER[f].name}><div className="text-[9px] text-white/45">D{s.day + i + 1}</div><div className="text-lg leading-none">{WEATHER[f].icon}</div></div>
              ))}
            </div>
          </div>
        </div>

        {/* side panel */}
        <aside className="flex min-h-0 w-full flex-col border-t border-white/10 bg-black/60 backdrop-blur lg:w-[384px] lg:border-l lg:border-t-0" style={{ maxHeight: "44vh" }}>
          <div className="grid shrink-0 grid-cols-6 gap-1 p-1.5 lg:max-h-none">
            {tabs.map((t) => (
              <button key={t.id} onClick={() => { setTab(t.id); sfx.click(); }} className={`btn-juicy rounded-xl py-1.5 text-center ${tab === t.id ? "bg-amber-400/25 ring-1 ring-amber-400" : "bg-white/5"}`}>
                <div className="text-lg leading-none">{t.icon}</div>
                <div className="text-[10px] font-bold">{t.label}</div>
              </button>
            ))}
          </div>
          <div className="panel-scroll min-h-0 flex-1 overflow-y-auto p-2.5 pt-1">
            {tab === "farm" && <FarmPanel s={s} api={api} onAction={interact} />}
            {tab === "shop" && <ShopPanel s={s} api={api} />}
            {tab === "market" && <MarketPanel s={s} api={api} />}
            {tab === "animals" && <AnimalsPanel s={s} api={api} />}
            {tab === "finance" && <FinancePanel s={s} api={api} />}
            {tab === "missions" && <MissionsPanel s={s} />}
          </div>
        </aside>
      </div>

      {/* ===== PAUSE ===== */}
      {showPause && !s.gameOver && (
        <Overlay>
          <div className="anim-pop w-[min(92vw,420px)] rounded-3xl border border-white/15 bg-[#14201a] p-6 text-center shadow-2xl">
            <div className="text-5xl">⏸️</div>
            <h2 className="title-font mt-1 text-3xl text-amber-300">PAUSED</h2>
            <p className="text-xs text-white/50">Day {s.day} · {fmtGHS(nw)} net worth · Score {score.toLocaleString()}</p>
            <div className="mt-4 space-y-2">
              <button onClick={() => { s.paused = false; setShowPause(false); sfx.click(); }} className="btn-juicy w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 font-black text-black">▶ RESUME</button>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={api.save} className="btn-juicy rounded-xl bg-sky-500/80 py-2.5 text-sm font-bold">💾 Save</button>
                <button onClick={toggleMute} className="btn-juicy rounded-xl bg-white/10 py-2.5 text-sm font-bold">{muted ? "🔇 Unmute" : "🔊 Mute"}</button>
              </div>
              <button onClick={() => { try { localStorage.setItem(AUTOSAVE_KEY, serialize(s)); } catch { /* noop */ } setScreen("menu"); sfx.click(); }} className="btn-juicy w-full rounded-xl bg-white/10 py-2.5 text-sm font-bold">🚪 Save & Quit to Menu</button>
            </div>
            <div className="mt-3 text-[11px] text-white/40">WASD move · E work · H sleep · Q sell · 1/2/3 speed</div>
          </div>
        </Overlay>
      )}

      {/* ===== GAME OVER ===== */}
      {s.gameOver && (
        <Overlay>
          <div className="anim-pop max-h-[92vh] w-[min(94vw,520px)] overflow-y-auto panel-scroll rounded-3xl border border-amber-400/30 bg-[#14201a] p-6 text-center shadow-2xl">
            <div className="text-6xl anim-bounce-soft">{s.gameOver.win ? "👑" : "🌧️"}</div>
            <h2 className={`title-font mt-1 text-4xl ${s.gameOver.win ? "text-amber-300" : "text-white/80"}`}>{s.gameOver.win ? "VICTORY!" : "GAME OVER"}</h2>
            <p className="mt-1 text-sm text-white/65">{s.gameOver.reason}</p>
            <div className="mt-3 rounded-2xl bg-black/40 p-3 ring-1 ring-white/10">
              <div className="text-[11px] font-bold text-white/50">FINAL EMPIRE SCORE</div>
              <div className="text-4xl font-black text-amber-300">{score.toLocaleString()}</div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                <div className="rounded-lg bg-white/5 p-1.5">💰<br /><b>{fmtGHS(nw)}</b><br /><span className="text-white/40">worth</span></div>
                <div className="rounded-lg bg-white/5 p-1.5">📅<br /><b>{s.day}</b><br /><span className="text-white/40">days</span></div>
                <div className="rounded-lg bg-white/5 p-1.5">🌾<br /><b>{Math.round(s.harvestedKg)}kg</b><br /><span className="text-white/40">grown</span></div>
                <div className="rounded-lg bg-white/5 p-1.5">🏆<br /><b>{s.missionsDone.length}</b><br /><span className="text-white/40">goals</span></div>
              </div>
            </div>
            {scores.length > 0 && (
              <div className="mt-3 text-left">
                <div className="text-xs font-black text-amber-300 mb-1.5">🏆 HALL OF FAME</div>
                <div className="space-y-1 max-h-36 overflow-y-auto panel-scroll">
                  {scores.slice(0, 5).map((sc, i) => (
                    <div key={sc.id} className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1 text-xs">
                      <span>{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`}</span>
                      <span className="flex-1 font-bold truncate">{sc.playerName}</span>
                      <span className="font-black text-amber-300">{sc.score.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 space-y-2">
              <button onClick={() => startNew(s.mode, s.difficulty, s.playerName)} className="btn-juicy anim-glow w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 font-black text-black">↻ INSTANT RESTART</button>
              <div className="grid grid-cols-2 gap-2">
                {s.gameOver.win && <button onClick={() => { s.gameOver = null; s.continued = true; checkMissions(s, []); submittedRef.current = true; bump(); }} className="btn-juicy rounded-xl bg-emerald-500/80 py-2.5 text-sm font-bold">🌱 Keep Playing</button>}
                <button onClick={() => setScreen("menu")} className={`btn-juicy rounded-xl bg-white/10 py-2.5 text-sm font-bold ${s.gameOver.win ? "" : "col-span-2"}`}>🚪 Main Menu</button>
              </div>
            </div>
          </div>
        </Overlay>
      )}
    </div>
  );
}

function ErrorBar({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div className="fixed inset-x-3 bottom-3 z-[60] rounded-xl border border-red-400/60 bg-[#2a0f10]/95 px-3 py-2 text-red-100 shadow-2xl backdrop-blur">
      <div className="flex items-start gap-2">
        <span className="text-base leading-none">⚠️</span>
        <div className="min-w-0 flex-1">
          <b className="text-xs">Something went wrong</b>
          <div className="mt-0.5 break-words text-[11px] leading-snug text-red-200/90">{message}</div>
        </div>
        <button onClick={() => window.location.reload()} className="btn-juicy shrink-0 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-bold">Reload</button>
        <button onClick={onDismiss} className="btn-juicy shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold" aria-label="Dismiss">✕</button>
      </div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">{children}</div>;
}

function Joystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activeRef = useRef<number | null>(null);

  const setFromEvent = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (clientX - cx) / (r.width / 2);
    let dy = (clientY - cy) / (r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    setKnob({ x: dx * 34, y: dy * 34 });
    onMove(dx, dy);
  };

  return (
    <div
      ref={baseRef}
      className="joy-base absolute bottom-3 left-3 h-28 w-28 rounded-full sm:h-32 sm:w-32"
      style={{ touchAction: "none" }}
      onPointerDown={(e) => { activeRef.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); setFromEvent(e.clientX, e.clientY); }}
      onPointerMove={(e) => { if (activeRef.current === e.pointerId) setFromEvent(e.clientX, e.clientY); }}
      onPointerUp={(e) => { if (activeRef.current === e.pointerId) { activeRef.current = null; setKnob({ x: 0, y: 0 }); onMove(0, 0); } }}
      onPointerCancel={() => { activeRef.current = null; setKnob({ x: 0, y: 0 }); onMove(0, 0); }}
    >
      <div className="joy-knob absolute left-1/2 top-1/2 h-14 w-14 rounded-full" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  );
}
