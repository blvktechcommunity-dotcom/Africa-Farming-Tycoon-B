// ============================================================
// AFRICAN FARMING TYCOON — Game Data Definitions
// Ghana setting: crops, livestock, equipment, regions, missions
// ============================================================

export type CropCategory = "food" | "vegetable" | "cash" | "fruit";

export interface CropDef {
  id: string;
  name: string;
  category: CropCategory;
  icon: string; // emoji for UI + canvas fallback
  leaf: string; // canvas leaf color
  fruit: string; // canvas fruit color
  seedCost: number; // GHS per plot
  growthDays: number; // days to mature (game days)
  waterNeed: number; // 0-100 daily consumption factor
  fertNeed: number; // fertility drain per day
  baseYield: number; // kg per plot
  basePrice: number; // GHS per kg
  description: string;
  stamina: number; // drought tolerance 0-1
}

export const CROPS: CropDef[] = [
  // FOOD CROPS
  { id: "maize", name: "Maize", category: "food", icon: "🌽", leaf: "#3e9e4f", fruit: "#f2c230", seedCost: 12, growthDays: 3, waterNeed: 45, fertNeed: 8, baseYield: 42, basePrice: 6.5, description: "Ghana's staple. Fast, reliable, always in demand.", stamina: 0.5 },
  { id: "rice", name: "Rice", category: "food", icon: "🌾", leaf: "#7cc46a", fruit: "#e8d98a", seedCost: 18, growthDays: 4, waterNeed: 70, fertNeed: 10, baseYield: 48, basePrice: 8.2, description: "Thirsty but profitable. Loves rainy season.", stamina: 0.3 },
  { id: "cassava", name: "Cassava", category: "food", icon: "🥔", leaf: "#4d8f3a", fruit: "#c9a876", seedCost: 10, growthDays: 4, waterNeed: 30, fertNeed: 6, baseYield: 60, basePrice: 4.8, description: "Drought-hardy root. Survives harmattan.", stamina: 0.85 },
  { id: "yam", name: "Yam", category: "food", icon: "🍠", leaf: "#5aa348", fruit: "#a9744f", seedCost: 22, growthDays: 5, waterNeed: 40, fertNeed: 12, baseYield: 55, basePrice: 9.5, description: "Prestige tuber. High value, slow grower.", stamina: 0.55 },
  { id: "plantain", name: "Plantain", category: "food", icon: "🍌", leaf: "#2f9e44", fruit: "#8fd14f", seedCost: 26, growthDays: 6, waterNeed: 55, fertNeed: 10, baseYield: 70, basePrice: 7.8, description: "Perennial favourite. Big bunches.", stamina: 0.6 },
  { id: "cowpea", name: "Cowpea", category: "food", icon: "🫘", leaf: "#66a852", fruit: "#d9c9a3", seedCost: 8, growthDays: 2, waterNeed: 25, fertNeed: 2, baseYield: 28, basePrice: 11.0, description: "Super-fast beans. Fixes nitrogen, restores soil!", stamina: 0.8 },
  { id: "groundnut", name: "Groundnut", category: "food", icon: "🥜", leaf: "#6aa84f", fruit: "#c68a3c", seedCost: 14, growthDays: 3, waterNeed: 30, fertNeed: 4, baseYield: 34, basePrice: 12.5, description: "Northern star. Great cash turnaround.", stamina: 0.75 },
  // VEGETABLES
  { id: "tomato", name: "Tomatoes", category: "vegetable", icon: "🍅", leaf: "#3d8b37", fruit: "#e03131", seedCost: 16, growthDays: 2, waterNeed: 55, fertNeed: 12, baseYield: 38, basePrice: 10.5, description: "Market queen. Volatile price, huge upside.", stamina: 0.35 },
  { id: "pepper", name: "Pepper", category: "vegetable", icon: "🌶️", leaf: "#2f9e44", fruit: "#d6336c", seedCost: 14, growthDays: 2, waterNeed: 45, fertNeed: 10, baseYield: 26, basePrice: 14.0, description: "Hot demand, hot price.", stamina: 0.45 },
  { id: "onion", name: "Onion", category: "vegetable", icon: "🧅", leaf: "#74c69d", fruit: "#b56576", seedCost: 12, growthDays: 3, waterNeed: 35, fertNeed: 8, baseYield: 40, basePrice: 9.0, description: "Stores well. Steady earner.", stamina: 0.65 },
  { id: "okra", name: "Okra", category: "vegetable", icon: "🫛", leaf: "#40916c", fruit: "#95d5b2", seedCost: 10, growthDays: 2, waterNeed: 40, fertNeed: 8, baseYield: 30, basePrice: 8.8, description: "Soup essential. Quick harvest.", stamina: 0.6 },
  // CASH CROPS
  { id: "cocoa", name: "Cocoa", category: "cash", icon: "🍫", leaf: "#2d6a4f", fruit: "#7f4f24", seedCost: 60, growthDays: 8, waterNeed: 50, fertNeed: 8, baseYield: 45, basePrice: 28.0, description: "Ghana's gold. Slow but extremely valuable.", stamina: 0.5 },
  { id: "cashew", name: "Cashew", category: "cash", icon: "🌰", leaf: "#52796f", fruit: "#dda15e", seedCost: 45, growthDays: 7, waterNeed: 30, fertNeed: 6, baseYield: 40, basePrice: 22.0, description: "Export earner. Drought tolerant.", stamina: 0.8 },
  { id: "cotton", name: "Cotton", category: "cash", icon: "☁️", leaf: "#6a994e", fruit: "#f8f9fa", seedCost: 30, growthDays: 5, waterNeed: 35, fertNeed: 10, baseYield: 36, basePrice: 15.0, description: "White gold of the north.", stamina: 0.7 },
  // FRUITS
  { id: "mango", name: "Mango", category: "fruit", icon: "🥭", leaf: "#2b9348", fruit: "#ff9f1c", seedCost: 40, growthDays: 6, waterNeed: 40, fertNeed: 8, baseYield: 65, basePrice: 9.8, description: "Sweet seasonal profits.", stamina: 0.65 },
  { id: "pineapple", name: "Pineapple", category: "fruit", icon: "🍍", leaf: "#55a630", fruit: "#ffc300", seedCost: 35, growthDays: 5, waterNeed: 55, fertNeed: 12, baseYield: 60, basePrice: 8.5, description: "Juicy export favourite.", stamina: 0.5 },
  { id: "watermelon", name: "Watermelon", category: "fruit", icon: "🍉", leaf: "#358f56", fruit: "#2ec4b6", seedCost: 20, growthDays: 3, waterNeed: 60, fertNeed: 12, baseYield: 80, basePrice: 5.5, description: "Heavy & thirsty. Bulk cash.", stamina: 0.4 },
];

