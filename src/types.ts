export interface Upgrades {
  engine: number;   // Max Speed & Acceleration
  tires: number;    // Cornering Grip & Drifting
  nitro: number;    // Nitro Boost Velocity & Capacity
  chassis: number;  // Weight & Off-track Speed Recovery
  spoiler: number;  // Aerodynamics & Downforce stability
  color: string;    // Car Body Paint Hex Color
  neon: string;     // Underglow Neon Hex Color ("none" to disable)
}

export interface CarStats {
  maxSpeed: number;      // pixels/frame or scale
  acceleration: number;  // acceleration power
  handling: number;      // steering sensitivity
  driftGrip: number;     // lateral friction coefficient
  weight: number;        // inertia/mass effect
  nitroCapacity: number; // total nitro time frames
}

export interface PlayerCarState {
  id: string;
  name: string;
  color: string;
  neon: string;
  upgrades: Upgrades;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;       // in radians
  speed: number;       // absolute speed
  steerAngle: number;
  isDrifting: boolean;
  isNitroActive: boolean;
  nitroLeft: number;
  
  // Game progress
  lap: number;
  checkpoint: number;
  isFinished: boolean;
  finishTime?: number; // finished race time in seconds
  lastActive: number;  // timestamp
  isReady: boolean;
}

export interface Checkpoint {
  x: number;
  y: number;
  width: number;       // Track width at this point
}

export interface Track {
  id: string;
  name: string;
  difficulty: "Easy" | "Medium" | "Hard";
  bestTime?: number;
  checkpoints: Checkpoint[];
  colorTheme: {
    asphalt: string;
    curb: string;
    grass: string;
    neonGlow: string;
  };
}

export interface LobbyState {
  id: string;
  name: string;
  trackId: string;
  players: Record<string, PlayerCarState>;
  status: "lobby" | "countdown" | "racing" | "finished";
  countdownSeconds: number;
  raceStartTime?: number;
}

// WebSocket Event Types
export type ClientMessage =
  | { type: "join_lobby"; name: string; upgrades: Upgrades; lobbyId?: string; trackId?: string }
  | { type: "leave_lobby" }
  | { type: "update_state"; state: Partial<PlayerCarState> }
  | { type: "set_ready"; isReady: boolean }
  | { type: "start_countdown" }
  | { type: "chat_message"; message: string }
  | { type: "change_track"; trackId: string };

export type ServerMessage =
  | { type: "welcome"; playerId: string; lobbies: Array<{ id: string; name: string; playersCount: number }> }
  | { type: "lobby_update"; lobby: LobbyState }
  | { type: "player_joined"; player: PlayerCarState }
  | { type: "player_left"; playerId: string }
  | { type: "countdown_tick"; seconds: number }
  | { type: "race_start"; startTime: number }
  | { type: "chat_received"; playerId: string; playerName: string; message: string; color: string }
  | { type: "race_ended"; leaderboard: Array<{ id: string; name: string; time: number; color: string }> };
