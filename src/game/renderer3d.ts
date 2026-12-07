// ============================================================
// 3D renderer — Three.js farm with real depth, shadows, weather
// The simulation still runs on the flat 1120×720 world plane; this
// module only changes how it is drawn (world x/y → three x/z).
// ============================================================
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  plotRect, HOUSE, STALL, PEN, WELL, WORLD_W, WORLD_H,
  type GameState, type Fx,
} from "./engine";
import { cropById, livestockById } from "./data";
import type { GameRenderer } from "./renderer-types";

const HALF_W = WORLD_W / 2;
const HALF_H = WORLD_H / 2;
const wx = (x: number) => x - HALF_W;
const wz = (y: number) => y - HALF_H;

// ------------------------------------------------------------
// shared, cheap textures
// ------------------------------------------------------------
const emojiCache = new Map<string, THREE.Texture>();

function emojiTexture(emoji: string, size = 128): THREE.Texture {
  const cached = emojiCache.get(emoji);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (g) {
    g.clearRect(0, 0, size, size);
    g.font = `${Math.round(size * 0.74)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(emoji, size / 2, size * 0.56);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  emojiCache.set(emoji, tex);
  return tex;
}

function groundTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, "#8fc26f");
    grad.addColorStop(0.55, "#83b866");
    grad.addColorStop(1, "#6fa457");
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    for (let i = 0; i < 2600; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.06)" : "rgba(20,60,20,0.07)";
      const s = 1 + Math.random() * 3;
      g.fillRect(Math.random() * WORLD_W, Math.random() * WORLD_H, s, s);
    }

    // dirt roads
    g.fillStyle = "#cdb083";
    g.fillRect(0, 178, WORLD_W, 26);
    g.fillRect(640, 0, 26, WORLD_H);
    g.fillStyle = "#bda072";
    for (let x = 0; x < WORLD_W; x += 34) g.fillRect(x, 189, 16, 4);
    for (let y = 0; y < WORLD_H; y += 34) g.fillRect(650, y, 4, 16);

    // pond top right
    g.fillStyle = "#4dabf7";
    g.beginPath();
    g.ellipse(1040, 40, 96, 52, 0.25, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.beginPath();
    g.ellipse(1030, 30, 56, 22, 0.25, 0, Math.PI * 2);
    g.fill();

    // soft tree shadows in the corners
    g.fillStyle = "rgba(30,80,30,0.18)";
    for (const [x, y] of [[60, 640], [1080, 640], [70, 30], [1090, 300]]) {
      g.beginPath();
      g.ellipse(x, y, 92, 58, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function stripedTexture(colors: string[]): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const step = 128 / colors.length;
    colors.forEach((col, i) => {
      g.fillStyle = col;
      g.fillRect(i * step, 0, step, 64);
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function colorize(geo: THREE.BufferGeometry, color: THREE.Color) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

const leafColor = new THREE.Color("#6ab04c");
const PARTICLE_EMOJI: Record<string, string> = {
  leaf: "🍃", coin: "🪙", water: "💧", spark: "✨", puff: "💨", heart: "❤️", skull: "💀",
};

interface Particle {
  sprite: THREE.Sprite;
  vx: number; vy: number; vz: number;
  life: number; max: number;
}

interface FloatText {
  sprite: THREE.Sprite;
  life: number; max: number;
}

interface PlotView {
  soil: THREE.Mesh;
  crop: THREE.Mesh | null;
  cropId: string | null;
  growth: number;
  ripe: THREE.Sprite;
  stage: string;
}

export class Renderer3D implements GameRenderer {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private groundMat: THREE.MeshStandardMaterial;
  private plots: PlotView[] = [];
  private soilGeos = { grass: null as unknown as THREE.BoxGeometry, tilled: null as unknown as THREE.BoxGeometry };
  private soilMats = {
    grass: new THREE.MeshStandardMaterial({ color: "#5f8f45", roughness: 0.95 }),
    tilled: new THREE.MeshStandardMaterial({ color: "#a97c4d", roughness: 1 }),
    planted: new THREE.MeshStandardMaterial({ color: "#8a5a2b", roughness: 1 }),
  };
  private cropMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  private player = new THREE.Group();
  private playerBody = new THREE.Group();
  private animals = new Map<number, { sprite: THREE.Sprite; shadow: THREE.Mesh; seed: number }>();
  private particles: Particle[] = [];
  private floats: FloatText[] = [];
  private rain: THREE.Points | null = null;
  private rainPositions: Float32Array | null = null;
  private shake = 0;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hitPoint = new THREE.Vector3();
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camDist = 950;
  private perfAcc = 0;
  private perfN = 0;
  private degraded = false;
  private disposed = false;
  private sparkGeo = new THREE.PlaneGeometry(1, 1);
  private shadowMat = new THREE.MeshBasicMaterial({ color: "#1c2b18", transparent: true, opacity: 0.28, depthWrite: false });

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(1.75, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene.background = new THREE.Color("#7fc4f2");
    this.scene.fog = new THREE.Fog("#7fc4f2", 1800, 4200);

    this.camera = new THREE.PerspectiveCamera(50, 1, 1, 6000);
    this.camera.position.set(0, 585, 745);
    this.camera.lookAt(0, 0, 0);

    this.hemi = new THREE.HemisphereLight("#dff1ff", "#4a6b3a", 0.85);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight("#fff4d6", 2.1);
    this.sun.position.set(-420, 900, 560);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -900;
    this.sun.shadow.camera.right = 900;
    this.sun.shadow.camera.top = 900;
    this.sun.shadow.camera.bottom = -900;
    this.sun.shadow.camera.near = 100;
    this.sun.shadow.camera.far = 2600;
    this.sun.shadow.bias = -0.0012;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.groundMat = new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1, metalness: 0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W, WORLD_H), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // wide lawn beyond the farm so the horizon never shows empty space
    const surround = new THREE.Mesh(
      new THREE.PlaneGeometry(6000, 6000),
      new THREE.MeshStandardMaterial({ color: "#5a8a46", roughness: 1 }),
    );
    surround.rotation.x = -Math.PI / 2;
    surround.position.y = -3;
    surround.receiveShadow = true;
    this.scene.add(surround);

    // darker rim so the farm reads as a diorama
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_W + 24, 26, WORLD_H + 24),
      new THREE.MeshStandardMaterial({ color: "#3c5a30", roughness: 1 }),
    );
    rim.position.y = -14;
    rim.receiveShadow = true;
    this.scene.add(rim);

    this.buildPlots();
    this.buildScenery();
    this.buildBuildings();
    this.buildPlayer();
    this.buildRain();
    this.resize();
  }

  // ---------------------------------------------------------- world pieces
  private buildPlots() {
    this.soilGeos.grass = new THREE.BoxGeometry(1, 1, 1);
    this.soilGeos.tilled = new THREE.BoxGeometry(1, 1, 1);

    for (let i = 0; i < 24; i++) {
      const r = plotRect(i);
      const soil = new THREE.Mesh(this.soilGeos.grass, this.soilMats.grass);
      soil.position.set(wx(r.x + r.w / 2), 4, wz(r.y + r.h / 2));
      soil.scale.set(r.w, 8, r.h);
      soil.receiveShadow = true;
      soil.castShadow = false;
      this.scene.add(soil);

      const ripe = new THREE.Sprite(new THREE.SpriteMaterial({
        map: emojiTexture("✨"), transparent: true, depthWrite: false,
      }));
      ripe.scale.set(34, 34, 1);
      ripe.position.set(wx(r.x + r.w / 2), 54, wz(r.y + r.h / 2));
      ripe.visible = false;
      this.scene.add(ripe);

      this.plots.push({ soil, crop: null, cropId: null, growth: -1, ripe, stage: "" });
    }
  }

  private box(w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildBuildings() {
    // ---------- farmhouse ----------
    const house = new THREE.Group();
    const hx = wx(HOUSE.x + HOUSE.w / 2);
    const hz = wz(HOUSE.y + HOUSE.h / 2);
    house.position.set(hx, 0, hz);
    house.add(this.box(150, 96, 104, "#f6e7c8", 0, 48, 0));
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(112, 62, 4),
      new THREE.MeshStandardMaterial({ color: "#b8452f", roughness: 0.85 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 126;
    roof.castShadow = true;
    house.add(roof);
    house.add(this.box(40, 62, 6, "#7b4a25", 0, 31, 53)); // door
    house.add(this.box(26, 22, 6, "#8ecae6", -48, 62, 53)); // window
    house.add(this.box(26, 22, 6, "#8ecae6", 48, 62, 53));
    this.scene.add(house);

    // ---------- market stall ----------
    const stall = new THREE.Group();
    stall.position.set(wx(STALL.x + STALL.w / 2), 0, wz(STALL.y + STALL.h / 2));
    stall.add(this.box(168, 12, 88, "#a9744f", 0, 46, 0)); // table top
    stall.add(this.box(150, 46, 70, "#8a5a2b", 0, 22, 0)); // body
    for (const px of [-78, 78]) {
      for (const pz of [-42, 42]) stall.add(this.box(10, 110, 10, "#6b4f2a", px, 55, pz));
    }
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(186, 8, 116),
      new THREE.MeshStandardMaterial({
        map: stripedTexture(["#e03131", "#fab005", "#2f9e44", "#1971c2"]),
        roughness: 0.9,
      }),
    );
    awning.position.y = 114;
    awning.rotation.x = -0.06;
    awning.castShadow = true;
    stall.add(awning);
    const produce = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture("🍅"), transparent: true, depthWrite: false }));
    produce.scale.set(30, 30, 1);
    produce.position.set(-40, 62, 24);
    stall.add(produce);
    const produce2 = produce.clone();
    produce2.material = new THREE.SpriteMaterial({ map: emojiTexture("🌽"), transparent: true, depthWrite: false });
    produce2.position.set(6, 62, 24);
    stall.add(produce2);
    this.scene.add(stall);

    // ---------- well ----------
    const well = new THREE.Group();
    well.position.set(wx(WELL.x + WELL.w / 2), 0, wz(WELL.y + WELL.h / 2));
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(38, 42, 34, 18),
      new THREE.MeshStandardMaterial({ color: "#9aa0a6", roughness: 0.95 }),
    );
    basin.position.y = 17;
    basin.castShadow = true;
    basin.receiveShadow = true;
    well.add(basin);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(31, 31, 4, 18),
      new THREE.MeshStandardMaterial({ color: "#4dabf7", roughness: 0.25, metalness: 0.1 }),
    );
    water.position.y = 32;
    well.add(water);
    for (const px of [-30, 30]) well.add(this.box(8, 76, 8, "#6b4f2a", px, 74, 0));
    const wellRoof = new THREE.Mesh(
      new THREE.ConeGeometry(52, 34, 4),
      new THREE.MeshStandardMaterial({ color: "#a0522d", roughness: 0.9 }),
    );
    wellRoof.rotation.y = Math.PI / 4;
    wellRoof.position.y = 122;
    wellRoof.castShadow = true;
    well.add(wellRoof);
    this.scene.add(well);

    // ---------- animal pen ----------
    const pen = new THREE.Group();
    pen.position.set(wx(PEN.x + PEN.w / 2), 0, wz(PEN.y + PEN.h / 2));
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(PEN.w - 14, 5, PEN.h - 14),
      new THREE.MeshStandardMaterial({ color: "#b08a5c", roughness: 1 }),
    );
    floor.position.y = 2.5;
    floor.receiveShadow = true;
    pen.add(floor);
    const postMat = new THREE.MeshStandardMaterial({ color: "#7b5a34", roughness: 0.95 });
    const railMat = postMat;
    const halfW = (PEN.w - 18) / 2;
    const halfD = (PEN.h - 18) / 2;
    for (let x = -halfW; x <= halfW; x += 34) {
      for (const z of [-halfD, halfD]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(7, 40, 7), postMat);
        post.position.set(x, 20, z);
        post.castShadow = true;
        pen.add(post);
      }
    }
    for (let z = -halfD + 34; z < halfD; z += 34) {
      for (const x of [-halfW, halfW]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(7, 40, 7), postMat);
        post.position.set(x, 20, z);
        post.castShadow = true;
        pen.add(post);
      }
    }
    for (const y of [16, 32]) {
      for (const z of [-halfD, halfD]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 5, 4), railMat);
        rail.position.set(0, y, z);
        rail.castShadow = true;
        pen.add(rail);
      }
      for (const x of [-halfW, halfW]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4, 5, halfD * 2), railMat);
        rail.position.set(x, y, 0);
        rail.castShadow = true;
        pen.add(rail);
      }
    }
    this.scene.add(pen);
  }

  private buildPlayer() {
    this.player.add(this.playerBody);
    this.playerBody.scale.setScalar(1.25);

    const legs = this.box(26, 26, 18, "#2b2b2b", 0, 13, 0);
    this.playerBody.add(legs);

    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(14, 18, 4, 10),
      new THREE.MeshStandardMaterial({ color: "#2f9e44", roughness: 0.8 }),
    );
    torso.position.y = 40;
    torso.castShadow = true;
    this.playerBody.add(torso);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(11, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#7a4a21", roughness: 0.9 }),
    );
    head.position.y = 62;
    head.castShadow = true;
    this.playerBody.add(head);

    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(20, 20, 4, 14),
      new THREE.MeshStandardMaterial({ color: "#e9c46a", roughness: 0.9 }),
    );
    hat.position.y = 71;
    hat.castShadow = true;
    this.playerBody.add(hat);
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 12, 9, 14),
      new THREE.MeshStandardMaterial({ color: "#f0d08a", roughness: 0.9 }),
    );
    crown.position.y = 76;
    crown.castShadow = true;
    this.playerBody.add(crown);

    const shadow = new THREE.Mesh(this.sparkGeo, this.shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(44, 30, 1);
    shadow.position.y = 1.2;
    this.player.add(shadow);

    this.scene.add(this.player);
  }

  // Low-poly bush trees outside the farm so the horizon is not empty lawn.
  private buildScenery() {
    let seed = 1337;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const spots: { x: number; z: number; s: number }[] = [];
    let guard = 0;
    while (spots.length < 34 && guard++ < 900) {
      const x = (rnd() - 0.5) * 3400;
      const z = -1500 + rnd() * 1780;
      if (Math.abs(x) < 650 && z > -470) continue;      // keep the farm clear
      if (Math.hypot(x, z) > 1850) continue;            // stay inside the lawn
      if (spots.some((q) => Math.hypot(q.x - x, q.z - z) < 150)) continue;
      spots.push({ x, z, s: 0.7 + rnd() * 0.85 });
    }
    if (!spots.length) return;

    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(7, 11, 48, 6),
      new THREE.MeshStandardMaterial({ color: "#6b4a2b", roughness: 1 }),
      spots.length,
    );
    const crowns = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(56, 0),
      new THREE.MeshStandardMaterial({ color: "#2f7d3a", roughness: 0.95, flatShading: true }),
      spots.length,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const tint = new THREE.Color();
    spots.forEach((sp, i) => {
      v.set(sp.x, 24 * sp.s, sp.z);
      sc.setScalar(sp.s);
      m.compose(v, q, sc);
      trunks.setMatrixAt(i, m);
      v.set(sp.x, 78 * sp.s, sp.z);
      sc.set(sp.s * 1.05, sp.s * 1.25, sp.s * 1.05);
      m.compose(v, q, sc);
      crowns.setMatrixAt(i, m);
      tint.setHSL(0.27 + (i % 5) * 0.012, 0.42, 0.32 + (i % 3) * 0.03);
      crowns.setColorAt(i, tint);
    });
    trunks.castShadow = true;
    crowns.castShadow = true;
    crowns.receiveShadow = true;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    this.scene.add(trunks, crowns);
  }

  private buildRain() {
    const count = 700;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * WORLD_W;
      positions[i * 3 + 1] = Math.random() * 900;
      positions[i * 3 + 2] = (Math.random() - 0.5) * WORLD_H;
    }
    this.rainPositions = positions;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: "#cfe8ff", size: 3, transparent: true, opacity: 0.65, depthWrite: false });
    this.rain = new THREE.Points(geo, mat);
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  // ---------------------------------------------------------- public API
  resize() {
    const parent = this.canvas.parentElement;
    const w = Math.max(320, parent ? parent.clientWidth : 900);
    const h = Math.max(240, parent ? parent.clientHeight : 600);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // keep the whole farm in frame whatever the aspect ratio
    const halfFov = (this.camera.fov * Math.PI) / 360;
    const need = (WORLD_W * 0.56) / (Math.tan(halfFov) * Math.max(0.5, this.camera.aspect));
    this.camDist = Math.min(1600, Math.max(820, need));
  }

  screenToWorld(x: number, y: number) {
    const w = this.canvas.clientWidth || 900;
    const h = this.canvas.clientHeight || 600;
    this.ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint);
    if (!hit) return null;
    const worldX = hit.x + HALF_W;
    const worldY = hit.z + HALF_H;
    if (worldX < -40 || worldY < -40 || worldX > WORLD_W + 40 || worldY > WORLD_H + 40) return null;
    return { x: Math.max(0, Math.min(WORLD_W, worldX)), y: Math.max(0, Math.min(WORLD_H, worldY)) };
  }

  applyFx(list: Fx[]) {
    for (const f of list) {
      if (f.kind === "shake") {
        this.shake = Math.min(16, this.shake + (f.power ?? 5));
      } else if (f.kind === "float" && f.text) {
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 96;
        const g = c.getContext("2d");
        if (g) {
          g.font = "bold 54px system-ui, sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.lineWidth = 8;
          g.strokeStyle = "rgba(0,0,0,0.55)";
          g.strokeText(f.text, 128, 50);
          g.fillStyle = f.color ?? "#ffffff";
          g.fillText(f.text, 128, 50);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
        sprite.scale.set(120, 45, 1);
        sprite.position.set(wx(f.x ?? 560), 90, wz(f.y ?? 360));
        this.scene.add(sprite);
        this.floats.push({ sprite, life: 0, max: 1.6 });
      } else if (f.kind === "particles") {
        const type = f.ptype ?? "spark";
        const emoji = PARTICLE_EMOJI[type] ?? "✨";
        const n = Math.min(24, f.count ?? 10);
        for (let i = 0; i < n; i++) {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
            map: emojiTexture(emoji), transparent: true, depthWrite: false,
          }));
          const s = 16 + Math.random() * 10;
          sprite.scale.set(s, s, 1);
          sprite.position.set(wx(f.x ?? 560), 40 + Math.random() * 25, wz(f.y ?? 360));
          this.scene.add(sprite);
          const a = Math.random() * Math.PI * 2;
          const speed = 40 + Math.random() * 90;
          this.particles.push({
            sprite,
            vx: Math.cos(a) * speed,
            vz: Math.sin(a) * speed,
            vy: 70 + Math.random() * 130,
            life: 0,
            max: 0.8 + Math.random() * 0.7,
          });
        }
        if (this.particles.length > 220) {
          const extra = this.particles.splice(0, this.particles.length - 220);
          for (const p of extra) this.killParticle(p);
        }
      }
    }
  }

  private killParticle(p: Particle) {
    this.scene.remove(p.sprite);
    p.sprite.material.dispose();
  }

  render(s: GameState, dt: number, now: number) {
    if (this.disposed) return;
    const step = Math.min(dt, 0.05);

    this.updatePlots(s, now);
    this.updatePlayer(s, step, now);
    this.updateAnimals(s, step, now);
    this.updateCamera(s, step, now);
    this.updateSky(s, now);
    this.updateWeather(s, step);
    this.updateParticles(step);
    this.updateFloats(step);

    this.trackPerf(dt);

    this.renderer.render(this.scene, this.camera);
  }

  // Weak GPUs (or software rendering) drop shadows and resolution instead of
  // turning the game into a slideshow.
  private trackPerf(dt: number) {
    if (this.degraded || this.perfN > 150) return;
    this.perfAcc += dt;
    this.perfN++;
    if (this.perfN === 150 && this.perfAcc / this.perfN > 0.042) {
      this.degraded = true;
      this.sun.castShadow = false;
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(this.canvas.clientWidth || 900, this.canvas.clientHeight || 600, false);
      this.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((mm) => { mm.needsUpdate = true; });
        else if (mat) mat.needsUpdate = true;
      });
    }
  }

  // ---------------------------------------------------------- per-frame updates
  private updatePlots(s: GameState, now: number) {
    for (let i = 0; i < this.plots.length; i++) {
      const view = this.plots[i];
      const p = s.plots[i];
      if (!p) continue;
      const r = plotRect(i);
      const planted = p.stage === "planted" && !!p.cropId;

      // soil look
      if (view.stage !== p.stage) {
        view.stage = p.stage;
        view.soil.material = p.stage === "grass" ? this.soilMats.grass : p.stage === "tilled" ? this.soilMats.tilled : this.soilMats.planted;
      }

      // crops
      const needsRebuild = planted && (view.cropId !== p.cropId || Math.abs(view.growth - p.growth) > 4);
      if (!planted && view.crop) {
        this.scene.remove(view.crop);
        view.crop.geometry.dispose();
        view.crop = null;
        view.cropId = null;
        view.growth = -1;
      } else if (planted && needsRebuild) {
        if (view.crop) {
          this.scene.remove(view.crop);
          view.crop.geometry.dispose();
        }
        const geo = this.buildCropGeometry(p.cropId!, p.growth);
        const mesh = new THREE.Mesh(geo, this.cropMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.set(wx(r.x + r.w / 2), 8, wz(r.y + r.h / 2));
        this.scene.add(mesh);
        view.crop = mesh;
        view.cropId = p.cropId;
        view.growth = p.growth;
      }

      if (view.crop) {
        // gentle sway
        view.crop.rotation.z = Math.sin(now * 1.6 + i) * 0.02;
        view.crop.rotation.x = Math.cos(now * 1.3 + i * 0.7) * 0.015;
      }

      const ripe = planted && p.growth >= 100;
      view.ripe.visible = ripe;
      if (ripe) {
        view.ripe.position.y = 52 + Math.sin(now * 3 + i) * 6;
        view.ripe.material.opacity = 0.75 + Math.sin(now * 4 + i) * 0.25;
      }
    }
  }

  private buildCropGeometry(cropId: string, growth: number) {
    const crop = cropById(cropId);
    const leaf = new THREE.Color(crop.leaf);
    const fruit = new THREE.Color(crop.fruit);
    const scale = 0.4 + 0.7 * (growth / 100);
    const spots: [number, number][] = [[-32, -22], [0, -24], [32, -22], [-32, 22], [0, 24], [32, 22]];
    const parts: THREE.BufferGeometry[] = [];

    for (const [px, pz] of spots) {
      const stem = 16 * scale;
      for (let l = 0; l < 3; l++) {
        const g = new THREE.SphereGeometry(10 * scale, 6, 5);
        g.scale(1.15, 0.62, 1.15);
        g.translate(px + Math.cos(l * 2.1) * 7 * scale, stem + 3 * scale, pz + Math.sin(l * 2.1) * 7 * scale);
        parts.push(colorize(g, leaf));
      }
      if (growth > 55) {
        const n = growth >= 100 ? 3 : 2;
        for (let f = 0; f < n; f++) {
          const g = new THREE.SphereGeometry(5.4 * scale, 6, 5);
          g.translate(px + Math.cos(f * 2.4 + 1) * 9 * scale, stem + 10 * scale, pz + Math.sin(f * 2.4 + 1) * 9 * scale);
          parts.push(colorize(g, fruit));
        }
      }
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged ?? new THREE.BufferGeometry();
  }

  private updatePlayer(s: GameState, dt: number, now: number) {
    const moving = Math.abs(s.inputX) + Math.abs(s.inputY) > 0.05;
    this.player.position.set(wx(s.px), 0, wz(s.py));
    const speed = moving ? (s.sprint ? 16 : 10) : 0;
    const bob = Math.sin(now * speed) * (moving ? 3 : 0.8);
    this.playerBody.position.y = bob;
    this.playerBody.rotation.y = moving ? Math.atan2(s.inputX, s.inputY) : Math.sin(now * 0.6) * 0.15;
    // tiny squash so it feels alive
    this.playerBody.scale.y = 1.25 * (1 + Math.sin(now * speed) * (moving ? 0.04 : 0.015));
    void dt;
  }

  private updateAnimals(s: GameState, dt: number, now: number) {
    const live = new Set<number>();
    for (let i = 0; i < s.animals.length; i++) {
      const a = s.animals[i];
      live.add(a.uid);
      let entry = this.animals.get(a.uid);
      if (!entry) {
        const def = livestockById(a.type);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: emojiTexture(def.icon), transparent: true, depthWrite: false,
        }));
        sprite.scale.set(58, 58, 1);
        const shadow = new THREE.Mesh(this.sparkGeo, this.shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.scale.set(44, 30, 1);
        this.scene.add(sprite);
        this.scene.add(shadow);
        entry = { sprite, shadow, seed: Math.random() * 100 };
        this.animals.set(a.uid, entry);
      }
      const t = now * 0.35 + entry.seed;
      const px = PEN.x + 50 + ((Math.sin(t) + 1) / 2) * (PEN.w - 100);
      const py = PEN.y + 55 + ((Math.cos(t * 0.8) + 1) / 2) * (PEN.h - 110);
      const hop = Math.abs(Math.sin(now * 3 + entry.seed)) * 6;
      entry.sprite.position.set(wx(px), 46 + hop, wz(py));
      entry.shadow.position.set(wx(px), 3.4, wz(py));
      void dt;
    }
    for (const [uid, entry] of this.animals) {
      if (!live.has(uid)) {
        this.scene.remove(entry.sprite);
        this.scene.remove(entry.shadow);
        entry.sprite.material.dispose();
        this.animals.delete(uid);
      }
    }
  }

  private updateCamera(s: GameState, dt: number, now: number) {
    // The whole farm stays in frame; the view leans towards the farmer so there
    // is still a sense of following him around the plot.
    const focusX = wx(s.px) * 0.22;
    const focusZ = wz(s.py) * 0.22;
    const sway = Math.sin(now * 0.35) * 16;
    const elev = 0.66; // ~38 degrees above the ground
    const desiredX = focusX + sway;
    const desiredY = this.camDist * Math.sin(elev);
    const desiredZ = focusZ + this.camDist * Math.cos(elev);
    const k = 1 - Math.pow(0.0015, dt);
    this.camera.position.x += (desiredX - this.camera.position.x) * k;
    this.camera.position.y += (desiredY - this.camera.position.y) * k;
    this.camera.position.z += (desiredZ - this.camera.position.z) * k;

    if (this.shake > 0.05) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.02, dt);
    } else {
      this.shake = 0;
    }

    this.camTarget.set(focusX, 40, focusZ - 40);
    this.camera.lookAt(this.camTarget);
  }

  private updateSky(s: GameState, now: number) {
    // t: 0 = dawn, 0.5 = noon, 1 = dusk
    const daylight = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, s.t))));
    const weatherDim = s.weather === "storm" ? 0.45 : s.weather === "heavy_rain" ? 0.6
      : s.weather === "light_rain" ? 0.75 : s.weather === "harmattan" ? 0.8
        : s.weather === "drought" ? 0.95 : 1;
    const bright = (0.28 + 0.72 * daylight) * weatherDim;

    const night = new THREE.Color("#0d1a2b");
    const dusk = new THREE.Color("#f0a35e");
    const day = new THREE.Color("#7fc4f2");
    const sky = new THREE.Color();
    if (daylight > 0.35) sky.copy(dusk).lerp(day, (daylight - 0.35) / 0.65);
    else sky.copy(night).lerp(dusk, daylight / 0.35);

    (this.scene.background as THREE.Color).copy(sky);
    if (this.scene.fog) this.scene.fog.color.copy(sky);

    this.sun.intensity = 0.15 + 2.0 * bright;
    this.sun.color.set(s.weather === "harmattan" ? "#ffd8a8" : daylight < 0.4 ? "#ffb27a" : "#fff4d6");
    this.sun.position.set(
      Math.cos(now * 0.02 + 0.6) * 620,
      520 + 420 * daylight,
      380 + Math.sin(now * 0.02) * 220,
    );
    this.sun.target.position.set(this.camTarget.x, 0, this.camTarget.z);

    this.hemi.intensity = 0.18 + 0.7 * bright;
    this.renderer.toneMappingExposure = 0.75 + 0.4 * bright;
  }

  private updateWeather(s: GameState, dt: number) {
    const rainy = s.weather === "light_rain" || s.weather === "heavy_rain" || s.weather === "storm";
    if (this.rain) {
      this.rain.visible = rainy;
      if (rainy && this.rainPositions) {
        const fall = (s.weather === "storm" ? 900 : 620) * dt;
        const pos = this.rainPositions;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i + 1] -= fall;
          pos[i] -= fall * 0.18;
          if (pos[i + 1] < 0) {
            pos[i + 1] = 850 + Math.random() * 120;
            pos[i] = this.camTarget.x + (Math.random() - 0.5) * WORLD_W;
            pos[i + 2] = this.camTarget.z + (Math.random() - 0.5) * WORLD_H;
          }
        }
        (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.killParticle(p);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 320 * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      if (p.sprite.position.y < 6) {
        p.sprite.position.y = 6;
        p.vy *= -0.3;
      }
      const t = p.life / p.max;
      p.sprite.material.opacity = 1 - t * t;
      const sc = p.sprite.scale.x * (1 + dt * 0.25);
      p.sprite.scale.set(sc, sc, 1);
    }
  }

  private updateFloats(dt: number) {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life += dt;
      if (f.life >= f.max) {
        this.scene.remove(f.sprite);
        f.sprite.material.map?.dispose();
        f.sprite.material.dispose();
        this.floats.splice(i, 1);
        continue;
      }
      f.sprite.position.y += 60 * dt;
      f.sprite.material.opacity = 1 - Math.pow(f.life / f.max, 2);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    this.groundMat.map?.dispose();
    this.renderer.dispose();
  }
}

export function webglAvailable(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const ctx = c.getContext("webgl2") || c.getContext("webgl");
    return !!ctx;
  } catch {
    return false;
  }
}
