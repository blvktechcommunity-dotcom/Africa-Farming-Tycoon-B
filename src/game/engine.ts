// ============================================================
// AFRICAN FARMING TYCOON — Simulation Engine
// Complete farming lifecycle, economy, weather, AI farmers
// ============================================================
import { CROPS, LIVESTOCK, EQUIPMENT, REGIONS, BUYERS, MISSIONS, WEATHER, DAY_LENGTH_SEC, START_CASH, cropById, livestockById, type WeatherKind } from "./data";

export const COLS = 6;
export const ROWS = 4;
export const WORLD_W = 1120;
export const WORLD_H = 720;

export function plotRect(i: number) {
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  return { x: 70 + col * 138, y: 215 + row * 104, w: 122, h: 88 };
}
export const HOUSE = { x: 880, y: 60, w: 170, h: 120 };
export const STALL = { x: 90, y: 55, w: 190, h: 120 };
export const PEN = { x: 830, y: 505, w: 230, h: 165 };
export const WELL = { x: 660, y: 70, w: 90, h: 90 };

export interface PlotState {
  id: number;
  stage: "grass" | "tilled" | "planted";
  cropId: string | null;
  growth: number;
  water: number;
  fertility: number;
  weeds: number;
  pests: number;
  health: number;
  plantedDay: number;
}

export interface AnimalState {
  uid: number;
  type: string;
  age: number;
  health: number;
  fed: number; // 0-100
}

export interface Fx {
  kind: "particles" | "float" | "shake" | "sound";
  x?: number;
  y?: number;
  text?: string;
  color?: string;
  ptype?: "leaf" | "coin" | "water" | "spark" | "puff" | "heart" | "skull";
  count?: number;
  power?: number;
  sound?: string;
}

export interface GameState {
  playerName: string;
  mode: "career" | "challenge" | "sandbox";
  difficulty: "easy" | "normal" | "hard";
  day: number;
  t: number; // 0..1 day progress
  speed: number;
  paused: boolean;
  cash: number;
  loan: number;
  plots: PlotState[];
  seeds: Record<string, number>;
  produce: Record<string, number>;
  eggs: number;
  milk: number;
  animals: AnimalState[];
  equipment: string[];
  workers: number;
  region: string;
  unlockedRegions: string[];
  weather: WeatherKind;
  futureWeather: WeatherKind[]; // true upcoming
  forecast: WeatherKind[]; // displayed (sometimes wrong)
  prices: Record<string, number>;
  priceHistory: Record<string, number[]>;
  earned: number;
  spent: number;
  harvestedKg: number;
  harvests: number;
  soldKg: number;
  missionsDone: string[];
  aiFarmers: { name: string; worth: number }[];
  energy: number;
  px: number;
  py: number;
  inputX: number;
  inputY: number;
  sprint: boolean;
  selectedSeed: string;
  buyer: string;
  challengeDays: number;
  gameOver: { win: boolean; reason: string } | null;
  continued: boolean;
  events: string[];
  feed: number;
  fertilizer: number;
  uid: number;
  timePlayed: number;
  lastHour: number;
  toast: string | null;
  justSlept: boolean;
  tutorialStep: number;
}

let seedCounter = 1;

export function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}
export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}
export function has(s: GameState, id: string) {
  return s.equipment.includes(id);
}

function regionDef(s: GameState) {
  return REGIONS.find((r) => r.id === s.region) ?? REGIONS[0];
}

