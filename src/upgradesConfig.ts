import { Upgrades, CarStats } from "./types";

export const UPGRADE_PRICES = {
  engine: [0, 1200, 3000, 6500, 12000],   // Price for level 1 (owned), level 2, 3, 4, 5
  tires: [0, 1000, 2500, 5000, 10000],
  chassis: [0, 800, 2000, 4500, 8500],
  nitro: [0, 1100, 2800, 5500, 11000],
  spoiler: [0, 900, 2200, 4800, 9000],
};

export const UPGRADE_NAMES = {
  engine: "V8 Super-Charged Engine",
  tires: "R-Compound Racing Slicks",
  chassis: "Carbon-Fiber Monocoque Weight Reduction",
  nitro: "Multi-Stage Liquid Nitro Charger",
  spoiler: "Adaptive Aero Carbon Wing",
};

export const UPGRADE_DESCRIPTIONS = {
  engine: "Increases top speed and rapid mechanical acceleration on straightaways.",
  tires: "Drastically improves cornering grip and reduces drifting slide inertia.",
  chassis: "Lowers body weight, giving superior response, and reduces grass/sand friction penalty.",
  nitro: "Extends nitro boost duration capacity and injects raw explosive acceleration.",
  spoiler: "Generates massive downforce at speed, stabilizing your car's drift recovery.",
};

// Compute actual car physical properties based on upgrades
export function computeCarStats(upgrades: Upgrades): CarStats {
  const engineLvl = upgrades.engine;
  const tiresLvl = upgrades.tires;
  const chassisLvl = upgrades.chassis;
  const nitroLvl = upgrades.nitro;
  const spoilerLvl = upgrades.spoiler;

  // Base values
  const baseMaxSpeed = 7.5;      // pixels per frame in tick
  const baseAcceleration = 0.08;
  const baseHandling = 0.045;     // radians per frame in rotation speed
  const baseDriftGrip = 0.88;    // grip factor (smaller means more sliding/drifting)
  const baseWeight = 1200;       // kg
  const baseNitroCapacity = 120; // 120 frames (~2 seconds)

  return {
    // Engine upgrades top speed from 7.5 up to 12.0
    maxSpeed: baseMaxSpeed + (engineLvl - 1) * 1.1 + (spoilerLvl - 1) * 0.15,
    
    // Engine increases raw power, spoiler stabilizes
    acceleration: baseAcceleration + (engineLvl - 1) * 0.025 + (spoilerLvl - 1) * 0.005,
    
    // Tires improve handling rotation & grip (handling from 0.045 to 0.070, driftGrip from 0.88 to 0.97)
    handling: baseHandling + (tiresLvl - 1) * 0.006 + (spoilerLvl - 1) * 0.002,
    driftGrip: baseDriftGrip + (tiresLvl - 1) * 0.02 + (spoilerLvl - 1) * 0.005,
    
    // Chassis reduces weight (from 1200 down to 800 kg for rapid momentum shifts)
    weight: Math.max(700, baseWeight - (chassisLvl - 1) * 100),
    
    // Nitro extends frames (from 120 frames to 300 frames of power)
    nitroCapacity: baseNitroCapacity + (nitroLvl - 1) * 45,
  };
}
