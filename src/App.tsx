import React, { useState, useEffect, useRef } from "react";
import { Upgrades, LobbyState } from "./types";
import LobbyBrowser from "./components/LobbyBrowser";
import Garage from "./components/Garage";
import RacingCanvas from "./components/RacingCanvas";
import { Cpu, Trophy, Sparkles, Zap, Shield, RefreshCw } from "lucide-react";

const DEFAULT_UPGRADES: Upgrades = {
  engine: 1,
  tires: 1,
  nitro: 1,
  chassis: 1,
  spoiler: 1,
  color: "#f43f5e", // Racing Rose Pink
  neon: "none",
};

export default function App() {
  const [activeScreen, setActiveScreen] = useState<"lobby" | "garage" | "race">("lobby");
  
  // Upgrades and Currency states (persisted offline-first in localStorage)
  const [upgrades, setUpgrades] = useState<Upgrades>(() => {
    const raw = localStorage.getItem("racer_upgrades");
    return raw ? JSON.parse(raw) : DEFAULT_UPGRADES;
  });

  const [cash, setCash] = useState<number>(() => {
    const raw = localStorage.getItem("racer_cash");
    return raw ? parseInt(raw, 10) : 3500; // Starter cash bonus!
  });

  // Connection states
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [playerId, setPlayerId] = useState<string>("");
  const [lobbiesList, setLobbiesList] = useState<Array<{ id: string; name: string; playersCount: number }>>([]);
  const [activeLobby, setActiveLobby] = useState<LobbyState | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Core WebSocket connector
  const connectWebSocket = () => {
    setConnectionStatus("connecting");
    
    // Construct safe location socket url
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const host = window.location.host;
    const wsUrl = `${protocol}://${host}`;

    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setConnectionStatus("connected");
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        switch (msg.type) {
          case "welcome": {
            setPlayerId(msg.playerId);
            setLobbiesList(msg.lobbies);
            break;
          }
          case "lobby_update": {
            const lobby = msg.lobby as LobbyState;
            setActiveLobby(lobby);
            setLobbiesList((prev) =>
              prev.map((l) => (l.id === lobby.id ? { ...l, playersCount: Object.keys(lobby.players).length } : l))
            );

            // Shift view into active racing automatically when status transits
            if (lobby.status === "racing" || lobby.status === "countdown") {
              setActiveScreen("race");
            }
            break;
          }
          case "player_left": {
            if (msg.playerId === playerId) {
              setActiveLobby(null);
            }
            break;
          }
        }
      } catch (err) {
        console.error("Failed to parse websocket message", err);
      }
    };

    ws.onclose = () => {
      setConnectionStatus("disconnected");
      setActiveLobby(null);
      // Attempt auto reconnection every 5 seconds
      reconnectTimeoutRef.current = setTimeout(() => {
        connectWebSocket();
      }, 5000);
    };

    ws.onerror = () => {
      ws.close();
    };

    setSocket(ws);
  };

  // Launch initial socket triggers
  useEffect(() => {
    connectWebSocket();
    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
  }, []);

  // Sync upgrades in socket if changed while inside a lobby
  useEffect(() => {
    if (socket && socket.readyState === WebSocket.OPEN && activeLobby) {
      socket.send(
        JSON.stringify({
          type: "update_state",
          state: {
            color: upgrades.color,
            neon: upgrades.neon,
            upgrades: upgrades,
          },
        })
      );
    }
  }, [upgrades, socket, activeLobby?.id]);

  // Handle joining a selected lobby
  const handleJoinLobby = (lobbyId: string, name: string) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      alert("Multicaster link disconnected. Attempting to link...");
      return;
    }

    socket.send(
      JSON.stringify({
        type: "join_lobby",
        name: name,
        upgrades: upgrades,
        lobbyId: lobbyId,
      })
    );
  };

  // Handle leaving
  const handleLeaveLobby = () => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "leave_lobby" }));
    }
    setActiveLobby(null);
    setActiveScreen("lobby");
  };

  // Handle earning cash
  const handleEarnCash = (earned: number) => {
    const nextCash = cash + earned;
    setCash(nextCash);
    localStorage.setItem("racer_cash", nextCash.toString());
  };

  // Ready signal
  const handleStartGame = () => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "start_countdown" }));
    }
  };

  const totalUpgradesCount = upgrades.engine + upgrades.tires + upgrades.nitro + upgrades.chassis + upgrades.spoiler;
  const playerLevel = Math.min(99, 10 + totalUpgradesCount * 4);

  return (
    <div className="min-h-screen bg-[#0a0a0b] text-zinc-100 flex flex-col font-sans select-none antialiased relative overflow-hidden">
      
      {/* Ambient Lighting Background Effects */}
      <div className="absolute top-[-100px] left-[-100px] w-[500px] h-[500px] bg-orange-600/10 blur-[120px] rounded-full pointer-events-none z-0"></div>
      <div className="absolute bottom-[-100px] right-[-100px] w-[600px] h-[600px] bg-blue-600/5 blur-[150px] rounded-full pointer-events-none z-0"></div>

      {/* Top Universal Navbar */}
      <header className="h-20 border-b border-white/5 flex items-center justify-between px-4 md:px-10 z-10 bg-black/45 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-orange-500 rounded flex items-center justify-center text-black font-black shadow-[0_0_15px_rgba(249,115,22,0.4)]">
            <Cpu className="w-5 h-5 animate-spin" style={{ animationDuration: "12s" }} />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tighter italic uppercase text-zinc-100">
              Turbo Velocity
            </h1>
            <div className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${
                connectionStatus === "connected"
                  ? "bg-orange-500 animate-pulse"
                  : "bg-red-500"
              }`}></span>
              <span className="text-[8px] font-mono tracking-widest uppercase text-zinc-500 font-bold">
                {connectionStatus === "connected" ? "PADDOCK COUPLER ONLINE" : "OFFLINE PADDOCK"}
              </span>
            </div>
          </div>
        </div>

        {/* Global Statistics Indicators */}
        <div className="flex items-center gap-6 md:gap-8">
          <div className="flex flex-col items-end">
            <span className="text-[10px] uppercase text-zinc-500 font-bold tracking-widest">Rank</span>
            <span className="text-lg font-mono text-orange-400">Lvl {playerLevel}</span>
          </div>
          
          <div className="h-8 w-[1px] bg-white/10 hidden sm:block"></div>

          <div className="flex gap-4 md:gap-6">
            <div className="flex flex-col items-end">
              <span className="text-[10px] uppercase text-zinc-500 font-bold tracking-widest">Credits</span>
              <span className="text-lg font-mono text-zinc-100">
                {cash.toLocaleString()} <span className="text-zinc-600 text-sm italic">vR</span>
              </span>
            </div>
            <div className="flex flex-col items-end hidden md:flex">
              <span className="text-[10px] uppercase text-zinc-500 font-bold tracking-widest">Gold Catalyst</span>
              <span className="text-lg font-mono text-amber-500 underline underline-offset-4 decoration-1 decoration-amber-500/30">
                {100 + totalUpgradesCount * 55}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex flex-col justify-center py-6">
        {connectionStatus === "disconnected" && (
          <div className="max-w-md mx-auto text-center p-8 bg-gray-950 border border-red-950/40 rounded-2xl space-y-4 shadow-xl">
            <div className="flex justify-center">
              <RefreshCw className="w-12 h-12 text-rose-500 animate-spin" />
            </div>
            <h3 className="text-lg font-black text-rose-500 font-mono tracking-wider">
              LINK SYSTEM INTERRUPTED
            </h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              We are automatically attempting to reconnect with the paddock lobby servers. Please make sure the service container is active.
            </p>
          </div>
        )}

        {connectionStatus !== "disconnected" && (
          <>
            {activeScreen === "lobby" && (
              <LobbyBrowser
                socket={socket}
                playerId={playerId}
                activeLobby={activeLobby}
                lobbiesList={lobbiesList}
                upgrades={upgrades}
                onJoinLobby={handleJoinLobby}
                onLeaveLobby={handleLeaveLobby}
                onStartGame={handleStartGame}
                onOpenGarage={() => setActiveScreen("garage")}
              />
            )}

            {activeScreen === "garage" && (
              <Garage
                upgrades={upgrades}
                setUpgrades={setUpgrades}
                cash={cash}
                setCash={setCash}
                onBack={() => setActiveScreen("lobby")}
              />
            )}

            {activeScreen === "race" && activeLobby && (
              <RacingCanvas
                socket={socket}
                playerId={playerId}
                activeLobby={activeLobby}
                onLeave={handleLeaveLobby}
                onEarnCash={handleEarnCash}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom Action Bar */}
      <footer className="h-24 bg-black/60 backdrop-blur-md border-t border-white/10 flex items-center px-6 md:px-10 gap-8 z-10 w-full">
        <div className="flex gap-4">
          <div className="flex flex-col items-start">
            <span className="text-[10px] uppercase text-zinc-500 font-bold tracking-widest leading-none">SYSTEM</span>
            <span className="text-xs font-mono font-bold text-orange-500 mt-1">AUDIO SYNTHESIS LIVE</span>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center gap-4">
          <div className="h-1 w-24 md:w-32 bg-zinc-805 rounded-full overflow-hidden hidden sm:block">
            <div className="h-full bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.5)]" style={{ width: `${Math.min(100, 20 + totalUpgradesCount * 12)}%` }}></div>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-zinc-500">
            Multiplayer Lobby: {connectionStatus === "connected" ? "Global Hub Active" : "Scanning Linked Transmitters..."}
          </span>
        </div>

        <div className="hidden md:flex gap-4 items-center">
          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">CLIENT EDITION CL-42</span>
          <div className="text-[11px] font-mono">
            v1.2 // <span className="text-orange-500 font-bold">ELEGANT DARK</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