export function createGame(opts: { playerName: string; mode: GameState["mode"]; difficulty: GameState["difficulty"] }): GameState {
  const diffMult = opts.difficulty === "easy" ? 1.5 : opts.difficulty === "hard" ? 0.7 : 1;
  const startCash = opts.mode === "sandbox" ? 15000 : Math.round(START_CASH * diffMult);
  const plots: PlotState[] = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    plots.push({
      id: i, stage: "grass", cropId: null, growth: 0,
      water: rand(30, 55), fertility: rand(55, 75), weeds: rand(5, 30), pests: 0, health: 100, plantedDay: 0,
    });
  }
  // Starter setup: 2 ready-to-harvest maize (instant fun!), 1 tilled, rest grass.
  const setup = (id: number, stage: PlotState["stage"], crop: string | null, growth: number) => {
    const p = plots[id];
    p.stage = stage; p.cropId = crop; p.growth = growth;
    p.water = 65; p.fertility = 70; p.weeds = 5; p.pests = 0; p.health = 100; p.plantedDay = 1;
  };
  setup(7, "planted", "maize", 100);
  setup(8, "planted", "maize", 100);
  setup(9, "tilled", null, 0);
  setup(13, "planted", "tomato", 55);
  setup(14, "tilled", null, 0);

  const prices: Record<string, number> = {};
  const priceHistory: Record<string, number[]> = {};
  for (const c of CROPS) {
    prices[c.id] = c.basePrice;
    priceHistory[c.id] = [c.basePrice];
  }
  const w0 = pickWeather(1, 0);
  const future = [pickWeather(2, 0), pickWeather(3, 0), pickWeather(4, 0)];
  const forecast = future.map((w) => (Math.random() < 0.8 ? w : randomWeather()));

  return {
    playerName: opts.playerName || "Farmer",
    mode: opts.mode, difficulty: opts.difficulty,
    day: 1, t: 0.25, speed: 1, paused: false,
    cash: startCash, loan: 0,
    plots,
    seeds: { maize: 4, tomato: 3, cowpea: 2, okra: 2 },
    produce: {},
    eggs: 0, milk: 0,
    animals: [{ uid: seedCounter++, type: "chicken", age: 2, health: 90, fed: 80 }],
    equipment: [],
    workers: 0,
    region: "ashanti",
    unlockedRegions: ["ashanti"],
    weather: w0, futureWeather: future, forecast,
    prices, priceHistory,
    earned: 0, spent: 0, harvestedKg: 0, harvests: 0, soldKg: 0,
    missionsDone: [],
    aiFarmers: [
      { name: "Ama (Kumasi)", worth: 2600 },
      { name: "Kwame (Tamale)", worth: 3100 },
      { name: "Efua (Ho)", worth: 2200 },
    ],
    energy: 100,
    px: 560, py: 620, inputX: 0, inputY: 0, sprint: false,
    selectedSeed: "maize",
    buyer: "kumasi",
    challengeDays: opts.mode === "challenge" ? 12 : 0,
    gameOver: null, continued: false,
    events: [`🌅 Day 1 — Welcome to ${opts.playerName || "Farmer"}'s farm! Harvest the golden maize!`],
    feed: 20, fertilizer: 3, uid: 100,
    timePlayed: 0, lastHour: 3, toast: null, justSlept: false, tutorialStep: 0,
  };
}

function randomWeather(): WeatherKind {
  const keys = Object.keys(WEATHER) as WeatherKind[];
  return keys[Math.floor(Math.random() * keys.length)];
}

function pickWeather(day: number, rainBonus: number): WeatherKind {
  // Ghana: rainy peaks around day-cycle; harmattan/dry spells periodic
  const cycle = day % 16;
  let rainy = 0.28 + rainBonus;
  if (cycle >= 3 && cycle <= 7) rainy += 0.25; // major rains
  if (cycle >= 11 && cycle <= 13) rainy += 0.15; // minor rains
  if (cycle === 15) rainy -= 0.2; // dry spell
  const r = Math.random();
  if (r < rainy * 0.45) return "light_rain";
  if (r < rainy * 0.62) return "heavy_rain";
  if (r < rainy * 0.68) return "storm";
  if (r < rainy + 0.28) return "sunny";
  if (r < rainy + 0.48) return "cloudy";
  if (r < rainy + 0.56) return "harmattan";
  if (r < rainy + 0.62) return "heatwave";
  if (r < rainy + 0.66) return "drought";
  return "sunny";
}

// ---------- Economy ----------
export function netWorth(s: GameState): number {
  let v = s.cash - s.loan;
  for (const [id, kg] of Object.entries(s.produce)) v += kg * (s.prices[id] ?? 0);
  v += s.eggs * 3.5 + s.milk * 8;
  for (const a of s.animals) v += livestockById(a.type).sellPrice * 0.7;
  for (const e of s.equipment) v += (EQUIPMENT.find((x) => x.id === e)?.cost ?? 0) * 0.6;
  v += s.unlockedRegions.length * 1500;
  v += s.workers * 200;
  return Math.round(v);
}

export function empireScore(s: GameState): number {
  return Math.max(0, Math.round(netWorth(s) + s.day * 25 + s.harvests * 40 + s.missionsDone.length * 600 + s.soldKg * 2));
}

function buyerMult(s: GameState): number {
  const b = BUYERS.find((x) => x.id === s.buyer) ?? BUYERS[1];
  let m = b.mult;
  if (has(s, "bicycle")) m += 0.06;
  if (has(s, "motor")) m += 0.12;
  if (has(s, "trike")) m += 0.2;
  m += regionDef(s).priceBonus;
  return m;
}

