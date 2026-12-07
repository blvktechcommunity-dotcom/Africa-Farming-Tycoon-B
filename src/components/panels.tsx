"use client";
import { CROPS, LIVESTOCK, EQUIPMENT, REGIONS, BUYERS, MISSIONS, WEATHER, fmtGHS, cropById } from "@/game/data";
import { netWorth, empireScore, sellPriceOf, type GameState } from "@/game/engine";

export interface Api {
  buySeed(id: string, qty: number): void;
  buyFert(n: number): void;
  buyFeed(n: number): void;
  buyEquip(id: string): void;
  hire(): void;
  fire(): void;
  sell(id: string): void;
  sellAll(): void;
  setBuyer(id: string): void;
  setSeed(id: string): void;
  buyAnimal(id: string): void;
  sellAnimal(uid: number): void;
  feed(): void;
  loan(amt: number): void;
  repay(amt: number): void;
  unlockRegion(id: string): void;
  setRegion(id: string): void;
  sleep(): void;
  setSpeed(n: number): void;
  save(): void;
  retire(): void;
}

function Bar({ v, color }: { v: number; color: string }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: color }} />
    </div>
  );
}

function Spark({ data, w = 72, h = 22 }: { data: number[]; w?: number; h?: number }) {
  if (data.length < 2) return <div style={{ width: w, height: h }} className="opacity-40 text-[10px]">—</div>;
  const min = Math.min(...data), max = Math.max(...data);
  const pts = data.slice(-16).map((v, i, a) => {
    const x = (i / (a.length - 1)) * w;
    const y = h - 2 - ((v - min) / (max - min + 0.001)) * (h - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const up = data[data.length - 1] >= data[0];
  return (
    <svg width={w} height={h} className="shrink-0">
      <polyline points={pts} fill="none" stroke={up ? "#8ce99a" : "#ffa8a8"} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ShopPanel({ s, api }: { s: GameState; api: Api }) {
  return (
    <div className="space-y-4">
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">🌱 SEEDS</h3>
        <div className="grid grid-cols-1 gap-1.5">
          {CROPS.map((c) => {
            const owned = s.seeds[c.id] ?? 0;
            const afford = s.cash >= c.seedCost;
            return (
              <div key={c.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 ${s.selectedSeed === c.id ? "bg-amber-400/20 ring-1 ring-amber-400/60" : "bg-white/5"}`}>
                <button onClick={() => api.setSeed(c.id)} className="text-2xl btn-juicy" title={c.description}>{c.icon}</button>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold leading-tight truncate">{c.name} <span className="text-white/40 font-normal">· {c.growthDays}d · ~{c.baseYield}kg</span></div>
                  <div className="text-[11px] text-white/50 leading-tight truncate">{c.description}</div>
                  <div className="text-[11px] text-emerald-300 font-semibold">Have: {owned} · {fmtGHS(c.seedCost)}/plot</div>
                </div>
                <button disabled={!afford} onClick={() => api.buySeed(c.id, 1)} className="btn-juicy rounded-lg bg-emerald-500/80 px-2 py-1 text-xs font-bold disabled:opacity-30">+1</button>
                <button disabled={s.cash < c.seedCost * 5} onClick={() => api.buySeed(c.id, 5)} className="btn-juicy rounded-lg bg-emerald-600/80 px-2 py-1 text-xs font-bold disabled:opacity-30">+5</button>
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">🧪 SUPPLIES</h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/5 p-2.5 text-center">
            <div className="text-2xl">🧪</div>
            <div className="text-xs font-bold">Fertilizer ×{s.fertilizer}</div>
            <div className="text-[11px] text-white/50">+45 fertility</div>
            <button onClick={() => api.buyFert(3)} className="btn-juicy mt-1 w-full rounded-lg bg-violet-500/80 py-1 text-xs font-bold">Buy 3 · ₵90</button>
          </div>
          <div className="rounded-xl bg-white/5 p-2.5 text-center">
            <div className="text-2xl">🌾</div>
            <div className="text-xs font-bold">Feed {Math.round(s.feed)}kg</div>
            <div className="text-[11px] text-white/50">Animals eat daily</div>
            <button onClick={() => api.buyFeed(25)} className="btn-juicy mt-1 w-full rounded-lg bg-violet-500/80 py-1 text-xs font-bold">Buy 25kg · ₵75</button>
          </div>
        </div>
      </section>
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">🚜 EQUIPMENT</h3>
        <div className="space-y-1.5">
          {EQUIPMENT.map((e) => {
            const owned = s.equipment.includes(e.id);
            return (
              <div key={e.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 ${owned ? "bg-emerald-500/15 ring-1 ring-emerald-400/40" : "bg-white/5"}`}>
                <span className="text-2xl">{e.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold leading-tight">{e.name}</div>
                  <div className="text-[11px] text-white/50 leading-tight">{e.blurb}{e.upkeep > 0 ? ` · ₵${e.upkeep}/day` : ""}</div>
                </div>
                {owned ? <span className="text-emerald-300 text-xs font-bold">OWNED ✓</span> :
                  <button disabled={s.cash < e.cost} onClick={() => api.buyEquip(e.id)} className="btn-juicy rounded-lg bg-amber-500/90 px-2.5 py-1 text-xs font-bold text-black disabled:opacity-30">{fmtGHS(e.cost)}</button>}
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">👷 WORKERS <span className="text-white/50 font-normal">· ₵25/day each</span></h3>
        <div className="flex items-center gap-2 rounded-xl bg-white/5 p-2.5">
          <span className="text-2xl">👷</span>
          <div className="flex-1 text-xs text-white/60">Auto-water, weed & harvest every hour</div>
          <button onClick={api.fire} className="btn-juicy rounded-lg bg-white/10 px-2.5 py-1 font-bold">−</button>
          <span className="font-black text-lg w-6 text-center">{s.workers}</span>
          <button onClick={api.hire} className="btn-juicy rounded-lg bg-amber-500/90 px-2.5 py-1 font-bold text-black">+</button>
        </div>
      </section>
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">🗺️ REGIONS</h3>
        <div className="space-y-1.5">
          {REGIONS.map((r) => {
            const un = s.unlockedRegions.includes(r.id);
            const cur = s.region === r.id;
            return (
              <div key={r.id} className={`rounded-xl px-2.5 py-1.5 ${cur ? "bg-amber-400/20 ring-1 ring-amber-400/60" : "bg-white/5"}`}>
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{r.icon}</span>
                  <div className="flex-1">
                    <div className="text-[13px] font-bold">{r.name} {cur && <span className="text-amber-300">· HERE</span>}</div>
                    <div className="text-[11px] text-white/50">{r.blurb}</div>
                  </div>
                  {!un ? (
                    <button disabled={s.cash < r.unlockCost} onClick={() => api.unlockRegion(r.id)} className="btn-juicy rounded-lg bg-amber-500/90 px-2 py-1 text-xs font-bold text-black disabled:opacity-30">{fmtGHS(r.unlockCost)}</button>
                  ) : !cur ? (
                    <button onClick={() => api.setRegion(r.id)} className="btn-juicy rounded-lg bg-sky-500/80 px-2 py-1 text-xs font-bold">Move</button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function MarketPanel({ s, api }: { s: GameState; api: Api }) {
  const prodIds = CROPS.map((c) => c.id).filter((id) => (s.produce[id] ?? 0) > 0.05);
  return (
    <div className="space-y-4">
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">🏪 SELL TO</h3>
        <div className="grid grid-cols-3 gap-2">
          {BUYERS.map((b) => {
            const locked = b.needs && !s.equipment.includes(b.needs);
            const cur = s.buyer === b.id;
            return (
              <button key={b.id} disabled={!!locked} onClick={() => api.setBuyer(b.id)} className={`btn-juicy rounded-xl p-2 text-center ${cur ? "bg-amber-400/25 ring-2 ring-amber-400" : "bg-white/5"} ${locked ? "opacity-40" : ""}`}>
                <div className="text-2xl">{b.icon}</div>
                <div className="text-[11px] font-bold leading-tight">{b.name}</div>
                <div className="text-[11px] text-emerald-300 font-bold">×{b.mult}{locked ? " 🔒🛺" : ""}</div>
                <div className="text-[10px] text-white/45">fee ₵{b.fee}</div>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-white/45 mt-1.5">Prices move with season, weather & AI farmers. Watch trends, sell high!</p>
      </section>
      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-amber-300">🧺 YOUR HARVEST</h3>
          <button onClick={api.sellAll} className="btn-juicy rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-black">SELL ALL 💰</button>
        </div>
        {prodIds.length === 0 && s.eggs < 0.5 && s.milk < 0.5 && (
          <div className="rounded-xl bg-white/5 p-4 text-center text-sm text-white/50">Barn is empty — harvest ripe crops ✨ then come back!</div>
        )}
        <div className="space-y-1.5">
          {prodIds.map((id) => {
            const c = cropById(id);
            const kg = s.produce[id] ?? 0;
            const pr = sellPriceOf(s, id);
            const hist = s.priceHistory[id] ?? [];
            const chg = hist.length > 1 ? ((hist[hist.length - 1] - hist[0]) / hist[0]) * 100 : 0;
            return (
              <div key={id} className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
                <span className="text-2xl">{c.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold">{c.name} <span className="text-amber-300">· {kg.toFixed(0)}kg</span></div>
                  <div className="text-[11px]">₵{pr.toFixed(2)}/kg <span className={chg >= 0 ? "price-up" : "price-down"}>{chg >= 0 ? "▲" : "▼"}{Math.abs(chg).toFixed(0)}%</span></div>
                </div>
                <Spark data={hist} />
                <button onClick={() => api.sell(id)} className="btn-juicy rounded-lg bg-emerald-500/90 px-2.5 py-1.5 text-xs font-black">+₵{Math.round(kg * pr).toLocaleString()}</button>
              </div>
            );
          })}
          {s.eggs >= 0.5 && (
            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
              <span className="text-2xl">🥚</span>
              <div className="flex-1"><div className="text-[13px] font-bold">Eggs <span className="text-amber-300">· {s.eggs.toFixed(0)}</span></div></div>
              <span className="text-[11px] text-white/50">via SELL ALL</span>
            </div>
          )}
          {s.milk >= 0.5 && (
            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
              <span className="text-2xl">🥛</span>
              <div className="flex-1"><div className="text-[13px] font-bold">Milk <span className="text-amber-300">· {s.milk.toFixed(0)}L</span></div></div>
              <span className="text-[11px] text-white/50">via SELL ALL</span>
            </div>
          )}
        </div>
      </section>
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">📊 ALL PRICES <span className="text-white/40 font-normal">(per kg @ your buyer)</span></h3>
        <div className="grid grid-cols-2 gap-1.5">
          {CROPS.map((c) => (
            <div key={c.id} className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1">
              <span className="text-lg">{c.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-bold truncate">{c.name}</div>
                <div className="text-[11px] text-emerald-300">₵{sellPriceOf(s, c.id).toFixed(2)}</div>
              </div>
              <Spark data={s.priceHistory[c.id] ?? []} w={52} h={18} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function AnimalsPanel({ s, api }: { s: GameState; api: Api }) {
  const need = s.animals.reduce((a, x) => a + (LIVESTOCK.find((l) => l.id === x.type)?.feedPerDay ?? 2), 0);
  return (
    <div className="space-y-4">
      <section className="rounded-xl bg-white/5 p-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-bold">🐄 Pen · {s.animals.length}/12</div>
            <div className="text-[11px] text-white/50">Feed stock: {Math.round(s.feed)}kg · need ~{need.toFixed(0)}kg/day</div>
            <div className="text-[11px] text-amber-300">🥚 {s.eggs.toFixed(0)} eggs · 🥛 {s.milk.toFixed(0)}L milk (sell via Market)</div>
          </div>
        </div>
        <div className="flex gap-2 mt-2">
          <button onClick={api.feed} className="btn-juicy flex-1 rounded-lg bg-amber-500/90 py-2 text-xs font-black text-black">FEED ALL 🍽️</button>
          <button onClick={() => api.buyFeed(25)} className="btn-juicy flex-1 rounded-lg bg-white/10 py-2 text-xs font-bold">+25kg feed ₵75</button>
        </div>
      </section>
      {s.animals.length > 0 && (
        <section>
          <h3 className="text-sm font-bold text-amber-300 mb-2">❤️ YOUR ANIMALS</h3>
          <div className="space-y-1.5">
            {s.animals.map((a) => {
              const d = LIVESTOCK.find((l) => l.id === a.type)!;
              return (
                <div key={a.uid} className="rounded-xl bg-white/5 px-2.5 py-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{d.icon}</span>
                    <div className="flex-1">
                      <div className="text-[13px] font-bold">{d.name} <span className="text-white/40 font-normal">· {a.age}d old</span></div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1 mt-1">
                        <div><div className="text-[10px] text-white/50">Health {Math.round(a.health)}%</div><Bar v={a.health} color={a.health > 50 ? "#8ce99a" : "#ff6b6b"} /></div>
                        <div><div className="text-[10px] text-white/50">Fed {Math.round(a.fed)}%</div><Bar v={a.fed} color={a.fed > 40 ? "#ffd43b" : "#ff922b"} /></div>
                      </div>
                    </div>
                    <button onClick={() => api.sellAnimal(a.uid)} className="btn-juicy rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold">Sell ₵{d.sellPrice}</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      <section>
        <h3 className="text-sm font-bold text-amber-300 mb-2">🛒 BUY LIVESTOCK</h3>
        <div className="grid grid-cols-1 gap-1.5">
          {LIVESTOCK.map((d) => (
            <div key={d.id} className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
              <span className="text-2xl">{d.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-bold">{d.name}</div>
                <div className="text-[11px] text-white/50 truncate">{d.description}</div>
                <div className="text-[11px] text-emerald-300">{d.product !== "Meat" && d.productPerDay > 0 ? `${d.productIcon} ${d.product} daily · ` : ""}feed {d.feedPerDay}kg/d</div>
              </div>
              <button disabled={s.cash < d.buyCost} onClick={() => api.buyAnimal(d.id)} className="btn-juicy rounded-lg bg-amber-500/90 px-2 py-1 text-xs font-bold text-black disabled:opacity-30">{fmtGHS(d.buyCost)}</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function FinancePanel({ s, api }: { s: GameState; api: Api }) {
  const nw = netWorth(s);
  const score = empireScore(s);
  const upkeep = s.workers * 25 + s.equipment.reduce((a, id) => a + (EQUIPMENT.find((e) => e.id === id)?.upkeep ?? 0), 0);
  return (
    <div className="space-y-4">
      <section className="rounded-xl bg-gradient-to-br from-amber-500/25 to-emerald-500/15 p-3 ring-1 ring-amber-400/30">
        <div className="text-[11px] text-white/60 font-bold tracking-wide">NET WORTH</div>
        <div className="text-3xl font-black text-amber-300">{fmtGHS(nw)}</div>
        <div className="text-xs text-white/60">Empire Score: <span className="text-white font-bold">{score.toLocaleString()}</span> · Day {s.day}</div>
        <div className="grid grid-cols-3 gap-2 mt-2 text-center">
          <div className="rounded-lg bg-black/30 p-1.5"><div className="text-[10px] text-white/50">CASH</div><div className="text-sm font-black text-emerald-300">{fmtGHS(s.cash)}</div></div>
          <div className="rounded-lg bg-black/30 p-1.5"><div className="text-[10px] text-white/50">EARNED</div><div className="text-sm font-black">{fmtGHS(s.earned)}</div></div>
          <div className="rounded-lg bg-black/30 p-1.5"><div className="text-[10px] text-white/50">SPENT</div><div className="text-sm font-black text-red-300">{fmtGHS(s.spent)}</div></div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-2 text-center text-[11px]">
          <div className="rounded-lg bg-black/30 p-1.5">🌾 {Math.round(s.harvestedKg)}kg<div className="text-white/40 text-[10px]">harvested</div></div>
          <div className="rounded-lg bg-black/30 p-1.5">💰 {Math.round(s.soldKg)}kg<div className="text-white/40 text-[10px]">sold</div></div>
          <div className="rounded-lg bg-black/30 p-1.5">🏆 {s.missionsDone.length}/{MISSIONS.length}<div className="text-white/40 text-[10px]">missions</div></div>
        </div>
      </section>
      <section className="rounded-xl bg-white/5 p-3">
        <div className="text-sm font-bold mb-1">🏦 Agricultural Bank {s.loan > 0 && <span className="text-red-300">· Debt {fmtGHS(s.loan)}</span>}</div>
        <div className="text-[11px] text-white/50 mb-2">5% daily interest · max ₵25,000 · upkeep ₵{upkeep}/day</div>
        <div className="grid grid-cols-3 gap-1.5">
          <button onClick={() => api.loan(1000)} className="btn-juicy rounded-lg bg-sky-500/80 py-1.5 text-xs font-bold">+₵1k</button>
          <button onClick={() => api.loan(5000)} className="btn-juicy rounded-lg bg-sky-500/80 py-1.5 text-xs font-bold">+₵5k</button>
          <button onClick={() => api.loan(10000)} className="btn-juicy rounded-lg bg-sky-500/80 py-1.5 text-xs font-bold">+₵10k</button>
        </div>
        {s.loan > 0 && (
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            <button onClick={() => api.repay(1000)} className="btn-juicy rounded-lg bg-emerald-500/80 py-1.5 text-xs font-bold">Repay ₵1k</button>
            <button onClick={() => api.repay(s.loan)} className="btn-juicy rounded-lg bg-emerald-600/80 py-1.5 text-xs font-bold">Repay ALL</button>
          </div>
        )}
      </section>
      <section className="rounded-xl bg-white/5 p-3">
        <div className="text-sm font-bold mb-2">🤖 Rival Farmers (market pressure)</div>
        {[...s.aiFarmers].sort((a, b) => b.worth - a.worth).map((a) => (
          <div key={a.name} className="flex items-center gap-2 py-1">
            <span className="text-lg">🧑‍🌾</span>
            <div className="flex-1 text-xs">{a.name}</div>
            <div className="text-xs font-bold text-white/70">{fmtGHS(a.worth)}</div>
          </div>
        ))}
        <div className="flex items-center gap-2 py-1 border-t border-white/10 mt-1 pt-2">
          <span className="text-lg">⭐</span>
          <div className="flex-1 text-xs font-bold">{s.playerName} (YOU)</div>
          <div className="text-xs font-black text-amber-300">{fmtGHS(nw)}</div>
        </div>
      </section>
      <section className="rounded-xl bg-white/5 p-3">
        <div className="text-sm font-bold mb-2">📜 Farm Journal</div>
        <div className="max-h-44 overflow-y-auto panel-scroll space-y-1">
          {s.events.map((e, i) => (
            <div key={i} className="text-[11px] text-white/60 leading-snug border-b border-white/5 pb-1">{e}</div>
          ))}
        </div>
      </section>
      <section className="grid grid-cols-2 gap-2">
        <button onClick={api.save} className="btn-juicy rounded-xl bg-sky-500/80 py-2.5 text-xs font-black">💾 SAVE FARM</button>
        <button onClick={api.retire} className="btn-juicy rounded-xl bg-white/10 py-2.5 text-xs font-black">🏁 RETIRE</button>
      </section>
    </div>
  );
}

export function MissionsPanel({ s }: { s: GameState }) {
  const val = (m: (typeof MISSIONS)[number]) => {
    switch (m.check) {
      case "harvest_kg": return s.harvestedKg;
      case "earn": return s.earned;
      case "animals": return s.animals.length;
      case "plots": return s.plots.filter((p) => p.stage === "planted").length;
      case "networth": return netWorth(s);
      case "day": return s.day;
      default: return 0;
    }
  };
  return (
    <div className="space-y-2">
      <p className="text-[11px] text-white/50">Complete story missions for big cash rewards. From small seeds to great empires! 🌱👑</p>
      {MISSIONS.map((m) => {
        const done = s.missionsDone.includes(m.id);
        const v = val(m);
        const pct = Math.min(100, (v / m.target) * 100);
        return (
          <div key={m.id} className={`rounded-xl p-2.5 ${done ? "bg-emerald-500/15 ring-1 ring-emerald-400/40" : "bg-white/5"}`}>
            <div className="flex items-center gap-2">
              <span className="text-2xl">{done ? "✅" : m.icon}</span>
              <div className="flex-1">
                <div className="text-[13px] font-bold">{m.name} {done && <span className="text-emerald-300">· DONE</span>}</div>
                <div className="text-[11px] text-white/55">{m.brief}</div>
              </div>
              <div className="text-[11px] font-black text-amber-300">+₵{m.reward.toLocaleString()}</div>
            </div>
            {!done && (
              <div className="mt-1.5">
                <Bar v={pct} color="#fab005" />
                <div className="text-[10px] text-white/45 mt-0.5">{Math.floor(v).toLocaleString()} / {m.target.toLocaleString()}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FarmPanel({ s, api, onAction }: { s: GameState; api: Api; onAction: () => void }) {
  const wx = WEATHER[s.weather];
  return (
    <div className="space-y-3">
      <button onClick={onAction} className="btn-juicy anim-glow w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3.5 text-lg font-black text-black">
        ⚡ DO FARM WORK <span className="text-sm font-bold">(E / Space)</span>
      </button>
      <section className="rounded-xl bg-white/5 p-2.5">
        <div className="text-[11px] font-bold text-white/50 mb-1.5">🌱 ACTIVE SEED — tap to change</div>
        <div className="flex gap-1.5 overflow-x-auto panel-scroll pb-1">
          {CROPS.map((c) => {
            const n = s.seeds[c.id] ?? 0;
            const cur = s.selectedSeed === c.id;
            return (
              <button key={c.id} onClick={() => api.setSeed(c.id)} className={`btn-juicy shrink-0 rounded-xl px-2 py-1.5 text-center min-w-[56px] ${cur ? "bg-amber-400/30 ring-2 ring-amber-400" : "bg-black/30"}`}>
                <div className="text-xl leading-none">{c.icon}</div>
                <div className={`text-[11px] font-black ${n > 0 ? "text-emerald-300" : "text-red-300/70"}`}>×{n}</div>
              </button>
            );
          })}
        </div>
        <div className="text-[11px] text-white/50 mt-1">{cropById(s.selectedSeed).name} · {cropById(s.selectedSeed).description}</div>
      </section>
      <section className="rounded-xl bg-white/5 p-2.5">
        <div className="flex items-center gap-2">
          <span className="text-3xl">{wx.icon}</span>
          <div className="flex-1">
            <div className="text-sm font-bold">{wx.name} · Day {s.day}</div>
            <div className="text-[11px] text-white/55">{wx.desc}</div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
          {s.forecast.map((f, i) => (
            <div key={i} className="rounded-lg bg-black/30 py-1.5">
              <div className="text-[10px] text-white/45">D{s.day + i + 1}</div>
              <div className="text-xl leading-none">{WEATHER[f].icon}</div>
              <div className="text-[10px] text-white/60">{WEATHER[f].name}</div>
            </div>
          ))}
        </div>
        <div className="text-[10px] text-white/35 mt-1">📡 Forecast is usually right… but not always!</div>
      </section>
      <div className="grid grid-cols-3 gap-2">
        <button onClick={api.sleep} className="btn-juicy rounded-xl bg-indigo-500/80 py-2.5 text-xs font-black">😴 SLEEP<br /><span className="font-normal opacity-70">next day (H)</span></button>
        <button onClick={api.sellAll} className="btn-juicy rounded-xl bg-emerald-500/90 py-2.5 text-xs font-black">💰 SELL<br /><span className="font-normal opacity-70">all (Q)</span></button>
        <button onClick={api.feed} className="btn-juicy rounded-xl bg-orange-500/80 py-2.5 text-xs font-black">🍽️ FEED<br /><span className="font-normal opacity-70">animals</span></button>
      </div>
      <section className="rounded-xl bg-white/5 p-2.5">
        <div className="text-[11px] font-bold text-white/50 mb-1">⌨️ CONTROLS</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-white/60">
          <span><b className="text-white">WASD</b> move</span><span><b className="text-white">Shift</b> sprint</span>
          <span><b className="text-white">E/Space</b> farm work</span><span><b className="text-white">H</b> sleep</span>
          <span><b className="text-white">Q</b> sell all</span><span><b className="text-white">B</b> shop</span>
          <span><b className="text-white">1/2/3</b> speed</span><span><b className="text-white">Esc</b> pause</span>
        </div>
      </section>
    </div>
  );
}