export const cropById = (id: string): CropDef => CROPS.find((c) => c.id === id) ?? CROPS[0];

// ---------------- Livestock ----------------
export interface LivestockDef {
  id: string;
  name: string;
  icon: string;
  buyCost: number;
  sellPrice: number;
  feedPerDay: number;
  waterPerDay: number;
  product: string; // egg | milk | meat | none
  productIcon: string;
  productPerDay: number; // units
  productPrice: number;
  description: string;
}

export const LIVESTOCK: LivestockDef[] = [
  { id: "chicken", name: "Chicken", icon: "🐔", buyCost: 45, sellPrice: 70, feedPerDay: 1.2, waterPerDay: 1, product: "Eggs", productIcon: "🥚", productPerDay: 0.8, productPrice: 3.5, description: "Daily eggs. Cheap to start." },
  { id: "guinea", name: "Guinea Fowl", icon: "🦃", buyCost: 60, sellPrice: 95, feedPerDay: 1.4, waterPerDay: 1, product: "Eggs", productIcon: "🥚", productPerDay: 0.6, productPrice: 4.5, description: "Hardy northern bird. Premium eggs." },
  { id: "goat", name: "Goat", icon: "🐐", buyCost: 350, sellPrice: 550, feedPerDay: 4, waterPerDay: 3, product: "Milk", productIcon: "🥛", productPerDay: 1.2, productPrice: 9, description: "Eats anything. Gives milk." },
  { id: "sheep", name: "Sheep", icon: "🐑", buyCost: 400, sellPrice: 620, feedPerDay: 4.5, waterPerDay: 3, product: "Milk", productIcon: "🥛", productPerDay: 0.8, productPrice: 10, description: "Gentle grazer. Wool + milk value." },
  { id: "pig", name: "Pig", icon: "🐖", buyCost: 500, sellPrice: 900, feedPerDay: 7, waterPerDay: 5, product: "Meat", productIcon: "🍖", productPerDay: 0, productPrice: 0, description: "Fattens fast. Sell for big profit." },
  { id: "cattle", name: "Cattle", icon: "🐄", buyCost: 2500, sellPrice: 4200, feedPerDay: 14, waterPerDay: 12, product: "Milk", productIcon: "🥛", productPerDay: 6, productPrice: 8, description: "The ultimate asset. Daily milk river." },
  { id: "rabbit", name: "Rabbit", icon: "🐇", buyCost: 35, sellPrice: 60, feedPerDay: 1, waterPerDay: 0.8, product: "Meat", productIcon: "🍖", productPerDay: 0, productPrice: 0, description: "Breeds like... rabbits. Fast turnover." },
  { id: "duck", name: "Duck", icon: "🦆", buyCost: 50, sellPrice: 80, feedPerDay: 1.5, waterPerDay: 2, product: "Eggs", productIcon: "🥚", productPerDay: 0.7, productPrice: 3.8, description: "Loves water. Steady layers." },
];