export function sellPriceOf(s: GameState, cropId: string): number {
  return Math.max(0.5, (s.prices[cropId] ?? 5) * buyerMult(s));
}

function updatePrices(s: GameState) {
  const wx = WEATHER[s.weather];
  for (const c of CROPS) {
    const base = c.basePrice;
    // AI farmer supply pressure
    const aiSupply = s.aiFarmers.reduce((a, f) => a + f.worth, 0) / 30000;
    const season = 1 + 0.22 * Math.sin((s.day / 5 + CROPS.indexOf(c)) * 1.1);
    let shock = 1;
    if (s.weather === "drought" || s.weather === "heatwave") shock = 1.25; // scarcity
    if (s.weather === "heavy_rain" || s.weather === "storm") shock = 0.88; // glut/access issues
    if (wx.waterDelta > 4 && c.waterNeed > 55) shock *= 0.95;
    const walk = rand(0.9, 1.1);
    const target = base * season * shock * walk * (1 - Math.min(0.25, aiSupply * 0.05));
    const prev = s.prices[c.id] ?? base;
    // mean-revert to base band to prevent exploits
    let next = prev * 0.55 + target * 0.45;
    next = clamp(next, base * 0.45, base * 2.6);
    s.prices[c.id] = Math.round(next * 100) / 100;
    const h = s.priceHistory[c.id] ?? [];
    h.push(s.prices[c.id]);
    if (h.length > 24) h.shift();
    s.priceHistory[c.id] = h;
  }
}

// ---------- Yield model ----------
// Final = Base × Soil × Water × Weather × Health × Management × Bonus
export function estimateYield(s: GameState, p: PlotState): number {
  if (!p.cropId) return 0;
  const c = cropById(p.cropId);
  const soilF = 0.5 + p.fertility / 130;
  const w = p.water;
  const waterF = w < 15 ? 0.35 : w < 35 ? 0.7 + (w - 15) / 66 : w <= 80 ? 1.0 : w <= 95 ? 0.85 : 0.6;
  const wxF = WEATHER[s.weather].growthMult;
  const healthF = 0.4 + (p.health / 100) * 0.6;
  const mgmtF = (1 - (p.weeds / 100) * 0.4) * (1 - (p.pests / 100) * 0.45);
  let bonus = 1;
  if (has(s, "tractor")) bonus += 0.15;
  if (s.region === "volta" && (c.id === "rice" || c.id === "plantain")) bonus += 0.2;
  if (s.region === "northern" && (c.id === "groundnut" || c.id === "cowpea" || c.id === "millet")) bonus += 0.2;
  const maturity = clamp(p.growth / 100, 0, 1);
  const v = c.baseYield * soilF * waterF * wxF * healthF * mgmtF * bonus * (0.25 + 0.75 * maturity);
  return Math.max(0, Math.round(v * 10) / 10);
}

// ---------- Context action ----------
export interface PlotCtx {
  label: string;
  detail: string;
  cost: string;
  canDo: boolean;
  action: string;
}

export function contextFor(s: GameState, p: PlotState): PlotCtx {
  const c = (id: string) => cropById(id);
  if (p.stage === "grass") return { label: "Clear land", detail: "Slash weeds, prepare the plot", cost: "⚡4", canDo: s.energy >= 4, action: "clear" };
  if (p.stage === "tilled") {
    const seeds = s.seeds[s.selectedSeed] ?? 0;
    const cd = c(s.selectedSeed);
    if (seeds <= 0) return { label: `No ${cd.name} seeds!`, detail: "Buy seeds in Shop (or press B)", cost: `${cd.icon} 0`, canDo: false, action: "noseed" };
    return { label: `Plant ${cd.name}`, detail: `${cd.icon} ${cd.growthDays}d · ~${cd.baseYield}kg`, cost: "⚡4", canDo: s.energy >= 4, action: "plant" };
  }
  // planted
  if (p.growth >= 100) {
    const y = estimateYield(s, p);
    return { label: `Harvest ${c(p.cropId!).name}`, detail: `Yield ~${y}kg`, cost: "⚡5", canDo: s.energy >= 5, action: "harvest" };
  }
  if (p.water < 30) return { label: "Water crop", detail: `Moisture ${Math.round(p.water)}% — thirsty!`, cost: "⚡3", canDo: s.energy >= 3, action: "water" };
  if (p.weeds > 45) return { label: "Remove weeds", detail: `Weeds ${Math.round(p.weeds)}% choking growth`, cost: "⚡4", canDo: s.energy >= 4, action: "weed" };
  if (p.pests > 35) return { label: "Spray pests", detail: `Pests ${Math.round(p.pests)}% eating leaves`, cost: "⚡3", canDo: s.energy >= 3, action: "spray" };
  if (p.fertility < 35 && s.fertilizer > 0) return { label: "Apply fertilizer", detail: `Fertility ${Math.round(p.fertility)}% · 🧪×${s.fertilizer}`, cost: "⚡2", canDo: s.energy >= 2, action: "fertilize" };
  if (p.water < 60) return { label: "Water crop", detail: `Moisture ${Math.round(p.water)}%`, cost: "⚡3", canDo: s.energy >= 3, action: "water" };
  const cd = c(p.cropId!);
  return { label: `${cd.name} growing…`, detail: `${Math.round(p.growth)}% · HP ${Math.round(p.health)}%`, cost: "", canDo: false, action: "wait" };
}

