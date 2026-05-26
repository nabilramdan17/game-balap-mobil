import React, { useEffect, useRef, useState } from "react";
import { PlayerCarState, LobbyState, Checkpoint } from "../types";
import { TRACKS } from "../tracks";
import { computeCarStats } from "../upgradesConfig";
import { gameSoundManager } from "./SoundManager";
import { Play, RotateCcw, Volume2, VolumeX, Award, Home, HelpCircle } from "lucide-react";

interface RacingCanvasProps {
  socket: WebSocket | null;
  playerId: string;
  activeLobby: LobbyState;
  onLeave: () => void;
  onEarnCash: (earned: number) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

// Bot Definition for solo/crowded filling
interface GameBot {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  angle: number;
  speed: number;
  checkpoint: number;
  lap: number;
  isFinished: boolean;
  finishTime?: number;
}

export default function RacingCanvas({
  socket,
  playerId,
  activeLobby,
  onLeave,
  onEarnCash,
}: RacingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Track selected track based on lobby
  const track = TRACKS[activeLobby.trackId] || TRACKS.monza;
  const listPlayers = Object.values(activeLobby.players);

  // States
  const [raceResults, setRaceResults] = useState<Array<{ name: string; time: number; color: string; isBot?: boolean }> | null>(null);
  const [soundMuted, setSoundMuted] = useState(gameSoundManager.getMuted());
  const [showTutorial, setShowTutorial] = useState(true);

  // Keys Ref for high-performance responsive controls
  const keysRef = useRef<Record<string, boolean>>({});

  // Local physical states for player's car
  const physicsRef = useRef({
    x: 350,
    y: 300,
    vx: 0,
    vy: 0,
    speed: 0,
    angle: 0,
    isDrifting: false,
    isNitroActive: false,
    nitroLeft: 100,
    lap: 1,
    checkpoint: 0,
    isFinished: false,
    finishTime: 0,
    lastCheckpointTime: Date.now()
  });

  // Competitors position buffers for smooth interpolations
  const remotePlayersRef = useRef<Record<string, { lerpX: number; lerpY: number; lerpAngle: number; speed: number; isDrifting: boolean; isNitroActive: boolean }>>({});

  // Skid marks and Particles buffers
  const skidMarksRef = useRef<SkidMark[]>([]);
  const particlesRef = useRef<Particle[]>([]);

  // Simulation Bots
  const botsRef = useRef<GameBot[]>([]);

  // Sound initialization handler
  const handleMuteToggle = () => {
    const isMute = !soundMuted;
    setSoundMuted(isMute);
    gameSoundManager.setMute(isMute);
  };

  // Initialize player position on start lines
  useEffect(() => {
    // Standard starting grid arrangements relative to segment before checkpoint 0
    // Monza grid starts centered around checkpoint 0 pointing towards checkpoint 1
    const p0 = track.checkpoints[0];
    const p1 = track.checkpoints[1];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const angle = Math.atan2(dy, dx);

    // Calculate grid back offset (e.g. 150 pixels back from checkpoint 0 spawn)
    const backX = Math.cos(angle + Math.PI);
    const backY = Math.sin(angle + Math.PI);

    // Grid placement index
    let playerIndex = listPlayers.findIndex(p => p.id === playerId);
    if (playerIndex === -1) playerIndex = 0;

    const row = Math.floor(playerIndex / 2);
    const side = playerIndex % 2 === 0 ? -1 : 1;
    const spacingBack = 100 + row * 90;
    const spacingSide = side * 35;

    // Position
    physicsRef.current = {
      x: p0.x + backX * spacingBack - Math.sin(angle) * spacingSide,
      y: p0.y + backY * spacingBack + Math.cos(angle) * spacingSide,
      vx: 0,
      vy: 0,
      speed: 0,
      angle: angle,
      isDrifting: false,
      isNitroActive: false,
      nitroLeft: 100,
      lap: 1,
      checkpoint: 0,
      isFinished: false,
      finishTime: 0,
      lastCheckpointTime: Date.now()
    };

    // Spawn 3 AI Challenger bots to make the grid crowded!
    const spawnedBots: GameBot[] = [];
    const botNames = ["Hyperion V12", "Tokyo Spectre", "Dune Shredder"];
    const botColors = ["#10b981", "#8b5cf6", "#f97316"];

    for (let i = 0; i < 3; i++) {
      const idx = listPlayers.length + i;
      const brow = Math.floor(idx / 2);
      const bside = idx % 2 === 0 ? -1 : 1;
      const bspacingBack = 100 + brow * 90;
      const bspacingSide = bside * 35;

      spawnedBots.push({
        id: `bot_${i}`,
        name: `${botNames[i]} [AI]`,
        color: botColors[i],
        x: p0.x + backX * bspacingBack - Math.sin(angle) * bspacingSide,
        y: p0.y + backY * bspacingBack + Math.cos(angle) * bspacingSide,
        angle: angle,
        speed: 0,
        checkpoint: 0,
        lap: 1,
        isFinished: false,
      });
    }

    botsRef.current = spawnedBots;
    skidMarksRef.current = [];
    particlesRef.current = [];
    setRaceResults(null);

    // Initialize/resume sound synthesizers
    gameSoundManager.init();
    gameSoundManager.setMute(soundMuted);

  }, [activeLobby.trackId, activeLobby.raceStartTime]);

  // Handle keyboard key triggers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent scrolling with arrows/space
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", " "].includes(e.key)) {
        e.preventDefault();
      }
      keysRef.current[e.key.toLowerCase()] = true;
      if (e.key === " " || e.key === "Space") {
        keysRef.current["space"] = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
      if (e.key === " " || e.key === "Space") {
        keysRef.current["space"] = false;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // Syncing WebSockets positioning updates in loop
  useEffect(() => {
    if (!socket) return;

    const interval = setInterval(() => {
      if (activeLobby.status === "racing" || activeLobby.status === "finished") {
        const p = physicsRef.current;
        socket.send(
          JSON.stringify({
            type: "update_state",
            state: {
              x: p.x,
              y: p.y,
              vx: p.vx,
              vy: p.vy,
              angle: p.angle,
              speed: p.speed,
              isDrifting: p.isDrifting,
              isNitroActive: p.isNitroActive,
              nitroLeft: p.nitroLeft,
              lap: p.lap,
              checkpoint: p.checkpoint,
              isFinished: p.isFinished,
              finishTime: p.finishTime || undefined
            },
          })
        );
      }
    }, 40); // 25Hz synchronization intervals

    return () => clearInterval(interval);
  }, [socket, activeLobby.status]);

  // Receive websocket packets for remote players
  useEffect(() => {
    if (!socket) return;

    const handleWSMessage = (event: MessageEvent) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "lobby_update") {
          const lobby = msg.lobby as LobbyState;
          Object.values(lobby.players).forEach(other => {
            if (other.id === playerId) return;

            // If we don't have a buffer yet, initialize it
            if (!remotePlayersRef.current[other.id]) {
              remotePlayersRef.current[other.id] = {
                lerpX: other.x,
                lerpY: other.y,
                lerpAngle: other.angle,
                speed: other.speed,
                isDrifting: other.isDrifting,
                isNitroActive: other.isNitroActive,
              };
            } else {
              // Store target data to interpolate towards in main animation frame
              const r = remotePlayersRef.current[other.id];
              // Angle wrapping interpolation check to prevent rotating 360 degrees the wrong way
              let deltaAngle = other.angle - r.lerpAngle;
              while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
              while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;

              // Instead of snapping, we target these endpoints
              r.lerpX = r.lerpX + (other.x - r.lerpX) * 0.4;
              r.lerpY = r.lerpY + (other.y - r.lerpY) * 0.4;
              r.lerpAngle = r.lerpAngle + deltaAngle * 0.4;
              r.speed = other.speed;
              r.isDrifting = other.isDrifting;
              r.isNitroActive = other.isNitroActive;
            }
          });
        }
      } catch (err) {
        // bypass
      }
    };

    socket.addEventListener("message", handleWSMessage);
    return () => {
      socket.removeEventListener("message", handleWSMessage);
    };
  }, [socket, playerId]);

  // Main high-performance Animation Frame Loop
  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animationFrameId = requestAnimationFrame(loop);
        return;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        animationFrameId = requestAnimationFrame(loop);
        return;
      }

      // Handle responsive canvas size checks
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        if (canvas.width !== rect.width || canvas.height !== Math.min(650, window.innerHeight - 300)) {
          canvas.width = rect.width;
          canvas.height = Math.min(650, window.innerHeight - 300);
        }
      }

      // Compute elapsed frame time
      const now = performance.now();
      const delta = (now - lastTime) / 1000;
      lastTime = now;

      // UPDATE GAME STATES
      updateLocalPhysics(delta);
      updateBotsAndAI(delta);
      decayAndSimulateParticles();

      // DRAW SCENE
      renderRaceTrackScene(ctx, canvas);

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [track, activeLobby.status, activeLobby.raceStartTime]);

  // Dynamic sound updater matched to local car state
  useEffect(() => {
    if (activeLobby.status !== "racing") {
      gameSoundManager.updateEngine(0, false);
      gameSoundManager.updateDrift(false, 0);
      gameSoundManager.updateNitro(false);
      return;
    }

    const self = physicsRef.current;
    const personalStats = computeCarStats(activeLobby.players[playerId]?.upgrades || {
      engine: 1,
      tires: 1,
      chassis: 1,
      nitro: 1,
      spoiler: 1,
      color: "#000",
      neon: "none"
    });

    const speedRatio = Math.min(1.0, self.speed / personalStats.maxSpeed);
    const isPressingAcc = keysRef.current["w"] || keysRef.current["arrowup"];
    
    gameSoundManager.updateEngine(speedRatio, isPressingAcc);
    gameSoundManager.updateDrift(self.isDrifting, self.speed);
    gameSoundManager.updateNitro(self.isNitroActive);

  }, [
    activeLobby.status,
    physicsRef.current.speed,
    physicsRef.current.isDrifting,
    physicsRef.current.isNitroActive,
    soundMuted
  ]);

  // Clean-up sounds on unmount
  useEffect(() => {
    return () => {
      gameSoundManager.updateEngine(0, false);
      gameSoundManager.updateDrift(false, 0);
      gameSoundManager.updateNitro(false);
    };
  }, []);

  // HELPER FUNCTION: Projection distance from car to track centerline
  function getDistanceFromCenterline(px: number, py: number) {
    let minDistance = Infinity;
    let closestSegmentIdx = 0;
    
    const checkpoints = track.checkpoints;
    for (let i = 0; i < checkpoints.length; i++) {
      const p1 = checkpoints[i];
      const p2 = checkpoints[(i + 1) % checkpoints.length];
      
      const l2 = (p2.x - p1.x)**2 + (p2.y - p1.y)**2;
      if (l2 === 0) continue;
      
      let t = ((px - p1.x) * (p2.x - p1.x) + (py - p1.y) * (p2.y - p1.y)) / l2;
      t = Math.max(0, Math.min(1, t));
      
      const projX = p1.x + t * (p2.x - p1.x);
      const projY = p1.y + t * (p2.y - p1.y);
      
      const dist = Math.sqrt((px - projX)**2 + (py - projY)**2);
      if (dist < minDistance) {
        minDistance = dist;
        closestSegmentIdx = i;
      }
    }
    return { distance: minDistance, segmentIndex: closestSegmentIdx };
  }

  // CORE: Engine and Tires Physical simulator
  function updateLocalPhysics(delta: number) {
    if (activeLobby.status !== "racing" && activeLobby.status !== "finished") return;

    const self = physicsRef.current;
    if (self.isFinished) return;

    // Grab upgrade factors
    const me = activeLobby.players[playerId];
    const personalStats = computeCarStats(me?.upgrades || {
      engine: 1,
      tires: 1,
      chassis: 1,
      nitro: 1,
      spoiler: 1,
      color: "#3b82f6",
      neon: "none"
    });

    // Keys Check
    const keyUp = keysRef.current["w"] || keysRef.current["arrowup"];
    const keyDown = keysRef.current["s"] || keysRef.current["arrowdown"];
    const keyLeft = keysRef.current["a"] || keysRef.current["arrowleft"];
    const keyRight = keysRef.current["d"] || keysRef.current["arrowright"];
    const keyDrift = keysRef.current["space"] || keysRef.current["spacebar"] || keysRef.current[" "];
    const keyNitro = keysRef.current["shift"];

    // 1. Calculate Track Friction Coefficient
    const trackWidth = track.checkpoints[0].width; // fallback
    const centerline = getDistanceFromCenterline(self.x, self.y);
    const segWidth = track.checkpoints[centerline.segmentIndex].width;
    const isOffroad = centerline.distance > segWidth / 2;

    // Chassis level reduces grass deceleration penalty
    let dragging = isOffroad ? 0.88 + (me?.upgrades.chassis || 1) * 0.015 : 0.985;
    if (dragging > 0.99) dragging = 0.99;

    // 2. Check steer and handling
    let rotateSpeed = personalStats.handling;
    if (keyDrift && self.speed > 2.5) {
      // Drifting increases turning yaw but decreases tire grip
      rotateSpeed *= 1.35;
      self.isDrifting = true;
    } else {
      self.isDrifting = false;
    }

    if (keyLeft) self.angle -= rotateSpeed;
    if (keyRight) self.angle += rotateSpeed;

    // 3. Acceleration & Thrust
    let speedLimit = personalStats.maxSpeed;
    let accelRate = personalStats.acceleration;

    if (isOffroad) {
      // Offroad caps velocity
      speedLimit *= 0.45;
    }

    // Handles Nitro boosting!
    if (keyNitro && self.nitroLeft > 0 && !isOffroad && keyUp) {
      self.isNitroActive = true;
      speedLimit *= 1.45;
      accelRate *= 2.5;
      self.nitroLeft -= 0.65; // Drain nitro
      if (self.nitroLeft < 0) self.nitroLeft = 0;
    } else {
      self.isNitroActive = false;
      // Passive nitro recharge in ticks
      if (self.nitroLeft < 100) {
        self.nitroLeft += 0.08;
      }
    }

    if (keyUp) {
      self.speed += accelRate;
      if (self.speed > speedLimit) self.speed -= 0.15; // smooth limit capping
    } else if (keyDown) {
      self.speed -= accelRate * 1.5; // braking rate
      if (self.speed < -speedLimit * 0.3) self.speed = -speedLimit * 0.3; // cap reverse
    } else {
      // Rolling resistance decel
      self.speed *= 0.96;
      if (Math.abs(self.speed) < 0.05) self.speed = 0;
    }

    // 4. Lateral sliding mechanics (Realistic vector sliding)
    const driftGrip = self.isDrifting ? personalStats.driftGrip * 0.58 : personalStats.driftGrip;
    
    // Find forward heading vector
    const forwardX = Math.cos(self.angle);
    const forwardY = Math.sin(self.angle);

    // Filter current movement vector towards the heading vector smoothly depending on tires traction
    self.vx = self.vx * driftGrip + forwardX * self.speed * (1 - driftGrip);
    self.vy = self.vy * driftGrip + forwardY * self.speed * (1 - driftGrip);

    // Apply drag
    self.vx *= dragging;
    self.vy *= dragging;

    // Compute speed dynamically from vectors
    self.speed = Math.sqrt(self.vx * self.vx + self.vy * self.vy) * (self.speed >= 0 ? 1 : -1);

    // Apply translation
    self.x += self.vx;
    self.y += self.vy;

    // 5. Tire Skid Decal Generator
    if ((self.isDrifting && Math.abs(self.speed) > 2.0) || (isOffroad && Math.abs(self.speed) > 4.0)) {
      const leftWheelOffsetAngle = self.angle + Math.PI / 2;
      const rightWheelOffsetAngle = self.angle - Math.PI / 2;

      // Tire positions relative to vehicle hubs
      const rxL = Math.cos(leftWheelOffsetAngle) * 14;
      const ryL = Math.sin(leftWheelOffsetAngle) * 14;
      const rxR = Math.cos(rightWheelOffsetAngle) * 14;
      const ryR = Math.sin(rightWheelOffsetAngle) * 14;

      const rearOffset = Math.cos(self.angle + Math.PI) * 20;
      const rearOffsetY = Math.sin(self.angle + Math.PI) * 20;

      // Left wheel and Right wheel paths
      const x1 = self.x + rearOffset + rxL;
      const y1 = self.y + rearOffsetY + ryL;
      const x2 = self.x + rearOffset + rxR;
      const y2 = self.y + rearOffsetY + ryR;

      const visualAlpha = isOffroad ? 0.3 : 0.65;

      if (skidMarksRef.current.length > 0) {
        // Tie to previous marks to create coherent dual paths
        const last = skidMarksRef.current[skidMarksRef.current.length - 1];
        skidMarksRef.current.push({ x1: last.x2, y1: last.y2, x2: x1, y2: y1, alpha: visualAlpha });
        skidMarksRef.current.push({ x1: last.x2 - rxR + rxL, y1: last.y2 - ryR + ryL, x2: x2, y2: y2, alpha: visualAlpha });
      } else {
        skidMarksRef.current.push({ x1, y1, x2: x1 + 1, y2: y1 + 1, alpha: visualAlpha });
      }

      // Limit decal cache sizes to preserve rendering performance
      if (skidMarksRef.current.length > 700) {
        skidMarksRef.current.shift();
        skidMarksRef.current.shift();
      }

      // Push spark flying particles
      if (!isOffroad && Math.random() < 0.4) {
        particlesRef.current.push({
          x: x1,
          y: y1,
          vx: (Math.random() - 0.5) * 2 - self.vx * 0.2,
          vy: (Math.random() - 0.5) * 2 - self.vy * 0.2,
          color: "rgba(251, 191, 36, 0.95)", // Orange-yellow spark colors
          size: 1 + Math.random() * 1.5,
          alpha: 1.0,
          life: 0,
          maxLife: 20 + Math.random() * 15
        });
      }
    }

    // 6. Exhaust exhaust backfire and boost fire
    if (Math.random() < 0.3) {
      const bOffset = Math.cos(self.angle + Math.PI) * 24;
      const bOffsetY = Math.sin(self.angle + Math.PI) * 24;
      
      particlesRef.current.push({
        x: self.x + bOffset + (Math.random() - 0.5) * 6,
        y: self.y + bOffsetY + (Math.random() - 0.5) * 6,
        vx: -Math.cos(self.angle) * 1.5 + (Math.random() - 0.5) * 0.5,
        vy: -Math.sin(self.angle) * 1.5 + (Math.random() - 0.5) * 0.5,
        color: self.isNitroActive
          ? "rgba(6, 182, 212, 0.9)" // Cyan nitro fires
          : isOffroad
          ? "rgba(180, 140, 100, 0.4)" // sand sprays
          : "rgba(156, 163, 175, 0.3)", // normal exhaust smoke
        size: self.isNitroActive ? 4 + Math.random() * 3 : 2 + Math.random() * 4,
        alpha: 0.8,
        life: 0,
        maxLife: self.isNitroActive ? 15 + Math.random() * 10 : 35 + Math.random() * 20
      });
    }

    // 7. Checkpoint Progress Validation and finished detections
    const nextCheckpIdx = (self.checkpoint + 1) % track.checkpoints.length;
    const nextChk = track.checkpoints[nextCheckpIdx];
    const dx = self.x - nextChk.x;
    const dy = self.y - nextChk.y;
    const distanceToNextChk = Math.sqrt(dx * dx + dy * dy);

    // Validate checkpoint contact width boundary (within segment radius plus padding)
    if (distanceToNextChk < nextChk.width / 2 + 50) {
      self.checkpoint = nextCheckpIdx;
      self.lastCheckpointTime = Date.now();

      // Trigger lap completion when returning to index 0 (having completed at least majority of checkpoints to avoid cutoff exploits)
      if (nextCheckpIdx === 0 && self.checkpoint !== 0) {
        // Safe wrap
      } else if (nextCheckpIdx === 0) {
        // Completed lap!
        const totalLaps = 3;
        if (self.lap >= totalLaps) {
          self.isFinished = true;
          self.speed = 0;
          self.isNitroActive = false;
          self.isDrifting = false;
          
          // Compute final timeline
          const elapsed = (Date.now() - (activeLobby.raceStartTime || Date.now())) / 1000;
          self.finishTime = parseFloat(elapsed.toFixed(2));
          triggerRaceFinish(self.finishTime);
        } else {
          self.lap += 1;
          gameSoundManager.playCrash(8); // Lap completion bell!
        }
      }
    }
  }

  // AI Challenger bots updates
  function updateBotsAndAI(delta: number) {
    if (activeLobby.status !== "racing") return;

    botsRef.current.forEach(bot => {
      if (bot.isFinished) return;

      const nextTargetIdx = (bot.checkpoint + 1) % track.checkpoints.length;
      const targetUnit = track.checkpoints[nextTargetIdx];

      // Calculate path angle to next checkpoint
      const tAngle = Math.atan2(targetUnit.y - bot.y, targetUnit.x - bot.x);

      // Smooth rotate towards target checkpoint direction
      let dAngle = tAngle - bot.angle;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;

      // Angular tracking adjustments
      bot.angle += dAngle * 0.055; // turning rate limits

      // Bot speed profiles
      let accPower = 0.08 + Math.random() * 0.03;
      // Slow down on sharp angles to mimic realistic drivers
      const turnSeverity = Math.abs(dAngle);
      let targetSpeed = 7.0 + (nextTargetIdx % 3) * 0.8; // bots top speeds
      if (turnSeverity > 0.4) {
        targetSpeed *= 0.6; // braking on hairpins
      }

      if (bot.speed < targetSpeed) {
        bot.speed += accPower;
      } else {
        bot.speed *= 0.98;
      }

      // Translate
      bot.x += Math.cos(bot.angle) * bot.speed;
      bot.y += Math.sin(bot.angle) * bot.speed;

      // Checkpoint detections
      const dx = bot.x - targetUnit.x;
      const dy = bot.y - targetUnit.y;
      const dist = Math.sqrt(dx*dx + dy*dy);

      if (dist < targetUnit.width / 2 + 50) {
        bot.checkpoint = nextTargetIdx;

        if (nextTargetIdx === 0) {
          if (bot.lap >= 3) {
            bot.isFinished = true;
            const elapsed = (Date.now() - (activeLobby.raceStartTime || Date.now())) / 1000;
            bot.finishTime = parseFloat((elapsed + Math.random() * 0.5).toFixed(2));
          } else {
            bot.lap += 1;
          }
        }
      }

      // Smoke emitters for bots
      if (Math.random() < 0.25) {
        const bOff = Math.cos(bot.angle + Math.PI) * 20;
        const bOffY = Math.sin(bot.angle + Math.PI) * 20;

        particlesRef.current.push({
          x: bot.x + bOff,
          y: bot.y + bOffY,
          vx: -Math.cos(bot.angle) * 1.5,
          vy: -Math.sin(bot.angle) * 1.5,
          color: "rgba(140, 140, 140, 0.25)",
          size: 2.5 + Math.random() * 3,
          alpha: 0.7,
          life: 0,
          maxLife: 30 + Math.random() * 15
        });
      }
    });
  }

  // Particle updates
  function decayAndSimulateParticles() {
    const list = particlesRef.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life += 1;
      p.alpha = 1 - p.life / p.maxLife;

      if (p.life >= p.maxLife || p.alpha <= 0) {
        list.splice(i, 1);
      }
    }
  }

  // Calculate placement rewards and cash
  function triggerRaceFinish(time: number) {
    // Generate full combined board between online players and active bots
    const board: Array<{ name: string; time: number; color: string; isBot?: boolean }> = [];

    // Add self
    board.push({
      name: activeLobby.players[playerId]?.name || "You",
      time: time,
      color: activeLobby.players[playerId]?.color || "#3b82f6",
    });

    // Add other socket players
    Object.values(activeLobby.players).forEach(other => {
      if (other.id === playerId) return;
      if (other.isFinished && other.finishTime) {
        board.push({
          name: other.name,
          time: other.finishTime,
          color: other.color,
        });
      } else {
        // Give them a simulated finish time if unfinished
        board.push({
          name: other.name,
          time: parseFloat((time + 8 + Math.random() * 12).toFixed(2)),
          color: other.color,
        });
      }
    });

    // Add bots listings
    botsRef.current.forEach(bot => {
      board.push({
        name: bot.name,
        time: bot.finishTime || parseFloat((time + 5 + Math.random() * 8).toFixed(2)),
        color: bot.color,
        isBot: true,
      });
    });

    // Sort by fastest time
    board.sort((a, b) => a.time - b.time);
    setRaceResults(board);

    // Compute Cash Reward!
    // 1st: $5000, 2nd: $3500, 3rd: $2000, Participant: $1000
    const myRankIdx = board.findIndex(item => item.name === (activeLobby.players[playerId]?.name || "You"));
    let earnedCash = 1000;
    if (myRankIdx === 0) earnedCash = 5000;
    else if (myRankIdx === 1) earnedCash = 3500;
    else if (myRankIdx === 2) earnedCash = 2000;

    onEarnCash(earnedCash);
  }

  // CAMERA-DRIVEN RASE TRACK GRAPHICS CANVAS RENDERER
  function renderRaceTrackScene(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
    const self = physicsRef.current;

    // Viewport Camera coordinates
    // Smooth track camera follows player coordinates
    const cameraTargetX = self.x;
    const cameraTargetY = self.y;

    // Background clearing filling grass or sand color
    ctx.fillStyle = track.colorTheme.grass;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    // Translate graphics coordinate space relative to camera viewport centering
    ctx.translate(canvas.width / 2, canvas.height / 2);
    
    // Smooth camera inertia zoom-out at extreme high velocity!
    const zoomFactor = Math.max(0.65, 1.0 - Math.abs(self.speed) * 0.022);
    ctx.scale(zoomFactor, zoomFactor);
    ctx.translate(-cameraTargetX, -cameraTargetY);

    // 1. DRAW ASYPHALT TRACK LAYER
    ctx.beginPath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    
    const checkpoints = track.checkpoints;

    // Draw the main dark asphalt lane by spline connects
    ctx.strokeStyle = track.colorTheme.asphalt;
    ctx.lineWidth = checkpoints[0].width;
    ctx.beginPath();
    for (let i = 0; i <= checkpoints.length; i++) {
      const pt = checkpoints[i % checkpoints.length];
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    // 2. DRAW HIGH-Polish ALTERNATING FIA KERBS / CURBS (Decorative outlines)
    // Renders red/white curbs along the inner/outer borders of the asphalt
    ctx.lineWidth = 14;
    for (let i = 0; i < checkpoints.length; i++) {
      const p1 = checkpoints[i];
      const p2 = checkpoints[(i + 1) % checkpoints.length];
      
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const angle = Math.atan2(dy, dx);
      const normalX = -Math.sin(angle);
      const normalY = Math.cos(angle);

      const segmentLen = Math.sqrt(dx*dx + dy*dy);
      const curbsCounts = Math.floor(segmentLen / 40);

      // Draw left border curbs and right border curbs by alternating colors
      for (let c = 0; c < curbsCounts; c++) {
        const ratio1 = c / curbsCounts;
        const ratio2 = (c + 1) / curbsCounts;

        const xLeft1 = p1.x + dx * ratio1 + normalX * (p1.width / 2);
        const yLeft1 = p1.y + dy * ratio1 + normalY * (p1.width / 2);
        const xLeft2 = p1.x + dx * ratio2 + normalX * (p2.width / 2);
        const yLeft2 = p1.y + dy * ratio2 + normalY * (p2.width / 2);

        const xRight1 = p1.x + dx * ratio1 - normalX * (p1.width / 2);
        const yRight1 = p1.y + dy * ratio1 - normalY * (p1.width / 2);
        const xRight2 = p1.x + dx * ratio2 - normalX * (p2.width / 2);
        const yRight2 = p1.y + dy * ratio2 - normalY * (p2.width / 2);

        // Alt Colors ( FIA Red/White or Cyber Pink/White )
        const curbColor = c % 2 === 0 ? track.colorTheme.curb : "#ffffff";
        ctx.strokeStyle = curbColor;

        ctx.beginPath();
        ctx.moveTo(xLeft1, yLeft1);
        ctx.lineTo(xLeft2, yLeft2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(xRight1, yRight1);
        ctx.lineTo(xRight2, yRight2);
        ctx.stroke();
      }
    }

    // 3. DRAW START AND FINISH LINE DECALS (🏁 Checkered design across checkpoint 0)
    const pStart = checkpoints[0];
    const pNext = checkpoints[1];
    const sAngle = Math.atan2(pNext.y - pStart.y, pNext.x - pStart.x);
    const snX = -Math.sin(sAngle);
    const snY = Math.cos(sAngle);

    // Draw grid white stripes
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(pStart.x - snX * (pStart.width / 2), pStart.y - snY * (pStart.width / 2));
    ctx.lineTo(pStart.x + snX * (pStart.width / 2), pStart.y + snY * (pStart.width / 2));
    ctx.stroke();

    // Renders checkered checkered blocks pattern at finish line
    ctx.fillStyle = "#ffffff";
    const boxSize = 10;
    const verticalBlocks = Math.floor(pStart.width / (boxSize * 2));
    for (let j = -verticalBlocks; j <= verticalBlocks; j++) {
      const offsetX = snX * j * boxSize * 2;
      const offsetY = snY * j * boxSize * 2;
      
      ctx.fillStyle = j % 2 === 0 ? "#ffffff" : "#000000";
      ctx.fillRect(pStart.x + offsetX - 8, pStart.y + offsetY - 8, boxSize * 2, boxSize * 2);
    }

    // 4. DRAW RACING TIRES SKID DECALS
    skidMarksRef.current.forEach((mark) => {
      ctx.strokeStyle = `rgba(0, 0, 0, ${mark.alpha})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    });

    // 5. DRAW PARTICLES EMITTED SMOKES
    particlesRef.current.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1.0; // Reset alpha

    // 6. DRAW COMPETITORS/OPPONENTS INDUCTIONS
    // Draw online player cars
    listPlayers.forEach((player) => {
      if (player.id === playerId) return; // Render separate down below

      const rem = remotePlayersRef.current[player.id];
      const drawX = rem ? rem.lerpX : player.x;
      const drawY = rem ? rem.lerpY : player.y;
      const drawAngle = rem ? rem.lerpAngle : player.angle;
      const remIsNitro = rem ? rem.isNitroActive : player.isNitroActive;

      drawCarSprite(ctx, drawX, drawY, drawAngle, player.color, player.neon, player.name, remIsNitro);
    });

    // Draw offline practice bot cars
    botsRef.current.forEach(bot => {
      if (bot.isFinished) return;
      drawCarSprite(ctx, bot.x, bot.y, bot.angle, bot.color, "none", bot.name, false);
    });

    // 7. DRAW PERSONAL ACTIVE HUMAN CAR
    drawCarSprite(
      ctx,
      self.x,
      self.y,
      self.angle,
      activeLobby.players[playerId]?.color || "#3b82f6",
      activeLobby.players[playerId]?.neon || "none",
      activeLobby.players[playerId]?.name || "You",
      self.isNitroActive
    );

    ctx.restore(); // Restore base transform

    // DRAW HUD SCOREBOARDS (Speedometers, gauges, positioning grids overlay)
    drawOverlayHUD(ctx, canvas);
  }

  // Draw generic Top-Down vehicle sprite matching details
  function drawCarSprite(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    paintHex: string,
    neonHex: string,
    name: string,
    isNitroActive: boolean
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // A. Cyber Neon Underglow (Aura glow blur behind)
    if (neonHex !== "none") {
      ctx.save();
      ctx.shadowColor = neonHex;
      ctx.shadowBlur = 18;
      ctx.fillStyle = neonHex;
      ctx.globalAlpha = 0.55;
      
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // B. Wheels Tires (Front wheels rotate dynamically with steering)
    ctx.fillStyle = "#111111";
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1;

    const isPressingLeft = keysRef.current["a"] || keysRef.current["arrowleft"];
    const isPressingRight = keysRef.current["d"] || keysRef.current["arrowright"];
    const steerVisualOffset = isPressingLeft ? -0.32 : isPressingRight ? 0.32 : 0;

    // Front-Left Wheel
    ctx.save();
    ctx.translate(14, -10);
    ctx.rotate(steerVisualOffset);
    ctx.fillRect(-7, -4, 14, 7);
    ctx.strokeRect(-7, -4, 14, 7);
    ctx.restore();

    // Front-Right Wheel
    ctx.save();
    ctx.translate(14, 10);
    ctx.rotate(steerVisualOffset);
    ctx.fillRect(-7, -3, 14, 7);
    ctx.strokeRect(-7, -3, 14, 7);
    ctx.restore();

    // Rear Wheels (Locked static)
    ctx.fillRect(-16, -11, 16, 8); // Back left
    ctx.strokeRect(-16, -11, 16, 8);

    ctx.fillRect(-16, 4, 16, 8); // Back right
    ctx.strokeRect(-16, 4, 16, 8);

    // C. Sleek Metallic Supercar Outer Shell
    ctx.fillStyle = paintHex;

    ctx.beginPath();
    // Nose cone curves
    ctx.moveTo(22, 0);
    ctx.bezierCurveTo(20, -9, 8, -10, -5, -9);
    // Left chassis curve
    ctx.lineTo(-21, -9);
    // Rear chassis curves
    ctx.bezierCurveTo(-26, -5, -26, 5, -21, 9);
    ctx.lineTo(-5, 9);
    // Right chassis curves
    ctx.bezierCurveTo(8, 10, 20, 9, 22, 0);
    ctx.closePath();
    ctx.fill();

    // Highlight detail lines
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // D. Bright glow Headlights
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(19, -5, 1.8, 0, Math.PI * 2);
    ctx.arc(19, 5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Headlight visual ray projections
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    ctx.beginPath();
    ctx.moveTo(19, -5);
    ctx.lineTo(80, -35);
    ctx.lineTo(80, -2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(19, 5);
    ctx.lineTo(80, 2);
    ctx.lineTo(80, 35);
    ctx.closePath();
    ctx.fill();

    // E. Cockpit Windowing glass dome
    ctx.fillStyle = "#0c0f17";
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(-1, 0, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // F. Spoiler sporty carbon structures
    ctx.fillStyle = "#111111";
    ctx.fillRect(-23, -11, 4, 22);
    ctx.fillRect(-24, -13, 2, 3); // Wingtips
    ctx.fillRect(-24, 10, 2, 3);

    ctx.restore(); // Restore transformations

    // G. Competitor Label Name Tag overlaying car
    ctx.save();
    ctx.translate(x, y - 24);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.shadowColor = "#000000";
    ctx.shadowBlur = 4;
    // Highlight self
    const cleanNick = name.toUpperCase();
    ctx.fillText(cleanNick, 0, 0);
    ctx.restore();
  }

  // Draw overlay speedometer HUD
  function drawOverlayHUD(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
    const self = physicsRef.current;
    if (activeLobby.status === "finished") return;

    // HUD background boxes
    ctx.save();

    // 1. Race count-down timers on HUD center
    if (activeLobby.status === "countdown") {
      ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#eab308";
      ctx.font = "black 68px monospace font-mono tracking-wider";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        activeLobby.countdownSeconds > 0 ? activeLobby.countdownSeconds.toString() : "GO!",
        canvas.width / 2,
        canvas.height / 2
      );

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText("READY CLUTCH FOR LAUNCH SPEED BOOSTS", canvas.width / 2, canvas.height / 2 + 55);
    }

    // 2. Dashboard overlay on bottom-right
    const dbX = canvas.width - 230;
    const dbY = canvas.height - 180;
    ctx.fillStyle = "rgba(10, 11, 16, 0.85)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(dbX, dbY, 210, 160, 16);
    ctx.fill();
    ctx.stroke();

    // Velocity reading (Kmh)
    const normalizedSpeedMultiplier = 28;
    const kmh = Math.round(Math.abs(self.speed) * normalizedSpeedMultiplier);
    ctx.fillStyle = "#ffffff";
    ctx.font = "black 38px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${kmh}`, dbX + 105, dbY + 65);

    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = "9px font-mono tracking-widest uppercase font-bold";
    ctx.fillText("SPEED KM/H", dbX + 105, dbY + 84);

    // Dynamic Engine gear calculations on HUD
    let gear = "N";
    if (kmh > 0) {
      if (kmh < 40) gear = "1";
      else if (kmh < 95) gear = "2";
      else if (kmh < 155) gear = "3";
      else if (kmh < 230) gear = "4";
      else gear = "5";
    }
    ctx.fillStyle = track.colorTheme.neonGlow;
    ctx.font = "black 18px monospace";
    ctx.fillText(`GEAR ${gear}`, dbX + 105, dbY + 112);

    // Nitro indicator bar on bottom of gauge
    const barX = dbX + 25;
    const barY = dbY + 130;
    ctx.fillStyle = "rgba(244, 63, 94, 0.15)";
    ctx.fillRect(barX, barY, 160, 11);

    ctx.fillStyle = "#f43f5e";
    const nitroW = Math.max(0, Math.min(160, (self.nitroLeft / 100) * 160));
    ctx.fillRect(barX, barY, nitroW, 11);

    ctx.fillStyle = "#ffffff";
    ctx.font = "black 8px monospace";
    ctx.fillText("SHFT BOOST", dbX + 105, dbY + 139);

    // 3. Match progress details on top-left
    ctx.fillStyle = "rgba(10, 11, 16, 0.85)";
    ctx.beginPath();
    ctx.roundRect(20, 20, 190, 85, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`CIRCUIT: ${track.name.toUpperCase()}`, 35, 45);

    ctx.fillStyle = "#00f0ff";
    ctx.font = "900 16px monospace";
    ctx.fillText(`LAP ${self.lap} / 3`, 35, 75);

    // Render current active checkpoints
    ctx.fillStyle = "#ffffff";
    ctx.font = "10px monospace";
    ctx.textAlign = "right";
    ctx.fillText(`CHK ${self.checkpoint + 1}/${track.checkpoints.length}`, 195, 74);

    // 4. Quick Rankings placement tracking table
    // Score positions calculation
    const currentPositionTable = [...botsRef.current.map(b => ({ name: b.name, lap: b.lap, chk: b.checkpoint, finished: b.isFinished })),
                                  { name: activeLobby.players[playerId]?.name || "You", lap: self.lap, chk: self.checkpoint, finished: self.isFinished }];
    // Sort table placing finished racers first, then lap descending, then checkpoint sequential
    currentPositionTable.sort((a,b) => {
      if (a.finished && !b.finished) return -1;
      if (!a.finished && b.finished) return 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.chk - a.chk;
    });

    const myPosition = currentPositionTable.findIndex(item => item.name === (activeLobby.players[playerId]?.name || "You")) + 1;
    
    // Top-right Position HUD
    const posBoxX = canvas.width - 130;
    ctx.fillStyle = "rgba(10, 11, 16, 0.85)";
    ctx.beginPath();
    ctx.roundRect(posBoxX, 20, 110, 85, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("POSITION", posBoxX + 55, 43);

    ctx.fillStyle = "#ffe000";
    ctx.font = "900 32px monospace";
    ctx.fillText(`#${myPosition}`, posBoxX + 55, 78);

    ctx.restore();
  }

  return (
    <div className="w-full" id="canvas-game-viewport">
          {/* HUD Header Bar */}
      <div className="bg-zinc-950 border-b border-white/5 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse"></div>
          <div>
            <h2 className="text-xs font-black text-white tracking-widest font-mono uppercase italic">
              LIVE RACING SIMULATION MODULE
            </h2>
            <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider font-mono">
              Controls: WASD / Arrows to Drive &bull; SPACE to Drift &bull; SHIFT to ignite Nitro Boost.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleMuteToggle}
            className="p-2.5 bg-zinc-900 border border-white/5 hover:border-white/10 text-zinc-400 hover:text-white rounded-md cursor-pointer transition-colors"
          >
            {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          
          <button
            onClick={onLeave}
            className="bg-zinc-900 hover:bg-orange-500 hover:text-black hover:border-orange-500 text-zinc-450 font-mono text-[10px] tracking-widest uppercase italic font-black py-2.5 px-4 rounded-md border border-white/5 transition-all duration-200 cursor-pointer"
          >
            Abandon Race
          </button>
        </div>
      </div>

      {/* Tutorial Banner Panel */}
      {showTutorial && (
        <div className="bg-blue-950/20 border-b border-blue-900/40 px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-blue-300">
            <HelpCircle className="w-4 h-4" />
            <span>
              💡 <strong>Pro Racing Line Tip:</strong> Drift around hairpins by holding <strong>SPACE</strong> while steering. Drift speed increments nitro recharge!
            </span>
          </div>
          <button
            onClick={() => setShowTutorial(false)}
            className="text-gray-500 hover:text-white font-bold"
          >
            &times;
          </button>
        </div>
      )}

      {/* Canvas container with responsive widths */}
      <div ref={containerRef} className="relative bg-gray-900 overflow-hidden w-full h-[400px] md:h-[500px]">
        <canvas ref={canvasRef} className="block w-full h-full cursor-crosshair" />
        
        {/* Absolute Finished Leaderboard ModalOverlay */}
        {raceResults && (
          <div className="absolute inset-0 bg-black/85 flex items-center justify-center p-4 backdrop-blur-sm z-50 animate-fade-in">
            <div className="bg-zinc-950/95 border border-white/5 rounded-xl p-6 md:p-8 max-w-md w-full text-center space-y-6 shadow-[0_0_50px_rgba(0,0,0,0.8)] backdrop-blur-md">
              <div className="flex flex-col items-center gap-2.5">
                <div className="p-4 bg-orange-500/10 border border-orange-500/25 text-orange-400 rounded-full animate-pulse">
                  <Award className="w-12 h-12 stroke-[1.5]" />
                </div>
                <h3 className="text-2xl font-black text-white tracking-tighter uppercase italic">
                  RACE COMPLETED
                </h3>
                <p className="text-zinc-500 text-[10px] font-bold uppercase tracking-wider font-mono">
                  Diagnostics logging and podium credit distribution
                </p>
              </div>

              {/* Ranks listing table */}
              <div className="space-y-2">
                {raceResults.map((player, idx) => {
                  const medalColors = [
                    "bg-orange-500 text-black border-orange-400 font-extrabold", // Gold 1st
                    "bg-zinc-300 text-black border-zinc-200 font-bold", // Silver 2nd
                    "bg-zinc-750 text-white border-white/10 font-medium", // Bronze 3rd
                  ];

                  return (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-4 ${
                        player.name.includes("You") || player.name.includes(localStorage.getItem("racer_username") || "You")
                          ? "bg-orange-500/15 border-orange-500/30 text-orange-400 font-bold"
                          : "bg-zinc-900/40 border-white/5 text-zinc-350"
                      }`}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <span className={`w-5.5 h-5.5 rounded-sm flex items-center justify-center text-[10px] border font-mono ${
                          medalColors[idx] || "bg-zinc-900 text-zinc-550 border-white/5 font-medium"
                        }`}>
                          {idx + 1}
                        </span>
                        
                        <div
                          className="w-3.5 h-3.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: player.color }}
                        ></div>
                        
                        <span className="font-bold text-sm truncate">{player.name}</span>
                      </div>

                      <span className="font-mono font-bold text-xs text-zinc-200 animate-pulse">
                        {player.time.toFixed(2)}s
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="bg-zinc-950 border border-white/5 rounded-lg p-4 text-[10px] font-mono font-bold tracking-wider">
                <span className="text-zinc-500 block mb-1 uppercase text-[9px]">FINISH LINE BOUNTY CREDITED:</span>
                <span className="text-base font-black text-orange-400">
                  +{
                    raceResults.findIndex(r => r.name === (activeLobby.players[playerId]?.name || "You")) === 0
                      ? "5,000 vR Credits"
                      : raceResults.findIndex(r => r.name === (activeLobby.players[playerId]?.name || "You")) === 1
                      ? "3,500 vR Credits"
                      : raceResults.findIndex(r => r.name === (activeLobby.players[playerId]?.name || "You")) === 2
                      ? "2,000 vR Credits"
                      : "1,000 vR Credits"
                  }
                </span>
                <p className="text-[9px] text-zinc-550 mt-1.5 leading-normal uppercase">
                  Redeem credits in Tuning Garage to upgrade top speed, steering handling, or custom neon chassis arrays.
                </p>
              </div>

              {/* Re-ride commands */}
              <button
                onClick={onLeave}
                className="w-full bg-orange-500 hover:bg-orange-400 text-black font-black py-3.5 px-6 rounded-lg border border-orange-500 active:scale-95 transition-all text-xs tracking-widest uppercase italic cursor-pointer"
              >
                Back to Master Registry
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
