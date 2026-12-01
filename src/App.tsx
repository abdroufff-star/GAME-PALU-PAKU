import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud, type HudSnapshot } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TouchControls } from './components/TouchControls';
import { audio } from './game/audio';
import { LEVELS, WORLD_HEIGHT, WORLD_WIDTH } from './game/levels';
import { OnlineGameClient, type OnlineSessionInfo } from './game/netClient';
import {
  applyWorldSnapshot,
  createEmptyNetInput,
  DEFAULT_PLAYER_NAMES,
  normalizeRoomCode,
  sanitizePlayerName,
  stepClientParticles,
  type NetInputState,
} from './game/netProtocol';
import { createEmptyInput, createWorld, spawnWorkshopDust, stepWorld } from './game/physics';
import { renderWorld } from './game/renderer';
import type { CoOpInput, GamePhase, PlayerNames, RunStats, WorldState } from './game/types';

function buildHudSnapshot(world: WorldState): HudSnapshot {
  let stuckNails = 0;
  for (let i = 0; i < world.nails.length; i++) {
    if (world.nails[i].state === 'stuck') stuckNails += 1;
  }
  return {
    levelIndex: world.levelIndex,
    levelName: world.levelName,
    playerNames: { ...world.playerNames },
    stuckNails,
    maxNails: world.maxNails,
    mayCanGrapple: world.mayTargetNailId !== null,
    maySwinging: world.may.swingNailId !== null,
    elapsedSeconds: Math.floor(world.stats.elapsedTime),
    respawns: world.stats.respawns,
    codyAtExit: world.cody.atExit,
    mayAtExit: world.may.atExit,
  };
}

function hudChanged(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    a.levelIndex !== b.levelIndex ||
    a.playerNames.cody !== b.playerNames.cody ||
    a.playerNames.may !== b.playerNames.may ||
    a.stuckNails !== b.stuckNails ||
    a.mayCanGrapple !== b.mayCanGrapple ||
    a.maySwinging !== b.maySwinging ||
    a.elapsedSeconds !== b.elapsedSeconds ||
    a.respawns !== b.respawns ||
    a.codyAtExit !== b.codyAtExit ||
    a.mayAtExit !== b.mayAtExit
  );
}

function detectTouchViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return coarse || 'ontouchstart' in window || window.innerWidth <= 920;
}