export function nearestPlot(s: GameState): number {
  let best = -1;
  let bd = 1e9;
  for (const p of s.plots) {
    const r = plotRect(p.id);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const d = Math.hypot(s.px - cx, s.py - cy);
    if (d < bd) { bd = d; best = p.id; }
  }
  return bd < 105 ? best : -1;
}

export function nearZone(s: GameState): "house" | "stall" | "pen" | "well" | null {
  const inR = (r: { x: number; y: number; w: number; h: number }, pad: number) =>
    s.px > r.x - pad && s.px < r.x + r.w + pad && s.py > r.y - pad && s.py < r.y + r.h + pad;
  if (inR(HOUSE, 30)) return "house";
  if (inR(STALL, 30)) return "stall";
  if (inR(PEN, 30)) return "pen";
  if (inR(WELL, 25)) return "well";
  return null;
}

// ---------- Actions ----------
export function doPlotAction(s: GameState, plotId: number): Fx[] {
  const fx: Fx[] = [];
  const p = s.plots[plotId];
  if (!p) return fx;
  const ctx = contextFor(s, p);
  if (!ctx.canDo) {
    if (ctx.action === "noseed") { s.toast = `No ${cropById(s.selectedSeed).name} seeds — open Shop!`; fx.push({ kind: "sound", sound: "error" }); }
    return fx;
  }
  const r = plotRect(p.id);
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const use = (e: number) => { s.energy = clamp(s.energy - e, 0, 100); };

  switch (ctx.action) {
    case "clear": {
      use(4); p.stage = "tilled"; p.weeds = 0;
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "leaf", count: 14 });
      fx.push({ kind: "float", x: cx, y: cy - 20, text: "Tilled! ✓", color: "#ffd43b" });
      fx.push({ kind: "sound", sound: "till" });
      break;
    }
    case "plant": {
      use(4);
      s.seeds[s.selectedSeed]--;
      p.stage = "planted"; p.cropId = s.selectedSeed; p.growth = 0; p.plantedDay = s.day; p.health = 100;
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "leaf", count: 10 });
      fx.push({ kind: "float", x: cx, y: cy - 20, text: `${cropById(s.selectedSeed).icon} Planted!`, color: "#95d5b2" });
      fx.push({ kind: "sound", sound: "plant" });
      break;
    }
    case "water": {
      use(3);
      const amt = has(s, "can2") ? 70 : 45;
      p.water = clamp(p.water + amt, 0, 100);
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "water", count: 16 });
      fx.push({ kind: "float", x: cx, y: cy - 20, text: `💧 +${amt}`, color: "#74c0fc" });
      fx.push({ kind: "sound", sound: "water" });
      break;
    }
    case "weed": {
      use(4); p.weeds = 0;
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "leaf", count: 12 });
      fx.push({ kind: "float", x: cx, y: cy - 20, text: "Weeded! ✓", color: "#ffd43b" });
      fx.push({ kind: "sound", sound: "till" });
      break;
    }
    case "spray": {
      use(3); p.pests = 0;
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "puff", count: 12 });
      fx.push({ kind: "float", x: cx, y: cy - 20, text: "Pests cleared! ✓", color: "#e599f7" });
      fx.push({ kind: "sound", sound: "water" });
      break;
    }
    case "fertilize": {
      use(2); s.fertilizer--; p.fertility = clamp(p.fertility + 45, 0, 100);
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "spark", count: 12 });
      fx.push({ kind: "float", x: cx, y: cy - 20, text: "🧪 +45 fertility", color: "#ffe066" });
      fx.push({ kind: "sound", sound: "plant" });
      break;
    }
    case "harvest": {
      use(5);
      const y = estimateYield(s, p);
      const cid = p.cropId!;
      s.produce[cid] = Math.round(((s.produce[cid] ?? 0) + y) * 10) / 10;
      s.harvestedKg += y; s.harvests++;
      // soil recovery: cowpea/groundnut restore nitrogen
      if (cid === "cowpea") p.fertility = clamp(p.fertility + 25, 0, 100);
      else if (cid === "groundnut") p.fertility = clamp(p.fertility + 12, 0, 100);
      p.stage = "tilled"; p.cropId = null; p.growth = 0; p.pests = 0; p.weeds = 10;
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "spark", count: 22 });
      fx.push({ kind: "particles", x: cx, y: cy, ptype: "coin", count: 8 });
      fx.push({ kind: "float", x: cx, y: cy - 24, text: `+${y}kg ${cropById(cid).icon}`, color: "#ffd43b" });
      fx.push({ kind: "shake", power: 5 });
      fx.push({ kind: "sound", sound: "harvest" });
      checkMissions(s, fx);
      break;
    }
  }
  // tractor bonus: till adjacent too
  if (has(s, "tractor") && ctx.action === "clear") {
    for (const q of s.plots) if (q.stage === "grass" && Math.abs(q.id - p.id) <= 6) { q.stage = "tilled"; q.weeds = 0; }
    s.events.unshift(`🚜 Tractor tilled surrounding plots!`);
  }
  return fx;
}

