import React, { useEffect, useState } from 'react';
import { Monitor, Play, RotateCcw, ShieldAlert, Smartphone, Trophy } from 'lucide-react';
import { ControlMode, HudSnapshot } from '../game/types';
import { DeceasedPhoto } from './DeceasedPhoto';

interface TitleAndEndScreensProps {
  hud: HudSnapshot;
  onStart: () => void;
  onSetControlMode: (mode: ControlMode) => void;
}

export const TitleAndEndScreens: React.FC<TitleAndEndScreensProps> = ({
  hud,
  onStart,
  onSetControlMode,
}) => {
  const [showDeadPhoto, setShowDeadPhoto] = useState(false);

  useEffect(() => {
    if (hud.phase !== 'DEAD' || !hud.playerDeceased) {
      setShowDeadPhoto(false);
      return;
    }
    setShowDeadPhoto(true);
    const timer = window.setTimeout(() => {
      setShowDeadPhoto(false);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [hud.phase, hud.playerDeceased]);

  if (hud.phase === 'TITLE') {
    const isMobile = hud.controlMode === 'MOBILE';
    return (
      <div className="fixed inset-0 z-30 flex items-end justify-center bg-gradient-to-t from-[#06080d]/95 via-[#06080d]/55 to-transparent p-6 sm:p-12">
        <div className="w-full max-w-3xl rounded-xl border border-slate-700/80 bg-[#090d16]/92 p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
            <span>3D Sci-Fi Survival</span>
            <span aria-hidden="true">·</span>
            <span>First-Person Expedition</span>
          </div>

          <h1 className="font-display mt-2 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Nabrany 2-78 Incident
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Step onto the Quantum Teleporter to board the Nabrany 2-78 spaceship as it jumps to
            Nabrany 2-78 Planet. Reach the Camera Room, evade the eye-bearing Key entities that
            chant “Na branyo 278” to possess your crew, calibrate the Escape Pod, and survive its
            30-second launch countdown.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-800 pt-4 text-xs text-slate-400">
            {isMobile ? (
              <>
                <span>Left Thumbstick to Move</span>
                <span aria-hidden="true">·</span>
                <span>Swipe Screen to Look</span>
                <span aria-hidden="true">·</span>
                <span>Tap “Escape Key Aliens” if Grabbed</span>
              </>
            ) : (
              <>
                <span>WASD to Move</span>
                <span aria-hidden="true">·</span>
                <span>Click or Drag to Look</span>
                <span aria-hidden="true">·</span>
                <span>Shift Sprint · E Interact · F Pulse</span>
                <span aria-hidden="true">·</span>
                <span>Esc to Escape Grabs</span>
              </>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onStart}
              className="flex items-center gap-2.5 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Mission</span>
            </button>

            {/* Computer Mode / Mobile Mode Selector */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0d1320] p-1">
              <button
                type="button"
                onClick={() => onSetControlMode('COMPUTER')}
                className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  !isMobile
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>Computer Mode</span>
              </button>
              <button
                type="button"
                onClick={() => onSetControlMode('MOBILE')}
                className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isMobile
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Mobile Mode</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'DEAD') {
    const pd = hud.playerDeceased;
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#120406]/85 p-4 sm:p-6 overflow-y-auto">
        <div className="w-full max-w-xl rounded-xl border border-red-500/70 bg-[#16070a]/95 p-6 sm:p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-red-500/50 bg-red-950/60 text-red-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h2 className="font-display mt-3 text-3xl font-bold text-white">You Died</h2>

          {pd && showDeadPhoto && (
            <div className="mt-4 flex flex-col items-center rounded-xl border border-red-900/70 bg-[#0d0406]/90 p-4 text-center">
              <div className="flex flex-wrap items-center justify-center gap-4">
                <DeceasedPhoto
                  personIndex={pd.index}
                  name={pd.name}
                  suitColor={pd.suitColor}
                  className="h-52 w-44 sm:h-60 sm:w-48 shrink-0"
                />

                {pd.snapshotDataUrl && (
                  <div className="relative h-52 w-56 sm:h-60 sm:w-64 shrink-0 overflow-hidden rounded border border-red-500/70 bg-black shadow-lg">
                    <img
                      src={pd.snapshotDataUrl}
                      alt="Final helmet cam frame at time of death"
                      className="h-full w-full object-cover grayscale-[45%] contrast-125"
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-950/25">
                      <span className="-rotate-12 border-2 border-red-400 bg-red-950/75 px-3 py-1 font-display text-base font-extrabold tracking-widest text-red-200">
                        DECEASED
                      </span>
                    </div>
                    <div className="pointer-events-none absolute bottom-0 inset-x-0 bg-black/80 px-2 py-1 text-[10px] font-mono-tabular text-red-200">
                      CAM-REC // {pd.room.toUpperCase()}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-3">
                <div className="text-[11px] font-bold tracking-wider text-red-400">
                  PERSONNEL FILE // DECEASED
                </div>
                <div className="font-display text-lg font-bold text-white">
                  {pd.name} · {pd.role}
                </div>
                <div className="text-xs text-slate-400">Sector: {pd.room}</div>
              </div>
            </div>
          )}

          <p className="mt-3 text-sm leading-relaxed text-red-200">{hud.deathReason}</p>
          <div className="font-mono-tabular mt-3 text-xs text-slate-400">
            Mission Duration: {hud.elapsedTime.toFixed(1)}s
          </div>
          <button
            type="button"
            onClick={onStart}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-red-500 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-red-400 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Try Again</span>
          </button>
        </div>
      </div>
    );
  }

  if (hud.phase === 'VICTORY') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04120c]/80 p-6">
        <div className="w-full max-w-md rounded-xl border border-emerald-500/70 bg-[#071610]/95 p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/50 bg-emerald-950/60 text-emerald-400">
            <Trophy className="h-6 w-6" />
          </div>
          <h2 className="font-display mt-4 text-3xl font-bold text-white">
            Escaped Nabrany 2-78
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-emerald-100">
            The Escape Pod blasted out of the bay at T-00.0s, leaving Nabrany 2-78 Planet and the
            Key entities behind.
          </p>
          <div className="font-mono-tabular mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300">
            <span>Time: {hud.elapsedTime.toFixed(1)}s</span>
            <span aria-hidden="true">·</span>
            <span>Evacuated in Pod: {hud.crewEvacuatedCount}</span>
            <span aria-hidden="true">·</span>
            <span>Crew Alive: {hud.crewAliveCount}/{hud.crewTotal}</span>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    );
  }

  return null;
};