export default function App() {
  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const autostart = searchParams?.get('autostart') === '1';
  const initialRoomCode = normalizeRoomCode(searchParams?.get('room') ?? '');

  const initialLevelParam = Number(searchParams?.get('level'));
  const startLevelIdx =
    Number.isInteger(initialLevelParam) &&
    initialLevelParam >= 1 &&
    initialLevelParam <= LEVELS.length
      ? initialLevelParam - 1
      : 0;

  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [muted, setMuted] = useState(false);
  const [localNames, setLocalNames] = useState<PlayerNames>({ ...DEFAULT_PLAYER_NAMES });
  const [onlineName, setOnlineName] = useState<string>('');
  const [selectedLevelIndex, setSelectedLevelIndex] = useState<number>(startLevelIdx);
  const [onlineSession, setOnlineSession] = useState<OnlineSessionInfo | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => detectTouchViewport());

  const worldRef = useRef<WorldState>(createWorld(startLevelIdx, undefined, DEFAULT_PLAYER_NAMES));
  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(worldRef.current));
  const [frozenStats, setFrozenStats] = useState<RunStats>(() => ({ ...worldRef.current.stats }));

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const onlineSessionRef = useRef<OnlineSessionInfo | null>(onlineSession);
  onlineSessionRef.current = onlineSession;

  const localNamesRef = useRef<PlayerNames>(localNames);
  localNamesRef.current = localNames;

  const onlineNameRef = useRef<string>(onlineName);
  onlineNameRef.current = onlineName;

  const selectedLevelRef = useRef<number>(selectedLevelIndex);
  selectedLevelRef.current = selectedLevelIndex;

  const hudRef = useRef<HudSnapshot>(hud);
  hudRef.current = hud;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const netClientRef = useRef<OnlineGameClient | null>(null);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const keysJustPressedRef = useRef<Set<string>>(new Set());
  const keysJustReleasedRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<NetInputState>(createEmptyNetInput());

  const getSanitizedLocalNames = useCallback((): PlayerNames => {
    const raw = localNamesRef.current;
    return {
      cody: sanitizePlayerName(raw.cody, DEFAULT_PLAYER_NAMES.cody),
      may: sanitizePlayerName(raw.may, DEFAULT_PLAYER_NAMES.may),
    };
  }, []);

  const clearInputs = useCallback(() => {
    keysHeldRef.current.clear();
    keysJustPressedRef.current.clear();
    keysJustReleasedRef.current.clear();
    touchInputRef.current = createEmptyNetInput();
  }, []);

  const syncHudNow = useCallback(() => {
    const snap = buildHudSnapshot(worldRef.current);
    hudRef.current = snap;
    setHud(snap);
  }, []);

  // Preview chosen level on background canvas while on Title Screen
  const handleSelectLocalLevel = useCallback(
    (levelIndex: number) => {
      const clamped = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
      setSelectedLevelIndex(clamped);
      if (!onlineSessionRef.current && phaseRef.current === 'title') {
        worldRef.current = createWorld(clamped, undefined, getSanitizedLocalNames());
        syncHudNow();
      }
    },
    [getSanitizedLocalNames, syncHudNow]
  );

  // Reflect local name edits live onto the background preview canvas too
  const handleChangeLocalNames = useCallback(
    (nextNames: PlayerNames) => {
      setLocalNames(nextNames);
      if (!onlineSessionRef.current) {
        worldRef.current.playerNames = {
          cody: sanitizePlayerName(nextNames.cody, DEFAULT_PLAYER_NAMES.cody),
          may: sanitizePlayerName(nextNames.may, DEFAULT_PLAYER_NAMES.may),
        };
        syncHudNow();
      }
    },
    [syncHudNow]
  );

  // Initialize Online WebSocket client once
  useEffect(() => {
    const client = new OnlineGameClient({
      onStatus: (status) => {
        setOnlineSession((prev) => (prev ? { ...prev, status } : prev));
        if (status === 'disconnected') {
          setOnlineBusy(false);
        }
      },
      onRoomJoined: ({ code, role, levelIndex, phase: roomPhase, players, playerNames, snapshot }) => {
        setOnlineBusy(false);
        setOnlineError(null);
        worldRef.current = applyWorldSnapshot(worldRef.current, snapshot);
        syncHudNow();
        setFrozenStats({ ...worldRef.current.stats });
        setOnlineSession({
          code,
          role,
          levelIndex,
          players,
          playerNames,
          phase: roomPhase,
          status: 'connected',
        });
        setPhase(roomPhase);
        if (detectTouchViewport()) {
          setTouchEnabled(true);
        }
      },
      onPresence: ({ code, phase: roomPhase, levelIndex, players, playerNames }) => {
        setOnlineSession((prev) =>
          prev && prev.code === code
            ? { ...prev, levelIndex, players, playerNames, phase: roomPhase, status: 'connected' }
            : prev
        );
        worldRef.current.playerNames = { ...playerNames };
        syncHudNow();
        if (roomPhase !== phaseRef.current) {
          if (roomPhase !== 'playing') {
            setFrozenStats({ ...worldRef.current.stats });
          }
          setPhase(roomPhase);
        }
      },
      onState: ({ phase: roomPhase, snapshot, sounds }) => {
        worldRef.current = applyWorldSnapshot(worldRef.current, snapshot);
        if (sounds.length > 0) {
          for (let i = 0; i < sounds.length; i++) {
            audio.play(sounds[i]);
          }
        }
        const nextHud = buildHudSnapshot(worldRef.current);
        if (hudChanged(hudRef.current, nextHud)) {
          hudRef.current = nextHud;
          setHud(nextHud);
        }
        if (roomPhase !== phaseRef.current) {
          if (roomPhase !== 'playing') {
            setFrozenStats({ ...worldRef.current.stats });
          }
          setPhase(roomPhase);
        }
      },
      onError: (message) => {
        setOnlineBusy(false);
        setOnlineError(message);
      },
    });
    netClientRef.current = client;
    return () => {
      client.disconnect();
      netClientRef.current = null;
    };
  }, [syncHudNow]);

  // Mirror game state to document.body.dataset.state
  useEffect(() => {
    const bodyState =
      phase === 'victory' || phase === 'levelclear' ? 'gameover' : phase;
    document.body.dataset.state = bodyState;
    document.body.dataset.phase = phase;
    document.body.dataset.level = String(worldRef.current.levelIndex + 1);
    document.body.dataset.mode = onlineSession ? 'online' : 'local';
  }, [phase, hud.levelIndex, onlineSession]);

  const startNewLocalGame = useCallback(() => {
    audio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    netClientRef.current?.disconnect();
    setOnlineSession(null);
    setOnlineError(null);
    setOnlineBusy(false);
    clearInputs();
    worldRef.current = createWorld(selectedLevelRef.current, undefined, getSanitizedLocalNames());
    syncHudNow();
    setPhase('playing');
    document.body.dataset.state = 'playing';
  }, [clearInputs, getSanitizedLocalNames, syncHudNow]);

  const handleCreateRoom = useCallback(() => {
    audio.unlock();
    setOnlineError(null);
    setOnlineBusy(true);
    const chosenName = onlineNameRef.current.trim() || undefined;
    netClientRef.current?.createRoom(selectedLevelRef.current, chosenName);
  }, []);

  const handleJoinRoom = useCallback((code: string) => {
    audio.unlock();
    setOnlineError(null);
    setOnlineBusy(true);
    const chosenName = onlineNameRef.current.trim() || undefined;
    netClientRef.current?.joinRoom(code, chosenName);
  }, []);

  const handleUpdateOnlineName = useCallback((name: string) => {
    if (onlineSessionRef.current) {
      netClientRef.current?.setName(name);
    }
  }, []);

  const handleSelectOnlineLevel = useCallback((levelIndex: number) => {
    if (onlineSessionRef.current) {
      netClientRef.current?.selectLevel(levelIndex);
    }
  }, []);

  const handleStartOnlineMatch = useCallback(() => {
    audio.unlock();
    clearInputs();
    netClientRef.current?.sendControl('start');
  }, [clearInputs]);

  const handleLeaveOnlineRoom = useCallback(() => {
    clearInputs();
    netClientRef.current?.disconnect();
    setOnlineSession(null);
    setOnlineError(null);
    setOnlineBusy(false);
    worldRef.current = createWorld(selectedLevelRef.current, undefined, getSanitizedLocalNames());
    syncHudNow();
    setPhase('title');
  }, [clearInputs, getSanitizedLocalNames, syncHudNow]);

  const restartCurrentLevel = useCallback(() => {
    audio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    clearInputs();
    if (onlineSessionRef.current) {
      netClientRef.current?.sendControl('restart');
      return;
    }
    const prev = worldRef.current;
    worldRef.current = createWorld(
      prev.levelIndex,
      {
        elapsedTime: prev.stats.elapsedTime,
        respawns: prev.stats.respawns,
        nailsFired: prev.stats.nailsFired,
        cratesSmashed: prev.stats.cratesSmashed,
        swingsPerformed: prev.stats.swingsPerformed,
      },
      getSanitizedLocalNames()
    );
    syncHudNow();
    setPhase('playing');
    document.body.dataset.state = 'playing';
  }, [clearInputs, getSanitizedLocalNames, syncHudNow]);

  const advanceToNextLevel = useCallback(() => {
    audio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    clearInputs();
    if (onlineSessionRef.current) {
      netClientRef.current?.sendControl('next_level');
      return;
    }
    const prev = worldRef.current;
    const nextIdx = Math.min(LEVELS.length - 1, prev.levelIndex + 1);
    setSelectedLevelIndex(nextIdx);
    worldRef.current = createWorld(nextIdx, prev.stats, getSanitizedLocalNames());
    syncHudNow();
    setPhase('playing');
    document.body.dataset.state = 'playing';
  }, [clearInputs, getSanitizedLocalNames, syncHudNow]);

  const playAgain = useCallback(() => {
    audio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    clearInputs();
    if (onlineSessionRef.current) {
      netClientRef.current?.sendControl('play_again');
      return;
    }
    setSelectedLevelIndex(0);
    worldRef.current = createWorld(0, undefined, getSanitizedLocalNames());
    syncHudNow();
    setPhase('playing');
    document.body.dataset.state = 'playing';
  }, [clearInputs, getSanitizedLocalNames, syncHudNow]);

  const resumeGame = useCallback(() => {
    audio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    clearInputs();
    if (onlineSessionRef.current) {
      netClientRef.current?.sendControl('resume');
      return;
    }
    setPhase('playing');
    document.body.dataset.state = 'playing';
  }, [clearInputs]);

  const pauseGame = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    clearInputs();
    if (onlineSessionRef.current) {
      netClientRef.current?.sendControl('pause');
      return;
    }
    setFrozenStats({ ...worldRef.current.stats });
    setPhase('paused');
    document.body.dataset.state = 'paused';
  }, [clearInputs]);

  const backToTitle = useCallback(() => {
    handleLeaveOnlineRoom();
    document.body.dataset.state = 'title';
  }, [handleLeaveOnlineRoom]);

  const toggleMute = useCallback(() => {
    audio.unlock();
    const next = audio.toggleMute();
    setMuted(next);
  }, []);

  const handleTouchChange = useCallback((next: NetInputState) => {
    audio.unlock();
    touchInputRef.current = next;
    if (onlineSessionRef.current && phaseRef.current === 'playing') {
      netClientRef.current?.sendInput(next);
    }
  }, []);

  // Unified Window Keyboard Listener & Focus-Loss Key Release
  useEffect(() => {
    const preventKeys = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTypingField) {
        return;
      }

      if (preventKeys.has(e.code)) {
        e.preventDefault();
      }
      audio.unlock();

      if (phaseRef.current === 'title') {
        if (!onlineSessionRef.current && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          startNewLocalGame();
        }
        return;
      }

      if (phaseRef.current === 'levelclear') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          advanceToNextLevel();
        }
        return;
      }

      if (phaseRef.current === 'victory') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          playAgain();
        }
        return;
      }

      if (!e.repeat) {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          if (phaseRef.current === 'playing') {
            pauseGame();
          } else if (phaseRef.current === 'paused') {
            resumeGame();
          }
          return;
        }
        if (e.code === 'KeyM') {
          toggleMute();
          return;
        }
        if (e.code === 'KeyR' && phaseRef.current === 'playing') {
          restartCurrentLevel();
          return;
        }
      }

      if (!keysHeldRef.current.has(e.code)) {
        keysHeldRef.current.add(e.code);
        keysJustPressedRef.current.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (keysHeldRef.current.has(e.code)) {
        keysHeldRef.current.delete(e.code);
        keysJustReleasedRef.current.add(e.code);
      }
    };

    const onBlur = () => {
      clearInputs();
    };

    const onVisibility = () => {
      if (document.hidden) clearInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    advanceToNextLevel,
    clearInputs,
    pauseGame,
    playAgain,
    restartCurrentLevel,
    resumeGame,
    startNewLocalGame,
    toggleMute,
  ]);

  // Isolated 60 FPS Canvas Simulation & Render Loop (mounted ONCE!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let visualTime = 0;
    const inputObj: CoOpInput = createEmptyInput();

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(WORLD_WIDTH * dpr);
      canvas.height = Math.round(WORLD_HEIGHT * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
      visualTime += clampedDt;

      const currentPhase = phaseRef.current;
      const world = worldRef.current;
      const session = onlineSessionRef.current;

      if (currentPhase === 'playing') {
        const held = keysHeldRef.current;
        const pressed = keysJustPressedRef.current;
        const released = keysJustReleasedRef.current;

        if (session) {
          const touch = touchInputRef.current;
          const combined: NetInputState = {
            left: touch.left || held.has('KeyA') || held.has('ArrowLeft'),
            right: touch.right || held.has('KeyD') || held.has('ArrowRight'),
            jump: touch.jump || held.has('KeyW') || held.has('ArrowUp') || held.has('Space'),
            action:
              touch.action ||
              held.has('KeyS') ||
              held.has('KeyF') ||
              held.has('ArrowDown') ||
              held.has('Enter'),
          };
          pressed.clear();
          released.clear();

          netClientRef.current?.sendInput(combined, now);
          spawnWorkshopDust(world, clampedDt);
          stepClientParticles(world, clampedDt);
        } else {
          inputObj.cody.left = held.has('KeyA');
          inputObj.cody.right = held.has('KeyD');
          inputObj.cody.jumpHeld = held.has('KeyW');
          inputObj.cody.jumpJustPressed = pressed.has('KeyW');
          inputObj.cody.jumpJustReleased = released.has('KeyW');
          inputObj.cody.actionHeld = held.has('KeyS') || held.has('KeyF');
          inputObj.cody.actionJustPressed = pressed.has('KeyS') || pressed.has('KeyF');
          inputObj.cody.actionJustReleased = released.has('KeyS') || released.has('KeyF');

          inputObj.may.left = held.has('ArrowLeft');
          inputObj.may.right = held.has('ArrowRight');
          inputObj.may.jumpHeld = held.has('ArrowUp');
          inputObj.may.jumpJustPressed = pressed.has('ArrowUp');
          inputObj.may.jumpJustReleased = released.has('ArrowUp');
          inputObj.may.actionHeld = held.has('ArrowDown') || held.has('Enter');
          inputObj.may.actionJustPressed = pressed.has('ArrowDown') || pressed.has('Enter');
          inputObj.may.actionJustReleased = released.has('ArrowDown') || released.has('Enter');

          pressed.clear();
          released.clear();

          stepWorld(world, inputObj, clampedDt);
          spawnWorkshopDust(world, clampedDt);

          if (world.soundEvents.length > 0) {
            for (let i = 0; i < world.soundEvents.length; i++) {
              audio.play(world.soundEvents[i]);
            }
            world.soundEvents.length = 0;
          }

          if (world.levelCompleted) {
            setFrozenStats({ ...world.stats });
            if (world.levelIndex >= LEVELS.length - 1) {
              setPhase('victory');
              document.body.dataset.state = 'gameover';
            } else {
              setPhase('levelclear');
              document.body.dataset.state = 'gameover';
            }
          }

          const nextHud = buildHudSnapshot(world);
          if (hudChanged(hudRef.current, nextHud)) {
            hudRef.current = nextHud;
            setHud(nextHud);
          }
        }
      } else {
        keysJustPressedRef.current.clear();
        keysJustReleasedRef.current.clear();
      }

      renderWorld(ctx, world, visualTime, currentPhase === 'playing');
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, []);

  return (
    <main className="relative w-screen h-screen bg-[#180e08] flex items-center justify-center overflow-hidden">
      {/* Isolated Responsive 16:9 HTML5 Canvas Stage */}
      <div className="relative w-full h-full flex items-center justify-center">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className="max-w-full max-h-full w-auto h-auto aspect-[16/9] block border border-[#4a2e1a]"
          style={{
            width: 'min(100vw, calc(100vh * 16 / 9))',
            height: 'min(100vh, calc(100vw * 9 / 16))',
          }}
        />
      </div>

      {/* Title Screen & Online 2-Phone Lobby */}
      {phase === 'title' && (
        <TitleOverlay
          localNames={localNames}
          onChangeLocalNames={handleChangeLocalNames}
          selectedLevelIndex={selectedLevelIndex}
          onSelectLevelIndex={handleSelectLocalLevel}
          onStartLocal={startNewLocalGame}
          initialRoomCode={initialRoomCode}
          onlineName={onlineName}
          onChangeOnlineName={setOnlineName}
          onlineSession={onlineSession}
          onlineError={onlineError}
          onlineBusy={onlineBusy}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onUpdateOnlineName={handleUpdateOnlineName}
          onSelectOnlineLevel={handleSelectOnlineLevel}
          onStartOnlineMatch={handleStartOnlineMatch}
          onLeaveOnlineRoom={handleLeaveOnlineRoom}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          onlineSession={onlineSession}
          touchEnabled={Boolean(onlineSession && touchEnabled)}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          onToggleMute={toggleMute}
          onRestartLevel={restartCurrentLevel}
          onPause={pauseGame}
        />
      )}

      {/* Mobile Multi-Touch Gamepad */}
      {phase === 'playing' && onlineSession && touchEnabled && (
        <TouchControls
          role={onlineSession.role}
          mayCanGrapple={hud.mayCanGrapple}
          maySwinging={hud.maySwinging}
          onChange={handleTouchChange}
        />
      )}

      {/* Pause / Level Clear / Victory Modals */}
      {(phase === 'paused' || phase === 'levelclear' || phase === 'victory') && (
        <StatusModal
          phase={phase}
          levelIndex={worldRef.current.levelIndex}
          playerNames={worldRef.current.playerNames}
          stats={frozenStats}
          onlineRoomCode={onlineSession?.code ?? null}
          onResume={resumeGame}
          onNextLevel={advanceToNextLevel}
          onRestartLevel={restartCurrentLevel}
          onPlayAgain={playAgain}
          onBackToTitle={backToTitle}
        />
      )}
    </main>
  );
}