export function buySeed(s: GameState, cropId: string, qty: number): boolean {
  const c = cropById(cropId);
  const cost = c.seedCost * qty;
  if (s.cash < cost) { s.toast = "Not enough cash!"; return false; }
  s.cash -= cost; s.spent += cost;
  s.seeds[cropId] = (s.seeds[cropId] ?? 0) + qty;
  return true;
}

export function sellAll(s: GameState, cropId: string | "ALL"): Fx[] {
  const fx: Fx[] = [];
  const b = BUYERS.find((x) => x.id === s.buyer) ?? BUYERS[1];
  if (b.needs && !has(s, b.needs)) { s.toast = `Needs ${b.needs === "trike" ? "Tricycle 🛺" : b.needs}!`; return [{ kind: "sound", sound: "error" }]; }
  let totalKg = 0, total = 0;
  const ids = cropId === "ALL" ? Object.keys(s.produce) : [cropId];
  for (const id of ids) {
    const kg = s.produce[id] ?? 0;
    if (kg <= 0) continue;
    total += kg * sellPriceOf(s, id);
    totalKg += kg;
    s.produce[id] = 0;
  }
  // animal products always sellable
  if (cropId === "ALL") {
    if (s.eggs > 0) { total += s.eggs * 3.5 * buyerMult(s); totalKg += s.eggs; s.eggs = 0; }
    if (s.milk > 0) { total += s.milk * 8 * buyerMult(s); totalKg += s.milk; s.milk = 0; }
  }
  if (totalKg <= 0) { s.toast = "Nothing to sell — harvest first!"; return [{ kind: "sound", sound: "error" }]; }
  total -= b.fee;
  total = Math.max(1, Math.round(total));
  s.cash += total; s.earned += total; s.soldKg += totalKg;
  // selling floods market slightly
  for (const id of ids) {
    if (s.prices[id]) s.prices[id] = Math.max(cropById(id).basePrice * 0.45, s.prices[id] * (1 - Math.min(0.12, totalKg / 800)));
  }
  fx.push({ kind: "particles", x: STALL.x + 95, y: STALL.y + 60, ptype: "coin", count: 26 });
  fx.push({ kind: "float", x: STALL.x + 95, y: STALL.y, text: `+₵${total.toLocaleString()}!`, color: "#ffd43b" });
  fx.push({ kind: "shake", power: 4 });
  fx.push({ kind: "sound", sound: "coin" });
  s.events.unshift(`💰 Sold ${Math.round(totalKg)}kg at ${b.name} for ₵${total.toLocaleString()}`);
  checkMissions(s, fx);
  return fx;
}

export function buyAnimal(s: GameState, type: string): boolean {
  const d = livestockById(type);
  if (s.animals.length >= 12) { s.toast = "Pen is full (12 max)!"; return false; }
  if (s.cash < d.buyCost) { s.toast = "Not enough cash!"; return false; }
  s.cash -= d.buyCost; s.spent += d.buyCost;
  s.animals.push({ uid: s.uid++, type, age: 0, health: 95, fed: 70 });
  checkMissions(s, []);
  return true;
}

