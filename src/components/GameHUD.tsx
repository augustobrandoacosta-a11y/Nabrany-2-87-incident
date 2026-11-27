import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  Footprints,
  Heart,
  KeyRound,
  MessageSquare,
  Monitor,
  Radio,
  RotateCw,
  Send,
  ShieldAlert,
  Smartphone,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ControlMode, HudSnapshot } from '../game/types';
import { DeceasedPhoto } from './DeceasedPhoto';

interface GameHUDProps {
  hud: HudSnapshot;
  onInteract: () => void;
  onPulse: () => void;
  onToggleMute: () => void;
  onDismissCameraReveal: () => void;
  onSetControlMode: (mode: ControlMode) => void;
  onMobileMove: (moveX: number, moveY: number) => void;
  onMobileSprint: (sprinting: boolean) => void;
  onMobileLook: (dx: number, dy: number) => void;
  onAttemptEscape: () => void;
  onFireGatling: (firing: boolean) => void;
  onReloadGatling: () => void;
  onSendChat: (message: string) => void;
  onSetChatActive: (active: boolean) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  onInteract,
  onPulse,
  onToggleMute,
  onDismissCameraReveal,
  onSetControlMode,
  onMobileMove,
  onMobileSprint,
  onMobileLook,
  onAttemptEscape,
  onFireGatling,
  onReloadGatling,
  onSendChat,
  onSetChatActive,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);
  const [chatVisible, setChatVisible] = useState(true);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [chatTyping, setChatTyping] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [lastSeenChatId, setLastSeenChatId] = useState(0);

  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Virtual Joystick state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });

  // Touch Look Pad state
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });

  const isMobile = hud.controlMode === 'MOBILE';
  const isGameActive =
    hud.phase !== 'TITLE' && hud.phase !== 'DEAD' && hud.phase !== 'VICTORY';
  const isChatShown = isMobile ? mobileChatOpen : chatVisible;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const inInput =
        targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement;

      if (e.code === 'Escape' && (chatTyping || (isMobile && mobileChatOpen))) {
        e.preventDefault();
        chatInputRef.current?.blur();
        setChatTyping(false);
        if (isMobile) setMobileChatOpen(false);
        return;
      }

      if (inInput) return;

      if (e.code === 'KeyH') {
        setDockCollapsed((v) => !v);
      } else if (
        (e.key === '/' || e.code === 'Slash' || e.code === 'KeyT' || e.code === 'Enter') &&
        isGameActive &&
        hud.phase !== 'CAMERA_REVEAL' &&
        hud.phase !== 'GRABBED' &&
        hud.phase !== 'STABBING'
      ) {
        e.preventDefault();
        if (isMobile) {
          setMobileChatOpen(true);
        } else {
          setChatVisible(true);
        }
        setChatTyping(true);
        window.setTimeout(() => {
          chatInputRef.current?.focus();
        }, 15);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatTyping, isMobile, mobileChatOpen, isGameActive, hud.phase]);

  // Sync chat typing state with NabranyEngine so typing never moves/fires & releases pointer lock
  useEffect(() => {
    onSetChatActive(chatTyping && isGameActive);
  }, [chatTyping, isGameActive, onSetChatActive]);

  // Auto-blur chat typing during grab/stab/end screens so [Escape] struggle works immediately
  useEffect(() => {
    if (
      hud.phase === 'GRABBED' ||
      hud.phase === 'STABBING' ||
      hud.phase === 'DEAD' ||
      hud.phase === 'VICTORY' ||
      hud.phase === 'TITLE'
    ) {
      chatInputRef.current?.blur();
      setChatTyping(false);
      setMobileChatOpen(false);
    }
  }, [hud.phase]);

  // Auto-scroll chat feed when visible and mark messages read
  useEffect(() => {
    if (!isChatShown) return;
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
    const latest = hud.chatMessages[hud.chatMessages.length - 1];
    if (latest && latest.id > lastSeenChatId) {
      setLastSeenChatId(latest.id);
    }
  }, [isChatShown, hud.chatMessages, lastSeenChatId]);

  // Reset active touch pointer IDs whenever phase or control mode changes so
  // phase transitions (e.g. TELEPORTING -> inside spaceship) never orphan a pointerId.
  useEffect(() => {
    lookPointerId.current = null;
    onFireGatling(false);
    if (joyPointerId.current !== null) {
      joyPointerId.current = null;
      setJoyKnob({ x: 0, y: 0 });
      onMobileMove(0, 0);
    }
  }, [hud.phase, hud.controlMode, onMobileMove, onFireGatling]);

  const [showCrewDeceased, setShowCrewDeceased] = useState(false);

  useEffect(() => {
    if (!hud.recentDeceased) {
      setShowCrewDeceased(false);
      return;
    }
    setShowCrewDeceased(true);
    const timer = window.setTimeout(() => {
      setShowCrewDeceased(false);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [hud.recentDeceased]);

  if (hud.phase === 'TITLE' || hud.phase === 'DEAD' || hud.phase === 'VICTORY') {
    return null;
  }

  const latestChatId = hud.chatMessages[hud.chatMessages.length - 1]?.id ?? 0;
  const hasUnreadChat = !isChatShown && latestChatId > lastSeenChatId;
  const pulseReady = hud.pulseCooldown <= 0.01;
  const completedPods = hud.podTasks.filter((t) => t.completed).length;

  const submitChat = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = chatDraft.trim();
    if (trimmed) {
      onSendChat(trimmed);
      setChatDraft('');
    }
    chatInputRef.current?.blur();
    setChatTyping(false);
  };

  const toggleChatWindow = () => {
    if (isMobile) {
      setMobileChatOpen((v) => !v);
    } else {
      setChatVisible((v) => {
        if (v) {
          chatInputRef.current?.blur();
          setChatTyping(false);
        }
        return !v;
      });
    }
  };

  const renderRobloxChatBox = (mobileMode: boolean) => (
    <div
      className={`pointer-events-auto flex flex-col rounded-md transition-colors ${
        chatTyping
          ? 'border border-white/20 bg-black/80 shadow-2xl'
          : 'border border-white/10 bg-black/45 hover:bg-black/65'
      } ${mobileMode ? 'w-full p-2.5' : 'w-72 sm:w-80 p-2'}`}
    >
      {mobileMode && (
        <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1.5 text-xs font-semibold text-white">
          <div className="flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
            <span>Chat</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setChatTyping(false);
              setMobileChatOpen(false);
            }}
            aria-label="Close Chat"
            className="rounded px-1.5 py-0.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div
        ref={chatScrollRef}
        className="h-28 sm:h-32 overflow-y-auto space-y-1 pr-1 text-xs leading-snug"
      >
        {hud.chatMessages.length === 0 ? (
          <div className="text-slate-300/80 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            [System]: Press &apos;/&apos; or click below to chat with your crew.
          </div>
        ) : (
          hud.chatMessages.map((msg) => {
            const speakerClass =
              msg.kind === 'PLAYER'
                ? 'text-sky-300'
                : msg.kind === 'PEACEFUL'
                  ? 'text-teal-300'
                  : msg.kind === 'CAM'
                    ? 'text-emerald-300'
                    : msg.kind === 'CHASE'
                      ? 'text-amber-300'
                      : msg.kind === 'POSSESS' || msg.kind === 'KILL'
                        ? 'text-red-400'
                        : 'text-slate-300';
            return (
              <div
                key={msg.id}
                className="break-words text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]"
              >
                <span className={`font-bold ${speakerClass}`}>[{msg.speaker}]: </span>
                <span>{msg.message}</span>
              </div>
            );
          })
        )}
      </div>

      {chatTyping && (
        <div className="mt-1.5 flex flex-wrap gap-1 border-t border-white/10 pt-1.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onSendChat('Where are the Key monsters?');
              chatInputRef.current?.blur();
              setChatTyping(false);
            }}
            className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-100 hover:bg-white/20"
          >
            Keys?
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onSendChat('Rally on me! Need backup!');
              chatInputRef.current?.blur();
              setChatTyping(false);
            }}
            className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-100 hover:bg-white/20"
          >
            Rally!
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onSendChat('Escape pod status?');
              chatInputRef.current?.blur();
              setChatTyping(false);
            }}
            className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-100 hover:bg-white/20"
          >
            Pods?
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onSendChat('Armory Gatling status?');
              chatInputRef.current?.blur();
              setChatTyping(false);
            }}
            className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-100 hover:bg-white/20"
          >
            Armory?
          </button>
        </div>
      )}

      <form onSubmit={submitChat} className="mt-1.5 flex items-center gap-1.5">
        <input
          ref={chatInputRef}
          type="text"
          value={chatDraft}
          onFocus={() => setChatTyping(true)}
          onBlur={() => setChatTyping(false)}
          onChange={(e) => setChatDraft(e.target.value)}
          maxLength={140}
          placeholder={
            mobileMode
              ? 'Tap here to chat...'
              : "To chat click here or press '/' key"
          }
          className="min-w-0 flex-1 rounded bg-black/55 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-300/75 focus:bg-black/80 focus:outline-none focus:ring-1 focus:ring-white/40"
        />
        {(chatTyping || mobileMode) && (
          <button
            type="submit"
            onMouseDown={(e) => e.preventDefault()}
            aria-label="Send chat"
            className="flex items-center justify-center rounded bg-white/90 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-white shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        )}
      </form>
    </div>
  );

  const updateJoystick = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    setJoyKnob({ x: dx, y: dy });
    // +Y up on stick = forward (+moveY)
    onMobileMove(dx / maxR, -dy / maxR);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onMobileMove(0, 0);
  };

  const toggleMobileSprint = () => {
    const next = !sprintLocked;
    setSprintLocked(next);
    onMobileSprint(next);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Full-Viewport Touch Look Zone (Mobile Mode only, sits at z-0 behind z-10 joystick/buttons) */}
      {isMobile &&
        hud.phase !== 'CAMERA_REVEAL' &&
        hud.phase !== 'GRABBED' &&
        hud.phase !== 'STABBING' && (
          <div
            className="pointer-events-auto fixed inset-0 z-0 touch-none"
            onPointerDown={(e) => {
              if (e.pointerId === joyPointerId.current) return;
              lookPointerId.current = e.pointerId;
              lastLookPos.current = { x: e.clientX, y: e.clientY };
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore synthetic pointer capture errors
              }
            }}
            onPointerMove={(e) => {
              if (lookPointerId.current !== e.pointerId) return;
              const dx = e.clientX - lastLookPos.current.x;
              const dy = e.clientY - lastLookPos.current.y;
              lastLookPos.current = { x: e.clientX, y: e.clientY };
              onMobileLook(dx, dy);
            }}
            onPointerUp={(e) => {
              if (lookPointerId.current === e.pointerId) {
                lookPointerId.current = null;
              }
            }}
            onPointerCancel={(e) => {
              if (lookPointerId.current === e.pointerId) {
                lookPointerId.current = null;
              }
            }}
            onLostPointerCapture={(e) => {
              if (lookPointerId.current === e.pointerId) {
                lookPointerId.current = null;
              }
            }}
          />
        )}

      {/* Danger Proximity / Low Health Screen Edge Vignette */}
      {(hud.dangerProximity > 0.05 || hud.phase === 'GRABBED' || hud.playerHealth <= 35) && (
        <div
          className="pointer-events-none fixed inset-0 transition-opacity duration-150"
          style={{
            opacity:
              hud.phase === 'GRABBED'
                ? 0.92
                : Math.min(
                    0.85,
                    Math.max(
                      hud.dangerProximity,
                      hud.playerHealth <= 35 ? (35 - hud.playerHealth) / 45 + 0.18 : 0
                    )
                  ),
            boxShadow: 'inset 0 0 110px 28px rgba(220, 38, 38, 0.78)',
          }}
        />
      )}

      {/* Stabbing Crimson Impact Flash */}
      {hud.phase === 'STABBING' && (
        <div
          className="pointer-events-none fixed inset-0 bg-red-700"
          style={{
            opacity:
              hud.stabProgress < 0.3
                ? 0.15
                : hud.stabProgress < 0.58
                  ? 0.62
                  : 0.35 + (hud.stabProgress - 0.58) * 1.1,
          }}
        />
      )}

      {/* Quantum Teleportation Flash */}
      {hud.phase === 'TELEPORTING' && (
        <div
          className="pointer-events-none fixed inset-0 bg-cyan-400 transition-opacity duration-150"
          style={{
            opacity: Math.sin(hud.teleportProgress * Math.PI) * 0.75,
          }}
        />
      )}

      {/* TOP ROW: Roblox Chat + Mission (Top-Left) + Launch Timer (Top-Center) + Mode & Audio (Top-Right) */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        {/* Top-Left Column: Always-On Roblox Chat Window FIRST at top-left, Mission & Crew Panel below */}
        <div className="flex flex-col items-start gap-2">
          {/* Persistent Roblox-Style Chat Window (Top-Left, Computer Mode) */}
          {!isMobile && chatVisible && renderRobloxChatBox(false)}

          <div className="pointer-events-auto max-w-[260px] sm:max-w-xs rounded-lg border border-slate-700/80 bg-[#090d16]/90 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-lg">
            <div className="flex items-center gap-2 text-xs text-amber-400">
              <span className="font-display font-semibold tracking-wider">NABRANY 2-78</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="truncate text-slate-300">{hud.currentRoom}</span>
            </div>
            <h2 className="mt-1 font-display text-sm sm:text-base font-bold text-slate-100">
              {hud.objectiveTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
              {hud.objectiveDetail}
            </p>

            {/* 1-Minute Pre-Attack Countdown */}
            {(hud.phase === 'TRANSIT_TO_PLANET' || hud.phase === 'GO_TO_CAMERA_ROOM') && (
              <div className="mt-1.5 flex items-center justify-between border-t border-slate-800 pt-1.5 text-xs">
                <span className="font-medium text-sky-300">Time Before Attack</span>
                <span className="font-mono-tabular font-bold text-amber-300">
                  {(() => {
                    const s = Math.max(0, Math.ceil(hud.preAttackSeconds));
                    const mm = String(Math.floor(s / 60)).padStart(2, '0');
                    const ss = String(s % 60).padStart(2, '0');
                    return `${mm}:${ss}`;
                  })()}
                </span>
              </div>
            )}

          {/* Player Health Bar (always visible in Computer & Mobile modes) */}
          {(() => {
            const hpPct = Math.max(
              0,
              Math.min(100, (hud.playerHealth / Math.max(1, hud.playerMaxHealth)) * 100)
            );
            const barColor =
              hpPct > 55 ? 'bg-emerald-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-red-500';
            const textColor =
              hpPct > 55 ? 'text-emerald-300' : hpPct > 25 ? 'text-amber-300' : 'text-red-400';
            return (
              <div className="mt-2 border-t border-slate-800 pt-2">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <Heart className={`h-3.5 w-3.5 ${textColor}`} />
                    <span>Suit Health</span>
                  </div>
                  <span className={`font-mono-tabular font-bold ${textColor}`}>
                    {Math.ceil(hud.playerHealth)}/{hud.playerMaxHealth}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full border border-slate-700/80 bg-slate-900">
                  <div
                    className={`h-full transition-all duration-150 ${barColor}`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Escape Pod Setup Checklist (only shown during Setup phase) */}
          {hud.phase === 'SETUP_ESCAPE_PODS' && (
            <div className="mt-2 border-t border-slate-800 pt-2">
              <div className="mb-1 text-xs font-medium text-amber-300">
                Escape Pod Calibration ({completedPods}/3)
              </div>
              <div className="space-y-1">
                {hud.podTasks.map((task) => (
                  <div
                    key={task.id}
                    className={`flex items-center justify-between text-xs ${
                      task.completed ? 'text-emerald-400' : 'text-slate-300'
                    }`}
                  >
                    <span>{task.label}</span>
                    <span className="font-mono-tabular font-semibold">
                      {task.completed ? 'READY' : 'PENDING'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 100-Crew Status Summary */}
          {hud.phase !== 'DOCK_BOARDING' && hud.phase !== 'TELEPORTING' && (
            <div className="mt-2 border-t border-slate-800 pt-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-slate-300">
                  <span className="text-sky-400">●</span>
                  <span className="font-mono-tabular font-semibold">
                    {hud.crewAliveCount}/{hud.crewTotal}
                  </span>
                  <span>Alive</span>
                </div>
                {hud.crewArmedCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <div className="flex items-center gap-1 font-semibold text-amber-300">
                      <span className="font-mono-tabular">{hud.crewArmedCount}</span>
                      <span>Armed</span>
                    </div>
                  </>
                )}
                {hud.crewEvacuatedCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <div className="flex items-center gap-1 font-semibold text-emerald-300">
                      <span className="font-mono-tabular">{hud.crewEvacuatedCount}</span>
                      <span>At Pod</span>
                    </div>
                  </>
                )}
                {hud.crewDeadCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <div className="flex items-center gap-1 font-semibold text-slate-300">
                      <span className="font-mono-tabular text-amber-300">{hud.crewDeadCount}</span>
                      <span>Killed</span>
                    </div>
                  </>
                )}
                {hud.crewPossessedCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <div className="flex items-center gap-1 font-semibold text-red-300">
                      <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                      <span className="font-mono-tabular">{hud.crewPossessedCount}</span>
                      <span>Possessed</span>
                    </div>
                  </>
                )}
                {hud.keyAlienCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <div className="flex items-center gap-1 font-semibold text-red-400">
                      <KeyRound className="h-3.5 w-3.5 text-red-400" />
                      <span className="font-mono-tabular">
                        {hud.keyAlienActiveCount}/{hud.keyAlienCount}
                      </span>
                      <span>Keys</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Top-Center: 30-Second Escape Pod Launch Countdown OR Warp Transit Progress */}
        {hud.phase === 'LAUNCH_COUNTDOWN' && (
          <div
            className={`pointer-events-auto rounded-lg border px-4 py-2.5 sm:px-5 sm:py-3 text-center shadow-xl ${
              hud.inEscapePodZone
                ? 'border-emerald-500/80 bg-[#071912]/95'
                : 'border-red-500/80 bg-[#1a090c]/95'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-xs font-semibold tracking-wider text-amber-300">
              <ShieldAlert className="h-4 w-4 text-red-400" />
              <span>ESCAPE POD LAUNCH SEQUENCE</span>
            </div>
            <div className="font-mono-tabular mt-1 text-2xl sm:text-3xl font-bold text-white">
              T-{hud.countdownSeconds.toFixed(1)}s
            </div>
            <div
              className={`mt-1 text-xs font-semibold ${
                hud.inEscapePodZone ? 'text-emerald-300' : 'text-red-300'
              }`}
            >
              {hud.inEscapePodZone
                ? 'BOARDED — HOLD POSITION FOR LAUNCH'
                : 'GET INSIDE THE GREEN ESCAPE POD PAD'}
            </div>
          </div>
        )}

        {hud.phase === 'TRANSIT_TO_PLANET' && (
          <div className="pointer-events-auto rounded-lg border border-sky-500/60 bg-[#090d16]/90 px-4 py-2.5 text-center">
            <div className="text-xs font-medium text-sky-300">
              Approaching Nabrany 2-78 Planet
            </div>
            <div className="mt-2 h-1.5 w-40 sm:w-48 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${Math.round(hud.transitProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Top-Right Utilities: Chat Toggle + Control Mode Toggle + Audio Toggle */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={toggleChatWindow}
            aria-label={isChatShown ? 'Hide Chat' : 'Show Chat'}
            className={`relative flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isChatShown
                ? 'border-sky-400 bg-sky-500 text-slate-950'
                : 'border-slate-700/80 bg-[#090d16]/90 text-slate-200 hover:border-sky-500/60 hover:text-white'
            }`}
          >
            <MessageSquare className={`h-4 w-4 ${isChatShown ? 'text-slate-950' : 'text-sky-400'}`} />
            <span>{isMobile ? 'Chat' : isChatShown ? 'Chat On' : 'Chat Off'}</span>
            {hasUnreadChat && (
              <span
                aria-label="Unread chat message"
                className="h-2 w-2 rounded-full bg-amber-400"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSetControlMode(isMobile ? 'COMPUTER' : 'MOBILE')}
            className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#090d16]/90 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-500/60 hover:text-white whitespace-nowrap shrink-0"
          >
            {isMobile ? (
              <>
                <Smartphone className="h-4 w-4 text-sky-400" />
                <span>Mobile Mode</span>
              </>
            ) : (
              <>
                <Monitor className="h-4 w-4 text-sky-400" />
                <span>Computer Mode</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#090d16]/90 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/60 hover:text-white whitespace-nowrap shrink-0"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
            <span className="hidden sm:inline">{hud.muted ? 'Muted' : 'Audio On'}</span>
          </button>
        </div>
      </div>

      {/* CENTER OVERLAYS: Transmission Alert, CCTV Reveal Card, Crosshair & Interact Prompt */}
      <div className="pointer-events-none relative z-10 flex flex-col items-center justify-center gap-4">
        {/* Crew Dialogue & Comms Feed (Chased, Killed, Camera Room, "Na branyo 278") */}
        {hud.transmissionAlert && (() => {
          const kind = hud.transmissionAlert.kind;
          const style =
            kind === 'PEACEFUL'
              ? {
                  box: 'border-teal-400/75 bg-[#06181a]/92',
                  speaker: 'text-teal-300',
                  msg: 'text-teal-50',
                }
              : kind === 'CAM'
                ? {
                    box: 'border-emerald-500/75 bg-[#061410]/95',
                    speaker: 'text-emerald-400',
                    msg: 'text-emerald-100',
                  }
                : kind === 'CHASE'
                  ? {
                      box: 'border-amber-500/80 bg-[#181106]/95',
                      speaker: 'text-amber-400',
                      msg: 'text-amber-100',
                    }
                  : kind === 'SYSTEM'
                    ? {
                        box: 'border-sky-500/75 bg-[#07111c]/95',
                        speaker: 'text-sky-400',
                        msg: 'text-slate-100',
                      }
                    : kind === 'PLAYER'
                      ? {
                          box: 'border-amber-400/85 bg-[#151006]/95',
                          speaker: 'text-sky-300',
                          msg: 'text-amber-200',
                        }
                      : {
                          box: 'border-red-500/75 bg-[#18080b]/95',
                          speaker: 'text-red-400',
                          msg: 'text-amber-200',
                        };
          return (
            <div className={`max-w-lg rounded-lg border px-5 py-2.5 text-center shadow-xl ${style.box}`}>
              <div className={`flex items-center justify-center gap-2 text-xs font-semibold ${style.speaker}`}>
                <Radio className="h-3.5 w-3.5" />
                <span>{hud.transmissionAlert.speaker}</span>
              </div>
              <div className={`font-display mt-0.5 text-base font-bold tracking-wide ${style.msg}`}>
                “{hud.transmissionAlert.message}”
              </div>
            </div>
          );
        })()}

        {/* Camera Room CCTV Reveal Card */}
        {hud.phase === 'CAMERA_REVEAL' && (
          <div className="pointer-events-auto max-w-md rounded-lg border border-emerald-500/70 bg-[#06110e]/95 p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <Eye className="h-4 w-4" />
              <span>CAMERA ROOM FEED // CAM-04 BREACH</span>
            </div>
            <h3 className="font-display mt-2 text-xl font-bold text-white">
              Key Entities Detected Aboard
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Security cameras show hostile aliens from Nabrany 2-78 Planet — serrated{' '}
              <span className="font-semibold text-amber-300">key-shaped legs</span>, a{' '}
              <span className="font-semibold text-amber-300">key-shaped head</span>, and a giant{' '}
              <span className="font-semibold text-red-300">staring eye</span>. If a Key grabs you,
              you die. Listen for <span className="font-semibold text-red-300">“Na branyo 278”</span>{' '}
              — they use it to possess your crew.
            </p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                Set up all 3 Escape Pod terminals in the East Wing.
              </span>
              <button
                type="button"
                onClick={onDismissCameraReveal}
                className="rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                {isMobile ? 'Continue' : 'Continue [Space]'}
              </button>
            </div>
          </div>
        )}

        {/* Big Centered Crew Deceased Photo (fixed overlay so movement controls never shift or get blocked) */}
        {showCrewDeceased &&
          hud.recentDeceased &&
          hud.phase !== 'CAMERA_REVEAL' &&
          hud.phase !== 'GRABBED' &&
          hud.phase !== 'STABBING' &&
          hud.phase !== 'TELEPORTING' && (
            <div className="pointer-events-none fixed inset-0 z-[5] flex items-center justify-center p-4 select-none">
              <div className="pointer-events-none flex flex-col items-center rounded-xl border-2 border-red-500/85 bg-[#16070a]/90 px-5 py-4 text-center shadow-2xl">
                <div className="text-xs font-bold tracking-widest text-red-400">
                  CREW MEMBER DECEASED
                </div>
                <DeceasedPhoto
                  personIndex={hud.recentDeceased.index}
                  name={hud.recentDeceased.name}
                  suitColor={hud.recentDeceased.suitColor}
                  className="mt-2.5 h-52 w-44 sm:h-64 sm:w-52 shadow-xl"
                />
                <div className="font-display mt-2.5 text-lg sm:text-xl font-bold text-white">
                  {hud.recentDeceased.name} · {hud.recentDeceased.role}
                </div>
                <div className="mt-0.5 text-xs sm:text-sm font-medium text-red-200">
                  {hud.recentDeceased.cause} · {hud.recentDeceased.room}
                </div>
              </div>
            </div>
          )}

        {/* Grabbed Struggle Prompt (Computer: Escape Key | Mobile: Escape Key Aliens / Escape Possessed UI Button) */}
        {hud.phase === 'GRABBED' && (() => {
          const isPossessedGrab = hud.grabberKind === 'POSSESSED';
          return (
            <div className="pointer-events-auto flex w-full max-w-sm flex-col items-center rounded-xl border-2 border-red-500/90 bg-[#18070a]/92 p-5 text-center shadow-2xl">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-red-400">
                <ShieldAlert className="h-4 w-4" />
                <span>
                  {isPossessedGrab ? 'POSSESSED CREW GRAB' : 'KEY ALIEN GRAB'} //{' '}
                  {hud.grabTimeLeft.toFixed(1)}s
                </span>
              </div>
              <h3 className="font-display mt-1.5 text-xl font-bold text-white">
                {isPossessedGrab
                  ? 'Break Free From Possessed Crew!'
                  : 'Break Free Before It Stabs You!'}
              </h3>

              {/* Escape Progress Meter */}
              <div className="mt-3 w-full">
                <div className="mb-1 flex justify-between text-xs font-semibold text-slate-300">
                  <span>Escape Progress</span>
                  <span className="font-mono-tabular text-amber-300">
                    {Math.round(hud.escapeProgress * 100)}%
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full border border-red-900/70 bg-slate-900">
                  <div
                    className="h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${Math.round(hud.escapeProgress * 100)}%` }}
                  />
                </div>
              </div>

              {isMobile ? (
                <button
                  type="button"
                  onClick={onAttemptEscape}
                  className="mt-4 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-500 px-5 py-3 text-base font-extrabold text-slate-950 shadow-xl transition-transform active:scale-95 touch-manipulation select-none whitespace-nowrap"
                >
                  <KeyRound className="h-5 w-5" />
                  <span>{isPossessedGrab ? 'Escape Possessed' : 'Escape Key Aliens'}</span>
                </button>
              ) : (
                <div className="mt-4 flex flex-col items-center gap-2">
                  <div className="rounded-lg border-2 border-amber-400 bg-amber-500/15 px-5 py-2.5 font-display text-sm font-bold tracking-wide text-amber-300">
                    PRESS [ESCAPE] TO ESCAPE
                  </div>
                  <span className="text-xs text-slate-400">
                    Tap the Esc key rapidly to shove{' '}
                    {isPossessedGrab ? 'the possessed crewmate' : 'the Key Alien'} back
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Center Crosshair */}
        {hud.phase !== 'CAMERA_REVEAL' &&
          hud.phase !== 'TELEPORTING' &&
          hud.phase !== 'GRABBED' &&
          hud.phase !== 'STABBING' && (
            <div className="flex flex-col items-center gap-3">
              <div className="h-2 w-2 rounded-full border border-white/80 bg-white/30" />

              {hud.playerHasGatling && hud.gatlingReloading && (
                <div className="rounded border border-amber-400/80 bg-[#151006]/90 px-3 py-1 font-display text-xs font-extrabold tracking-widest text-amber-300 shadow-lg">
                  RELOADING
                </div>
              )}

              {hud.interactPrompt && (
                <button
                  type="button"
                  onClick={onInteract}
                  className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-amber-400/80 bg-[#090d16]/95 px-4 py-2.5 text-sm font-semibold text-amber-200 shadow-lg transition-transform hover:scale-105 whitespace-nowrap shrink-0"
                >
                  <KeyRound className="h-4 w-4 text-amber-400" />
                  <span>
                    {isMobile
                      ? hud.interactPrompt.actionText
                      : `[E] ${hud.interactPrompt.actionText}`}
                  </span>
                </button>
              )}
            </div>
          )}
      </div>

      {/* BOTTOM CONTROLS: Mobile Touch Pad OR Computer Collapsible Dock */}
      {isMobile ? (
        <div className="relative z-10 flex items-end justify-between gap-4 pb-1">
          {/* Bottom-Left Virtual Thumbstick */}
          <div className="pointer-events-auto flex flex-col items-center gap-1.5">
            <div
              ref={joyBaseRef}
              className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-slate-600/80 bg-[#090d16]/75 touch-none select-none"
              onPointerDown={(e) => {
                e.stopPropagation();
                joyPointerId.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointer capture errors
                }
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyPointerId.current !== e.pointerId) return;
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (joyPointerId.current === e.pointerId) resetJoystick();
              }}
              onPointerCancel={(e) => {
                if (joyPointerId.current === e.pointerId) resetJoystick();
              }}
              onLostPointerCapture={(e) => {
                if (joyPointerId.current === e.pointerId) resetJoystick();
              }}
            >
              <div
                className="h-12 w-12 rounded-full border border-amber-400/80 bg-amber-500/80 shadow-md"
                style={{
                  transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                }}
              />
            </div>
            <span className="text-[11px] font-medium text-slate-400">Move</span>
          </div>

          {/* Center-Bottom Stamina Bar + Swipe Look Hint */}
          <div className="flex flex-col items-center gap-1 pb-2">
            <div className="flex items-center gap-2 rounded-md border border-slate-700/70 bg-[#090d16]/85 px-3 py-1.5">
              <span className="text-[11px] font-medium text-slate-400">Stamina</span>
              <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-sky-400 transition-all duration-100"
                  style={{ width: `${Math.round(hud.stamina)}%` }}
                />
              </div>
            </div>
            <span className="text-[11px] text-slate-400">Drag screen to look</span>
          </div>

          {/* Bottom-Right Mobile Action Buttons (>= 44px touch targets) */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            {hud.interactPrompt && (
              <button
                type="button"
                onClick={onInteract}
                className="flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-400 bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg active:scale-95 whitespace-nowrap shrink-0"
              >
                <KeyRound className="h-4 w-4" />
                <span>Interact</span>
              </button>
            )}

            {hud.playerHasGatling && (
              <div className="flex items-center gap-2">
                {hud.gatlingAmmo < hud.gatlingMaxAmmo && !hud.gatlingReloading && (
                  <button
                    type="button"
                    onClick={onReloadGatling}
                    className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-500 bg-[#090d16]/90 px-3.5 py-2.5 text-xs font-bold text-slate-100 shadow-lg active:scale-95 touch-none select-none whitespace-nowrap shrink-0"
                  >
                    <RotateCw className="h-4 w-4 text-amber-400" />
                    <span>Reload</span>
                  </button>
                )}

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore synthetic pointer capture errors
                    }
                    onFireGatling(true);
                  }}
                  onPointerUp={() => onFireGatling(false)}
                  onPointerCancel={() => onFireGatling(false)}
                  onLostPointerCapture={() => onFireGatling(false)}
                  className={`flex min-h-[52px] min-w-[104px] items-center justify-center gap-1.5 rounded-xl border-2 px-4 py-2.5 text-xs font-extrabold shadow-xl transition-transform active:scale-95 touch-none select-none whitespace-nowrap shrink-0 ${
                    hud.gatlingReloading
                      ? 'border-slate-600 bg-slate-800/90 text-slate-300'
                      : 'border-amber-300 bg-amber-500 text-slate-950'
                  }`}
                >
                  <Crosshair className="h-4 w-4" />
                  <span className="font-mono-tabular">
                    {hud.gatlingReloading
                      ? 'Reloading...'
                      : `Fire (${hud.gatlingAmmo})`}
                  </span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleMobileSprint}
                className={`flex min-h-[48px] min-w-[78px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-colors active:scale-95 whitespace-nowrap shrink-0 ${
                  sprintLocked
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-600 bg-[#090d16]/90 text-slate-200'
                }`}
              >
                <Footprints className="h-4 w-4" />
                <span>{sprintLocked ? 'Sprinting' : 'Sprint'}</span>
              </button>

              <button
                type="button"
                onClick={onPulse}
                disabled={!pulseReady}
                className={`flex min-h-[48px] min-w-[84px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-colors active:scale-95 whitespace-nowrap shrink-0 ${
                  pulseReady
                    ? 'border-sky-400 bg-sky-500 text-slate-950'
                    : 'border-slate-700 bg-slate-800/90 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Zap className="h-4 w-4" />
                <span className="font-mono-tabular">
                  {pulseReady ? 'Pulse' : `${hud.pulseCooldown.toFixed(1)}s`}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-md border border-b-0 border-slate-700/80 bg-[#090d16]/90 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show Controls [H]</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Hide Controls [H]</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-4 rounded-lg border border-slate-700/80 bg-[#090d16]/92 px-4 py-2.5 shadow-xl">
              {/* Stamina Meter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-400">Sprint</span>
                <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-sky-400 transition-all duration-100"
                    style={{ width: `${Math.round(hud.stamina)}%` }}
                  />
                </div>
              </div>

              <span aria-hidden="true" className="text-slate-700">|</span>

              {/* Sonic Disruptor Pulse Action */}
              <button
                type="button"
                onClick={onPulse}
                disabled={!pulseReady}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  pulseReady
                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span className="font-mono-tabular">
                  {pulseReady ? 'Sonic Pulse [F]' : `Recharging ${hud.pulseCooldown.toFixed(1)}s`}
                </span>
              </button>

              {hud.playerHasGatling && (
                <>
                  <span aria-hidden="true" className="text-slate-700">|</span>
                  <div className="flex items-center gap-2 text-xs">
                    <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                    <span className="font-semibold text-amber-300">Gatling</span>
                    <span className="font-mono-tabular font-semibold text-slate-200">
                      {hud.gatlingReloading
                        ? 'RELOADING'
                        : `${hud.gatlingAmmo}/${hud.gatlingMaxAmmo}`}
                    </span>
                  </div>
                </>
              )}

              <span aria-hidden="true" className="text-slate-700 hidden md:inline">|</span>

              {/* Concise Controls Reference */}
              <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
                <span>WASD Move</span>
                <span aria-hidden="true">·</span>
                <span>{hud.pointerLocked ? 'Mouse Look (Esc Free)' : 'Click / Drag / Arrows Look'}</span>
                <span aria-hidden="true">·</span>
                <span>Shift Sprint</span>
                <span aria-hidden="true">·</span>
                <span>E Interact</span>
                <span aria-hidden="true">·</span>
                <span>/ Chat</span>
                {hud.playerHasGatling && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300">Left-Click / G Fire · R Reload</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile Roblox-Style Chat Overlay (Top-Left) */}
      {isMobile && mobileChatOpen && (
        <div className="fixed top-3 left-3 z-30 w-72 max-w-[calc(100vw-1.5rem)]">
          {renderRobloxChatBox(true)}
        </div>
      )}
    </div>
  );
};
