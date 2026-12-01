import React, { useState } from 'react';
import { LEVELS } from '../game/levels';
import type { OnlineSessionInfo } from '../game/netClient';
import type { PlayerNames } from '../game/types';

export interface HudSnapshot {
  levelIndex: number;
  levelName: string;
  playerNames: PlayerNames;
  stuckNails: number;
  maxNails: number;
  mayCanGrapple: boolean;
  maySwinging: boolean;
  elapsedSeconds: number;
  respawns: number;
  codyAtExit: boolean;
  mayAtExit: boolean;
}

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onlineSession: OnlineSessionInfo | null;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onRestartLevel: () => void;
  onPause: () => void;
}

function formatTimer(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onlineSession,
  touchEnabled,
  onToggleTouch,
  onToggleMute,
  onRestartLevel,
  onPause,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const totalLevels = LEVELS.length;
  const remainingNails = Math.max(0, hud.maxNails - hud.stuckNails);

  const codyName = hud.playerNames.cody;
  const mayName = hud.playerNames.may;
  const myName = onlineSession
    ? onlineSession.role === 'cody'
      ? codyName
      : mayName
    : codyName;
  const partnerName = onlineSession
    ? onlineSession.role === 'cody'
      ? mayName
      : codyName
    : mayName;
  const partnerOnline = onlineSession
    ? onlineSession.role === 'cody'
      ? onlineSession.players.may
      : onlineSession.players.cody
    : false;

  const handleCopyRoomLink = async () => {
    if (!onlineSession || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?room=${encodeURIComponent(onlineSession.code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Perimeter Row: Compact Left Cluster + Compact Right Utility Buttons */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left World-Matched Timber Cluster */}
        <div
          className="flex flex-wrap items-center gap-2.5 sm:gap-4 px-3 sm:px-4 py-2 rounded-lg border-2 border-[#8c5a33]"
          style={{ backgroundColor: 'rgba(34, 20, 12, 0.92)' }}
          data-testid="hud-level-panel"
        >
          {/* Level Readout */}
          <div className="flex flex-col">
            <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#d6b38c]">
              LEVEL
            </span>
            <div className="flex items-baseline gap-1.5 sm:gap-2">
              <span
                className="font-mono-num text-lg sm:text-xl font-bold text-[#fef3c7] leading-none"
                data-testid="hud-level-counter"
              >
                {hud.levelIndex + 1}/{totalLevels}
              </span>
              <span className="font-display text-xs sm:text-sm font-bold text-[#f5c989] whitespace-nowrap max-w-[170px] sm:max-w-[230px] truncate">
                {hud.levelName}
              </span>
            </div>
          </div>

          <div className="h-6 sm:h-7 w-px bg-[#754a29]/70" aria-hidden="true" />

          {/* P1 Nail Sockets */}
          <div className="flex flex-col gap-1" aria-label={`Paku ${codyName} aktif ${hud.stuckNails} dari ${hud.maxNails}`}>
            <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#93c5fd] uppercase truncate max-w-[120px]">
              PAKU {codyName} · {remainingNails}/{hud.maxNails}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: hud.maxNails }).map((_, idx) => {
                const isAvailable = idx < remainingNails;
                return (
                  <svg key={idx} viewBox="0 0 24 12" className="w-5 sm:w-6 h-3" aria-hidden="true">
                    <rect
                      x="1"
                      y="2"
                      width="4"
                      height="8"
                      rx="1"
                      fill={isAvailable ? '#2563eb' : 'rgba(30, 41, 59, 0.8)'}
                      stroke={isAvailable ? '#dbeafe' : '#64748b'}
                      strokeWidth="1"
                    />
                    <rect
                      x="5"
                      y="4"
                      width="13"
                      height="4"
                      rx="1"
                      fill={isAvailable ? '#93c5fd' : 'rgba(51, 65, 85, 0.5)'}
                    />
                    <polygon
                      points="18,4 23,6 18,8"
                      fill={isAvailable ? '#f8fafc' : '#475569'}
                    />
                  </svg>
                );
              })}
            </div>
          </div>

          {/* Online Room & Custom Name Readout */}
          {onlineSession && (
            <>
              <div className="h-6 sm:h-7 w-px bg-[#754a29]/70" aria-hidden="true" />
              <div className="flex items-center gap-2 pointer-events-auto" data-testid="hud-online-badge">
                <div className="flex flex-col">
                  <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#fde047]">
                    RUANG {onlineSession.code}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap">
                    <span className={onlineSession.role === 'cody' ? 'text-[#93c5fd]' : 'text-[#fca5a5]'}>
                      Anda: {myName}
                    </span>
                    <span className="text-[#8c5a33]">·</span>
                    <span className={partnerOnline ? 'text-[#4ade80]' : 'text-[#fbbf24]'}>
                      {onlineSession.status === 'reconnecting'
                        ? 'Menyambung...'
                        : partnerOnline
                          ? `${partnerName} Online`
                          : `Tunggu ${partnerName}`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleCopyRoomLink();
                  }}
                  title="Salin Link Undangan Teman"
                  className="px-2 py-1 rounded border border-[#a46c3b] bg-[#472916] hover:bg-[#5c361e] text-[10px] font-bold text-[#fef3c7] cursor-pointer whitespace-nowrap"
                >
                  {copiedCode ? 'Tersalin!' : 'Salin Link'}
                </button>
              </div>
            </>
          )}

          {!onlineSession && (
            <>
              <div className="hidden md:block h-7 w-px bg-[#754a29]/70" aria-hidden="true" />
              <div className="hidden md:flex flex-col gap-0.5">
                <span className="text-[10px] font-semibold tracking-wider text-[#fca5a5] uppercase truncate max-w-[120px]">
                  PALU {mayName}
                </span>
                <span className="text-xs font-bold whitespace-nowrap text-[#fef3c7]">
                  {hud.maySwinging
                    ? 'Mengayun · [↑] Lompat'
                    : hud.mayCanGrapple
                      ? 'Siap Kait · [↓/Enter]'
                      : 'Hancurkan / Kait'}
                </span>
              </div>
            </>
          )}

          <div className="hidden sm:block h-7 w-px bg-[#754a29]/70" aria-hidden="true" />

          {/* Live Run Timer */}
          <div className="hidden sm:flex flex-col">
            <span className="text-[10px] font-semibold tracking-wider text-[#d6b38c]">
              WAKTU
            </span>
            <span className="font-mono-num text-base font-bold text-[#fef3c7] leading-tight">
              {formatTimer(hud.elapsedSeconds)}
            </span>
          </div>
        </div>

        {/* Top-Right Compact Utility Icon Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          {onlineSession && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-toggle-touch"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouch();
              }}
              aria-label={touchEnabled ? 'Sembunyikan Tombol Sentuh' : 'Tampilkan Tombol Sentuh'}
              title={touchEnabled ? 'Sembunyikan Tombol Sentuh HP' : 'Tampilkan Tombol Sentuh HP'}
              className={`w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg border-2 transition-colors cursor-pointer ${
                touchEnabled
                  ? 'border-[#fde047] text-[#fde047]'
                  : 'border-[#8c5a33] text-[#fef3c7] hover:bg-[#52311c]'
              }`}
              style={{ backgroundColor: 'rgba(34, 20, 12, 0.92)' }}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="6" width="20" height="12" rx="3" />
                <line x1="6" y1="12" x2="10" y2="12" />
                <line x1="8" y1="10" x2="8" y2="14" />
                <circle cx="15" cy="13" r="1" fill="currentColor" />
                <circle cx="18" cy="11" r="1" fill="currentColor" />
              </svg>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Aktifkan Suara (M)' : 'Bisukan Suara (M)'}
            title={muted ? 'Aktifkan Suara [M]' : 'Bisukan Suara [M]'}
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg border-2 border-[#8c5a33] text-[#fef3c7] hover:bg-[#52311c] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(34, 20, 12, 0.92)' }}
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestartLevel();
            }}
            aria-label="Ulang Level (R)"
            title="Ulang Level [R]"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg border-2 border-[#8c5a33] text-[#fef3c7] hover:bg-[#52311c] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(34, 20, 12, 0.92)' }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Jeda Permainan (P)"
            title="Jeda Permainan [P]"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg border-2 border-[#8c5a33] text-[#fef3c7] hover:bg-[#52311c] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(34, 20, 12, 0.92)' }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Compact Co-op Control Reminder Line */}
      {!touchEnabled && (
        <div className="flex justify-center">
          <div
            className="px-3.5 py-1 rounded-md border border-[#754a29]/60 text-[11px] sm:text-xs text-[#e5cfb7] flex items-center gap-3 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(26, 15, 9, 0.82)' }}
          >
            {onlineSession ? (
              <span>
                <strong className={onlineSession.role === 'cody' ? 'text-[#93c5fd]' : 'text-[#fca5a5]'}>
                  {myName} (Anda):
                </strong>{' '}
                Gerak A/D atau ←/→ · Lompat W/↑ ·{' '}
                {onlineSession.role === 'cody' ? 'Paku S/F/Enter' : 'Palu/Ayun ↓/S/Enter'}
              </span>
            ) : (
              <>
                <span>
                  <strong className="text-[#93c5fd]">{codyName}:</strong> W A D · Paku S/F
                </span>
                <span className="text-[#8c5a33]" aria-hidden="true">|</span>
                <span>
                  <strong className="text-[#fca5a5]">{mayName}:</strong> ↑ ← → · Palu/Ayun ↓/Enter
                </span>
              </>
            )}
            {(hud.codyAtExit || hud.mayAtExit) && !(hud.codyAtExit && hud.mayAtExit) && (
              <>
                <span className="text-[#8c5a33]" aria-hidden="true">|</span>
                <span className="text-[#fde047] font-semibold">
                  {hud.codyAtExit ? `Menunggu ${mayName} di Pintu Keluar` : `Menunggu ${codyName} di Pintu Keluar`}
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