export function sellAnimal(s: GameState, uid: number): boolean {
  const i = s.animals.findIndex((a) => a.uid === uid);
  if (i < 0) return false;
  const d = livestockById(s.animals[i].type);
  const price = Math.round(d.sellPrice * (s.animals[i].health / 100) * (0.7 + s.animals[i].age * 0.06));
  s.cash += price; s.earned += price;
  s.events.unshift(`🐄 Sold ${d.name} for ₵${price.toLocaleString()}`);
  s.animals.splice(i, 1);
  return true;
}

export function feedAnimals(s: GameState): Fx[] {
  if (s.animals.length === 0) { s.toast = "No animals yet!"; return [{ kind: "sound", sound: "error" }]; }
  const need = s.animals.reduce((a, x) => a + livestockById(x.type).feedPerDay, 0);
  if (s.feed < need) { s.toast = `Need ${need.toFixed(0)}kg feed — buy more!`; return [{ kind: "sound", sound: "error" }]; }
  s.feed -= need;
  for (const a of s.animals) { a.fed = clamp(a.fed + 55, 0, 100); a.health = clamp(a.health + 8, 0, 100); }
  return [
    { kind: "particles", x: PEN.x + 115, y: PEN.y + 80, ptype: "heart", count: 14 },
    { kind: "float", x: PEN.x + 115, y: PEN.y + 20, text: "Fed! ❤️", color: "#ffa8a8" },
    { kind: "sound", sound: "cluck" },
  ];
}

export function buyEquipment(s: GameState, id: string): boolean {
  const e = EQUIPMENT.find((x) => x.id === id);
  if (!e || has(s, id)) return false;
  if (s.cash < e.cost) { s.toast = "Not enough cash!"; return false; }
  s.cash -= e.cost; s.spent += e.cost;
  s.equipment.push(id);
  s.events.unshift(`🛠️ Bought ${e.name} ${e.icon}`);
  return true;
}

export function takeLoan(s: GameState, amt: number): boolean {
  if (s.loan + amt > 25000) { s.toast = "Bank limit: ₵25,000 debt max"; return false; }
  s.loan += amt; s.cash += amt;
  s.events.unshift(`🏦 Loan +₵${amt.toLocaleString()} (5%/day interest — repay fast!)`);
  return true;
}

export function repayLoan(s: GameState, amt: number): boolean {
  const pay = Math.min(amt, s.loan, s.cash);
  if (pay <= 0) { s.toast = "Nothing to repay"; return false; }
  s.loan -= pay; s.cash -= pay;
  return true;
}

export function checkMissions(s: GameState, fx: Fx[]) {
  for (const m of MISSIONS) {
    if (s.missionsDone.includes(m.id)) continue;
    let v = 0;
    switch (m.check) {
      case "harvest_kg": v = s.harvestedKg; break;
      case "earn": v = s.earned; break;
      case "animals": v = s.animals.length; break;
      case "plots": v = s.plots.filter((p) => p.stage === "planted").length; break;
      case "networth": v = netWorth(s); break;
      case "day": v = s.day; break;
      default: v = 0;
    }
    if (v >= m.target) {
      s.missionsDone.push(m.id);
      s.cash += m.reward; s.earned += m.reward;
      s.events.unshift(`🏆 Mission complete: ${m.name}! +₵${m.reward.toLocaleString()}`);
      fx.push({ kind: "float", x: s.px, y: s.py - 40, text: `🏆 ${m.name}! +₵${m.reward}`, color: "#ffd43b" });
      fx.push({ kind: "sound", sound: "levelup" });
    }
  }
  // victory
  if (!s.gameOver && !s.continued && netWorth(s) >= 60000 && s.mode !== "sandbox") {
    s.gameOver = { win: true, reason: `Built a ₵${netWorth(s).toLocaleString()} agricultural empire in ${s.day} days!` };
  }
}

