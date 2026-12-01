import React, { useRef, useState } from 'react';
import type { NetInputState } from '../game/netProtocol';
import type { PlayerId } from '../game/types';

interface TouchControlsProps {
  role: PlayerId;
  mayCanGrapple: boolean;
  maySwinging: boolean;
  onChange: (next: NetInputState) => void;
}

type TouchControlKey = keyof NetInputState;

export const TouchControls: React.FC<TouchControlsProps> = ({
  role,
  mayCanGrapple,
  maySwinging,
  onChange,
}) => {
  const activePointersRef = useRef<Record<TouchControlKey, Set<number>>>({
    left: new Set<number>(),
    right: new Set<number>(),
    jump: new Set<number>(),
    action: new Set<number>(),
  });

  const [pressed, setPressed] = useState<NetInputState>({
    left: false,
    right: false,
    jump: false,
    action: false,
  });

  const emitSnapshot = () => {
    const map = activePointersRef.current;
    const next: NetInputState = {
      left: map.left.size > 0,
      right: map.right.size > 0,
      jump: map.jump.size > 0,
      action: map.action.size > 0,
    };
    setPressed(next);
    onChange(next);
  };

  const bindTouch = (key: TouchControlKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      activePointersRef.current[key].add(e.pointerId);
      emitSnapshot();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePointersRef.current[key].delete(e.pointerId);
      emitSnapshot();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePointersRef.current[key].delete(e.pointerId);
      emitSnapshot();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      emitSnapshot();
    },
  });

  const isCody = role === 'cody';
  const actionLabel = isCody
    ? 'PAKU'
    : maySwinging
      ? 'LEPAS'
      : mayCanGrapple
        ? 'KAIT!'
        : 'PALU';

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-4 pb-4 sm:px-6 sm:pb-6 touch-none select-none"
      data-testid="touch-controls"
      aria-label={`Kontrol Sentuh ${isCody ? 'Cody' : 'May'}`}
    >
      {/* Left Thumb Pad: Left / Right */}
      <div className="flex items-center gap-3 pointer-events-auto">
        <button
          type="button"
          data-testid="touch-left"
          aria-label="Gerak Kiri"
          {...bindTouch('left')}
          className={`w-16 h-16 sm:w-18 sm:h-18 rounded-2xl border-2 flex items-center justify-center touch-none select-none transition-transform active:scale-95 ${
            pressed.left
              ? 'bg-[#b47438]/90 border-[#fef08a] text-[#1a0d05] scale-95'
              : 'bg-[#24140b]/80 border-[#a46c3b]/85 text-[#fef3c7]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <button
          type="button"
          data-testid="touch-right"
          aria-label="Gerak Kanan"
          {...bindTouch('right')}
          className={`w-16 h-16 sm:w-18 sm:h-18 rounded-2xl border-2 flex items-center justify-center touch-none select-none transition-transform active:scale-95 ${
            pressed.right
              ? 'bg-[#b47438]/90 border-[#fef08a] text-[#1a0d05] scale-95'
              : 'bg-[#24140b]/80 border-[#a46c3b]/85 text-[#fef3c7]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* Right Thumb Pad: Role Action (Nail / Hammer) + Jump */}
      <div className="flex items-end gap-3 pointer-events-auto">
        <button
          type="button"
          data-testid="touch-action"
          aria-label={isCody ? 'Tembak Paku' : 'Ayun Palu atau Kait Paku'}
          {...bindTouch('action')}
          className={`w-18 h-18 sm:w-20 sm:h-20 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 touch-none select-none font-display font-extrabold text-xs tracking-wide transition-transform active:scale-95 ${
            isCody
              ? pressed.action
                ? 'bg-[#3b82f6] border-[#eff6ff] text-white scale-95'
                : 'bg-[#1d4ed8]/88 border-[#93c5fd] text-[#eff6ff]'
              : mayCanGrapple || maySwinging
                ? pressed.action
                  ? 'bg-[#f59e0b] border-[#fef9c3] text-[#1a0d05] scale-95'
                  : 'bg-[#d97706]/92 border-[#fde047] text-[#1a0d05]'
                : pressed.action
                  ? 'bg-[#ef4444] border-[#fef2f2] text-white scale-95'
                  : 'bg-[#b91c1c]/88 border-[#fca5a5] text-[#fef2f2]'
          }`}
        >
          {isCody ? (
            <svg viewBox="0 0 24 14" className="w-7 h-4" aria-hidden="true">
              <rect x="2" y="2" width="4" height="10" rx="1" fill="#dbeafe" />
              <rect x="6" y="5" width="12" height="4" rx="1" fill="#93c5fd" />
              <polygon points="18,4 23,7 18,10" fill="#ffffff" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
              <rect x="10" y="9" width="4" height="12" rx="1.5" fill="#fde68a" />
              <rect x="4" y="3" width="16" height="8" rx="2" fill="#f8fafc" />
            </svg>
          )}
          <span>{actionLabel}</span>
        </button>

        <button
          type="button"
          data-testid="touch-jump"
          aria-label="Lompat"
          {...bindTouch('jump')}
          className={`w-18 h-18 sm:w-20 sm:h-20 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 touch-none select-none font-display font-extrabold text-xs tracking-wide transition-transform active:scale-95 ${
            pressed.jump
              ? 'bg-[#f59e0b] border-[#fef9c3] text-[#1a0d05] scale-95'
              : 'bg-[#2a180d]/85 border-[#eab308]/90 text-[#fef3c7]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="18 15 12 9 6 15" />
          </svg>
          <span>LOMPAT</span>
        </button>
      </div>
    </div>
  );
};
