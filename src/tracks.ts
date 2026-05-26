import { Track } from "./types";

export const TRACKS: Record<string, Track> = {
  monza: {
    id: "monza",
    name: "Monza Speedring",
    difficulty: "Easy",
    colorTheme: {
      asphalt: "#24252a",
      curb: "#e23636",
      grass: "#123c15",
      neonGlow: "#00e5ff",
    },
    checkpoints: [
      { x: 400, y: 300, width: 220 },
      { x: 1200, y: 300, width: 220 },
      { x: 2000, y: 300, width: 220 },
      { x: 2600, y: 600, width: 240 },
      { x: 2600, y: 1200, width: 240 },
      { x: 2000, y: 1500, width: 220 },
      { x: 1500, y: 1100, width: 200 }, // Chicane/S-bend
      { x: 1100, y: 1200, width: 200 },
      { x: 700, y: 1500, width: 220 },
      { x: 300, y: 1100, width: 240 },
    ],
  },
  sahara: {
    id: "sahara",
    name: "Sahara Dust Dunes",
    difficulty: "Medium",
    colorTheme: {
      asphalt: "#362e24",
      curb: "#b84200",
      grass: "#cc914b", // Beautiful desert orange sand
      neonGlow: "#ff7b00",
    },
    checkpoints: [
      { x: 400, y: 400, width: 200 },
      { x: 1000, y: 300, width: 200 },
      { x: 1400, y: 800, width: 180 },
      { x: 2000, y: 400, width: 200 },
      { x: 2600, y: 700, width: 200 },
      { x: 2200, y: 1300, width: 180 },
      { x: 1600, y: 1100, width: 170 },
      { x: 1300, y: 1600, width: 180 },
      { x: 800, y: 1600, width: 200 },
      { x: 500, y: 1100, width: 200 },
    ],
  },
  tokyo: {
    id: "tokyo",
    name: "Tokyo Neon Sprint",
    difficulty: "Hard",
    colorTheme: {
      asphalt: "#14151a",
      curb: "#ff007f", // Neon hot pink
      grass: "#0b0c10", // Cyberpunk dark city grid
      neonGlow: "#00ffcc", // Cyberpunk cyan
    },
    checkpoints: [
      { x: 500, y: 400, width: 170 },
      { x: 1200, y: 400, width: 170 },
      { x: 1600, y: 800, width: 150 }, // Narrow high-speed bridge
      { x: 2100, y: 500, width: 170 },
      { x: 2600, y: 900, width: 160 },
      { x: 2000, y: 1200, width: 150 }, // Sharp hairpin drift
      { x: 2200, y: 1700, width: 160 },
      { x: 1500, y: 1400, width: 160 },
      { x: 1100, y: 1800, width: 150 }, // Winding streets
      { x: 700, y: 1300, width: 170 },
      { x: 300, y: 1600, width: 160 },
      { x: 200, y: 900, width: 170 },
    ],
  },
};