// ---------- Daily / hourly sim ----------
function nextDay(s: GameState, fx: Fx[]) {
  s.day++;
  s.t = 0;
  s.lastHour = 0;
  // weather rolls forward
  const nb = regionDef(s).rainBonus;
  s.weather = s.futureWeather[0] ?? pickWeather(s.day, nb);
  s.futureWeather = [s.futureWeather[1] ?? pickWeather(s.day + 1, nb), s.futureWeather[2] ?? pickWeather(s.day + 2, nb), pickWeather(s.day + 3, nb)];
  s.forecast = s.futureWeather.map((w) => (Math.random() < 0.8 ? w : randomWeather()));
  updatePrices(s);

  // equipment upkeep + wages + loan interest
  let upkeep = s.workers * 25;
  for (const id of s.equipment) upkeep += EQUIPMENT.find((e) => e.id === id)?.upkeep ?? 0;
  if (upkeep > 0) { s.cash -= upkeep; s.spent += upkeep; }
  if (s.loan > 0) {
    const interest = Math.round(s.loan * 0.05);
    s.loan += interest;
    s.events.unshift(`🏦 Loan interest +₵${interest} (debt ₵${Math.round(s.loan).toLocaleString()})`);
  }
  // auto irrigation
  if (has(s, "pump")) for (const p of s.plots) if (p.stage === "planted") p.water = clamp(p.water + 25, 0, 100);
  if (has(s, "sprinkler")) {
    const dry = [...s.plots].filter((p) => p.stage === "planted").sort((a, b) => a.water - b.water).slice(0, 4);
    for (const p of dry) p.water = clamp(p.water + 50, 0, 100);
  }
  // harvester
  if (has(s, "harvester")) {
    for (const p of s.plots) {
      if (p.stage === "planted" && p.growth >= 100) {
        const y = estimateYield(s, p);
        const cid = p.cropId!;
        s.produce[cid] = Math.round(((s.produce[cid] ?? 0) + y) * 10) / 10;
        s.harvestedKg += y; s.harvests++;
        p.stage = "tilled"; p.cropId = null; p.growth = 0;
      }
    }
  }
  // animals: age, produce, hunger
  for (const a of s.animals) {
    a.age += 1;
    a.fed = clamp(a.fed - 30, 0, 100);
    const d = livestockById(a.type);
    if (a.fed < 20) { a.health = clamp(a.health - 12, 0, 100); }
    else {
      if (d.product === "Eggs") s.eggs = Math.round((s.eggs + d.productPerDay * (a.health / 100)) * 10) / 10;
      if (d.product === "Milk") s.milk = Math.round((s.milk + d.productPerDay * (a.health / 100)) * 10) / 10;
    }
    // death
    if (a.health <= 0) {
      s.events.unshift(`💀 A ${d.name} died of neglect! Keep them fed.`);
      fx.push({ kind: "sound", sound: "error" });
      a.health = 1; a.fed = 40; // merciful: revive once as stray
    }
  }
  // AI farmers evolve + affect market
  for (const ai of s.aiFarmers) ai.worth = Math.max(800, Math.round(ai.worth * rand(0.97, 1.08) + rand(-80, 220)));
  // fertility regen on fallow
  for (const p of s.plots) if (p.stage !== "planted") p.fertility = clamp(p.fertility + 3, 0, 100);

  const wx = WEATHER[s.weather];
  s.events.unshift(`🌅 Day ${s.day} — ${wx.icon} ${wx.name}: ${wx.desc}`);
  if (s.weather === "drought" || s.weather === "heatwave") s.events.unshift(`⚠️ Protect crops & animals — extreme weather!`);
  checkMissions(s, fx);

  // challenge end
  if (s.mode === "challenge" && s.day > s.challengeDays && !s.gameOver) {
    const target = 12000;
    const nw = netWorth(s);
    s.gameOver = nw >= target
      ? { win: true, reason: `Challenge complete! ₵${nw.toLocaleString()} net worth beats the ₵${target.toLocaleString()} goal!` }
      : { win: false, reason: `Challenge over — ₵${nw.toLocaleString()} net worth, goal was ₵${target.toLocaleString()}.` };
  }
}

export function sleep(s: GameState): Fx[] {
  const fx: Fx[] = [{ kind: "sound", sound: "sleep" }];
  s.energy = 100;
  s.justSlept = true;
  nextDay(s, fx);
  return fx;
}

