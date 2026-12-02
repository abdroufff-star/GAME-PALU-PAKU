import React, { useEffect, useState } from 'react';
import { TOTAL_LEVELS } from '../game/levels';
import type { OnlineSessionInfo } from '../game/netClient';
import { MAX_PLAYER_NAME_LENGTH, normalizeRoomCode } from '../game/netProtocol';
import type { PlayerNames } from '../game/types';

interface OpenRoomItem {
  code: string;
  hostName: string;
  createdAt: number;
  levelNumber: number;
}

interface TitleOverlayProps {
  localNames: PlayerNames;
  onChangeLocalNames: (names: PlayerNames) => void;
  onStartLocal: () => void;
  initialRoomCode: string;
  onlineName: string;
  onChangeOnlineName: (name: string) => void;
  onlineSession: OnlineSessionInfo | null;
  onlineError: string | null;
  onlineBusy: boolean;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onUpdateOnlineName: (name: string) => void;
  onStartOnlineMatch: () => void;
  onLeaveOnlineRoom: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  localNames,
  onChangeLocalNames,
  onStartLocal,
  initialRoomCode,
  onlineName,
  onChangeOnlineName,
  onlineSession,
  onlineError,
  onlineBusy,
  onCreateRoom,
  onJoinRoom,
  onUpdateOnlineName,
  onStartOnlineMatch,
  onLeaveOnlineRoom,
}) => {
  const normalizedInvite = normalizeRoomCode(initialRoomCode);
  const hasInviteCode = normalizedInvite.length >= 4;

  const [tab, setTab] = useState<'local' | 'online'>(
    hasInviteCode || onlineSession ? 'online' : 'local'
  );
  const [joinCode, setJoinCode] = useState<string>(normalizedInvite);
  const [userEditedCode, setUserEditedCode] = useState<boolean>(false);
  const [openRooms, setOpenRooms] = useState<OpenRoomItem[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (onlineSession) {
      setTab('online');
    }
  }, [onlineSession]);

  // Automatically discover open rooms created by HP 1 so HP 2 receives the code immediately
  useEffect(() => {
    if (tab !== 'online' || onlineSession) {
      return;
    }

    let cancelled = false;

    const fetchOpenRooms = async () => {
      try {
        const resp = await fetch('/api/online/open-rooms', { cache: 'no-store' });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as { ok?: boolean; rooms?: OpenRoomItem[] };
        if (cancelled || !data?.ok || !Array.isArray(data.rooms)) return;
        setOpenRooms(data.rooms);
      } catch {
        // Ignore transient network hiccups while polling lobby list
      }
    };

    void fetchOpenRooms();
    const timer = window.setInterval(() => {
      void fetchOpenRooms();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [tab, onlineSession]);

  // Auto-fill HP 2 room code when HP 1 opens a waiting room
  useEffect(() => {
    if (hasInviteCode || userEditedCode || onlineSession) return;
    if (openRooms.length > 0) {
      setJoinCode(openRooms[0].code);
    } else {
      setJoinCode('');
    }
  }, [openRooms, hasInviteCode, userEditedCode, onlineSession]);

  const inviteUrl =
    onlineSession && typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${encodeURIComponent(onlineSession.code)}`
      : '';

  const handleCopyCode = async () => {
    if (!onlineSession) return;
    try {
      await navigator.clipboard.writeText(onlineSession.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleShareInvite = async () => {
    if (!inviteUrl || !onlineSession) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Paku & Palu — Co-op Online',
          text: `Ayo main Paku & Palu bareng! Masuk ruang kode ${onlineSession.code}:`,
          url: inviteUrl,
        });
        return;
      } catch {
        // User canceled or unsupported
      }
    }
    await handleCopyInvite();
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinCode);
    if (cleaned.length >= 4) {
      onJoinRoom(cleaned);
    }
  };

  const autoRoom = !hasInviteCode && openRooms.length > 0 ? openRooms[0] : null;
  const prioritizeJoin = hasInviteCode || Boolean(autoRoom);

  const renderCreateRoomCard = (compact: boolean) => (
    <div
      className={`flex flex-col justify-between gap-2.5 p-3 rounded-lg border border-[#3b82f6]/40 bg-[#1c130d] ${
        compact ? 'sm:flex-row sm:items-center' : ''
      }`}
    >
      <div>
        <div className="text-[11px] font-bold text-[#93c5fd] tracking-wide mb-0.5">
          {compact ? 'ATAU BUAT RUANG BARU' : 'HP 1 · BUAT RUANG'}
        </div>
        <h2 className="font-display text-base font-extrabold text-[#fef3c7] mb-1">
          Penembak Paku (Biru)
        </h2>
        <p className="text-xs text-[#c7ae93] leading-relaxed">
          Otomatis membuat kode untuk HP 2 dan langsung muncul di HP temanmu.
        </p>
      </div>
      <button
        type="button"
        data-testid="btn-create-room"
        disabled={onlineBusy}
        onClick={onCreateRoom}
        className={`${
          compact ? 'sm:w-auto px-5' : 'w-full px-4'
        } py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-60 text-white font-display font-extrabold text-sm border border-[#93c5fd] cursor-pointer whitespace-nowrap shrink-0`}
      >
        {onlineBusy ? 'Menghubungkan...' : 'Buat Ruang Online'}
      </button>
    </div>
  );

  const renderJoinRoomForm = (prominent: boolean) => (
    <form
      onSubmit={handleJoinSubmit}
      className={`flex flex-col justify-between gap-2.5 p-3.5 rounded-lg border ${
        prominent
          ? 'border-[#10b981] bg-[#0f2419]/85 shadow-[0_0_0_1px_rgba(16,185,129,0.25)]'
          : 'border-[#ef4444]/40 bg-[#1c130d]'
      }`}
      data-testid="join-room-form"
    >
      <div>
        <div
          className={`text-[11px] font-bold tracking-wide mb-0.5 ${
            prominent ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
          }`}
          data-testid="join-room-banner"
        >
          {hasInviteCode
            ? 'UNDANGAN TEMAN DITEMUKAN · HP 2'
            : autoRoom
              ? `KODE OTOMATIS DARI ${autoRoom.hostName.toUpperCase()} · HP 2`
              : 'HP 2 · GABUNG RUANG'}
        </div>
        <h2 className="font-display text-base font-extrabold text-[#fef3c7] mb-1">
          Palu &amp; Ayunan (Merah)
        </h2>
        <label htmlFor="room-code-input" className="block text-xs text-[#c7ae93] mb-1.5">
          {prominent
            ? 'Kode ruang untuk HP 2 sudah terisi otomatis. Ketuk tombol gabung di bawah:'
            : 'Kode 5 huruf otomatis muncul saat HP 1 membuat ruang, atau ketik manual:'}
        </label>
        <input
          id="room-code-input"
          data-testid="input-room-code"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={8}
          placeholder="Menunggu kode HP 1 / ketik kode"
          value={joinCode}
          onChange={(e) => {
            setUserEditedCode(true);
            setJoinCode(normalizeRoomCode(e.target.value));
          }}
          className="w-full px-3 py-1.5 rounded-lg bg-[#2d1a0f] border border-[#8c5a33] text-[#fef3c7] font-mono-num text-base font-bold tracking-widest uppercase placeholder:text-[#8b6b50] placeholder:tracking-normal placeholder:font-normal placeholder:text-xs focus:outline-none focus:border-[#fde047]"
        />

        {openRooms.length > 1 && (
          <div className="flex flex-wrap gap-1.5 mt-2" data-testid="open-rooms-list">
            {openRooms.map((room) => (
              <button
                key={room.code}
                type="button"
                onClick={() => {
                  setUserEditedCode(true);
                  setJoinCode(room.code);
                }}
                className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                  joinCode === room.code
                    ? 'bg-[#10b981]/25 border-[#6ee7b7] text-[#a7f3d0]'
                    : 'bg-[#23140b] border-[#6e4526] text-[#d6bfa6] hover:text-[#fef3c7]'
                }`}
              >
                {room.code} · {room.hostName}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        type="submit"
        data-testid="btn-join-room"
        disabled={onlineBusy || joinCode.length < 4}
        className={`w-full py-2.5 px-4 rounded-lg disabled:opacity-50 font-display font-extrabold text-sm cursor-pointer whitespace-nowrap ${
          prominent
            ? 'bg-[#10b981] hover:bg-[#34d399] text-[#052e16] border-2 border-[#a7f3d0] shadow-[0_4px_0_#065f46]'
            : 'bg-[#dc2626] hover:bg-[#ef4444] text-white border border-[#fca5a5]'
        }`}
      >
        {onlineBusy
          ? 'Bergabung...'
          : prominent && joinCode.length >= 4
            ? `Gabung ke Ruang ${joinCode}`
            : 'Gabung Ruang'}
      </button>
    </form>
  );

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-start px-4 sm:px-6 py-4 sm:py-6 overflow-y-auto"
      style={{
        background:
          'linear-gradient(180deg, rgba(20, 11, 6, 0.88) 0%, rgba(24, 14, 8, 0.78) 52%, rgba(16, 9, 5, 0.92) 100%)',
      }}
    >
      {/* Center Focal Lockup */}
      <div className="w-full max-w-2xl flex flex-col items-center text-center pb-4">
        {/* Bespoke Workshop Wooden & Brass Plaque Title Emblem */}
        <svg
          viewBox="0 0 540 154"
          className="w-full max-w-[330px] sm:max-w-[400px] h-auto mb-1.5 shrink-0"
          role="img"
          aria-label="Paku & Palu — Co-op Bengkel Kayu 100 Level oleh ARUNIKA"
        >
          <defs>
            <linearGradient id="plaqueWood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6f4122" />
              <stop offset="50%" stopColor="#4f2c15" />
              <stop offset="100%" stopColor="#351c0d" />
            </linearGradient>
            <linearGradient id="brassRim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>

          <rect
            x="14"
            y="16"
            width="512"
            height="122"
            rx="16"
            fill="url(#plaqueWood)"
            stroke="url(#brassRim)"
            strokeWidth="4"
          />
          <rect
            x="24"
            y="26"
            width="492"
            height="102"
            rx="10"
            fill="none"
            stroke="rgba(254, 243, 199, 0.22)"
            strokeWidth="1.5"
          />

          <circle cx="34" cy="36" r="5" fill="#d97706" stroke="#241106" strokeWidth="1.5" />
          <circle cx="506" cy="36" r="5" fill="#d97706" stroke="#241106" strokeWidth="1.5" />
          <circle cx="34" cy="118" r="5" fill="#d97706" stroke="#241106" strokeWidth="1.5" />
          <circle cx="506" cy="118" r="5" fill="#d97706" stroke="#241106" strokeWidth="1.5" />

          <g transform="translate(56, 77) rotate(-28)">
            <rect x="-24" y="-4" width="44" height="8" rx="2" fill="#93c5fd" stroke="#1e293b" strokeWidth="2" />
            <rect x="-28" y="-11" width="9" height="22" rx="3" fill="#2563eb" stroke="#dbeafe" strokeWidth="1.5" />
            <polygon points="20,-4 30,0 20,4" fill="#e2e8f0" />
          </g>

          <g transform="translate(482, 77) rotate(26)">
            <rect x="-5" y="-6" width="10" height="32" rx="3" fill="#d97706" stroke="#291408" strokeWidth="2" />
            <rect x="-18" y="-20" width="36" height="16" rx="4" fill="#e2e8f0" stroke="#1e293b" strokeWidth="2" />
            <rect x="-15" y="-18" width="6" height="12" rx="1" fill="#dc2626" />
          </g>

          <text
            x="270"
            y="84"
            textAnchor="middle"
            fill="#fef3c7"
            stroke="#1b0e07"
            strokeWidth="6"
            paintOrder="stroke fill"
            style={{
              fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
              fontSize: '50px',
              fontWeight: 800,
              letterSpacing: '0.02em',
            }}
          >
            PAKU &amp; PALU
          </text>
          <text
            x="270"
            y="112"
            textAnchor="middle"
            fill="#f5c989"
            style={{
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
              fontSize: '14px',
              fontWeight: 600,
              letterSpacing: '0.08em',
            }}
          >
            CO-OP BENGKEL KAYU · {TOTAL_LEVELS} MISI BERURUTAN
          </text>
        </svg>

        {/* Creator Credit */}
        <p
          data-testid="arunika-credit"
          className="text-xs sm:text-sm font-display font-bold tracking-[0.14em] uppercase text-[#fde68a] mb-2.5"
        >
          Game buatan ARUNIKA
        </p>

        {/* Mode Switcher Tabs */}
        <div
          className="inline-grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-[#8c5a33]/80 mb-3 shrink-0"
          style={{ backgroundColor: 'rgba(28, 16, 9, 0.94)' }}
          role="tablist"
          aria-label="Mode Permainan"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'local'}
            data-testid="tab-local"
            onClick={() => setTab('local')}
            className={`px-4 sm:px-5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'local'
                ? 'bg-[#d97706] text-[#1a0d05]'
                : 'text-[#d6bfa6] hover:text-[#fef3c7]'
            }`}
          >
            1 Layar (Lokal)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'online'}
            data-testid="tab-online"
            onClick={() => setTab('online')}
            className={`px-4 sm:px-5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'online'
                ? 'bg-[#d97706] text-[#1a0d05]'
                : 'text-[#d6bfa6] hover:text-[#fef3c7]'
            }`}
          >
            Online (2 HP / Teman)
          </button>
        </div>

        {/* TAB 1: LOCAL CO-OP */}
        {tab === 'local' && (
          <div className="w-full max-w-xl flex flex-col items-center gap-3">
            <div
              className="w-full flex flex-col gap-3 rounded-xl border border-[#8c5a33]/70 p-3.5 sm:p-4 text-left"
              style={{ backgroundColor: 'rgba(38, 22, 13, 0.95)' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Player 1: Cody (customizable name) */}
                <div className="flex flex-col gap-2 p-1.5">
                  <div className="flex items-center gap-2">
                    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                      <rect x="3" y="9" width="14" height="6" rx="1.5" fill="#93c5fd" stroke="#1e3a8a" strokeWidth="1.5" />
                      <rect x="2" y="6" width="5" height="12" rx="1.5" fill="#2563eb" stroke="#dbeafe" strokeWidth="1.2" />
                      <polygon points="17,9 22,12 17,15" fill="#e2e8f0" />
                    </svg>
                    <label htmlFor="local-name-cody" className="font-display text-xs font-bold text-[#93c5fd]">
                      Pemain 1 · Penembak Paku (Biru)
                    </label>
                  </div>
                  <input
                    id="local-name-cody"
                    data-testid="input-name-cody"
                    type="text"
                    maxLength={MAX_PLAYER_NAME_LENGTH}
                    placeholder="Nama Pemain 1 (Cody)"
                    value={localNames.cody}
                    onChange={(e) =>
                      onChangeLocalNames({ ...localNames, cody: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#23140b] border border-[#3b82f6]/60 text-sm font-bold text-[#eff6ff] placeholder:text-[#7c96b8] focus:outline-none focus:border-[#93c5fd]"
                  />
                  <div className="space-y-1 text-xs text-[#f5e9da] pt-1 border-t border-[#6e4526]/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#d6bfa6]">Gerak &amp; Lompat</span>
                      <span className="font-mono-num font-bold text-[#bfdbfe]">W · A · D</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#d6bfa6]">Tembak Paku</span>
                      <span className="font-mono-num font-bold text-[#fde68a]">S atau F</span>
                    </div>
                  </div>
                </div>

                {/* Player 2: May (customizable name) */}
                <div className="flex flex-col gap-2 p-1.5 sm:border-l sm:border-[#6e4526]/50 sm:pl-4">
                  <div className="flex items-center gap-2">
                    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                      <rect x="10" y="9" width="4" height="13" rx="1.5" fill="#d97706" stroke="#291408" strokeWidth="1.3" />
                      <rect x="4" y="3" width="16" height="8" rx="2" fill="#e2e8f0" stroke="#7f1d1d" strokeWidth="1.5" />
                      <rect x="5" y="4" width="4" height="6" rx="1" fill="#dc2626" />
                    </svg>
                    <label htmlFor="local-name-may" className="font-display text-xs font-bold text-[#fca5a5]">
                      Pemain 2 · Palu &amp; Ayunan (Merah)
                    </label>
                  </div>
                  <input
                    id="local-name-may"
                    data-testid="input-name-may"
                    type="text"
                    maxLength={MAX_PLAYER_NAME_LENGTH}
                    placeholder="Nama Pemain 2 (May)"
                    value={localNames.may}
                    onChange={(e) =>
                      onChangeLocalNames({ ...localNames, may: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#23140b] border border-[#ef4444]/60 text-sm font-bold text-[#fef2f2] placeholder:text-[#b88686] focus:outline-none focus:border-[#fca5a5]"
                  />
                  <div className="space-y-1 text-xs text-[#f5e9da] pt-1 border-t border-[#6e4526]/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#d6bfa6]">Gerak &amp; Lompat</span>
                      <span className="font-mono-num font-bold text-[#fecaca]">↑ · ← · →</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#d6bfa6]">Palu &amp; Berayun</span>
                      <span className="font-mono-num font-bold text-[#fde68a]">↓ atau Enter</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sequential Mission Notice (No level picker) */}
              <div className="rounded-lg border border-[#6e4526]/70 bg-[#1b100a] px-3 py-2 text-xs text-[#d6bfa6] text-center">
                <strong className="text-[#fde68a]">Misi Berurutan:</strong> Selesaikan tantangan satu per satu dari Level 1 sampai Level {TOTAL_LEVELS}.
              </div>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={onStartLocal}
              className="px-8 py-3 rounded-lg bg-[#d97706] hover:bg-[#ea8c16] active:scale-[0.98] text-[#1a0d05] font-display text-base sm:text-lg font-extrabold tracking-tight border-2 border-[#fef08a] shadow-[0_5px_0_#78350f] transition-transform duration-150 cursor-pointer whitespace-nowrap shrink-0"
            >
              Mulai Misi — Level 1
            </button>
          </div>
        )}

        {/* TAB 2: ONLINE MULTIPLAYER (2 PHONES / FRIENDS) */}
        {tab === 'online' && (
          <div
            className="w-full max-w-xl rounded-xl border border-[#8c5a33]/80 p-3.5 sm:p-4 text-left flex flex-col gap-3"
            style={{ backgroundColor: 'rgba(38, 22, 13, 0.96)' }}
            data-testid="online-lobby-card"
          >
            {!onlineSession ? (
              <>
                {/* Custom Display Name Input for This Device */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-[#6e4526]/80 bg-[#1b100a] px-3 py-2">
                  <label
                    htmlFor="online-player-name"
                    className="text-xs font-bold text-[#fde68a] whitespace-nowrap"
                  >
                    Nama Pemain Anda:
                  </label>
                  <input
                    id="online-player-name"
                    data-testid="input-online-name"
                    type="text"
                    maxLength={MAX_PLAYER_NAME_LENGTH}
                    placeholder="Tulis namamu (misal: Budi / Sari)"
                    value={onlineName}
                    onChange={(e) => onChangeOnlineName(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-md bg-[#2d1a0f] border border-[#8c5a33] text-sm font-bold text-[#fef3c7] placeholder:text-[#8b6b50] focus:outline-none focus:border-[#fde047]"
                  />
                </div>

                {prioritizeJoin ? (
                  <div className="flex flex-col gap-3">
                    {renderJoinRoomForm(true)}
                    {renderCreateRoomCard(true)}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {renderCreateRoomCard(false)}
                    {renderJoinRoomForm(false)}
                  </div>
                )}

                <p className="text-[11px] text-[#c7ae93] text-center">
                  Pastikan kedua HP membuka link aplikasi yang sama. Begitu HP 1 membuat ruang, kode otomatis muncul di HP 2.
                </p>
              </>
            ) : (
              /* Active Waiting Room Lobby */
              <div className="flex flex-col gap-3" data-testid="online-waiting-room">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[#6e4526]/60">
                  <div>
                    <div className="text-[10px] font-semibold tracking-wider text-[#6ee7b7]">
                      KODE OTOMATIS UNTUK HP 2
                    </div>
                    <div
                      className="font-mono-num text-2xl sm:text-3xl font-extrabold tracking-[0.2em] text-[#fde047]"
                      data-testid="active-room-code"
                    >
                      {onlineSession.code}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="btn-copy-code"
                      onClick={handleCopyCode}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2d1a0f] hover:bg-[#472916] text-[#fde68a] text-xs font-bold border border-[#8c5a33] cursor-pointer whitespace-nowrap"
                    >
                      {copiedCode ? 'Kode Tersalin!' : 'Salin Kode'}
                    </button>
                    <button
                      type="button"
                      data-testid="btn-copy-invite"
                      onClick={handleCopyInvite}
                      className="px-2.5 py-1.5 rounded-lg bg-[#472916] hover:bg-[#5c361e] text-[#fef3c7] text-xs font-bold border border-[#a46c3b] cursor-pointer whitespace-nowrap"
                    >
                      {copiedLink ? 'Link Tersalin!' : 'Salin Link'}
                    </button>
                    <button
                      type="button"
                      onClick={handleShareInvite}
                      className="px-3 py-1.5 rounded-lg bg-[#d97706] hover:bg-[#ea8c16] text-[#1a0d05] text-xs font-extrabold border border-[#fef08a] cursor-pointer whitespace-nowrap"
                    >
                      Bagikan ke HP Teman
                    </button>
                  </div>
                </div>

                {/* Auto-code info for HP 2 */}
                {!onlineSession.players.may && (
                  <p className="text-[11px] text-[#a7f3d0] bg-[#0f2419]/75 border border-[#10b981]/50 rounded-lg px-3 py-1.5 text-center">
                    Kode <strong className="font-mono-num text-[#fde047]">{onlineSession.code}</strong> otomatis tampil di tab Online HP 2 — teman tinggal ketuk Gabung!
                  </p>
                )}

                {/* Inline Live Rename Inside Lobby */}
                <div className="flex items-center gap-2">
                  <label htmlFor="lobby-rename-input" className="text-xs font-semibold text-[#d6bfa6] whitespace-nowrap">
                    Ubah Namamu:
                  </label>
                  <input
                    id="lobby-rename-input"
                    data-testid="input-lobby-name"
                    type="text"
                    maxLength={MAX_PLAYER_NAME_LENGTH}
                    value={onlineName}
                    placeholder={onlineSession.role === 'cody' ? 'Cody' : 'May'}
                    onChange={(e) => {
                      onChangeOnlineName(e.target.value);
                      onUpdateOnlineName(e.target.value);
                    }}
                    className="flex-1 px-2.5 py-1 rounded-md bg-[#23140b] border border-[#8c5a33] text-xs font-bold text-[#fef3c7] focus:outline-none focus:border-[#fde047]"
                  />
                </div>

                {/* Live Presence Slots showing custom player names */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`p-2.5 rounded-lg border ${
                      onlineSession.players.cody
                        ? 'border-[#3b82f6] bg-[#172554]/45'
                        : 'border-[#6e4526]/60 bg-[#1c110a]'
                    }`}
                    data-testid="slot-cody"
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="font-display font-bold text-sm text-[#93c5fd] truncate">
                        {onlineSession.playerNames.cody}
                      </span>
                      <span
                        className={`text-[10px] font-bold shrink-0 ${
                          onlineSession.players.cody ? 'text-[#4ade80]' : 'text-[#fbbf24]'
                        }`}
                      >
                        {onlineSession.players.cody ? 'Online' : 'Menunggu...'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#d6bfa6]">
                      {onlineSession.role === 'cody' ? 'HP Anda · Paku (Biru)' : 'HP Teman · Paku (Biru)'}
                    </div>
                  </div>

                  <div
                    className={`p-2.5 rounded-lg border ${
                      onlineSession.players.may
                        ? 'border-[#ef4444] bg-[#450a0a]/45'
                        : 'border-[#6e4526]/60 bg-[#1c110a]'
                    }`}
                    data-testid="slot-may"
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="font-display font-bold text-sm text-[#fca5a5] truncate">
                        {onlineSession.playerNames.may}
                      </span>
                      <span
                        className={`text-[10px] font-bold shrink-0 ${
                          onlineSession.players.may ? 'text-[#4ade80]' : 'text-[#fbbf24]'
                        }`}
                      >
                        {onlineSession.players.may ? 'Online' : 'Menunggu...'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#d6bfa6]">
                      {onlineSession.role === 'may' ? 'HP Anda · Palu (Merah)' : 'HP Teman · Palu (Merah)'}
                    </div>
                  </div>
                </div>

                {/* Sequential Mission Banner (No Level Picker) */}
                <div className="rounded-lg border border-[#6e4526]/70 bg-[#1b100a] px-3 py-2 text-xs text-[#d6bfa6] text-center">
                  <strong className="text-[#fde68a]">Misi Berurutan:</strong>{' '}
                  Mulai dari Level {onlineSession.levelIndex + 1} / {TOTAL_LEVELS} — selesaikan satu per satu bersama teman!
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={onLeaveOnlineRoom}
                    className="px-3.5 py-2 rounded-lg bg-transparent hover:bg-[#3a2113] text-[#d6bfa6] text-xs font-semibold border border-[#6e4526] cursor-pointer whitespace-nowrap"
                  >
                    Keluar Ruang
                  </button>
                  <button
                    type="button"
                    data-testid="btn-start-online"
                    onClick={onStartOnlineMatch}
                    className="flex-1 sm:flex-none px-6 py-2 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#052e16] font-display text-sm sm:text-base font-extrabold border-2 border-[#a7f3d0] shadow-[0_4px_0_#065f46] cursor-pointer whitespace-nowrap"
                  >
                    {onlineSession.players.cody && onlineSession.players.may
                      ? 'Mulai Misi Co-op!'
                      : 'Masuk Bengkel (Tunggu Teman)'}
                  </button>
                </div>
              </div>
            )}

            {onlineError && (
              <p
                role="alert"
                data-testid="online-error"
                className="text-xs font-semibold text-[#fca5a5] bg-[#450a0a]/60 border border-[#ef4444]/60 rounded-lg px-3 py-2"
              >
                {onlineError}
              </p>
            )}
          </div>
        )}

        {/* Bottom Safe-Margin Flat Control Hint & Creator Credit */}
        <p className="text-[11px] sm:text-xs text-[#cbb196] text-center mt-3">
          {tab === 'online'
            ? 'Nama otomatis tampil di atas kepala karakter & tersinkron ke HP teman · Game buatan ARUNIKA'
            : 'Ubah nama pemain sesukamu · P Jeda · R Ulang · M Suara · Game buatan ARUNIKA'}
        </p>
      </div>
    </div>
  );
};
