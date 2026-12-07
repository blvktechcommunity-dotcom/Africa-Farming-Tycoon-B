// ============================================================
// Canvas renderer — stylized Ghanaian farm, particles, juice
// 60fps: pooled particles, pre-rendered background, capped DPR
// ============================================================
import { plotRect, HOUSE, STALL, PEN, WELL, WORLD_W, WORLD_H, nearestPlot, nearZone, type GameState, type Fx } from "./engine";
import { cropById, WEATHER } from "./data";
import type { GameRenderer } from "./renderer-types";

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; grav: number; shape: "circle" | "rect" | "drop" | "heart"; }
interface FloatText { x: number; y: number; text: string; color: string; life: number; }
interface RainDrop { x: number; y: number; s: number; }

const PCOLORS: Record<string, string[]> = {
  leaf: ["#2f9e44", "#66a852", "#95d5b2", "#3e9e4f"],
  coin: ["#ffd43b", "#fab005", "#ffe066", "#fcc419"],
  water: ["#74c0fc", "#4dabf7", "#a5d8ff", "#339af0"],
  spark: ["#fff3bf", "#ffe066", "#ffd43b", "#ffffff"],
  puff: ["#e9ecef", "#ced4da", "#dee2e6"],
  heart: ["#ff6b6b", "#ffa8a8", "#f783ac"],
  skull: ["#495057", "#868e96"],
};

function pick<T>(a: T[]): T { return a[(Math.random() * a.length) | 0]; }

