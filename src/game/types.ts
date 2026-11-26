export type ControlMode = 'COMPUTER' | 'MOBILE';

export type GamePhase =
  | 'TITLE'
  | 'DOCK_BOARDING'
  | 'TELEPORTING'
  | 'TRANSIT_TO_PLANET'
  | 'GO_TO_CAMERA_ROOM'
  | 'CAMERA_REVEAL'
  | 'SETUP_ESCAPE_PODS'
  | 'LAUNCH_COUNTDOWN'
  | 'GRABBED'
  | 'STABBING'
  | 'VICTORY'
  | 'DEAD';

export type CrewStatus = 'ALIVE' | 'POSSESSED' | 'DEAD';

export interface CrewMemberState {
  id: string;
  name: string;
  role: string;
  status: CrewStatus;
}

export interface PodTaskState {
  id: string;
  label: string;
  completed: boolean;
}

export interface InteractPrompt {
  id: string;
  label: string;
  actionText: string;
  progress: number; // 0 to 1
}

export type DialogueKind = 'PEACEFUL' | 'CHASE' | 'KILL' | 'POSSESS' | 'CAM' | 'SYSTEM';

export type GrabberKind = 'KEY_ALIEN' | 'POSSESSED';

export interface DeceasedPhotoData {
  id: number;
  index: number; // 0..99 for crew, 999 for player
  name: string;
  role: string;
  suitColor: string;
  cause: string;
  room: string;
  snapshotDataUrl?: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  controlMode: ControlMode;
  objectiveTitle: string;
  objectiveDetail: string;
  currentRoom: string;
  stamina: number; // 0 to 100
  pulseCooldown: number; // seconds remaining, 0 = ready
  pulseMaxCooldown: number;
  countdownSeconds: number; // 30s launch timer
  transitProgress: number; // 0 to 1
  teleportProgress: number; // 0 to 1
  escapeProgress: number; // 0 to 1 while GRABBED
  grabTimeLeft: number; // seconds before fatal stab
  grabberKind: GrabberKind | null;
  stabProgress: number; // 0 to 1 while STABBING
  inEscapePodZone: boolean;
  pointerLocked: boolean;
  interactPrompt: InteractPrompt | null;
  podTasks: PodTaskState[];
  crewTotal: number;
  crewAliveCount: number;
  crewPossessedCount: number;
  crewDeadCount: number;
  crewEvacuatedCount: number;
  crewArmedCount: number;
  keyAlienCount: number;
  keyAlienActiveCount: number;
  playerHasGatling: boolean;
  gatlingAssemblyStep: number;
  gatlingAmmo: number;
  gatlingMaxAmmo: number;
  gatlingReloading: boolean;
  transmissionAlert: {
    speaker: string;
    message: string;
    kind: DialogueKind;
    id: number;
  } | null;
  recentDeceased: DeceasedPhotoData | null;
  playerDeceased: DeceasedPhotoData | null;
  dangerProximity: number; // 0 to 1
  deathReason: string;
  muted: boolean;
  elapsedTime: number;
}
