import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  parseClientMessage,
  serializeWorldSnapshot,
  type ServerMessage,
} from './src/game/netProtocol.ts';
import {
  getRoomPlayerNames,
  getRoomPresence,
  RoomManager,
  type OnlineRoom,
} from './src/game/roomManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  const manager = new RoomManager();
  const sockets = new Map<string, WebSocket>();

  function sendJson(ws: WebSocket | undefined, payload: ServerMessage): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(payload));
  }

  function broadcastToRoom(room: OnlineRoom, payload: ServerMessage): void {
    const encoded = JSON.stringify(payload);
    for (const role of ['cody', 'may'] as const) {
      const cid = room.seats[role]?.clientId;
      if (!cid) continue;
      const ws = sockets.get(cid);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(encoded);
      }
    }
  }

  function broadcastPresence(room: OnlineRoom): void {
    broadcastToRoom(room, {
      type: 'presence',
      code: room.code,
      phase: room.phase,
      levelIndex: room.world.levelIndex,
      players: getRoomPresence(room),
      playerNames: getRoomPlayerNames(room),
    });
  }

  // Health & room count check (safe read-only metadata)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: manager.getRoomCount() });
  });

  const server = http.createServer(app);

  // Authoritative WebSocket Server on /ws (same port 3000)
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 4096,
  });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomBytes(12).toString('hex');
    sockets.set(clientId, ws);

    ws.on('message', (data) => {
      let parsedRaw: unknown;
      try {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        parsedRaw = JSON.parse(text);
      } catch {
        sendJson(ws, {
          type: 'error',
          code: 'BAD_JSON',
          message: 'Format pesan tidak valid.',
        });
        return;
      }

      const msg = parseClientMessage(parsedRaw);
      if (!msg) {
        sendJson(ws, {
          type: 'error',
          code: 'INVALID_MESSAGE',
          message: 'Perintah tidak dikenali.',
        });
        return;
      }

      switch (msg.type) {
        case 'ping': {
          sendJson(ws, { type: 'pong', t: msg.t });
          break;
        }
        case 'create_room': {
          const prevRoom = manager.detachClient(clientId);
          if (prevRoom) broadcastPresence(prevRoom);

          const res = manager.createRoom(clientId, msg.levelIndex ?? 0, Date.now(), msg.name);
          if (!res.ok) {
            sendJson(ws, { type: 'error', code: res.errorCode, message: res.message });
            return;
          }
          sendJson(ws, {
            type: 'room_joined',
            code: res.room.code,
            role: res.role,
            reconnectToken: res.reconnectToken,
            phase: res.room.phase,
            levelIndex: res.room.world.levelIndex,
            players: res.players,
            playerNames: res.playerNames,
            snapshot: res.snapshot,
          });
          break;
        }
        case 'join_room': {
          const prevRoom = manager.detachClient(clientId);
          if (prevRoom) broadcastPresence(prevRoom);

          const res = manager.joinRoom(clientId, msg.code, msg.reconnectToken, Date.now(), msg.name);
          if (!res.ok) {
            sendJson(ws, { type: 'error', code: res.errorCode, message: res.message });
            return;
          }
          sendJson(ws, {
            type: 'room_joined',
            code: res.room.code,
            role: res.role,
            reconnectToken: res.reconnectToken,
            phase: res.room.phase,
            levelIndex: res.room.world.levelIndex,
            players: res.players,
            playerNames: res.playerNames,
            snapshot: res.snapshot,
          });
          broadcastPresence(res.room);
          break;
        }
        case 'set_name': {
          const room = manager.setClientName(clientId, msg.name);
          if (!room) return;
          broadcastPresence(room);
          broadcastToRoom(room, {
            type: 'state',
            phase: room.phase,
            snapshot: serializeWorldSnapshot(room.world),
            sounds: [],
          });
          break;
        }
        case 'select_level': {
          const room = manager.selectLevel(clientId, msg.levelIndex);
          if (!room) return;
          broadcastPresence(room);
          broadcastToRoom(room, {
            type: 'state',
            phase: room.phase,
            snapshot: serializeWorldSnapshot(room.world),
            sounds: [],
          });
          break;
        }
        case 'input': {
          manager.setClientInput(clientId, {
            left: msg.left,
            right: msg.right,
            jump: msg.jump,
            action: msg.action,
          });
          break;
        }
        case 'control': {
          const room = manager.handleControl(clientId, msg.action);
          if (!room) return;
          broadcastPresence(room);
          broadcastToRoom(room, {
            type: 'state',
            phase: room.phase,
            snapshot: serializeWorldSnapshot(room.world),
            sounds: [],
          });
          break;
        }
      }
    });

    ws.on('close', () => {
      sockets.delete(clientId);
      const room = manager.detachClient(clientId);
      if (room) {
        broadcastPresence(room);
      }
    });

    ws.on('error', () => {
      sockets.delete(clientId);
      const room = manager.detachClient(clientId);
      if (room) {
        broadcastPresence(room);
      }
    });
  });

  // Authoritative 60Hz simulation loop + 30Hz state snapshot broadcasts
  const TICK_DT = 1 / 60;
  let globalTick = 0;
  const simInterval = setInterval(() => {
    globalTick += 1;
    for (const room of manager.getAllRooms()) {
      if (room.phase !== 'playing') continue;
      const { sounds, phaseChanged } = manager.tickRoom(room, TICK_DT);
      const shouldBroadcast =
        phaseChanged || sounds.length > 0 || room.tickCounter % 2 === 0;
      if (shouldBroadcast) {
        broadcastToRoom(room, {
          type: 'state',
          phase: room.phase,
          snapshot: serializeWorldSnapshot(room.world),
          sounds,
        });
      }
      if (phaseChanged) {
        broadcastPresence(room);
      }
    }

    if (globalTick % 600 === 0) {
      manager.pruneStaleRooms();
    }
  }, Math.round(1000 / 60));

  // Mount Vite middleware in dev, or serve static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Paku & Palu server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    clearInterval(simInterval);
    wss.close();
    server.close();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
