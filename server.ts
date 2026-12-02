import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  isValidHexToken,
  parseClientMessage,
  serializeWorldSnapshot,
  VALID_CONTROL_ACTIONS,
  type RoomControlAction,
  type ServerMessage,
} from './src/game/netProtocol.ts';
import {
  getRoomPlayerNames,
  getRoomPresence,
  RoomManager,
  type OnlineRoom,
} from './src/game/roomManager.ts';
import type { SoundEvent } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const HTTP_CLIENT_TIMEOUT_MS = 12_000;
const WS_HEARTBEAT_INTERVAL_MS = 15_000;

interface HttpClientRecord {
  clientId: string;
  token: string;
  lastSeen: number;
  pendingSounds: SoundEvent[];
}

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = /^Bearer\s+([a-f0-9]{16,64})$/i.exec(authHeader.trim());
  return match ? match[1] : null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4kb' }));

  const manager = new RoomManager();
  const sockets = new Map<string, WebSocket>();
  const socketAlive = new WeakMap<WebSocket, boolean>();
  const httpClientsByToken = new Map<string, HttpClientRecord>();
  const httpClientsById = new Map<string, HttpClientRecord>();

  function sendJson(ws: WebSocket | undefined, payload: ServerMessage): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(payload));
  }

  function enqueueSoundsForHttpSeats(room: OnlineRoom, sounds: SoundEvent[]): void {
    if (sounds.length === 0) return;
    for (const role of ['cody', 'may'] as const) {
      const cid = room.seats[role]?.clientId;
      if (!cid) continue;
      const rec = httpClientsById.get(cid);
      if (!rec) continue;
      for (let i = 0; i < sounds.length; i++) {
        if (rec.pendingSounds.length < 20) {
          rec.pendingSounds.push(sounds[i]);
        }
      }
    }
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

  function createHttpClientRecord(): HttpClientRecord {
    const clientId = `http_${crypto.randomBytes(12).toString('hex')}`;
    const token = crypto.randomBytes(20).toString('hex');
    const rec: HttpClientRecord = {
      clientId,
      token,
      lastSeen: Date.now(),
      pendingSounds: [],
    };
    httpClientsByToken.set(token, rec);
    httpClientsById.set(clientId, rec);
    return rec;
  }

  function removeHttpClientRecord(rec: HttpClientRecord): OnlineRoom | null {
    httpClientsByToken.delete(rec.token);
    httpClientsById.delete(rec.clientId);
    return manager.detachClient(rec.clientId);
  }

  function authenticateHttpClient(req: express.Request): HttpClientRecord | null {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) return null;
    const rec = httpClientsByToken.get(token);
    if (!rec) return null;
    rec.lastSeen = Date.now();
    return rec;
  }

  // Health & room count check (safe read-only metadata)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: manager.getRoomCount() });
  });

  // Public waiting-room discovery so HP 2 automatically receives HP 1's newly created code
  app.get('/api/online/open-rooms', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, rooms: manager.listWaitingRooms(6) });
  });

  // =========================================================================
  // Seamless HTTP Real-Time Fallback API (for mobile proxies / in-app browsers
  // where WebSocket upgrades are blocked or dropped)
  // =========================================================================
  app.post('/api/online/create', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawName = typeof body.name === 'string' ? body.name.slice(0, 32) : undefined;
    const rec = createHttpClientRecord();

    const result = manager.createRoom(rec.clientId, Date.now(), rawName);
    if (!result.ok) {
      removeHttpClientRecord(rec);
      res.status(409).json({ ok: false, code: result.errorCode, message: result.message });
      return;
    }

    res.json({
      ok: true,
      clientToken: rec.token,
      code: result.room.code,
      role: result.role,
      reconnectToken: result.reconnectToken,
      phase: result.room.phase,
      levelIndex: result.room.world.levelIndex,
      players: result.players,
      playerNames: result.playerNames,
      snapshot: result.snapshot,
    });
  });

  app.post('/api/online/join', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawCode = typeof body.code === 'string' ? body.code : '';
    const rawName = typeof body.name === 'string' ? body.name.slice(0, 32) : undefined;
    const reconnectToken = isValidHexToken(body.reconnectToken) ? body.reconnectToken : undefined;

    const rec = createHttpClientRecord();
    const result = manager.joinRoom(rec.clientId, rawCode, reconnectToken, Date.now(), rawName);
    if (!result.ok) {
      removeHttpClientRecord(rec);
      const status = result.errorCode === 'ROOM_NOT_FOUND' ? 404 : result.errorCode === 'ROOM_FULL' ? 409 : 400;
      res.status(status).json({ ok: false, code: result.errorCode, message: result.message });
      return;
    }

    broadcastPresence(result.room);
    res.json({
      ok: true,
      clientToken: rec.token,
      code: result.room.code,
      role: result.role,
      reconnectToken: result.reconnectToken,
      phase: result.room.phase,
      levelIndex: result.room.world.levelIndex,
      players: result.players,
      playerNames: result.playerNames,
      snapshot: result.snapshot,
    });
  });

  app.get('/api/online/poll', (req, res) => {
    const rec = authenticateHttpClient(req);
    if (!rec) {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sesi ruang berakhir.' });
      return;
    }
    const room = manager.getRoomForClient(rec.clientId);
    if (!room) {
      removeHttpClientRecord(rec);
      res.status(404).json({ ok: false, code: 'ROOM_NOT_FOUND', message: 'Ruang tidak lagi aktif.' });
      return;
    }

    const sounds = rec.pendingSounds.splice(0, rec.pendingSounds.length);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      code: room.code,
      phase: room.phase,
      levelIndex: room.world.levelIndex,
      players: getRoomPresence(room),
      playerNames: getRoomPlayerNames(room),
      snapshot: serializeWorldSnapshot(room.world),
      sounds,
    });
  });

  app.post('/api/online/input', (req, res) => {
    const rec = authenticateHttpClient(req);
    if (!rec) {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sesi ruang berakhir.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const ok = manager.setClientInput(rec.clientId, {
      left: Boolean(body.left),
      right: Boolean(body.right),
      jump: Boolean(body.jump),
      action: Boolean(body.action),
    });
    if (!ok) {
      res.status(404).json({ ok: false, code: 'ROOM_NOT_FOUND', message: 'Ruang tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/online/name', (req, res) => {
    const rec = authenticateHttpClient(req);
    if (!rec) {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sesi ruang berakhir.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (typeof body.name !== 'string') {
      res.status(400).json({ ok: false, code: 'INVALID_NAME', message: 'Nama tidak valid.' });
      return;
    }
    const room = manager.setClientName(rec.clientId, body.name.slice(0, 32));
    if (!room) {
      res.status(404).json({ ok: false, code: 'ROOM_NOT_FOUND', message: 'Ruang tidak ditemukan.' });
      return;
    }
    broadcastPresence(room);
    broadcastToRoom(room, {
      type: 'state',
      phase: room.phase,
      snapshot: serializeWorldSnapshot(room.world),
      sounds: [],
    });
    res.json({ ok: true, playerNames: getRoomPlayerNames(room) });
  });

  app.post('/api/online/control', (req, res) => {
    const rec = authenticateHttpClient(req);
    if (!rec) {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sesi ruang berakhir.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (typeof body.action !== 'string' || !VALID_CONTROL_ACTIONS.has(body.action)) {
      res.status(400).json({ ok: false, code: 'INVALID_ACTION', message: 'Perintah tidak dikenali.' });
      return;
    }
    const room = manager.handleControl(rec.clientId, body.action as RoomControlAction);
    if (!room) {
      res.status(404).json({ ok: false, code: 'ROOM_NOT_FOUND', message: 'Ruang tidak ditemukan.' });
      return;
    }
    broadcastPresence(room);
    broadcastToRoom(room, {
      type: 'state',
      phase: room.phase,
      snapshot: serializeWorldSnapshot(room.world),
      sounds: [],
    });
    res.json({
      ok: true,
      code: room.code,
      phase: room.phase,
      levelIndex: room.world.levelIndex,
      players: getRoomPresence(room),
      playerNames: getRoomPlayerNames(room),
      snapshot: serializeWorldSnapshot(room.world),
      sounds: [],
    });
  });

  app.post('/api/online/leave', (req, res) => {
    const rec = authenticateHttpClient(req);
    if (rec) {
      const room = removeHttpClientRecord(rec);
      if (room) broadcastPresence(room);
    }
    res.json({ ok: true });
  });

  const server = http.createServer(app);

  // =========================================================================
  // Primary Authoritative WebSocket Server on /ws (same port 3000)
  // =========================================================================
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 4096,
  });

  wss.on('connection', (ws) => {
    const clientId = `ws_${crypto.randomBytes(12).toString('hex')}`;
    sockets.set(clientId, ws);
    socketAlive.set(ws, true);

    ws.on('pong', () => {
      socketAlive.set(ws, true);
    });

    ws.on('message', (data) => {
      socketAlive.set(ws, true);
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

          const res = manager.createRoom(clientId, Date.now(), msg.name);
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

  // WebSocket keepalive heartbeat so mobile carriers & Cloud Run never silently drop idle sockets
  const heartbeatInterval = setInterval(() => {
    for (const [cid, ws] of sockets.entries()) {
      if (ws.readyState !== WebSocket.OPEN) {
        sockets.delete(cid);
        continue;
      }
      if (socketAlive.get(ws) === false) {
        ws.terminate();
        sockets.delete(cid);
        const room = manager.detachClient(cid);
        if (room) broadcastPresence(room);
        continue;
      }
      socketAlive.set(ws, false);
      try {
        ws.ping();
      } catch {
        // Ignore transient ping error
      }
    }
  }, WS_HEARTBEAT_INTERVAL_MS);

  // Authoritative 60Hz simulation loop + 30Hz state snapshot broadcasts
  const TICK_DT = 1 / 60;
  let globalTick = 0;
  const simInterval = setInterval(() => {
    globalTick += 1;
    for (const room of manager.getAllRooms()) {
      if (room.phase !== 'playing') continue;
      const { sounds, phaseChanged } = manager.tickRoom(room, TICK_DT);
      if (sounds.length > 0) {
        enqueueSoundsForHttpSeats(room, sounds);
      }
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

    // Check stale HTTP polling clients every ~2s
    if (globalTick % 120 === 0 && httpClientsByToken.size > 0) {
      const now = Date.now();
      for (const rec of Array.from(httpClientsByToken.values())) {
        if (now - rec.lastSeen > HTTP_CLIENT_TIMEOUT_MS) {
          const room = removeHttpClientRecord(rec);
          if (room) broadcastPresence(room);
        }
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
    clearInterval(heartbeatInterval);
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
