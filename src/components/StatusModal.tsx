import React from 'react';
import { LEVELS } from '../game/levels';
import type { GamePhase, PlayerNames, RunStats } from '../game/types';

interface StatusModalProps {
  phase: Extract<GamePhase, 'paused' | 'levelclear' | 'victory'>;
  levelIndex: number;
  playerNames: PlayerNames;
  stats: RunStats;
  onlineRoomCode?: string | null;
  onResume: () => void;
  onNextLevel: () => void;
  onRestartLevel: () => void;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

function formatTime(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  phase,
  levelIndex,
  playerNames,
  stats,
  onlineRoomCode,
  onResume,
  onNextLevel,
  onRestartLevel,
  onPlayAgain,
  onBackToTitle,
}) => {
  const level = LEVELS[levelIndex] ?? LEVELS[0];
  const teamNames = `${playerNames.cody} dan ${playerNames.may}`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 8, 4, 0.8)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
    >
      <div
        className="w-full max-w-md rounded-xl border-2 border-[#b47438] p-6 sm:p-7 text-center shadow-[0_24px_48px_rgba(0,0,0,0.65)]"
        style={{ backgroundColor: '#2a180e' }}
      >
        {phase === 'paused' && (
          <>
            <p className="text-xs font-semibold tracking-wider text-[#d6b38c] mb-1">
              LEVEL {levelIndex + 1} / {LEVELS.length} · {level.name}
              {onlineRoomCode ? ` · RUANG ${onlineRoomCode}` : ''}
            </p>
            <h2 id="modal-heading" className="font-display text-3xl font-extrabold text-[#fef3c7] mb-5">
              Permainan Dijeda
            </h2>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-3">
                <div className="text-[11px] text-[#c7ae93]">Waktu Berjalan</div>
                <div className="font-mono-num text-xl font-bold text-[#fef3c7] mt-0.5">
                  {formatTime(stats.elapsedTime)}
                </div>
              </div>
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-3">
                <div className="text-[11px] text-[#c7ae93]">Respawn Tim</div>
                <div className="font-mono-num text-xl font-bold text-[#fef3c7] mt-0.5">
                  {stats.respawns}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 rounded-lg bg-[#d97706] hover:bg-[#ea8c16] text-[#1a0d05] font-display text-base font-extrabold border-2 border-[#fef08a] cursor-pointer whitespace-nowrap"
              >
                Lanjutkan Bermain
              </button>
              <button
                type="button"
                onClick={onRestartLevel}
                className="w-full py-2.5 rounded-lg bg-[#472916] hover:bg-[#5c361e] text-[#fef3c7] font-semibold text-sm border border-[#8c5a33] cursor-pointer whitespace-nowrap"
              >
                Ulang Level Ini
              </button>
              <button
                type="button"
                onClick={onBackToTitle}
                className="w-full py-2.5 rounded-lg bg-transparent hover:bg-[#3a2113] text-[#d6bfa6] font-semibold text-sm border border-[#6e4526]/70 cursor-pointer whitespace-nowrap"
              >
                Kembali ke Layar Awal
              </button>
            </div>
          </>
        )}

        {phase === 'levelclear' && (
          <>
            <p className="text-xs font-semibold tracking-wider text-[#6ee7b7] mb-1">
              KERJA SAMA SEMPURNA · LEVEL {levelIndex + 1}/{LEVELS.length} SELESAI
            </p>
            <h2 id="modal-heading" className="font-display text-2xl sm:text-3xl font-extrabold text-[#fef3c7] mb-2">
              {level.name} Tuntas!
            </h2>
            <p className="text-sm text-[#d6bfa6] mb-5">
              {teamNames} berhasil mencapai pintu keluar bersama.
            </p>

            <div className="grid grid-cols-3 gap-2.5 mb-6">
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-2.5">
                <div className="text-[10px] text-[#c7ae93]">Waktu Level</div>
                <div className="font-mono-num text-lg font-bold text-[#fef3c7] mt-0.5">
                  {formatTime(stats.levelElapsedTime)}
                </div>
              </div>
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-2.5">
                <div className="text-[10px] text-[#c7ae93]">Paku Ditembak</div>
                <div className="font-mono-num text-lg font-bold text-[#93c5fd] mt-0.5">
                  {stats.nailsFired}
                </div>
              </div>
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-2.5">
                <div className="text-[10px] text-[#c7ae93]">Balok Hancur</div>
                <div className="font-mono-num text-lg font-bold text-[#fca5a5] mt-0.5">
                  {stats.cratesSmashed}
                </div>
              </div>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="w-full py-3 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#052e16] font-display text-sm sm:text-base font-extrabold border-2 border-[#a7f3d0] cursor-pointer whitespace-nowrap shadow-[0_5px_0_#065f46] truncate px-3"
            >
              Lanjut Level {levelIndex + 2}: {LEVELS[levelIndex + 1]?.name}
            </button>
          </>
        )}

        {phase === 'victory' && (
          <>
            {/* Crafted Workshop Trophy Emblem */}
            <svg viewBox="0 0 84 64" className="w-20 h-14 mx-auto mb-2" aria-hidden="true">
              <circle cx="42" cy="32" r="28" fill="#451a03" stroke="#fbbf24" strokeWidth="3" />
              <g transform="translate(34, 34) rotate(-35)">
                <rect x="-14" y="-3" width="26" height="6" rx="1.5" fill="#93c5fd" />
                <rect x="-17" y="-7" width="6" height="14" rx="2" fill="#2563eb" />
              </g>
              <g transform="translate(50, 34) rotate(35)">
                <rect x="-3" y="-6" width="6" height="22" rx="2" fill="#d97706" />
                <rect x="-11" y="-14" width="22" height="10" rx="2.5" fill="#ef4444" stroke="#fef3c7" strokeWidth="1.2" />
              </g>
            </svg>

            <p className="text-xs font-semibold tracking-wider text-[#fde047] mb-1">
              SEMUA {LEVELS.length} LEVEL SELESAI
            </p>
            <h2 id="modal-heading" className="font-display text-3xl font-extrabold text-[#fef3c7] mb-2">
              Kemenangan Co-op!
            </h2>
            <p className="text-sm text-[#d6bfa6] mb-5">
              {teamNames} menaklukkan seluruh {LEVELS.length} level bengkel kayu lewat kerja sama paku dan palu!
            </p>

            <div className="grid grid-cols-3 gap-2.5 mb-6">
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-2.5">
                <div className="text-[10px] text-[#c7ae93]">Total Waktu</div>
                <div className="font-mono-num text-lg font-bold text-[#fef08a] mt-0.5">
                  {formatTime(stats.elapsedTime)}
                </div>
              </div>
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-2.5">
                <div className="text-[10px] text-[#c7ae93]">Paku / Balok</div>
                <div className="font-mono-num text-lg font-bold text-[#fef3c7] mt-0.5">
                  {stats.nailsFired}/{stats.cratesSmashed}
                </div>
              </div>
              <div className="rounded-lg border border-[#6e4526] bg-[#1f120a] p-2.5">
                <div className="text-[10px] text-[#c7ae93]">Respawn</div>
                <div className="font-mono-num text-lg font-bold text-[#fca5a5] mt-0.5">
                  {stats.respawns}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onPlayAgain}
                className="w-full py-3 rounded-lg bg-[#d97706] hover:bg-[#ea8c16] text-[#1a0d05] font-display text-base font-extrabold border-2 border-[#fef08a] cursor-pointer whitespace-nowrap shadow-[0_5px_0_#78350f]"
              >
                Main Lagi dari Level 1
              </button>
              <button
                type="button"
                onClick={onBackToTitle}
                className="w-full py-2.5 rounded-lg bg-transparent hover:bg-[#3a2113] text-[#d6bfa6] font-semibold text-sm border border-[#6e4526]/70 cursor-pointer whitespace-nowrap"
              >
                Kembali ke Layar Awal
              </button>
            </div>
          </>
        )}

        <p className="mt-4 pt-3 border-t border-[#6e4526]/50 text-[11px] font-semibold tracking-wider text-[#d6b38c]">
          Game buatan ARUNIKA
        </p>
      </div>
    </div>
  );
};