export const livestockById = (id: string): LivestockDef => LIVESTOCK.find((l) => l.id === id) ?? LIVESTOCK[0];

// ---------------- Equipment ----------------
export interface EquipmentDef {
  id: string;
  name: string;
  icon: string;
  cost: number;
  upkeep: number;
  blurb: string;
  effect: string;
}

export const EQUIPMENT: EquipmentDef[] = [
  { id: "hoe2", name: "Improved Hoe", icon: "⛏️", cost: 120, upkeep: 0, blurb: "Till 2x faster", effect: "tillSpeed" },
  { id: "knapsack", name: "Knapsack Sprayer", icon: "🧴", cost: 280, upkeep: 2, blurb: "Pests cleared instantly", effect: "spray" },
  { id: "can2", name: "Big Watering Can", icon: "🪣", cost: 150, upkeep: 0, blurb: "Water +70 per use", effect: "waterPlus" },
  { id: "bicycle", name: "Bicycle", icon: "🚲", cost: 450, upkeep: 3, blurb: "+6% market prices, move faster", effect: "move1" },
  { id: "sprinkler", name: "Sprinkler Set", icon: "💦", cost: 900, upkeep: 8, blurb: "Auto-waters 4 driest plots daily", effect: "autoWater" },
  { id: "motor", name: "Motorbike", icon: "🛵", cost: 1800, upkeep: 12, blurb: "+12% market prices, much faster", effect: "move2" },
  { id: "pump", name: "Solar Pump", icon: "☀️", cost: 2200, upkeep: 6, blurb: "All plots +25 water daily, free", effect: "pump" },
  { id: "trike", name: "Tricycle (Aboboyaa)", icon: "🛺", cost: 4500, upkeep: 25, blurb: "+20% prices, unlock Accra buyer", effect: "move3" },
  { id: "tractor", name: "Tractor", icon: "🚜", cost: 12000, upkeep: 60, blurb: "Till ALL plots instantly, +15% yield", effect: "tractor" },
  { id: "harvester", name: "Mini Harvester", icon: "🌾", cost: 18000, upkeep: 80, blurb: "Auto-harvests ripe plots", effect: "autoHarvest" },
];

// ---------------- Regions ----------------
export interface RegionDef {
  id: string;
  name: string;
  icon: string;
  unlockCost: number;
  rainBonus: number; // 0..1 extra rain chance
  fertilityBonus: number; // starting fertility add
  priceBonus: number; // market price mult
  blurb: string;
}

export const REGIONS: RegionDef[] = [
  { id: "ashanti", name: "Ashanti Farm", icon: "🌳", unlockCost: 0, rainBonus: 0.1, fertilityBonus: 10, priceBonus: 0, blurb: "Balanced forest soils. Your home." },
  { id: "northern", name: "Northern Plains", icon: "🌅", unlockCost: 3500, rainBonus: -0.18, fertilityBonus: -5, priceBonus: 0.08, blurb: "Dry & sunny. Groundnut + livestock thrive. +8% prices." },
  { id: "volta", name: "Volta Riverside", icon: "🌊", unlockCost: 6000, rainBonus: 0.22, fertilityBonus: 15, priceBonus: 0.05, blurb: "Lush & wet. Rice & plantain paradise." },
  { id: "accra", name: "Accra Peri-Urban", icon: "🏙️", unlockCost: 12000, rainBonus: 0, fertilityBonus: 0, priceBonus: 0.25, blurb: "City demand! +25% all prices." },
];