export class Renderer implements GameRenderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  particles: Particle[] = [];
  floats: FloatText[] = [];
  drops: RainDrop[] = [];
  shake = 0;
  scale = 1;
  ox = 0;
  oy = 0;
  bg: HTMLCanvasElement | null = null;
  walkPhase = 0;
  lastX = 0;
  lastY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    for (let i = 0; i < 130; i++) this.drops.push({ x: Math.random() * WORLD_W, y: Math.random() * WORLD_H, s: 500 + Math.random() * 500 });
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : 800;
    const h = parent ? parent.clientHeight : 600;
    this.canvas.width = Math.max(320, Math.floor(w * dpr));
    this.canvas.height = Math.max(240, Math.floor(h * dpr));
    this.scale = Math.min(this.canvas.width / WORLD_W, this.canvas.height / WORLD_H);
    this.ox = (this.canvas.width - WORLD_W * this.scale) / 2;
    this.oy = (this.canvas.height - WORLD_H * this.scale) / 2;
    this.bg = null;
  }

  applyFx(list: Fx[]) {
    for (const f of list) {
      if (f.kind === "shake") this.shake = Math.min(14, this.shake + (f.power ?? 5));
      else if (f.kind === "float" && f.text) {
        this.floats.push({ x: f.x ?? 560, y: f.y ?? 360, text: f.text, color: f.color ?? "#fff", life: 1.4 });
        if (this.floats.length > 24) this.floats.shift();
      } else if (f.kind === "particles") {
        this.spawn(f.x ?? 560, f.y ?? 360, f.ptype ?? "spark", f.count ?? 10);
      }
    }
  }

  spawn(x: number, y: number, type: string, n: number) {
    const colors = PCOLORS[type] ?? PCOLORS.spark;
    for (let i = 0; i < n; i++) {
      if (this.particles.length > 420) this.particles.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = type === "coin" ? 60 + Math.random() * 160 : 40 + Math.random() * 170;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (type === "coin" || type === "spark" ? 120 : 40),
        life: 0, max: 0.5 + Math.random() * 0.7,
        size: type === "coin" ? 3 + Math.random() * 4 : 2 + Math.random() * 4,
        color: pick(colors),
        grav: type === "water" ? 700 : type === "puff" ? -60 : 420,
        shape: type === "water" ? "drop" : type === "heart" ? "heart" : Math.random() < 0.3 ? "rect" : "circle",
      });
    }
  }

  private buildBg() {
    const c = document.createElement("canvas");
    c.width = WORLD_W; c.height = WORLD_H;
    const g = c.getContext("2d")!;
    // savanna grass base
    const grad = g.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, "#7fb069");
    grad.addColorStop(0.5, "#8fbf6f");
    grad.addColorStop(1, "#6a994e");
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    // grass speckles
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(20,60,20,0.07)";
      const s = 1 + Math.random() * 3;
      g.fillRect(Math.random() * WORLD_W, Math.random() * WORLD_H, s, s);
    }
    // dirt road (horizontal top + vertical)
    g.fillStyle = "#c9a876";
    g.fillRect(0, 178, WORLD_W, 26);
    g.fillRect(640, 0, 26, WORLD_H);
    g.fillStyle = "#b8935f";
    for (let x = 0; x < WORLD_W; x += 34) { g.fillRect(x, 189, 16, 4); }
    for (let y = 0; y < WORLD_H; y += 34) { g.fillRect(650, y, 4, 16); }
    // forest cluster left bottom
    g.fillStyle = "rgba(30,80,30,0.25)";
    g.beginPath(); g.ellipse(60, 660, 90, 60, 0, 0, Math.PI * 2); g.fill();
    // river shimmer right-top corner pond
    g.fillStyle = "#4dabf7";
    g.beginPath(); g.ellipse(1060, 40, 90, 50, 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.beginPath(); g.ellipse(1050, 32, 55, 22, 0.3, 0, Math.PI * 2); g.fill();
    // decorative trees (static)
    const trees: [number, number][] = [[30, 250], [45, 600], [700, 640], [760, 660], [1080, 420], [1095, 470], [30, 420], [700, 30]];
    for (const [x, y] of trees) {
      g.fillStyle = "#6b4f2a"; g.fillRect(x - 4, y, 8, 22);
      g.fillStyle = "#2d6a4f"; g.beginPath(); g.arc(x, y - 6, 22, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#40916c"; g.beginPath(); g.arc(x - 7, y - 12, 12, 0, Math.PI * 2); g.fill();
    }
    this.bg = c;
  }

  render(s: GameState, dt: number, now: number) {
    const { ctx } = this;
    if (!this.bg) this.buildBg();
    const W = this.canvas.width, H = this.canvas.height;
    ctx.fillStyle = "#1a2b1a";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    // screen shake
    if (this.shake > 0.2) {
      const a = Math.random() * Math.PI * 2;
      const m = this.shake * this.scale * 0.6;
      ctx.translate(Math.cos(a) * m, Math.sin(a) * m);
      this.shake *= Math.pow(0.001, dt);
    } else this.shake = 0;
    ctx.translate(this.ox, this.oy);
    ctx.scale(this.scale, this.scale);
    // clip world
    ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H); ctx.clip();

    if (this.bg) ctx.drawImage(this.bg, 0, 0);

    // walk phase
    const moving = Math.hypot(s.px - this.lastX, s.py - this.lastY) > 0.5;
    if (moving) this.walkPhase += dt * 11;
    this.lastX = s.px; this.lastY = s.py;

    this.drawPlots(s, now);
    this.drawBuildings(s, now);
    this.drawAnimals(s, now);
    this.drawPlayer(s, now, moving);
    this.updateDrawParticles(dt);
    this.drawFloats(dt);
    this.drawWeather(s, dt, now);
    this.drawDayNight(s);
    this.drawHighlight(s, now);

    ctx.restore();
    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(20,10,0,0.35)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  private rr(x: number, y: number, w: number, h: number, r: number) {
    const g = this.ctx;
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  private drawPlots(s: GameState, now: number) {
    const g = this.ctx;
    for (const p of s.plots) {
      const r = plotRect(p.id);
      // shadow
      g.fillStyle = "rgba(0,0,0,0.18)";
      this.rr(r.x + 3, r.y + 5, r.w, r.h, 12); g.fill();
      if (p.stage === "grass") {
        g.fillStyle = "#557b3c";
        this.rr(r.x, r.y, r.w, r.h, 12); g.fill();
        g.strokeStyle = "rgba(255,255,255,0.15)"; g.lineWidth = 2; g.stroke();
        // grass tufts
        g.strokeStyle = "#3e6b2f"; g.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          const gx = r.x + 12 + ((i * 37) % (r.w - 20));
          const gy = r.y + 14 + ((i * 53) % (r.h - 24));
          const sway = Math.sin(now * 2 + i + p.id) * 2;
          g.beginPath();
          g.moveTo(gx, gy); g.lineTo(gx + sway, gy - 9);
          g.moveTo(gx + 4, gy); g.lineTo(gx + 4 + sway, gy - 12);
          g.stroke();
        }
      } else {
        // soil color by moisture
        const m = p.water / 100;
        const dry = [196, 141, 90], wet = [93, 58, 26];
        const c = dry.map((d, i) => Math.round(d + (wet[i] - d) * m));
        g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        this.rr(r.x, r.y, r.w, r.h, 12); g.fill();
        g.strokeStyle = p.water < 25 ? "rgba(255,100,60,0.55)" : "rgba(60,30,10,0.5)";
        g.lineWidth = 2.5; g.stroke();
        // furrows
        g.strokeStyle = "rgba(0,0,0,0.2)"; g.lineWidth = 2;
        for (let fy = r.y + 14; fy < r.y + r.h - 6; fy += 16) {
          g.beginPath(); g.moveTo(r.x + 8, fy); g.lineTo(r.x + r.w - 8, fy); g.stroke();
        }
        if (p.stage === "planted" && p.cropId) {
          const crop = cropById(p.cropId);
          const gr = p.growth / 100;
          const spots: [number, number][] = [[0.2, 0.3], [0.5, 0.25], [0.8, 0.32], [0.28, 0.68], [0.58, 0.72], [0.82, 0.68]];
          for (let i = 0; i < spots.length; i++) {
            const sx = r.x + spots[i][0] * r.w;
            const sy = r.y + spots[i][1] * r.h;
            const sway = Math.sin(now * 2.4 + i * 1.7 + p.id) * (1 + gr * 2);
            if (gr < 0.25) {
              // sprout
              g.strokeStyle = crop.leaf; g.lineWidth = 2.5;
              g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + sway * 0.4, sy - 4 - gr * 22); g.stroke();
              g.fillStyle = crop.leaf;
              g.beginPath(); g.ellipse(sx - 4, sy - 5 - gr * 18, 4, 2.5, -0.5, 0, Math.PI * 2); g.fill();
              g.beginPath(); g.ellipse(sx + 4, sy - 5 - gr * 18, 4, 2.5, 0.5, 0, Math.PI * 2); g.fill();
            } else if (gr < 0.7) {
              // bush
              const rad = 5 + gr * 10;
              g.fillStyle = "rgba(0,0,0,0.2)";
              g.beginPath(); g.ellipse(sx, sy + 2, rad, rad * 0.4, 0, 0, Math.PI * 2); g.fill();
              g.fillStyle = crop.leaf;
              for (let l = 0; l < 4; l++) {
                const a = (l / 4) * Math.PI * 2 + i;
                g.beginPath(); g.ellipse(sx + Math.cos(a) * rad * 0.5 + sway * 0.4, sy - rad * 0.5 + Math.sin(a) * 3, rad * 0.55, rad * 0.4, a, 0, Math.PI * 2); g.fill();
              }
            } else {
              // mature: bush + fruits + glow pulse
              const rad = 11 + gr * 3;
              const pulse = 1 + Math.sin(now * 3 + p.id) * 0.04;
              g.fillStyle = "rgba(0,0,0,0.22)";
              g.beginPath(); g.ellipse(sx, sy + 3, rad, rad * 0.42, 0, 0, Math.PI * 2); g.fill();
              g.fillStyle = crop.leaf;
              for (let l = 0; l < 5; l++) {
                const a = (l / 5) * Math.PI * 2 + i * 0.8;
                g.beginPath(); g.ellipse(sx + Math.cos(a) * rad * 0.5 + sway * 0.5, sy - rad * 0.55, rad * 0.55 * pulse, rad * 0.42 * pulse, a, 0, Math.PI * 2); g.fill();
              }
              g.fillStyle = crop.fruit;
              for (let f = 0; f < 4; f++) {
                const fx = sx + Math.sin(i * 3 + f * 2.2) * rad * 0.55;
                const fy = sy - rad * 0.6 + Math.cos(f * 1.9 + i) * rad * 0.4;
                g.beginPath(); g.arc(fx, fy, 3.4, 0, Math.PI * 2); g.fill();
              }
              if (gr >= 1) {
                // golden shimmer ring
                g.strokeStyle = `rgba(255,215,64,${0.5 + Math.sin(now * 4 + i) * 0.3})`;
                g.lineWidth = 2;
                g.beginPath(); g.arc(sx, sy - 6, rad + 5, 0, Math.PI * 2); g.stroke();
              }
            }
          }
          // weeds overlay
          if (p.weeds > 25) {
            const n = Math.floor(p.weeds / 18);
            g.strokeStyle = "#9bde7e"; g.lineWidth = 2;
            for (let i = 0; i < n; i++) {
              const gx = r.x + 10 + ((i * 41 + 13) % (r.w - 16));
              const gy = r.y + r.h - 8 - ((i * 29) % 20);
              g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + 2, gy - 10); g.moveTo(gx + 5, gy); g.lineTo(gx + 3, gy - 8); g.stroke();
            }
          }
          // pests
          if (p.pests > 25) {
            g.fillStyle = "#ff6b6b";
            const n = Math.floor(p.pests / 22);
            for (let i = 0; i < n; i++) {
              const bx = r.x + 14 + ((i * 47 + 7) % (r.w - 24)) + Math.sin(now * 6 + i * 2) * 4;
              const by = r.y + 14 + ((i * 31) % (r.h - 28));
              g.beginPath(); g.arc(bx, by, 2.6, 0, Math.PI * 2); g.fill();
            }
          }
          // progress bar
          g.fillStyle = "rgba(0,0,0,0.45)";
          this.rr(r.x + 8, r.y + r.h - 12, r.w - 16, 6, 3); g.fill();
          g.fillStyle = p.growth >= 100 ? "#ffd43b" : "#8ce99a";
          const bw = (r.w - 16) * Math.min(1, p.growth / 100);
          if (bw > 2) { this.rr(r.x + 8, r.y + r.h - 12, bw, 6, 3); g.fill(); }
          // badge icons
          g.font = "13px serif";
          g.textAlign = "left";
          let bx = r.x + 7;
          if (p.water < 30) { g.fillText("💧", bx, r.y + 19); bx += 17; }
          if (p.health < 50) { g.fillText("🤒", bx, r.y + 19); bx += 17; }
          if (p.growth >= 100) { g.fillText("✨", r.x + r.w - 22, r.y + 20); }
        }
      }
    }
  }

  private drawBuildings(s: GameState, now: number) {
    const g = this.ctx;
    const zone = nearZone(s);
    // --- Farmhouse ---
    {
      const r = HOUSE;
      g.fillStyle = "rgba(0,0,0,0.2)";
      this.rr(r.x + 4, r.y + 6, r.w, r.h, 10); g.fill();
      g.fillStyle = "#f4e3c2"; this.rr(r.x, r.y + 30, r.w, r.h - 30, 8); g.fill();
      // roof
      g.fillStyle = "#a55e2b";
      g.beginPath();
      g.moveTo(r.x - 8, r.y + 36); g.lineTo(r.x + r.w / 2, r.y - 6); g.lineTo(r.x + r.w + 8, r.y + 36);
      g.closePath(); g.fill();
      g.fillStyle = "#7c3f16";
      g.beginPath();
      g.moveTo(r.x - 8, r.y + 36); g.lineTo(r.x + r.w / 2, r.y - 6); g.lineTo(r.x + r.w / 2, r.y + 36);
      g.closePath(); g.fill();
      // door + windows (glow at night)
      const night = this.nightAmt(s);
      g.fillStyle = night > 0.4 ? "#ffd97a" : "#5d3a1a";
      g.fillRect(r.x + r.w / 2 - 13, r.y + 62, 26, 48);
      g.fillStyle = night > 0.4 ? "#ffe9a8" : "#9db8c9";
      g.fillRect(r.x + 14, r.y + 62, 26, 22);
      g.fillRect(r.x + r.w - 40, r.y + 62, 26, 22);
      g.font = "15px sans-serif"; g.textAlign = "center";
      g.fillStyle = "#3b2b1a";
      g.fillText("🏠 Farmhouse  [Sleep: H]", r.x + r.w / 2, r.y + r.h + 17);
      if (zone === "house") { g.strokeStyle = "#ffd43b"; g.lineWidth = 3; this.rr(r.x - 4, r.y - 10, r.w + 8, r.h + 14, 12); g.stroke(); }
    }
    // --- Market stall ---
    {
      const r = STALL;
      g.fillStyle = "rgba(0,0,0,0.2)";
      this.rr(r.x + 4, r.y + 6, r.w, r.h, 10); g.fill();
      g.fillStyle = "#8a5a2b"; g.fillRect(r.x + 10, r.y + 70, 8, 50); g.fillRect(r.x + r.w - 18, r.y + 70, 8, 50);
      g.fillStyle = "#6e441f"; this.rr(r.x, r.y + 88, r.w, 30, 6); g.fill();
      // striped canopy — kente colors!
      const cols = ["#e03131", "#fab005", "#2f9e44", "#1971c2"];
      const sw = r.w / 8;
      for (let i = 0; i < 8; i++) {
        g.fillStyle = cols[i % 4];
        g.beginPath();
        g.moveTo(r.x + i * sw, r.y + 18);
        g.lineTo(r.x + (i + 1) * sw, r.y + 18);
        g.lineTo(r.x + (i + 1) * sw - 6, r.y + 62);
        g.lineTo(r.x + i * sw - 6, r.y + 62);
        g.closePath(); g.fill();
      }
      // produce crates
      g.font = "20px serif"; g.textAlign = "center";
      g.fillText("🌽", r.x + 45, r.y + 82);
      g.fillText("🍅", r.x + 95, r.y + 82);
      g.fillText("🍍", r.x + 145, r.y + 82);
      g.font = "15px sans-serif"; g.fillStyle = "#3b2b1a";
      g.fillText("🏪 Market  [Sell: Q]", r.x + r.w / 2, r.y + r.h + 17);
      if (zone === "stall") { g.strokeStyle = "#ffd43b"; g.lineWidth = 3; this.rr(r.x - 4, r.y - 4, r.w + 8, r.h + 14, 12); g.stroke(); }
    }
    // --- Animal pen ---
    {
      const r = PEN;
      g.fillStyle = "rgba(0,0,0,0.15)";
      this.rr(r.x + 4, r.y + 6, r.w, r.h, 14); g.fill();
      g.fillStyle = "#9c7c4c"; this.rr(r.x, r.y, r.w, r.h, 14); g.fill();
      g.fillStyle = "#b08d57"; this.rr(r.x + 8, r.y + 8, r.w - 16, r.h - 16, 10); g.fill();
      // fence posts
      g.fillStyle = "#6e4f26";
      for (let x = r.x + 6; x < r.x + r.w; x += 26) { g.fillRect(x, r.y - 4, 7, 16); g.fillRect(x, r.y + r.h - 12, 7, 16); }
      // hay
      g.fillStyle = "#e8c96a";
      g.beginPath(); g.ellipse(r.x + 40, r.y + r.h - 32, 26, 14, 0, 0, Math.PI * 2); g.fill();
      g.font = "15px sans-serif"; g.textAlign = "center"; g.fillStyle = "#3b2b1a";
      g.fillText(`🐄 Pen (${s.animals.length}/12)  [L]`, r.x + r.w / 2, r.y + r.h + 17);
      if (zone === "pen") { g.strokeStyle = "#ffd43b"; g.lineWidth = 3; this.rr(r.x - 4, r.y - 8, r.w + 8, r.h + 16, 14); g.stroke(); }
    }
    // --- Well ---
    {
      const r = WELL;
      g.fillStyle = "rgba(0,0,0,0.2)";
      g.beginPath(); g.ellipse(r.x + 47, r.y + 78, 34, 12, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#868e96"; this.rr(r.x + 12, r.y + 44, 66, 32, 6); g.fill();
      g.fillStyle = "#495057"; this.rr(r.x + 12, r.y + 44, 66, 10, 5); g.fill();
      g.fillStyle = "#4dabf7"; g.beginPath(); g.ellipse(r.x + 45, r.y + 50, 24, 7, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#6e4f26"; g.lineWidth = 5;
      g.beginPath(); g.moveTo(r.x + 14, r.y + 44); g.lineTo(r.x + 14, r.y + 8); g.moveTo(r.x + 76, r.y + 44); g.lineTo(r.x + 76, r.y + 8); g.stroke();
      g.fillStyle = "#a55e2b";
      g.beginPath(); g.moveTo(r.x + 2, r.y + 10); g.lineTo(r.x + 45, r.y - 12); g.lineTo(r.x + 88, r.y + 10); g.closePath(); g.fill();
      g.font = "13px sans-serif"; g.textAlign = "center"; g.fillStyle = "#3b2b1a";
      g.fillText("💧 Well", r.x + 45, r.y + 96);
    }
    // region banner
    void now;
  }

  private drawAnimals(s: GameState, now: number) {
    const g = this.ctx;
    const icons: Record<string, string> = { chicken: "🐔", guinea: "🦃", goat: "🐐", sheep: "🐑", pig: "🐖", cattle: "🐄", rabbit: "🐇", duck: "🦆" };
    g.textAlign = "center";
    s.animals.slice(0, 12).forEach((a, i) => {
      const cols = 4;
      const bx = PEN.x + 40 + (i % cols) * 52;
      const by = PEN.y + 52 + Math.floor(i / cols) * 48;
      const hop = Math.abs(Math.sin(now * 3 + a.uid * 1.3)) * (a.type === "chicken" || a.type === "rabbit" ? 7 : 3);
      const wx = Math.sin(now * 0.9 + a.uid * 2.1) * 8;
      g.fillStyle = "rgba(0,0,0,0.2)";
      g.beginPath(); g.ellipse(bx + wx, by + 12, 13, 5, 0, 0, Math.PI * 2); g.fill();
      g.font = a.type === "cattle" ? "30px serif" : "24px serif";
      g.fillText(icons[a.type] ?? "🐾", bx + wx, by + 10 - hop);
      if (a.fed < 25) { g.font = "12px serif"; g.fillText("🍽️", bx + wx + 14, by - 8); }
    });
  }

  private drawPlayer(s: GameState, now: number, moving: boolean) {
    const g = this.ctx;
    const x = s.px, y = s.py;
    const bob = moving ? Math.abs(Math.sin(this.walkPhase)) * 4 : Math.sin(now * 2) * 1.5;
    // shadow
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.beginPath(); g.ellipse(x, y + 16, 15, 6, 0, 0, Math.PI * 2); g.fill();
    // legs
    const legSwing = moving ? Math.sin(this.walkPhase) * 6 : 0;
    g.strokeStyle = "#4a3520"; g.lineWidth = 6; g.lineCap = "round";
    g.beginPath(); g.moveTo(x - 4, y + 2); g.lineTo(x - 5 + legSwing, y + 15); g.stroke();
    g.beginPath(); g.moveTo(x + 4, y + 2); g.lineTo(x + 5 - legSwing, y + 15); g.stroke();
    // body — kente shirt
    g.fillStyle = "#e03131";
    this.rr(x - 10, y - 14 - bob * 0.4, 20, 18, 7); g.fill();
    g.fillStyle = "#fab005"; g.fillRect(x - 10, y - 8 - bob * 0.4, 20, 4);
    g.fillStyle = "#2f9e44"; g.fillRect(x - 10, y - 3 - bob * 0.4, 20, 3);
    // arms
    g.strokeStyle = "#8d5a2b"; g.lineWidth = 5;
    g.beginPath(); g.moveTo(x - 9, y - 10); g.lineTo(x - 14, y + (moving ? legSwing * 0.7 : 2)); g.stroke();
    g.beginPath(); g.moveTo(x + 9, y - 10); g.lineTo(x + 14, y + (moving ? -legSwing * 0.7 : 2)); g.stroke();
    // head
    g.fillStyle = "#8d5a2b";
    g.beginPath(); g.arc(x, y - 22 - bob * 0.4, 9, 0, Math.PI * 2); g.fill();
    // straw hat
    g.fillStyle = "#e8c96a";
    g.beginPath(); g.ellipse(x, y - 27 - bob * 0.4, 15, 5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#d4a94e";
    g.beginPath(); g.ellipse(x, y - 30 - bob * 0.4, 8, 5, 0, 0, Math.PI * 2); g.fill();
    // facing indicator (tool)
    const dx = s.inputX, dy = s.inputY;
    if (Math.hypot(dx, dy) > 0.2) {
      const a = Math.atan2(dy, dx);
      g.fillStyle = "#ced4da";
      g.beginPath(); g.arc(x + Math.cos(a) * 20, y - 8 + Math.sin(a) * 20, 3.5, 0, Math.PI * 2); g.fill();
    }
    // energy ring
    if (s.energy < 99) {
      g.strokeStyle = "rgba(0,0,0,0.4)"; g.lineWidth = 4;
      g.beginPath(); g.arc(x, y - 22 - bob * 0.4, 16, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = s.energy < 25 ? "#ff6b6b" : "#ffd43b";
      g.beginPath(); g.arc(x, y - 22 - bob * 0.4, 16, -Math.PI / 2, -Math.PI / 2 + (s.energy / 100) * Math.PI * 2); g.stroke();
    }
    // name tag
    g.font = "bold 12px sans-serif"; g.textAlign = "center";
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillText(s.playerName, x + 1, y - 41 + 1);
    g.fillStyle = "#fff";
    g.fillText(s.playerName, x, y - 41);
  }

  private updateDrawParticles(dt: number) {
    const g = this.ctx;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) { this.particles.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = 1 - p.life / p.max;
      g.globalAlpha = a;
      g.fillStyle = p.color;
      if (p.shape === "rect") {
        g.save(); g.translate(p.x, p.y); g.rotate(p.life * 8);
        g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        g.restore();
      } else if (p.shape === "drop") {
        g.beginPath(); g.ellipse(p.x, p.y, p.size * 0.6, p.size * 1.3, 0, 0, Math.PI * 2); g.fill();
      } else if (p.shape === "heart") {
        g.font = `${Math.round(p.size * 4)}px serif`; g.textAlign = "center";
        g.fillText("❤", p.x, p.y);
      } else {
        g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  private drawFloats(dt: number) {
    const g = this.ctx;
    g.textAlign = "center";
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      if (f.life <= 0) { this.floats.splice(i, 1); continue; }
      f.y -= dt * 46;
      const a = Math.min(1, f.life / 0.5);
      g.globalAlpha = a;
      g.font = "bold 19px sans-serif";
      g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,0.6)";
      g.strokeText(f.text, f.x, f.y);
      g.fillStyle = f.color;
      g.fillText(f.text, f.x, f.y);
    }
    g.globalAlpha = 1;
  }

  private drawWeather(s: GameState, dt: number, now: number) {
    const g = this.ctx;
    const w = s.weather;
    if (w === "light_rain" || w === "heavy_rain" || w === "storm") {
      const n = w === "light_rain" ? 45 : w === "heavy_rain" ? 100 : 130;
      g.strokeStyle = w === "storm" ? "rgba(180,220,255,0.6)" : "rgba(150,200,255,0.5)";
      g.lineWidth = w === "light_rain" ? 1.5 : 2.5;
      for (let i = 0; i < n; i++) {
        const d = this.drops[i % this.drops.length];
        d.y += d.s * dt * (w === "light_rain" ? 0.8 : 1.3);
        d.x -= d.s * dt * 0.12;
        if (d.y > WORLD_H) { d.y = -10; d.x = Math.random() * (WORLD_W + 100); }
        g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x - 4, d.y + 14); g.stroke();
      }
      if (w === "storm" && Math.random() < dt * 0.7) {
        g.fillStyle = "rgba(255,255,220,0.5)";
        g.fillRect(0, 0, WORLD_W, WORLD_H);
        this.shake = Math.min(10, this.shake + 4);
      }
    } else if (w === "harmattan") {
      g.fillStyle = "rgba(210,180,130,0.16)";
      g.fillRect(0, 0, WORLD_W, WORLD_H);
      for (let i = 0; i < 40; i++) {
        const d = this.drops[i];
        d.x += (60 + (i % 5) * 22) * dt;
        d.y += Math.sin(now * 2 + i) * 12 * dt;
        if (d.x > WORLD_W + 20) { d.x = -20; d.y = Math.random() * WORLD_H; }
        g.fillStyle = "rgba(220,190,140,0.5)";
        g.beginPath(); g.arc(d.x, d.y, 2 + (i % 3), 0, Math.PI * 2); g.fill();
      }
    } else if (w === "sunny" || w === "heatwave") {
      // sun rays
      const sx = 120 + s.t * 880, sy = 90 - Math.sin(s.t * Math.PI) * 40;
      const pulse = 1 + Math.sin(now * 2) * 0.06;
      const grad = g.createRadialGradient(sx, sy, 8, sx, sy, 90 * pulse);
      grad.addColorStop(0, "rgba(255,240,170,0.9)");
      grad.addColorStop(0.25, "rgba(255,220,100,0.45)");
      grad.addColorStop(1, "rgba(255,220,100,0)");
      g.fillStyle = grad;
      g.beginPath(); g.arc(sx, sy, 90 * pulse, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffe066";
      g.beginPath(); g.arc(sx, sy, 22 * pulse, 0, Math.PI * 2); g.fill();
      if (w === "heatwave") {
        g.fillStyle = `rgba(255,120,40,${0.08 + Math.sin(now * 3) * 0.03})`;
        g.fillRect(0, 0, WORLD_W, WORLD_H);
      }
    } else if (w === "drought") {
      g.fillStyle = "rgba(200,140,60,0.12)";
      g.fillRect(0, 0, WORLD_W, WORLD_H);
    }
    // clouds drift
    if (w === "cloudy" || w === "light_rain" || w === "heavy_rain" || w === "storm") {
      g.fillStyle = w === "cloudy" ? "rgba(255,255,255,0.35)" : "rgba(80,90,110,0.4)";
      for (let i = 0; i < 4; i++) {
        const cx = ((now * 14 * (i + 1) + i * 330) % (WORLD_W + 300)) - 150;
        const cy = 40 + i * 36;
        g.beginPath();
        g.ellipse(cx, cy, 90, 24, 0, 0, Math.PI * 2);
        g.ellipse(cx + 50, cy + 8, 60, 20, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    void WEATHER;
  }

  private nightAmt(s: GameState): number {
    // t: 0 dawn → 0.5 noon → 1 dusk/night
    const l = Math.sin(Math.PI * Math.min(1, Math.max(0, s.t)));
    return Math.max(0, 1 - (l * 1.5 + 0.25));
  }

  private drawDayNight(s: GameState) {
    const g = this.ctx;
    const n = this.nightAmt(s);
    if (n > 0.03) {
      g.fillStyle = `rgba(10,15,60,${(n * 0.55).toFixed(3)})`;
      g.fillRect(0, 0, WORLD_W, WORLD_H);
    }
    // golden hour tint
    if (s.t > 0.78 && s.t < 0.97) {
      g.fillStyle = "rgba(255,150,60,0.10)";
      g.fillRect(0, 0, WORLD_W, WORLD_H);
    }
  }

  private drawHighlight(s: GameState, now: number) {
    const g = this.ctx;
    const id = nearestPlot(s);
    if (id >= 0) {
      const r = plotRect(id);
      const pulse = 2.5 + Math.sin(now * 5) * 1.2;
      g.strokeStyle = "rgba(255,212,59,0.95)";
      g.lineWidth = pulse;
      this.rr(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 14);
      g.stroke();
    }
  }

  /** CSS-pixel point on the canvas → world coordinates on the farm plane. */
  screenToWorld(x: number, y: number) {
    const cssW = this.canvas.clientWidth || this.canvas.width;
    const cssH = this.canvas.clientHeight || this.canvas.height;
    const sx = (x / cssW) * this.canvas.width;
    const sy = (y / cssH) * this.canvas.height;
    const wx = (sx - this.ox) / this.scale;
    const wy = (sy - this.oy) / this.scale;
    if (wx < -40 || wy < -40 || wx > WORLD_W + 40 || wy > WORLD_H + 40) return null;
    return { x: Math.max(0, Math.min(WORLD_W, wx)), y: Math.max(0, Math.min(WORLD_H, wy)) };
  }

  dispose() {
    this.bg = null;
    this.particles = [];
    this.floats = [];
  }
}