function hourly(s: GameState) {
  const wx = WEATHER[s.weather];
  for (const p of s.plots) {
    // water dynamics
    const crop = p.cropId ? cropById(p.cropId) : null;
    const stamina = crop?.stamina ?? 0.5;
    const evap = (wx.waterDelta < 0 ? wx.waterDelta * (1.2 - stamina * 0.5) : wx.waterDelta);
    const use = crop ? crop.waterNeed / 22 : 0.8;
    p.water = clamp(p.water + evap * 0.55 - use * 0.4, 0, 100);
    if (p.stage !== "planted" || !crop) {
      p.weeds = clamp(p.weeds + (wx.waterDelta > 2 ? 1.2 : 0.5), 0, 100);
      continue;
    }
    // fertility drain
    p.fertility = clamp(p.fertility - crop.fertNeed / 14, 0, 100);
    if (crop.id === "cowpea") p.fertility = clamp(p.fertility + 0.5, 0, 100);
    // weeds & pests
    p.weeds = clamp(p.weeds + rand(0, wx.waterDelta > 2 ? 1.6 : 0.8), 0, 100);
    p.pests = clamp(p.pests + rand(0, s.weather === "heatwave" ? 1.8 : 0.7) - (has(s, "knapsack") ? 0.4 : 0), 0, 100);
    // health
    if (p.water < 12 || p.water > 96) p.health = clamp(p.health - 2.2, 0, 100);
    else if (p.pests > 60) p.health = clamp(p.health - 1.6, 0, 100);
    else if (s.weather === "storm") p.health = clamp(p.health - 1.2, 0, 100);
    else p.health = clamp(p.health + 0.6, 0, 100);
    // growth
    if (p.growth < 100 && p.health > 5) {
      const baseRate = 100 / (crop.growthDays * 12);
      const soilF = 0.55 + p.fertility / 140;
      const w = p.water;
      const waterF = w < 15 ? 0.3 : w < 35 ? 0.7 : w <= 85 ? 1.05 : 0.75;
      const mgmtF = (1 - (p.weeds / 100) * 0.45) * (1 - (p.pests / 100) * 0.5);
      const healthF = 0.45 + (p.health / 100) * 0.55;
      p.growth = clamp(p.growth + baseRate * wx.growthMult * soilF * waterF * mgmtF * healthF, 0, 100);
    }
  }
  // workers: each does one task per hour
  for (let w = 0; w < s.workers; w++) {
    const dry = s.plots.filter((p) => p.stage === "planted" && p.water < 45).sort((a, b) => a.water - b.water)[0];
    if (dry) { dry.water = clamp(dry.water + 40, 0, 100); continue; }
    const weedy = s.plots.filter((p) => p.weeds > 50).sort((a, b) => b.weeds - a.weeds)[0];
    if (weedy) { weedy.weeds = 0; continue; }
    const pest = s.plots.filter((p) => p.pests > 45)[0];
    if (pest) { pest.pests = 0; continue; }
    const ripe = s.plots.filter((p) => p.stage === "planted" && p.growth >= 100)[0];
    if (ripe && ripe.cropId) {
      const y = estimateYield(s, ripe);
      s.produce[ripe.cropId] = Math.round(((s.produce[ripe.cropId] ?? 0) + y) * 10) / 10;
      s.harvestedKg += y; s.harvests++;
      ripe.stage = "tilled"; ripe.cropId = null; ripe.growth = 0;
    }
  }
}

// ---------- Main update ----------
export function update(s: GameState, dt: number): Fx[] {
  const fx: Fx[] = [];
  if (s.paused || s.gameOver) return fx;
  const rate = s.speed === 0 ? 0 : s.speed;
  s.timePlayed += dt;
  // movement
  let mx = s.inputX, my = s.inputY;
  const mag = Math.hypot(mx, my);
  if (mag > 1) { mx /= mag; my /= mag; }
  let spd = 235;
  if (has(s, "bicycle")) spd += 45;
  if (has(s, "motor")) spd += 95;
  if (has(s, "trike")) spd += 60;
  if (s.sprint && s.energy > 1 && mag > 0.1) { spd *= 1.65; s.energy = clamp(s.energy - dt * 3.5, 0, 100); }
  else if (mag < 0.1) s.energy = clamp(s.energy + dt * 1.6, 0, 100);
  s.px = clamp(s.px + mx * spd * dt, 24, WORLD_W - 24);
  s.py = clamp(s.py + my * spd * dt, 24, WORLD_H - 24);

  // time
  if (rate > 0) {
    s.t += (dt * rate) / DAY_LENGTH_SEC;
    const hour = Math.floor(s.t * 12);
    if (hour !== s.lastHour) {
      const steps = Math.min(4, Math.abs(hour - s.lastHour));
      for (let i = 0; i < steps; i++) hourly(s);
      s.lastHour = hour;
    }
    if (s.t >= 1) nextDay(s, fx);
  }
  if (s.events.length > 30) s.events.length = 30;
  return fx;
}

// ---------- Save / load ----------
export function serialize(s: GameState): string {
  const { inputX, inputY, sprint, toast, justSlept, ...rest } = s;
  void inputX; void inputY; void sprint; void toast; void justSlept;
  return JSON.stringify(rest);
}
export function deserialize(json: string): GameState | null {
  try {
    const o = JSON.parse(json) as GameState;
    if (!o.plots || !o.day) return null;
    o.inputX = 0; o.inputY = 0; o.sprint = false; o.paused = false; o.toast = null; o.justSlept = false;
    return o;
  } catch {
    return null;
  }
}