// ---------------- Buyers ----------------
export interface BuyerDef {
  id: string;
  name: string;
  icon: string;
  mult: number;
  fee: number;
  needs: string | null; // equipment id required
  blurb: string;
}

export const BUYERS: BuyerDef[] = [
  { id: "farmgate", name: "Farm Gate", icon: "🏠", mult: 0.85, fee: 0, needs: null, blurb: "Buyers come to you. Low price, zero hassle." },
  { id: "kumasi", name: "Kumasi Market", icon: "🏪", mult: 1.0, fee: 15, needs: null, blurb: "Busy regional market. Fair prices." },
  { id: "accra", name: "Accra Export", icon: "🚚", mult: 1.35, fee: 60, needs: "trike", blurb: "Premium export prices. Needs transport." },
];

// ---------------- Missions ----------------
export interface MissionDef {
  id: string;
  name: string;
  icon: string;
  brief: string;
  target: number;
  reward: number;
  check: "harvest_kg" | "earn" | "animals" | "plots" | "day" | "networth" | "sell_eggs" | "repay";
}

export const MISSIONS: MissionDef[] = [
  { id: "m1", name: "First Fruits", icon: "🌱", brief: "Harvest 50kg of any crop", target: 50, reward: 200, check: "harvest_kg" },
  { id: "m2", name: "Market Day", icon: "💰", brief: "Earn GHS 1,500 from sales", target: 1500, reward: 300, check: "earn" },
  { id: "m3", name: "Shepherd", icon: "🐐", brief: "Own 4 animals", target: 4, reward: 400, check: "animals" },
  { id: "m4", name: "Expansion", icon: "🚜", brief: "Have 8 planted plots at once", target: 8, reward: 600, check: "plots" },
  { id: "m5", name: "School Supply", icon: "🏫", brief: "Harvest 200kg total (feed the schools)", target: 200, reward: 900, check: "harvest_kg" },
  { id: "m6", name: "Tycoon Rising", icon: "📈", brief: "Reach GHS 10,000 net worth", target: 10000, reward: 1200, check: "networth" },
  { id: "m7", name: "Agri Empire", icon: "🏭", brief: "Reach GHS 30,000 net worth", target: 30000, reward: 3000, check: "networth" },
  { id: "m8", name: "Legend", icon: "👑", brief: "Reach GHS 60,000 net worth", target: 60000, reward: 6000, check: "networth" },
];

// ---------------- Weather ----------------
export type WeatherKind = "sunny" | "cloudy" | "light_rain" | "heavy_rain" | "storm" | "harmattan" | "drought" | "heatwave";

export interface WeatherDef {
  id: WeatherKind;
  name: string;
  icon: string;
  growthMult: number;
  waterDelta: number; // added to all plots per hour
  desc: string;
}

export const WEATHER: Record<WeatherKind, WeatherDef> = {
  sunny: { id: "sunny", name: "Sunny", icon: "☀️", growthMult: 1.0, waterDelta: -2.2, desc: "Perfect growing sun." },
  cloudy: { id: "cloudy", name: "Cloudy", icon: "☁️", growthMult: 0.9, waterDelta: -1.0, desc: "Cool and calm." },
  light_rain: { id: "light_rain", name: "Light Rain", icon: "🌦️", growthMult: 1.25, waterDelta: 4.5, desc: "Blessing from the skies!" },
  heavy_rain: { id: "heavy_rain", name: "Heavy Rain", icon: "🌧️", growthMult: 1.1, waterDelta: 9, desc: "Soaking rains. Watch for floods." },
  storm: { id: "storm", name: "Storm", icon: "⛈️", growthMult: 0.7, waterDelta: 12, desc: "Dangerous storm! Crops stressed." },
  harmattan: { id: "harmattan", name: "Harmattan", icon: "🌫️", growthMult: 0.6, waterDelta: -3.5, desc: "Dry dusty winds from the Sahara." },
  drought: { id: "drought", name: "Drought", icon: "🏜️", growthMult: 0.4, waterDelta: -5, desc: "No rain. Irrigate or lose crops!" },
  heatwave: { id: "heatwave", name: "Heatwave", icon: "🔥", growthMult: 0.55, waterDelta: -4.5, desc: "Scorching heat. Animals suffer." },
};

export const DAY_LENGTH_SEC = 75; // one game day in real seconds at 1x
export const START_CASH = 2000;

export function fmtGHS(n: number): string {
  const v = Math.round(n);
  return "₵" + v.toLocaleString("en-GH");
}
