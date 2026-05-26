import React, { useState, useEffect, useRef } from "react";
import { Upgrades, LobbyState, PlayerCarState } from "../types";
import { TRACKS } from "../tracks";
import { Users, Send, CheckSquare, Square, Play, Sparkles, MessageCircle, ArrowRight, User } from "lucide-react";

interface LobbyBrowserProps {
  socket: WebSocket | null;
  playerId: string;
  activeLobby: LobbyState | null;
  lobbiesList: Array<{ id: string; name: string; playersCount: number }>;
  upgrades: Upgrades;
  onJoinLobby: (lobbyId: string, name: string) => void;
  onLeaveLobby: () => void;
  onStartGame: () => void;
  onOpenGarage: () => void;
}

export default function LobbyBrowser({
  socket,
  playerId,
  activeLobby,
  lobbiesList,
  upgrades,
  onJoinLobby,
  onLeaveLobby,
  onStartGame,
  onOpenGarage,
}: LobbyBrowserProps) {
  const [nickname, setNickname] = useState(() => {
    return localStorage.getItem("racer_username") || `Driver_${Math.floor(100 + Math.random() * 900)}`;
  });
  const [chatText, setChatText] = useState("");
  const [localChats, setLocalChats] = useState<Array<{ sender: string; message: string; color: string; isSystem: boolean }>>([]);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Save nickname on modification
  const handleNicknameChange = (val: string) => {
    const cleanStr = val.substring(0, 15);
    setNickname(cleanStr);
    localStorage.setItem("racer_username", cleanStr);
  };

  // Subscribing to chat received on raw WS incoming events (filtered by parent but easily logged)
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "chat_received") {
          setLocalChats((prev) => [
            ...prev,
            {
              sender: msg.playerName,
              message: msg.message,
              color: msg.color,
              isSystem: msg.playerId === "system",
            },
          ]);
        } else if (msg.type === "lobby_update") {
          // Clear legacy screens or verify countdown restarts
        }
      } catch (err) {
        // Safe bypass
      }
    };

    socket.addEventListener("message", handleMessage);
    return () => {
      socket.removeEventListener("message", handleMessage);
    };
  }, [socket]);

  // Handle active lobby changes - clear chats when joining a new room
  useEffect(() => {
    setLocalChats([]);
  }, [activeLobby?.id]);

  // Auto-scroll chat box
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [localChats]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || !socket) return;

    socket.send(
      JSON.stringify({
        type: "chat_message",
        message: chatText.trim(),
      })
    );
    setChatText("");
  };

  const handleToggleReady = () => {
    if (!socket || !activeLobby) return;
    const self = activeLobby.players[playerId];
    const nextReady = !self?.isReady;

    socket.send(
      JSON.stringify({
        type: "set_ready",
        isReady: nextReady,
      })
    );
  };

  const handleChangeTrack = (trackId: string) => {
    if (!socket || !activeLobby) return;
    socket.send(
      JSON.stringify({
        type: "change_track",
        trackId,
      })
    );
  };

  const currentLobbyPlayers = activeLobby ? Object.values(activeLobby.players) : [];
  const selfPlayer = activeLobby?.players[playerId];

  return (
    <div className="w-full max-w-5xl mx-auto p-4 md:p-6" id="matchmaker-lobby">
      
      {/* Nickname setup row */}
      <div className="bg-zinc-900/50 border border-white/5 shadow-2xl rounded-xl p-5 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 backdrop-blur-sm">
        <div className="flex items-center gap-3.5 w-full sm:w-auto">
          <div className="p-3 bg-orange-500/10 rounded-lg border border-orange-500/25 text-orange-400">
            <User className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <label className="block text-[10px] uppercase text-zinc-500 font-bold tracking-widest mb-0.5">
              Racer Call Sign / Alias
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => handleNicknameChange(e.target.value)}
              placeholder="Enter Driver Name"
              className="bg-transparent border-0 font-bold text-zinc-100 text-lg focus:outline-none focus:ring-0 w-full p-0 leading-tight"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <button
            onClick={onOpenGarage}
            className="w-full sm:w-auto bg-orange-600 shadow-[0_0_20px_rgba(234,88,12,0.25)] hover:bg-orange-500 text-black font-black py-3 px-6 rounded-lg text-xs uppercase tracking-widest italic hover:scale-103 transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-black fill-black/10" />
            Tune Parts & Body Paint
          </button>
        </div>
      </div>

      {/* Main Grid: Left is rooms list or current room view, Right is track browser / chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Out of lobby: Browser mode */}
        {!activeLobby ? (
          <div className="col-span-12 space-y-6">
            <div className="text-center py-6">
              <span className="text-xs uppercase tracking-[0.3em] text-zinc-500 font-bold mb-1 block">GLOBAL NETWORKS ACTIVE</span>
              <h2 className="text-3xl font-black text-white tracking-widest italic uppercase mb-2">
                CONNECTED CIRCUITS
              </h2>
              <p className="text-zinc-400 text-xs max-w-md mx-auto leading-relaxed">
                Connect and sync with active multiplayer GP events below. Tune your engine, queue ready, and blast pass competitors.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {Object.values(TRACKS).map((track) => {
                // Find matching lobby from server
                const serverLobby = lobbiesList.find((l) => l.id.includes(track.id)) || {
                  id: `${track.id}_gp`,
                  name: `${track.name}`,
                  playersCount: 0,
                };

                const diffColors = {
                  Easy: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
                  Medium: "bg-amber-500/10 text-amber-400 border-amber-500/20",
                  Hard: "bg-red-500/10 text-red-500 border-red-500/20",
                };

                return (
                  <div
                    key={track.id}
                    className="bg-zinc-900/50 border border-white/5 p-6 rounded-xl backdrop-blur-sm hover:border-orange-500/30 transition-all duration-300 flex flex-col h-full group relative overflow-hidden"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <span className={`text-[9px] font-mono tracking-widest font-bold uppercase px-2.5 py-1 rounded border ${diffColors[track.difficulty]}`}>
                        {track.difficulty}
                      </span>
                      <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                        <Users className="w-3.5 h-3.5 text-orange-400" />
                        <span>{serverLobby.playersCount} Driver(s) Live</span>
                      </div>
                    </div>

                    <h3 className="text-lg font-bold text-white mb-1">
                      {track.name}
                    </h3>
                    <p className="text-gray-500 text-xs mb-6 leading-relaxed">
                      Laps: 3 &bull; Obstacles: Off-track grass and hairpins. Customize tires for steering balance.
                    </p>

                    <button
                      onClick={() => onJoinLobby(serverLobby.id, nickname)}
                      className="mt-auto w-full group bg-zinc-800 hover:bg-orange-500 hover:text-black hover:border-orange-500 text-white font-black py-3 px-4 rounded-lg border border-white/10 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer text-xs uppercase tracking-widest italic"
                    >
                      Enter Paddock
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Inside a specific Lobby Room */
          <>
            {/* Left 7 columns: Players List & Controls */}
            <div className="lg:col-span-7 space-y-6">
              
              {/* Active Room Title */}
              <div className="bg-zinc-900/50 border border-white/5 p-6 rounded-xl backdrop-blur-sm">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <span className="text-[9px] font-mono tracking-widest text-orange-500 font-bold uppercase">ACTIVE SQUAD SESSION</span>
                    <h2 className="text-2xl font-black text-white italic uppercase tracking-tighter">
                      {activeLobby.name}
                    </h2>
                  </div>
                  <button
                    onClick={onLeaveLobby}
                    className="text-[10px] font-mono font-bold tracking-widest uppercase text-white hover:text-orange-400 border border-white/10 hover:border-orange-500/40 bg-zinc-900/40 hover:bg-orange-500/5 rounded px-3 py-1.5 cursor-pointer transition-colors"
                  >
                    Disconnect
                  </button>
                </div>

                <div className="border-t border-white/5 pt-4 mt-4 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-zinc-500 font-mono text-[10px] uppercase font-bold tracking-widest">TRACK REGISTERED</span>
                    <div className="font-black text-zinc-200 text-sm font-mono uppercase mt-1">
                      {activeLobby.trackId}
                    </div>
                  </div>
                  <div>
                    <span className="text-zinc-500 font-mono text-[10px] uppercase font-bold tracking-widest">SYNCRONIZATION STATUS</span>
                    <div className="font-bold text-orange-400 text-sm font-mono uppercase mt-1 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse"></span>
                      {activeLobby.status}
                    </div>
                  </div>
                </div>

                {/* Track Selector within same lobby (For diversity) */}
                <div className="border-t border-white/5 pt-4 mt-4">
                  <span className="text-zinc-500 text-[10px] uppercase font-bold tracking-widest block mb-2 font-mono">SWITCH RACING COURSE</span>
                  <div className="grid grid-cols-3 gap-2">
                    {Object.values(TRACKS).map((t) => (
                      <button
                        key={t.id}
                        disabled={activeLobby.status !== "lobby"}
                        onClick={() => handleChangeTrack(t.id)}
                        className={`py-2 px-2.5 rounded border text-[10px] font-mono uppercase font-bold text-center cursor-pointer transition-all duration-150 ${
                          activeLobby.trackId === t.id
                            ? "bg-orange-500 text-black border-orange-500 font-black shadow-[0_0_15px_rgba(249,115,22,0.25)]"
                            : "bg-zinc-950/80 border-white/5 text-zinc-400 hover:text-white hover:border-white/20"
                        } disabled:opacity-30 disabled:cursor-not-allowed`}
                      >
                        {t.id}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Connected Racers Roster */}
              <div className="bg-zinc-900/50 border border-white/5 p-6 rounded-xl backdrop-blur-sm space-y-4">
                <h3 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest font-mono flex items-center gap-2">
                  <Users className="w-4 h-4 text-orange-400" /> Active competitors inside paddock ({currentLobbyPlayers.length})
                </h3>

                <div className="space-y-2.5">
                  {currentLobbyPlayers.map((player) => {
                    const isSelf = player.id === playerId;
                    return (
                      <div
                        key={player.id}
                        className="bg-zinc-950/60 border border-white/5 rounded-lg p-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 overflow-hidden">
                          {/* Colored swatch preview representing car paint color */}
                          <div
                            className="w-4 h-4 rounded-full border border-white/20 shadow flex-shrink-0 relative"
                            style={{ backgroundColor: player.color }}
                          >
                            {/* Glowing neon core dot */}
                            {player.neon !== "none" && (
                              <div
                                className="absolute -inset-1 blur-sm opacity-90 rounded-full"
                                style={{ backgroundColor: player.neon }}
                              ></div>
                            )}
                          </div>
                          
                          <span className={`font-bold text-sm truncate ${isSelf ? "text-orange-400 font-black" : "text-zinc-350"}`}>
                            {player.name} {isSelf && <span className="text-[8px] bg-orange-500/10 border border-orange-500/20 font-black px-1.5 py-0.5 rounded ml-1 tracking-wider uppercase font-mono text-orange-400">YOU</span>}
                          </span>
                        </div>

                        <div className="flex items-center gap-4">
                          <span className="text-[10px] font-mono text-zinc-500 font-bold tracking-wider">
                            ENG {player.upgrades.engine} &bull; TIRE {player.upgrades.tires} &bull; NITRO {player.upgrades.nitro}
                          </span>

                          <div className={`flex items-center gap-1.5 text-[9px] font-mono rounded-md px-2.5 py-1 font-bold uppercase border ${
                            player.isReady
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/25"
                              : "bg-orange-500/15 text-orange-400 border-orange-500/25 animate-pulse"
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${player.isReady ? "bg-emerald-400" : "bg-orange-400"}`}></span>
                            {player.isReady ? "Ready" : "In garage"}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ready Control Board */}
              <div className="bg-zinc-900/50 border border-white/5 p-6 rounded-xl backdrop-blur-sm flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-left">
                  <h4 className="text-sm font-black text-white italic uppercase tracking-wider">SIGNAL GRID READY</h4>
                  <p className="text-xs text-zinc-500 leading-relaxed mt-0.5 max-w-sm">
                    All competitors in the GP room must lock ready state. Once complete, count-down diagnostics commence automatically.
                  </p>
                </div>

                <button
                  onClick={handleToggleReady}
                  className={`w-full sm:w-auto font-black px-8 py-4 rounded-lg cursor-pointer shadow-2xl tracking-widest text-xs uppercase italic transition-all duration-200 flex items-center justify-center gap-2 ${
                    selfPlayer?.isReady
                      ? "bg-zinc-800 text-zinc-300 border border-white/10 hover:bg-zinc-700"
                      : "bg-orange-600 text-black shadow-[0_0_20px_rgba(234,88,12,0.3)] hover:bg-orange-500 active:scale-97"
                  }`}
                >
                  {selfPlayer?.isReady ? (
                    <>
                      <CheckSquare className="w-4 h-4 fill-black/10" />
                      COMPETITOR READY
                    </>
                  ) : (
                    <>
                      <Square className="w-4 h-4" />
                      MARK AS READY
                    </>
                  )}
                </button>
              </div>

            </div>

            {/* Right 5 columns: Live Chat */}
            <div className="lg:col-span-5 flex flex-col bg-zinc-900/50 border border-white/5 rounded-xl backdrop-blur-sm h-[480px]">
              {/* Chat Title */}
              <div className="p-4 border-b border-white/5 flex items-center gap-2.5 bg-black/20 rounded-t-xl">
                <MessageCircle className="w-5 h-5 text-orange-400" />
                <h3 className="text-[10px] font-bold text-white font-mono tracking-widest uppercase">
                  Paddock Live Transmissions
                </h3>
              </div>

              {/* Chat body log */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 font-sans text-xs scrollbar-thin">
                {localChats.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-4">
                    <MessageCircle className="w-8 h-8 text-zinc-700 mb-2" />
                    <p className="text-zinc-500 font-mono text-[9px] uppercase tracking-wider">No diagnostic frequencies routed.</p>
                  </div>
                ) : (
                  localChats.map((chat, idx) => (
                    <div
                      key={idx}
                      className={`leading-relaxed p-2.5 rounded-lg border flex flex-col gap-0.5 ${
                        chat.isSystem
                          ? "bg-orange-950/20 border-orange-900/30 text-orange-300 font-mono text-[10px]"
                          : "bg-black/20 border-white/5 text-zinc-250"
                      }`}
                    >
                      {!chat.isSystem && (
                        <span
                          className="font-black font-mono capitalize tracking-wide text-[9px]"
                          style={{ color: chat.color }}
                        >
                          {chat.sender}
                        </span>
                      )}
                      <span>{chat.message}</span>
                    </div>
                  ))
                )}
                <div ref={chatBottomRef}></div>
              </div>

              {/* Chat Send Form */}
              <form onSubmit={handleSendChat} className="p-3 border-t border-white/5 bg-black/10 rounded-b-xl flex gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Type telemetry message..."
                  className="flex-1 bg-zinc-950/80 border border-white/5 rounded-lg px-4 py-2 text-xs text-white focus:outline-none focus:border-orange-500/40 focus:ring-0 font-sans"
                />
                <button
                  type="submit"
                  className="bg-orange-500 hover:bg-orange-400 text-black px-4 rounded-lg font-black uppercase text-xs tracking-wider cursor-pointer transition-colors flex items-center justify-center"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </>
        )}

      </div>
    </div>
  );
}
