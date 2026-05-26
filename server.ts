import express from "express";
import http from "http";
import path from "path";
import { WebSocket, WebSocketServer } from "ws";
import { createServer as createViteServer } from "vite";
import { LobbyState, PlayerCarState, ClientMessage, ServerMessage, Upgrades } from "./src/types";

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = 3000;

  // Track the lobbies in memory
  const lobbies: Record<string, LobbyState> = {
    monza_gp: {
      id: "monza_gp",
      name: "Monza Circuit GP",
      trackId: "monza",
      players: {},
      status: "lobby",
      countdownSeconds: 5,
    },
    sahara_rally: {
      id: "sahara_rally",
      name: "Sahara Sand Rally",
      trackId: "sahara",
      players: {},
      status: "lobby",
      countdownSeconds: 5,
    },
    tokyo_drift: {
      id: "tokyo_drift",
      name: "Tokyo Underworld Drift",
      trackId: "tokyo",
      players: {},
      status: "lobby",
      countdownSeconds: 5,
    }
  };

  // Map of client ID to their web socket and lobby ID
  const activeConnections: Record<string, { socket: WebSocket; playerId: string; lobbyId: string | null; name: string }> = {};

  // API Endpoints
  app.get("/api/lobbies", (req, res) => {
    const list = Object.values(lobbies).map(lobby => ({
      id: lobby.id,
      name: lobby.name,
      trackId: lobby.trackId,
      playersCount: Object.keys(lobby.players).length,
      status: lobby.status,
    }));
    res.json(list);
  });

  // Setup WebSocket Server
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  });

  // Helper to construct random ID
  function generateId(): string {
    return Math.random().toString(36).substring(2, 9);
  }

  // Help broadcast to a specific lobby
  function broadcastToLobby(lobbyId: string, message: ServerMessage, skipPlayerId?: string) {
    const lobby = lobbies[lobbyId];
    if (!lobby) return;

    const payload = JSON.stringify(message);
    Object.keys(lobby.players).forEach(pId => {
      if (pId === skipPlayerId) return;
      const conn = activeConnections[pId];
      if (conn && conn.socket.readyState === WebSocket.OPEN) {
        conn.socket.send(payload);
      }
    });
  }

  wss.on("connection", (ws: WebSocket) => {
    const playerId = "drv_" + generateId();
    activeConnections[playerId] = { socket: ws, playerId, lobbyId: null, name: "Guest" };

    // Send initial greeting
    const list = Object.values(lobbies).map(l => ({
      id: l.id,
      name: l.name,
      playersCount: Object.keys(l.players).length
    }));

    ws.send(JSON.stringify({
      type: "welcome",
      playerId,
      lobbies: list
    } as ServerMessage));

    ws.on("message", (rawMessage: string) => {
      try {
        const msg: ClientMessage = JSON.parse(rawMessage);

        switch (msg.type) {
          case "join_lobby": {
            const requestedLobbyId = msg.lobbyId || "monza_gp";
            const targetLobby = lobbies[requestedLobbyId];

            if (!targetLobby) {
              ws.send(JSON.stringify({
                type: "chat_received",
                playerId: "system",
                playerName: "SYSTEM",
                message: "Lobby not found.",
                color: "#ff3333"
              } as ServerMessage));
              return;
            }

            // Remove player from existing lobby first if any
            const prevLobbyId = activeConnections[playerId].lobbyId;
            if (prevLobbyId && lobbies[prevLobbyId]) {
              delete lobbies[prevLobbyId].players[playerId];
              broadcastToLobby(prevLobbyId, { type: "player_left", playerId });
              broadcastToLobby(prevLobbyId, { type: "lobby_update", lobby: lobbies[prevLobbyId] });
            }

            // Configure target positions based on standard grids
            const gridOffset = Object.keys(targetLobby.players).length;
            const startX = 350 - (gridOffset % 2) * 50;
            const startY = 300 - Math.floor(gridOffset / 2) * 80;

            const newPlayer: PlayerCarState = {
              id: playerId,
              name: msg.name.trim().substring(0, 15) || `Racer ${gridOffset + 1}`,
              color: msg.upgrades.color || "#3b82f6",
              neon: msg.upgrades.neon || "none",
              upgrades: msg.upgrades,
              x: startX,
              y: startY,
              vx: 0,
              vy: 0,
              angle: 0,
              speed: 0,
              steerAngle: 0,
              isDrifting: false,
              isNitroActive: false,
              nitroLeft: 100,
              lap: 1,
              checkpoint: 0,
              isFinished: false,
              lastActive: Date.now(),
              isReady: false
            };

            targetLobby.players[playerId] = newPlayer;
            activeConnections[playerId].lobbyId = requestedLobbyId;
            activeConnections[playerId].name = newPlayer.name;

            // Notify everyone in the lobby
            broadcastToLobby(requestedLobbyId, { type: "player_joined", player: newPlayer });
            broadcastToLobby(requestedLobbyId, { type: "lobby_update", lobby: targetLobby });

            // Notify joining player of full setup
            ws.send(JSON.stringify({ type: "lobby_update", lobby: targetLobby } as ServerMessage));

            // System chat notification
            broadcastToLobby(requestedLobbyId, {
              type: "chat_received",
              playerId: "system",
              playerName: "SYSTEM",
              message: `🏁 ${newPlayer.name} has joined the race lobby.`,
              color: "#3b82f6"
            } as ServerMessage);
            break;
          }

          case "update_state": {
            const lobbyId = activeConnections[playerId]?.lobbyId;
            if (!lobbyId) return;

            const lobby = lobbies[lobbyId];
            if (!lobby) return;

            const p = lobby.players[playerId];
            if (!p) return;

            // Update local coordinates with higher frequency delta
            Object.assign(p, msg.state, { lastActive: Date.now() });

            // Broadcast the state update to all OTHER players
            broadcastToLobby(lobbyId, { type: "lobby_update", lobby }, playerId);
            break;
          }

          case "set_ready": {
            const lobbyId = activeConnections[playerId]?.lobbyId;
            if (!lobbyId) return;

            const lobby = lobbies[lobbyId];
            if (!lobby) return;

            if (lobby.players[playerId]) {
              lobby.players[playerId].isReady = msg.isReady;
              broadcastToLobby(lobbyId, { type: "lobby_update", lobby });

              // If everyone is ready, start countdown automatically in dynamic servers!
              const allPlayers = Object.values(lobby.players);
              const allReady = allPlayers.length > 0 && allPlayers.every(p => p.isReady);
              if (allReady && lobby.status === "lobby") {
                startRaceCountdown(lobbyId);
              }
            }
            break;
          }

          case "start_countdown": {
            const lobbyId = activeConnections[playerId]?.lobbyId;
            if (!lobbyId) return;
            startRaceCountdown(lobbyId);
            break;
          }

          case "chat_message": {
            const lobbyId = activeConnections[playerId]?.lobbyId;
            if (!lobbyId) return;
            const name = activeConnections[playerId].name;
            const playerColor = lobbies[lobbyId]?.players[playerId]?.color || "#3b82f6";
            
            broadcastToLobby(lobbyId, {
              type: "chat_received",
              playerId,
              playerName: name,
              message: msg.message.trim().substring(0, 80),
              color: playerColor,
            } as ServerMessage);
            break;
          }

          case "change_track": {
            const lobbyId = activeConnections[playerId]?.lobbyId;
            if (!lobbyId) return;
            const lobby = lobbies[lobbyId];
            if (!lobby || lobby.status !== "lobby") return;

            // Change lobby track
            lobby.trackId = msg.trackId;
            broadcastToLobby(lobbyId, { type: "lobby_update", lobby });
            
            broadcastToLobby(lobbyId, {
              type: "chat_received",
              playerId: "system",
              playerName: "SYSTEM",
              message: `🛠️ Race course changed to ${msg.trackId.toUpperCase()}.`,
              color: "#eab308"
            } as ServerMessage);
            break;
          }

          case "leave_lobby": {
            handlePlayerDisconnect(playerId);
            break;
          }
        }
      } catch (err) {
        console.error("WS error handling message: ", err);
      }
    });

    ws.on("close", () => {
      handlePlayerDisconnect(playerId);
      delete activeConnections[playerId];
    });

    ws.on("error", () => {
      handlePlayerDisconnect(playerId);
      delete activeConnections[playerId];
    });
  });

  // Countdown timer trigger
  function startRaceCountdown(lobbyId: string) {
    const lobby = lobbies[lobbyId];
    if (!lobby || lobby.status !== "lobby") return;

    lobby.status = "countdown";
    lobby.countdownSeconds = 5;
    broadcastToLobby(lobbyId, { type: "lobby_update", lobby });

    const interval = setInterval(() => {
      const activeLobby = lobbies[lobbyId];
      if (!activeLobby || activeLobby.status !== "countdown") {
        clearInterval(interval);
        return;
      }

      activeLobby.countdownSeconds -= 1;
      broadcastToLobby(lobbyId, { type: "countdown_tick", seconds: activeLobby.countdownSeconds });
      
      if (activeLobby.countdownSeconds <= 0) {
        clearInterval(interval);
        activeLobby.status = "racing";
        activeLobby.raceStartTime = Date.now();
        
        // Reset player racing progress metrics
        Object.keys(activeLobby.players).forEach(pId => {
          activeLobby.players[pId].lap = 1;
          activeLobby.players[pId].checkpoint = 0;
          activeLobby.players[pId].isFinished = false;
          activeLobby.players[pId].finishTime = undefined;
        });

        broadcastToLobby(lobbyId, { type: "race_start", startTime: activeLobby.raceStartTime });
        broadcastToLobby(lobbyId, { type: "lobby_update", lobby: activeLobby });
      }
    }, 1000);
  }

  // Handle clean disconnection
  function handlePlayerDisconnect(playerId: string) {
    const conn = activeConnections[playerId];
    if (!conn) return;

    const lobbyId = conn.lobbyId;
    if (lobbyId && lobbies[lobbyId]) {
      const lobby = lobbies[lobbyId];
      const name = lobby.players[playerId]?.name || "Racer";
      delete lobby.players[playerId];
      conn.lobbyId = null;

      broadcastToLobby(lobbyId, { type: "player_left", playerId });
      broadcastToLobby(lobbyId, { type: "lobby_update", lobby });
      
      broadcastToLobby(lobbyId, {
        type: "chat_received",
        playerId: "system",
        playerName: "SYSTEM",
        message: `❌ ${name} left the paddock.`,
        color: "#f87171"
      } as ServerMessage);

      // If lobby is empty now, reset state to standard lobby status
      if (Object.keys(lobby.players).length === 0) {
        lobby.status = "lobby";
        lobby.countdownSeconds = 5;
      }
    }
  }

  // Vite static file server configuration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[FULL-STACK ENGINE] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("FATAL: Failed to boot custom server", err);
});
