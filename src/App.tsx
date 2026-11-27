import { useCallback, useEffect, useRef, useState } from 'react';
import { NabranyEngine } from './game/NabranyEngine';
import { ControlMode, HudSnapshot } from './game/types';
import { GameHUD } from './components/GameHUD';
import { TitleAndEndScreens } from './components/TitleAndEndScreens';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  controlMode: 'COMPUTER',
  objectiveTitle: 'Nabrany 2-78 Incident',
  objectiveDetail: '',
  currentRoom: 'Orbital Boarding Dock',
  playerHealth: 100,
  playerMaxHealth: 100,
  stamina: 100,
  pulseCooldown: 0,
  pulseMaxCooldown: 7.5,
  preAttackSeconds: 60,
  countdownSeconds: 30,
  transitProgress: 0,
  teleportProgress: 0,
  escapeProgress: 0,
  grabTimeLeft: 0,
  grabberKind: null,
  stabProgress: 0,
  inEscapePodZone: false,
  pointerLocked: false,
  interactPrompt: null,
  podTasks: [],
  crewTotal: 100,
  crewAliveCount: 100,
  crewPossessedCount: 0,
  crewDeadCount: 0,
  crewEvacuatedCount: 0,
  crewArmedCount: 0,
  keyAlienCount: 0,
  keyAlienActiveCount: 0,
  playerHasGatling: false,
  gatlingAssemblyStep: 0,
  gatlingAmmo: 200,
  gatlingMaxAmmo: 200,
  gatlingReloading: false,
  transmissionAlert: null,
  chatMessages: [],
  recentDeceased: null,
  playerDeceased: null,
  dangerProximity: 0,
  deathReason: '',
  muted: false,
  elapsedTime: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NabranyEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    try {
      const engine = new NabranyEngine(container, (snapshot) => {
        setHud(snapshot);
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError(true);
    }
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startNewGame();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handlePulse = useCallback(() => {
    engineRef.current?.triggerSonicPulse();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleDismissCameraReveal = useCallback(() => {
    engineRef.current?.finishCameraReveal();
  }, []);

  const handleSetControlMode = useCallback((mode: ControlMode) => {
    engineRef.current?.setControlMode(mode);
  }, []);

  const handleMobileMove = useCallback((moveX: number, moveY: number) => {
    engineRef.current?.setMobileMove(moveX, moveY);
  }, []);

  const handleMobileSprint = useCallback((sprinting: boolean) => {
    engineRef.current?.setMobileSprint(sprinting);
  }, []);

  const handleMobileLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.addLookDelta(dx, dy);
  }, []);

  const handleAttemptEscape = useCallback(() => {
    engineRef.current?.attemptEscapeGrab();
  }, []);

  const handleFireGatling = useCallback((firing: boolean) => {
    engineRef.current?.setFiringGatling(firing);
  }, []);

  const handleReloadGatling = useCallback(() => {
    engineRef.current?.reloadGatling();
  }, []);

  const handleSendChat = useCallback((message: string) => {
    engineRef.current?.sendPlayerChat(message);
  }, []);

  const handleSetChatActive = useCallback((active: boolean) => {
    engineRef.current?.setChatActive(active);
  }, []);

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#06080d]"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080d] p-6 text-center">
          <div className="max-w-md rounded-xl border border-slate-700 bg-[#090d16] p-6">
            <h1 className="font-display text-2xl font-bold text-white">Nabrany 2-78 Incident</h1>
            <p className="mt-2 text-sm text-slate-300">
              WebGL 3D rendering is unavailable in this browser context. Please enable hardware
              acceleration to launch the 3D mission.
            </p>
          </div>
        </div>
      )}

      <GameHUD
        hud={hud}
        onInteract={handleInteract}
        onPulse={handlePulse}
        onToggleMute={handleToggleMute}
        onDismissCameraReveal={handleDismissCameraReveal}
        onSetControlMode={handleSetControlMode}
        onMobileMove={handleMobileMove}
        onMobileSprint={handleMobileSprint}
        onMobileLook={handleMobileLook}
        onAttemptEscape={handleAttemptEscape}
        onFireGatling={handleFireGatling}
        onReloadGatling={handleReloadGatling}
        onSendChat={handleSendChat}
        onSetChatActive={handleSetChatActive}
      />

      <TitleAndEndScreens
        hud={hud}
        onStart={handleStart}
        onSetControlMode={handleSetControlMode}
      />
    </div>
  );
}
