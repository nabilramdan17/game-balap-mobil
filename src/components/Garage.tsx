import React, { useState, useEffect } from "react";
import { Upgrades, CarStats } from "../types";
import { UPGRADE_PRICES, UPGRADE_NAMES, UPGRADE_DESCRIPTIONS, computeCarStats } from "../upgradesConfig";
import { Hammer, Paintbrush, Zap, Settings, Trophy, HelpCircle, Volume2, VolumeX } from "lucide-react";
import { gameSoundManager } from "./SoundManager";

interface GarageProps {
  upgrades: Upgrades;
  setUpgrades: (upgrades: Upgrades) => void;
  cash: number;
  setCash: (cash: number) => void;
  onBack: () => void;
}

export default function Garage({ upgrades, setUpgrades, cash, setCash, onBack }: GarageProps) {
  const [activeTab, setActiveTab] = useState<"performance" | "visuals">("performance");
  const stats = computeCarStats(upgrades);
  const maxStats = computeCarStats({
    engine: 5,
    tires: 5,
    nitro: 5,
    chassis: 5,
    spoiler: 5,
    color: "#000",
    neon: "none"
  });

  const [soundMuted, setSoundMuted] = useState(gameSoundManager.getMuted());

  const handleMuteToggle = () => {
    const isMute = !soundMuted;
    setSoundMuted(isMute);
    gameSoundManager.setMute(isMute);
  };

  const buyUpgrade = (category: keyof typeof UPGRADE_PRICES) => {
    const currentLvl = upgrades[category] as number;
    if (currentLvl >= 5) return; // Max level

    const cost = UPGRADE_PRICES[category][currentLvl]; // Cost of the NEXT level
    if (cash >= cost) {
      const nextUpgrades = {
        ...upgrades,
        [category]: currentLvl + 1
      };
      setUpgrades(nextUpgrades);
      setCash(cash - cost);
      localStorage.setItem("racer_upgrades", JSON.stringify(nextUpgrades));
      localStorage.setItem("racer_cash", (cash - cost).toString());
      gameSoundManager.init();
      gameSoundManager.playCrash(4); // Play a neat upgrade sound!
    }
  };

  // Preset Colors
  const PAINT_COLORS = [
    { name: "Tokyo Pink", hex: "#ec4899" },
    { name: "Supercar Red", hex: "#f43f5e" },
    { name: "Hyper Blue", hex: "#3b82f6" },
    { name: "Acid Lime", hex: "#10b981" },
    { name: "Scream Yellow", hex: "#eab308" },
    { name: "Carbon Black", hex: "#1f2937" },
    { name: "Alabaster Orange", hex: "#f97316" },
    { name: "Matte Violet", hex: "#8b5cf6" },
  ];

  const NEON_COLORS = [
    { name: "Disabled", hex: "none" },
    { name: "Cyan Spark", hex: "#00f0ff" },
    { name: "Pulse Magenta", hex: "#ff007f" },
    { name: "Laser Lime", hex: "#39ff14" },
    { name: "Electric Amber", hex: "#ffb000" },
    { name: "Frost White", hex: "#ffffff" },
  ];

  const selectColor = (hex: string) => {
    const nextUpgrades = { ...upgrades, color: hex };
    setUpgrades(nextUpgrades);
    localStorage.setItem("racer_upgrades", JSON.stringify(nextUpgrades));
  };

  const selectNeon = (hex: string) => {
    const nextUpgrades = { ...upgrades, neon: hex };
    setUpgrades(nextUpgrades);
    localStorage.setItem("racer_upgrades", JSON.stringify(nextUpgrades));
  };

  return (
    <div className="w-full max-w-5xl mx-auto p-4 md:p-6" id="garage-container">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-6 mb-6">
        <div>
          <span className="text-xs uppercase tracking-[0.25em] text-zinc-500 font-bold mb-1 block">PERFORMANCE WORKSHOP</span>
          <h1 className="text-3xl font-black italic tracking-tighter text-white uppercase">
            PADDOCK GARAGE
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed max-w-md mt-0.5">
            Optimize aerodynamics, select custom metallic body finishes, toggle underglow arrays, and buy extreme engine tuning modules.
          </p>
        </div>

        <div className="flex items-center gap-3.5">
          <div className="bg-zinc-900/50 border border-white/5 rounded-lg px-4 py-2.5 flex items-center gap-3 animate-fade-in">
            <Trophy className="w-5 h-4.5 text-orange-400 fill-orange-400/10" />
            <div>
              <div className="text-[9px] text-zinc-500 font-bold tracking-wider uppercase font-mono">YOUR BANKROLL</div>
              <div className="text-lg font-black text-zinc-100 font-mono">
                {cash.toLocaleString()} <span className="text-orange-500 text-sm italic font-bold">vR</span>
              </div>
            </div>
          </div>

          <button
            onClick={handleMuteToggle}
            className="p-3 bg-zinc-900 border border-white/5 hover:border-white/10 text-zinc-400 hover:text-white rounded-lg cursor-pointer transition-colors"
          >
            {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={onBack}
            className="bg-orange-600 shadow-[0_0_20px_rgba(234,88,12,0.25)] hover:bg-orange-500 text-black font-black py-3 px-6 rounded-lg text-xs uppercase tracking-widest italic cursor-pointer transition-all duration-200"
          >
            Return to Paddock
          </button>
        </div>
      </div>

      {/* Main Grid: Left is Vehicle Preview & Stats, Right is Actions Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left 5 Columns: Vehicle visualizer */}
        <div className="lg:col-span-5 space-y-6">
          <div className="relative bg-zinc-950 rounded-xl border border-white/5 p-6 flex flex-col items-center overflow-hidden h-[240px] md:h-[300px] justify-center shadow-inner">
            
            {/* Ambient Background Grid */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#222_1px,transparent_1px),linear-gradient(to_bottom,#222_1px,transparent_1px)] bg-[size:16px_16px] opacity-30"></div>
            
            {/* Upgraded Aero Wing Visualizer */}
            <div className="absolute top-4 left-4 bg-zinc-900/90 border border-white/10 rounded px-2.5 py-1 text-[10px] font-mono font-bold text-zinc-400 flex items-center gap-1.5 backdrop-blur">
              <Zap className="w-3.5 h-3.5 text-orange-400 animate-pulse" />
              KERB WT: {stats.weight}KG
            </div>

            {/* Neon glowing aura behind car */}
            {upgrades.neon !== "none" && (
              <div
                className="absolute w-44 h-24 rounded-full blur-3xl transition-all duration-500 opacity-80"
                style={{ backgroundColor: upgrades.neon }}
              ></div>
            )}

            {/* Beautiful Car Top-Down Vector Preview */}
            <div className="relative z-10 scale-125 transition-transform duration-500 hover:scale-[1.35] cursor-pointer">
              <svg width="140" height="70" viewBox="0 0 140 70" fill="none">
                {/* Wheels front-left */}
                <rect x="25" y="4" width="18" height="9" rx="2" fill="#111" stroke="#222" />
                {/* Wheels front-right */}
                <rect x="25" y="57" width="18" height="9" rx="2" fill="#111" stroke="#222" />
                {/* Wheels rear-left */}
                <rect x="95" y="3" width="22" height="11" rx="2" fill="#111" stroke="#222" />
                {/* Wheels rear-right */}
                <rect x="95" y="56" width="22" height="11" rx="2" fill="#111" stroke="#222" />

                {/* Chassis Side Pods */}
                <path d="M40 10 L100 10 L102 60 L40 60 Z" fill="#000" opacity="0.3" />

                {/* Main Body */}
                <path
                  d="M10 35 C15 12, 110 13, 125 15 C132 17, 137 28, 137 35 C137 42, 132 53, 125 55 C110 57, 15 58, 10 35 Z"
                  fill={upgrades.color}
                  stroke="#ffffff15"
                  strokeWidth="1.5"
                  className="transition-colors duration-500"
                />

                {/* Glowing neon headlights */}
                <ellipse cx="14" cy="22" rx="4" ry="2.5" fill="#fff" />
                <ellipse cx="14" cy="48" rx="4" ry="2.5" fill="#fff" />
                <polygon points="12,22 -30,10 -30,30" fill="rgba(255,255,255,0.08)" />
                <polygon points="12,48 -30,40 -30,60" fill="rgba(255,255,255,0.08)" />

                {/* Cockpit Shell (Black Carbon Fiber look) */}
                <path
                  d="M50 35 C55 24, 85 24, 90 35 C85 46, 55 46, 50 35 Z"
                  fill="#111827"
                  stroke={upgrades.color}
                  strokeWidth="1"
                />
                
                {/* Cockpit Windshield */}
                <path d="M52 35 C55 27, 72 27, 75 35 Z" fill="#38bdf8" opacity="0.5" />

                {/* Spoiler Wing (Level 2+) */}
                {upgrades.spoiler >= 2 && (
                  <g>
                    {/* Wing Struts */}
                    <rect x="115" y="16" width="6" height="5" fill="#374151" />
                    <rect x="115" y="49" width="6" height="5" fill="#374151" />
                    {/* Rear Spoiler */}
                    <rect
                      x="118"
                      y="10"
                      width="10"
                      height="50"
                      rx="1"
                      fill="#111"
                      stroke={upgrades.color}
                      strokeWidth="1"
                    />
                  </g>
                )}
              </svg>
            </div>

            {/* Neon Status Label */}
            {upgrades.neon !== "none" && (
              <div
                className="absolute bottom-4 bg-zinc-900/90 border border-white/10 rounded px-2.5 py-0.5 text-[9px] font-black font-mono tracking-widest"
                style={{ color: upgrades.neon }}
              >
                UNDERGLOW ACTIVE
              </div>
            )}
          </div>

          {/* Performance stats progress indicators */}
          <div className="bg-zinc-900/50 border border-white/5 p-6 rounded-xl backdrop-blur-sm space-y-4">
            <h3 className="text-[10px] font-bold tracking-widest text-zinc-400 font-mono flex items-center gap-2 uppercase">
              <Zap className="w-4 h-4 text-orange-400" /> VEHICLE DIAGNOSTICS
            </h3>

            <div className="space-y-3.5">
              {/* Max Speed */}
              <div>
                <div className="flex justify-between text-xs mb-1 font-mono">
                  <span className="text-zinc-500 uppercase font-bold text-[10px] tracking-wider">Top Velocity</span>
                  <span className="text-zinc-200 font-bold">
                    {Math.round(stats.maxSpeed * 30)} km/h
                  </span>
                </div>
                <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange-500 transition-all duration-500"
                    style={{ width: `${(stats.maxSpeed / maxStats.maxSpeed) * 100}%` }}
                  ></div>
                </div>
              </div>

              {/* Acceleration */}
              <div>
                <div className="flex justify-between text-xs mb-1 font-mono">
                  <span className="text-zinc-500 uppercase font-bold text-[10px] tracking-wider">Acceleration Thrust</span>
                  <span className="text-zinc-200 font-bold">
                    {Math.round(stats.acceleration * 1000)} HP
                  </span>
                </div>
                <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange-400 transition-all duration-500"
                    style={{ width: `${(stats.acceleration / maxStats.acceleration) * 100}%` }}
                  ></div>
                </div>
              </div>

              {/* Cornering Handling */}
              <div>
                <div className="flex justify-between text-xs mb-1 font-mono">
                  <span className="text-zinc-500 uppercase font-bold text-[10px] tracking-wider">Steering Response</span>
                  <span className="text-zinc-200 font-bold">
                    {Math.round(stats.handling * 1000)} deg/f
                  </span>
                </div>
                <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-500"
                    style={{ width: `${(stats.handling / maxStats.handling) * 100}%` }}
                  ></div>
                </div>
              </div>

              {/* Drift Friction Grip */}
              <div>
                <div className="flex justify-between text-xs mb-1 font-mono">
                  <span className="text-zinc-500 uppercase font-bold text-[10px] tracking-wider">Tire Grip Factor</span>
                  <span className="text-zinc-200 font-bold">
                    {(stats.driftGrip * 100).toFixed(0)}% Slicks
                  </span>
                </div>
                <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-zinc-400 transition-all duration-500"
                    style={{ width: `${((stats.driftGrip - 0.8) / (maxStats.driftGrip - 0.8 || 1)) * 100}%` }}
                  ></div>
                </div>
              </div>

              {/* Nitro capacity */}
              <div>
                <div className="flex justify-between text-xs mb-1 font-mono">
                  <span className="text-zinc-500 uppercase font-bold text-[10px] tracking-wider">Nitro Boost Capacity</span>
                  <span className="text-zinc-200 font-bold">
                    {(stats.nitroCapacity / 60).toFixed(1)}s burst
                  </span>
                </div>
                <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-500"
                    style={{ width: `${(stats.nitroCapacity / maxStats.nitroCapacity) * 100}%` }}
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 7 Columns: Control Tabs */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Tabs header */}
          <div className="flex bg-zinc-950 p-1 rounded-lg border border-white/5">
            <button
              onClick={() => setActiveTab("performance")}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-md text-[10px] font-black uppercase tracking-wider transition-all duration-150 cursor-pointer ${
                activeTab === "performance" ? "bg-zinc-900 border border-white/10 text-orange-400 font-extrabold shadow-md" : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              <Hammer className="w-3.5 h-3.5 text-orange-400" />
              Tuning Parts
            </button>
            <button
              onClick={() => setActiveTab("visuals")}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-md text-[10px] font-black uppercase tracking-wider transition-all duration-150 cursor-pointer ${
                activeTab === "visuals" ? "bg-zinc-900 border border-white/10 text-orange-400 font-extrabold shadow-md" : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5 text-orange-400" />
              Paint & Aesthetics
            </button>
          </div>

          {/* PERFORMANCE TAB */}
          {activeTab === "performance" && (
            <div className="space-y-4">
              {Object.keys(UPGRADE_PRICES).map((itemKey) => {
                const key = itemKey as keyof typeof UPGRADE_PRICES;
                const currentLvl = upgrades[key] as number;
                const isMax = currentLvl >= 5;
                const nextCost = isMax ? 0 : UPGRADE_PRICES[key][currentLvl];
                const displayCost = isMax ? "MAX OUT" : `$${nextCost.toLocaleString()}`;
                const canAfford = cash >= nextCost;

                return (
                  <div
                    key={key}
                    className="bg-zinc-900/50 border border-white/5 hover:border-white/10 transition-all rounded-xl p-5 flex items-center justify-between gap-4 backdrop-blur-sm"
                  >
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-3">
                        <h4 className="text-sm font-black text-white italic uppercase tracking-wider">{key} MODULE</h4>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <div
                              key={lvl}
                              className={`w-3.5 h-1.5 rounded-sm ${
                                lvl <= currentLvl
                                  ? "bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.5)]"
                                  : "bg-zinc-800"
                              }`}
                            ></div>
                          ))}
                        </div>
                      </div>
                      <p className="text-[10px] font-bold text-zinc-400 font-mono tracking-wider uppercase">
                        {UPGRADE_NAMES[key]} (STAGE {currentLvl}/5)
                      </p>
                      <p className="text-xs text-zinc-500 max-w-sm line-clamp-2 leading-relaxed">
                        {UPGRADE_DESCRIPTIONS[key]}
                      </p>
                    </div>

                    <button
                      disabled={isMax || !canAfford}
                      onClick={() => buyUpgrade(key)}
                      className={`min-w-[130px] font-black text-[10px] uppercase tracking-widest italic py-3 px-4 rounded-lg border transition-all duration-150 cursor-pointer text-center ${
                        isMax
                          ? "bg-zinc-950 border-white/5 text-zinc-600 cursor-not-allowed"
                          : canAfford
                          ? "bg-orange-500 hover:bg-orange-400 text-black border-orange-500 active:scale-95"
                          : "bg-zinc-900/40 border-white/5 text-zinc-600 cursor-not-allowed"
                      }`}
                    >
                      {displayCost}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* VISUALS TAB */}
          {activeTab === "visuals" && (
            <div className="bg-zinc-900/50 border border-white/5 rounded-xl p-6 space-y-6 backdrop-blur-sm">
              
              {/* Car Body Colors */}
              <div>
                <h4 className="text-[10px] font-bold text-zinc-300 mb-3 tracking-widest flex items-center gap-2 font-mono uppercase">
                  <Paintbrush className="w-3.5 h-3.5 text-orange-400" /> METALLIC CHASSIS PAINT
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {PAINT_COLORS.map((color) => {
                    const isSelected = upgrades.color === color.hex;
                    return (
                      <button
                        key={color.name}
                        onClick={() => selectColor(color.hex)}
                        className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-all text-[10px] uppercase font-bold tracking-wider font-mono cursor-pointer hover:border-white/20 ${
                          isSelected ? "border-orange-500 bg-orange-500/5 text-orange-400 shadow-[0_0_10px_rgba(249,115,22,0.15)] font-black" : "border-white/5 text-zinc-400 bg-zinc-950/60"
                        }`}
                      >
                        <div
                          className="w-4 h-4 rounded-full border border-white/20 shadow-md flex-shrink-0"
                          style={{ backgroundColor: color.hex }}
                        ></div>
                        <span className="truncate">{color.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cyber Neon Underglow */}
              <div>
                <h4 className="text-[10px] font-bold text-zinc-300 mb-3 tracking-widest flex items-center gap-2 font-mono uppercase">
                  <Zap className="w-3.5 h-3.5 text-orange-400 animate-pulse" /> NEON COIL ARRAY
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {NEON_COLORS.map((neon) => {
                    const isSelected = upgrades.neon === neon.hex;
                    return (
                      <button
                        key={neon.name}
                        onClick={() => selectNeon(neon.hex)}
                        className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-all text-[10px] uppercase font-bold tracking-wider font-mono cursor-pointer hover:border-white/20 ${
                          isSelected ? "border-orange-500 bg-orange-500/5 text-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.15)] font-black" : "border-white/5 text-zinc-400 bg-zinc-950/60"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full border border-white/20 shadow-md flex-shrink-0 ${
                            neon.hex === "none" ? "bg-zinc-900 shadow-none relative" : ""
                          }`}
                          style={{ backgroundColor: neon.hex === "none" ? undefined : neon.hex }}
                        >
                          {neon.hex === "none" && (
                            <div className="absolute inset-0 flex items-center justify-center text-[10px] text-zinc-650">
                              /
                            </div>
                          )}
                        </div>
                        <span className="truncate">{neon.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
