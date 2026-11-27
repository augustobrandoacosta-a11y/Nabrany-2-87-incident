import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createKeyAlienModel, KeyAlienRig } from './models/KeyAlienModel';
import { InstancedCrewManager } from './models/InstancedCrewManager';
import { InstancedKeyAlienManager } from './models/InstancedKeyAlienManager';
import { createGatlingGunModel, GatlingGunRig } from './models/CrewAndShipModels';
import { ChatBubblePool, BubbleVariant } from './models/ChatBubblePool';
import { buildGameWorld, ShipWaypoint, WallAABB, WorldRefs } from './world/shipLayout';
import { createContactShadowTexture, createKeyEyeTexture } from './world/textures';
import { soundEngine } from './audio/soundEngine';
import {
  ChatMessage,
  ControlMode,
  CrewStatus,
  DeceasedPhotoData,
  DialogueKind,
  GamePhase,
  GrabberKind,
  HudSnapshot,
  InteractPrompt,
  PodTaskState,
} from './types';

// Reusable math scratchpad (Zero-GC render loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _playerHead = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _tracerStart = new THREE.Vector3();
const _tracerEnd = new THREE.Vector3();

interface KeyAlienActor {
  id: string;
  index: number;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  hp: number;
  maxHp: number;
  stunTimer: number;
  chantTimer: number;
  stabTimer: number;
  dead: boolean;
  deathAnim: number;
  hitFlashTimer: number;
  phaseOffset: number;
  targetWaypointId: string;
  repathTimer: number;
}

interface TracerBolt {
  line: THREE.Line;
  life: number;
}

const CREW_COUNT = 100;
const KEY_ALIEN_COUNT = 68;

const CREW_SUIT_HEXES = ['#0284c7', '#d97706', '#059669', '#475569', '#0ea5e9'];
const CREW_ROLES = [
  'Surveillance Tech',
  'Reactor Engineer',
  'Navigation Officer',
  'Flight Medic',
  'Deck Specialist',
  'Propulsion Tech',
  'Comms Operator',
  'EVA Specialist',
];

const PEACEFUL_DIALOGUES = [
  'Smooth flight so far! Anyone want coffee in the mess hall?',
  'Look out the viewport—Nabrany 2-78 looks incredible from here!',
  'All decks green and peaceful. Best crew in the fleet!',
  'Music is playing in the lounge and snacks are stocked—life is good!',
  'Just cruising through warp—nothing beats a calm trip like this!',
  'Almost at Nabrany 2-78 Planet! Easiest expedition ever.',
  'Everyone is having a great time in the hub—glad to be aboard!',
];

const CHASE_DIALOGUES = [
  'Wait—what is that key creature?! Help!',
  "It's chasing me down the corridor! Stay back!",
  'Run! One of the Key Aliens is right behind me!',
  "Don't let it grab me! Somebody help!",
  'Get that key blade away from me! Help!',
  "I can't shake it! Someone hit the Sonic Pulse!",
];

const KILL_DIALOGUES = [
  'Agh! No—it got me! Run to the Escape Pods!',
  'No! Not the key blade—ahhh!',
  'Tell the others... do not let the Keys catch you!',
  'It stabbed me! Get out while you still can!',
  "Help... I couldn't break free—run!",
  "They're slaughtering everyone—get to the pod!",
];

interface CrewActor {
  index: number;
  name: string;
  role: string;
  suitColor: string;
  status: CrewStatus;
  pos: THREE.Vector3;
  yaw: number;
  targetWaypointId: string;
  stunTimer: number;
  phaseOffset: number;
  speed: number;
  usingCamsTimer: number;
  camCooldown: number;
  infectCooldown: number;
  hasGatling: boolean;
  armoryProgress: number;
  gatlingCooldown: number;
  hp: number;
  maxHp: number;
}

export class NabranyEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private world: WorldRefs;
  private eyeTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private flashlight: THREE.SpotLight;

  // Player state
  private phase: GamePhase = 'TITLE';
  private playerPos = new THREE.Vector3(0, 1.7, 73);
  private yaw = 0; // 0 = facing -Z
  private pitch = 0;
  private playerHealth = 100;
  private readonly playerMaxHealth = 100;
  private playerDamageCooldown = 0;
  private playerOutOfCombatTimer = 0;
  private stamina = 100;
  private pulseCooldown = 0;
  private readonly pulseMaxCooldown = 7.5;
  private screenShake = 0;
  private teleportTimer = 0;
  private transitTimer = 0;
  private cameraRevealTimer = 0;
  private preAttackSeconds = 60.0;
  private countdownSeconds = 30.0;
  private lastCountdownBeep = 31;
  private t5AudioStarted = false;
  private possessionIntervalTimer = 8.0;
  private transmissionAlert: HudSnapshot['transmissionAlert'] = null;
  private transmissionClearTimer = 0;
  private transmissionCounter = 0;
  private chatMessages: ChatMessage[] = [];
  private chatCounter = 0;
  private chatActive = false;
  private chatBubbles!: ChatBubblePool;
  private pendingChatReplies: Array<{
    delay: number;
    speaker: string;
    message: string;
    kind: DialogueKind;
    room: string;
    bubblePos?: THREE.Vector3;
    bubbleHeight?: number;
    bubbleVariant?: BubbleVariant;
  }> = [];
  private recentDeceased: DeceasedPhotoData | null = null;
  private recentDeceasedTimeoutId: number | null = null;
  private deceasedPhotoCooldown = 0;
  private deceasedCounter = 0;
  private playerDeceased: DeceasedPhotoData | null = null;
  private deathReason = '';
  private elapsedTime = 0;
  private hudEmitAccum = 0;
  private cctvUpdateAccum = 0;

  // Input state
  private controlMode: ControlMode =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
    window.innerWidth < 900
      ? 'MOBILE'
      : 'COMPUTER';
  private keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mobileMoveX = 0; // -1 left to +1 right
  private mobileMoveY = 0; // -1 back to +1 forward
  private mobileSprint = false;

  // Actors & Grab/Stab State
  private keyAliens: KeyAlienActor[] = [];
  private instancedKeys!: InstancedKeyAlienManager;
  private heroGrabRig!: KeyAlienRig;
  private nearestKeyLights: THREE.PointLight[] = [];
  private crewActors: CrewActor[] = [];
  private instancedCrew!: InstancedCrewManager;
  private possessionAlertCooldown = 0;
  private chaseDialogueCooldown = 0;
  private peacefulDialogueCooldown = 0;
  private peacefulDialogueIdx = 0;
  private camReportCooldown = 0;
  private anyCrewUsingCams = false;
  private grabbedByPos = new THREE.Vector3();
  private grabbingAlien: KeyAlienActor | null = null;
  private grabbingCrew: CrewActor | null = null;
  private grabberKind: GrabberKind | null = null;
  private phaseBeforeGrab: GamePhase = 'SETUP_ESCAPE_PODS';
  private grabTimer = 0;
  private readonly grabDuration = 3.2;
  private escapeProgress = 0;
  private grabImmunityTimer = 0;
  private stabTimer = 0;
  private readonly stabDuration = 1.35;
  private stabSoundPlayed = false;
  private pendingDeathReason = '';

  // Armory & Gatling Gun State
  private playerGatlingRig!: GatlingGunRig;
  private playerHasGatling = false;
  private gatlingAssemblyStep = 0;
  private gatlingAmmo = 200;
  private readonly gatlingMaxAmmo = 200;
  private gatlingReloadTimer = 0;
  private gatlingFireTimer = 0;
  private gatlingSpinSpeed = 0;
  private gatlingMuzzleTimer = 0;
  private isFiringGatling = false;
  private armoryReportCooldown = 0;
  private tracerBolts: TracerBolt[] = [];

  // Bound event listeners
  private handleResize: () => void;
  private handleKeyDown: (e: KeyboardEvent) => void;
  private handleKeyUp: (e: KeyboardEvent) => void;
  private handleMouseMove: (e: MouseEvent) => void;
  private handleMouseDown: (e: MouseEvent) => void;
  private handleMouseUp: () => void;
  private handlePointerLockChange: () => void;
  private handleContextLost: (e: Event) => void;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // 1. Software WebGL detection
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Modern PBR WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Studio Environment Map
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070d);
    this.scene.fog = new THREE.FogExp2(0x04070d, 0.012);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool Hemisphere fill + key directional light
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e1b18, 0.55);
    this.scene.add(hemi);

    const keyDirLight = new THREE.DirectionalLight(0xffedd5, 0.75);
    keyDirLight.position.set(12, 22, 10);
    if (!this.isSoftwareGl) {
      keyDirLight.castShadow = true;
      keyDirLight.shadow.mapSize.set(1024, 1024);
      keyDirLight.shadow.camera.near = 1;
      keyDirLight.shadow.camera.far = 65;
      keyDirLight.shadow.camera.left = -28;
      keyDirLight.shadow.camera.right = 28;
      keyDirLight.shadow.camera.top = 28;
      keyDirLight.shadow.camera.bottom = -28;
      keyDirLight.shadow.bias = -0.0005;
      keyDirLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyDirLight);

    // 4. Camera + Player Flashlight
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(72, aspect, 0.1, 450);
    this.scene.add(this.camera);

    this.flashlight = new THREE.SpotLight(0xe0f2fe, 4.2, 28, Math.PI / 4.2, 0.45, 1.5);
    this.flashlight.position.set(0, 0, 0);
    this.flashlight.target.position.set(0, 0, -1);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    // First-person Gatling gun viewmodel (unlocked when assembled in Armory)
    this.playerGatlingRig = createGatlingGunModel();
    this.playerGatlingRig.group.position.set(0.32, -0.29, -0.46);
    this.playerGatlingRig.group.rotation.y = 0.04;
    this.playerGatlingRig.group.scale.setScalar(0.62);
    this.playerGatlingRig.group.visible = false;
    this.camera.add(this.playerGatlingRig.group);

    // Pooled tracer bolts for player & armed crew Gatling bursts
    for (let t = 0; t < 18; t++) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, -1),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      this.scene.add(line);
      this.tracerBolts.push({ line, life: 0 });
    }

    // 5. Procedural Textures & World
    this.eyeTex = createKeyEyeTexture(this.renderer);
    this.shadowTex = createContactShadowTexture();
    this.world = buildGameWorld(this.scene, this.renderer);

    // 6. Initialize 100-Crew & 68-Key Instanced Managers
    this.instancedCrew = new InstancedCrewManager(this.scene, CREW_COUNT);
    this.instancedKeys = new InstancedKeyAlienManager(
      this.scene,
      KEY_ALIEN_COUNT,
      this.eyeTex,
      this.shadowTex
    );
    this.heroGrabRig = createKeyAlienModel(this.eyeTex, this.shadowTex);
    this.heroGrabRig.root.visible = false;
    this.scene.add(this.heroGrabRig.root);
    for (let l = 0; l < 2; l++) {
      const kl = new THREE.PointLight(0xf59e0b, 0, 7.5, 2);
      this.scene.add(kl);
      this.nearestKeyLights.push(kl);
    }
    this.initCrew();
    this.chatBubbles = new ChatBubblePool(this.scene, 8);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 7. Events
    this.handleResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    this.handleKeyDown = (e: KeyboardEvent) => {
      if (
        this.chatActive ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      this.keys[e.code] = true;
      if (e.code === 'Escape' && this.phase === 'GRABBED') {
        e.preventDefault();
        this.attemptEscapeGrab();
        return;
      }
      if (e.code === 'KeyE') {
        this.triggerInteract();
      } else if (e.code === 'KeyG') {
        this.isFiringGatling = true;
      } else if (e.code === 'KeyR') {
        this.reloadGatling();
      } else if (e.code === 'KeyF' || e.code === 'Space') {
        if (this.phase === 'CAMERA_REVEAL') {
          this.finishCameraReveal();
        } else {
          this.triggerSonicPulse();
        }
      }
    };

    this.handleKeyUp = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
      if (e.code === 'KeyG') {
        this.isFiringGatling = false;
      }
    };

    this.handleMouseMove = (e: MouseEvent) => {
      if (this.phase === 'TITLE' || this.phase === 'DEAD' || this.phase === 'VICTORY') return;
      if (this.pointerLocked) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.002, -1.15, 1.15);
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.yaw -= dx * 0.004;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0035, -1.15, 1.15);
      }
    };

    this.handleMouseDown = (e: MouseEvent) => {
      if (this.phase === 'TITLE' || this.phase === 'DEAD' || this.phase === 'VICTORY') return;
      if (this.chatActive) return;
      if (e.button === 2) {
        this.triggerSonicPulse();
        return;
      }
      if (e.target === this.renderer.domElement || this.pointerLocked) {
        if (this.playerHasGatling && this.controlMode === 'COMPUTER' && e.button === 0) {
          this.isFiringGatling = true;
        }
        this.draggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        if (
          this.controlMode === 'COMPUTER' &&
          !this.pointerLocked &&
          this.renderer.domElement.requestPointerLock
        ) {
          try {
            this.renderer.domElement.requestPointerLock();
          } catch {
            // Drag look fallback handles pointer-lock rejection cleanly
          }
        }
      }
    };

    this.handleMouseUp = () => {
      this.draggingLook = false;
      this.isFiringGatling = false;
    };

    this.handlePointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      this.emitHud();
    };

    this.handleContextLost = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.emitHud();
    this.startLoop();
  }

  private initCrew() {
    this.crewActors = [];
    this.instancedCrew.resetAllColors();

    const wpEntries = Array.from(this.world.waypoints.values());
    for (let i = 0; i < CREW_COUNT; i++) {
      const wp = wpEntries[i % wpEntries.length];
      // Ensure Crew #001 and #002 start in/near the Camera Room, and #003/#004 start in the Armory
      const pos =
        i < 2
          ? new THREE.Vector3(
              this.world.cameraConsolePos.x + 2.1 + i * 0.7,
              0,
              this.world.cameraConsolePos.z + (i === 0 ? -0.6 : 0.8)
            )
          : i < 4
            ? new THREE.Vector3(
                this.world.armoryBenchPos.x + (i === 2 ? -1.1 : 1.1),
                0,
                this.world.armoryBenchPos.z - 1.3
              )
            : new THREE.Vector3(
                wp.pos.x + (Math.random() - 0.5) * 3.4,
                0,
                wp.pos.z + (Math.random() - 0.5) * 3.4
              );
      this.resolveMovementWithWalls(pos, this.world.shipWalls, 0.45);
      const nextWp = wp.neighbors[Math.floor(Math.random() * wp.neighbors.length)];
      const yaw = Math.random() * Math.PI * 2;

      this.crewActors.push({
        index: i,
        name: `Crew #${String(i + 1).padStart(3, '0')}`,
        role: CREW_ROLES[i % CREW_ROLES.length],
        suitColor: CREW_SUIT_HEXES[i % CREW_SUIT_HEXES.length],
        status: 'ALIVE',
        pos,
        yaw,
        targetWaypointId: i < 2 ? 'CAM_C' : i < 4 ? 'ARMORY_N' : nextWp,
        stunTimer: 0,
        phaseOffset: Math.random() * Math.PI * 2,
        speed: 1.65 + Math.random() * 0.75,
        usingCamsTimer: 0,
        camCooldown: i < 2 ? 9.5 + i * 2.5 : 7.0 + Math.random() * 6,
        infectCooldown: 0,
        hasGatling: false,
        armoryProgress: 0,
        gatlingCooldown: 0,
        hp: 100,
        maxHp: 100,
      });

      this.instancedCrew.updateInstance(i, pos, yaw, 0, 0, false, 'ALIVE', false, 1, this.yaw);
    }
    this.instancedCrew.commitMatrices();
  }

  private spawnKeyAliens() {
    this.keyAliens = [];
    this.heroGrabRig.root.visible = false;

    // Distribute all 68 Key Aliens across ship wings & corridors (outside Camera Room & Armory Workbench)
    const anchors: Array<{ x: number; z: number; wp: string }> = [
      { x: 0, z: 15.5, wp: 'TELE' },
      { x: 0, z: 7, wp: 'HUB_S' },
      { x: 0, z: -6, wp: 'HUB_C' },
      { x: 0, z: -17, wp: 'HUB_N' },
      { x: 9.5, z: -6, wp: 'CORR_E' },
      { x: 16.5, z: -17, wp: 'POD_N' },
      { x: 14.2, z: -6, wp: 'POD_C' },
      { x: 16.5, z: 7, wp: 'POD_S' },
      { x: -16.5, z: -17, wp: 'CAM_N' },
      { x: -16.5, z: 7, wp: 'CAM_S' },
      { x: -9.5, z: -6, wp: 'CORR_W' },
    ];

    _playerHead.set(this.playerPos.x, 1.55, this.playerPos.z);

    for (let i = 0; i < KEY_ALIEN_COUNT; i++) {
      const anchor = anchors[i % anchors.length];
      const ring = Math.floor(i / anchors.length);
      const angle = i * 2.39996;
      const radius = 0.4 + ring * 0.48;
      const pos = new THREE.Vector3(
        anchor.x + Math.cos(angle) * radius,
        0,
        anchor.z + Math.sin(angle) * radius
      );
      this.resolveMovementWithWalls(pos, this.world.shipWalls, 0.55);

      const actor: KeyAlienActor = {
        id: `key-${i + 1}`,
        index: i,
        pos,
        yaw: angle,
        speed: 3.45 + (i % 7) * 0.14,
        hp: 4,
        maxHp: 4,
        stunTimer: 0,
        chantTimer: 0,
        stabTimer: 0,
        dead: false,
        deathAnim: 0,
        hitFlashTimer: 0,
        phaseOffset: (i * 0.73) % (Math.PI * 2),
        targetWaypointId: anchor.wp,
        repathTimer: (i % 10) * 0.04,
      };
      this.keyAliens.push(actor);
      this.instancedKeys.updateInstance(
        i,
        actor.pos,
        actor.yaw,
        this.elapsedTime + actor.phaseOffset,
        0,
        _playerHead,
        false,
        false,
        null,
        false,
        null,
        false,
        1,
        this.yaw
      );
    }
    this.instancedKeys.commitMatrices();
  }

  public startNewGame() {
    soundEngine.stopAllSpeech();
    soundEngine.startAmbient();
    this.phase = 'DOCK_BOARDING';
    this.playerPos.set(0, 1.7, 73);
    this.yaw = 0;
    this.pitch = 0;
    this.playerHealth = this.playerMaxHealth;
    this.playerDamageCooldown = 0;
    this.playerOutOfCombatTimer = 0;
    this.stamina = 100;
    this.pulseCooldown = 0;
    this.screenShake = 0;
    this.teleportTimer = 0;
    this.transitTimer = 0;
    this.cameraRevealTimer = 0;
    this.preAttackSeconds = 60.0;
    this.countdownSeconds = 30.0;
    this.lastCountdownBeep = 31;
    this.t5AudioStarted = false;
    soundEngine.stopT5Countdown();
    this.possessionIntervalTimer = 9.0;
    this.possessionAlertCooldown = 0;
    this.chaseDialogueCooldown = 0;
    this.peacefulDialogueCooldown = 3.2;
    this.peacefulDialogueIdx = 0;
    this.camReportCooldown = 0;
    this.anyCrewUsingCams = false;
    this.grabbingAlien = null;
    this.grabbingCrew = null;
    this.grabberKind = null;
    this.grabTimer = 0;
    this.escapeProgress = 0;
    this.grabImmunityTimer = 0;
    this.stabTimer = 0;
    this.stabSoundPlayed = false;
    this.pendingDeathReason = '';
    this.playerHasGatling = false;
    this.gatlingAssemblyStep = 0;
    this.gatlingAmmo = this.gatlingMaxAmmo;
    this.gatlingReloadTimer = 0;
    this.gatlingFireTimer = 0;
    this.gatlingSpinSpeed = 0;
    this.gatlingMuzzleTimer = 0;
    this.isFiringGatling = false;
    this.armoryReportCooldown = 0;
    this.playerGatlingRig.group.visible = false;
    this.playerGatlingRig.muzzleFlash.visible = false;
    this.tracerBolts.forEach((b) => {
      b.life = 0;
      b.line.visible = false;
    });
    this.transmissionAlert = null;
    this.chatMessages = [];
    this.pendingChatReplies = [];
    this.chatActive = false;
    this.chatBubbles.clearAll();
    if (this.recentDeceasedTimeoutId !== null) {
      clearTimeout(this.recentDeceasedTimeoutId);
      this.recentDeceasedTimeoutId = null;
    }
    this.recentDeceased = null;
    this.deceasedPhotoCooldown = 0;
    this.playerDeceased = null;
    this.deathReason = '';
    this.elapsedTime = 0;

    // Reset planet & escape pod
    this.world.planetGroup.position.set(8, -12, -240);
    this.world.escapePodGroup.position.copy(this.world.escapePodPos);
    (this.world.escapePodThruster.material as THREE.MeshBasicMaterial).color.setHex(0x334155);
    (this.world.escapePodBoardingPad.material as THREE.MeshBasicMaterial).color.setHex(0x334155);
    this.world.escapePodBeacon.color.setHex(0xf59e0b);
    this.world.setupTerminals.forEach((t) => {
      t.completed = false;
      (t.screenMesh.material as THREE.MeshBasicMaterial).color.setHex(0xf59e0b);
      t.beacon.color.setHex(0xf59e0b);
    });

    this.keyAliens = [];
    for (let i = 0; i < KEY_ALIEN_COUNT; i++) {
      this.instancedKeys.setHidden(i);
    }
    this.instancedKeys.commitMatrices();
    this.heroGrabRig.root.visible = false;
    this.nearestKeyLights.forEach((kl) => {
      kl.intensity = 0;
    });
    this.initCrew();

    this.camera.fov = 72;
    this.camera.rotation.z = 0;
    this.camera.updateProjectionMatrix();
    this.triggerTransmission(
      'CREW #007 // LOUNGE',
      "Heading aboard the Nabrany 2-78! Everyone's having a great time inside!",
      'PEACEFUL',
      true
    );
    this.emitHud();
  }

  public toggleMute(): boolean {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    this.emitHud();
    return next;
  }

  public setControlMode(mode: ControlMode) {
    this.controlMode = mode;
    if (mode === 'MOBILE' && document.pointerLockElement) {
      document.exitPointerLock();
    }
    if (mode === 'COMPUTER') {
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.mobileSprint = false;
    }
    this.emitHud();
  }

  public setMobileMove(moveX: number, moveY: number, sprinting?: boolean) {
    this.mobileMoveX = THREE.MathUtils.clamp(moveX, -1, 1);
    this.mobileMoveY = THREE.MathUtils.clamp(moveY, -1, 1);
    if (typeof sprinting === 'boolean') {
      this.mobileSprint = sprinting;
    }
  }

  public setMobileSprint(sprinting: boolean) {
    this.mobileSprint = sprinting;
  }

  public addLookDelta(dx: number, dy: number) {
    if (this.phase === 'TITLE' || this.phase === 'DEAD' || this.phase === 'VICTORY') return;
    this.yaw -= dx * 0.0068;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0052, -1.15, 1.15);
  }

  public setChatActive(active: boolean) {
    this.chatActive = active;
    if (active) {
      this.keys = {};
      this.isFiringGatling = false;
      this.draggingLook = false;
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    }
  }

  public sendPlayerChat(rawText: string) {
    if (this.phase === 'TITLE' || this.phase === 'DEAD' || this.phase === 'VICTORY') return;
    const text = rawText.trim().slice(0, 140);
    if (!text) return;

    const playerRoom = this.world.getRoomName(this.playerPos);
    this.pushChatMessage('Commander', text, 'PLAYER', playerRoom);
    soundEngine.playChatPing(false);

    // Build contextual crew / Ship AI response based on message and live world state
    const lower = text.toLowerCase();
    const aliveCrew = this.crewActors.filter((c) => c.status === 'ALIVE');
    const armedCrew = aliveCrew.filter((c) => c.hasGatling);
    const possessedCrew = this.crewActors.filter((c) => c.status === 'POSSESSED');
    const activeKeys = this.keyAliens.filter((k) => !k.dead);
    const activeThreat =
      this.phase === 'SETUP_ESCAPE_PODS' || this.phase === 'LAUNCH_COUNTDOWN';

    let replySpeaker = 'Ship AI';
    let replyMessage = `Copy, Commander — ${aliveCrew.length} crew alive across the Nabrany 2-78.`;
    let replyKind: DialogueKind = 'SYSTEM';
    let replyRoom = playerRoom;
    let bubblePos: THREE.Vector3 | undefined;
    let bubbleHeight = 2.55;
    let bubbleVariant: BubbleVariant = 'CREW';

    if (/(key|monster|alien|where|scan|radar|threat|enemy|enemies)/i.test(lower)) {
      const spotter = aliveCrew[0];
      replySpeaker = spotter ? spotter.name : 'Ship AI';
      replyRoom = 'Camera Room';
      bubblePos = spotter?.pos;
      if (!activeThreat && activeKeys.length === 0) {
        const secs = Math.max(0, Math.ceil(this.preAttackSeconds));
        replyMessage =
          secs > 0
            ? `All corridors clear on sensors so far — ${secs}s until arrival breach. Prep in the Armory!`
            : 'All corridors clear on sensors so far, Commander. Check CAM-04 when ready.';
        replyKind = 'PEACEFUL';
      } else if (activeKeys.length === 0) {
        replyMessage = 'All 68 Key Aliens neutralized! Watch for any remaining possessed crew.';
        replyKind = 'CAM';
      } else {
        let nearest = activeKeys[0];
        let bestD = Infinity;
        for (let i = 0; i < activeKeys.length; i++) {
          const d = activeKeys[i].pos.distanceToSquared(this.playerPos);
          if (d < bestD) {
            bestD = d;
            nearest = activeKeys[i];
          }
        }
        const keyRoom = this.world.getRoomName(nearest.pos);
        replyMessage = `${activeKeys.length} Keys active! Closest one to you is in the ${keyRoom}.`;
        replyKind = 'CAM';
      }
    } else if (/(armory|gun|gatling|ammo|weapon|caseoh|logic|shoot)/i.test(lower)) {
      const armorer = armedCrew[0] ?? aliveCrew[0];
      replySpeaker = armorer ? armorer.name : 'Ship AI';
      replyRoom = 'Armory & Weapons Bay';
      bubblePos = armorer?.pos;
      replyMessage = this.playerHasGatling
        ? `${armedCrew.length} crew armed with Gatlings! Refill your drum at the West Armory bench anytime.`
        : `Head to the West Armory workbench [E] for 3-step Gatling assembly! ${armedCrew.length} crew already armed.`;
      replyKind = 'SYSTEM';
    } else if (/(pod|escape|launch|terminal|calibrate|save)/i.test(lower)) {
      replySpeaker = 'Ship AI';
      replyRoom = 'Escape Pod Bay';
      if (this.phase === 'LAUNCH_COUNTDOWN') {
        replyMessage = `Pod launches in ${this.countdownSeconds.toFixed(1)}s! Get onto the green East Wing Escape Pod pad!`;
        replyKind = 'SYSTEM';
      } else if (this.phase === 'SETUP_ESCAPE_PODS') {
        const remaining = this.world.setupTerminals
          .filter((t) => !t.completed)
          .map((t) => t.label);
        replyMessage = `Calibrated ${3 - remaining.length}/3 terminals. Still needed: ${remaining.join(', ')}.`;
        replyKind = 'SYSTEM';
      } else {
        replyMessage = 'Escape Pods are standby in the East Wing. Inspect the Camera Room first.';
        replyKind = 'SYSTEM';
      }
    } else if (/(help|cover|follow|rally|backup|with me|health|hp|heal)/i.test(lower)) {
      const playerWp = this.findNearestWaypointId(this.playerPos);
      const candidates = (armedCrew.length > 0 ? armedCrew : aliveCrew)
        .slice()
        .sort(
          (a, b) =>
            a.pos.distanceToSquared(this.playerPos) - b.pos.distanceToSquared(this.playerPos)
        )
        .slice(0, 6);
      candidates.forEach((c) => {
        c.targetWaypointId = playerWp;
      });
      const lead = candidates[0];
      replySpeaker = lead ? lead.name : 'Suit Medical';
      replyRoom = lead ? this.world.getRoomName(lead.pos) : playerRoom;
      bubblePos = lead?.pos;
      if (this.playerHealth <= 45) {
        replyMessage = `Suit HP is ${Math.ceil(this.playerHealth)}%! Stay clear of hits for 5s to trigger med-gel regen — ${candidates.length} crew moving to ${playerRoom}!`;
        replyKind = 'CHASE';
      } else if (lead) {
        replyMessage = `Copy that, Commander! ${candidates.length} of us are rallying to ${playerRoom} right now!`;
        replyKind = activeThreat ? 'SYSTEM' : 'PEACEFUL';
      } else {
        replyMessage = 'No spare crew nearby — hold tight and watch your corners!';
        replyKind = 'CHASE';
      }
    } else if (/(na branyo|o algo|key key|2-78|278|jupiter|youtuber)/i.test(lower)) {
      if (possessedCrew.length > 0 && Math.random() < 0.65) {
        const posCrew = possessedCrew[Math.floor(Math.random() * possessedCrew.length)];
        replySpeaker = `${posCrew.name} (Possessed)`;
        replyRoom = this.world.getRoomName(posCrew.pos);
        replyMessage = 'Na branyo 278... O algo... you cannot outrun the Keys, Commander...';
        replyKind = 'POSSESS';
        bubblePos = posCrew.pos;
        bubbleHeight = 2.75;
        bubbleVariant = 'POSSESSED';
      } else if (activeThreat) {
        const witness = aliveCrew[0];
        replySpeaker = witness ? witness.name : 'Crew';
        bubblePos = witness?.pos;
        replyMessage = "Stop chanting that—the Keys swarm toward the sound! Get to the pods!";
        replyKind = 'CHASE';
      } else {
        const happy = aliveCrew[Math.floor(Math.random() * Math.max(1, aliveCrew.length))];
        replySpeaker = happy ? happy.name : 'Crew';
        replyRoom = 'Crew Lounge';
        bubblePos = happy?.pos;
        replyMessage = 'Wait until the mission log reaches Nabrany 2-78—best crew in the system!';
        replyKind = 'PEACEFUL';
      }
    } else {
      const responder = aliveCrew
        .slice()
        .sort(
          (a, b) =>
            a.pos.distanceToSquared(this.playerPos) - b.pos.distanceToSquared(this.playerPos)
        )[0];
      if (responder) {
        replyRoom = this.world.getRoomName(responder.pos);
        replySpeaker = responder.name;
        bubblePos = responder.pos;
        if (!activeThreat) {
          const chillReplies = [
            `Loud and clear from the ${replyRoom}, Commander!`,
            'All decks steady and peaceful here. Glad to be aboard!',
            'Copy that, Commander — enjoying the calm before orbital drop!',
          ];
          replyMessage = chillReplies[Math.floor(Math.random() * chillReplies.length)];
          replyKind = 'PEACEFUL';
        } else {
          replyMessage = `Copy, Commander! ${aliveCrew.length} crew alive — staying sharp in the ${replyRoom}!`;
          replyKind = 'SYSTEM';
        }
      }
    }

    this.pendingChatReplies.push({
      delay: 0.45,
      speaker: replySpeaker,
      message: replyMessage,
      kind: replyKind,
      room: replyRoom,
      bubblePos,
      bubbleHeight,
      bubbleVariant,
    });
    this.emitHud();
  }

  public setFiringGatling(firing: boolean) {
    this.isFiringGatling = firing;
  }

  private beginGatlingReload() {
    if (!this.playerHasGatling || this.gatlingReloadTimer > 0) return;
    this.gatlingReloadTimer = 1.5;
    this.isFiringGatling = false;
    soundEngine.playGatlingAssemble(false);
    soundEngine.playCaseOhReloadClip();
    this.triggerTransmission('Commander', 'RELOADING!', 'PLAYER', true, undefined, true);
    this.emitHud();
  }

  public reloadGatling() {
    if (!this.playerHasGatling || this.gatlingReloadTimer > 0) return;
    if (this.gatlingAmmo >= this.gatlingMaxAmmo) return;
    this.beginGatlingReload();
  }

  public triggerInteract() {
    const prompt = this.getActiveInteractPrompt();
    if (!prompt) return;

    if (prompt.id === 'dock_teleporter' && this.phase === 'DOCK_BOARDING') {
      this.beginTeleportation();
    } else if (prompt.id === 'camera_console' && this.phase === 'GO_TO_CAMERA_ROOM') {
      this.beginCameraReveal();
    } else if (prompt.id === 'armory_assemble') {
      this.gatlingAssemblyStep += 1;
      const done = this.gatlingAssemblyStep >= 3;
      soundEngine.playGatlingAssemble(done);
      if (done) {
        this.playerHasGatling = true;
        this.gatlingAmmo = this.gatlingMaxAmmo;
        this.gatlingReloadTimer = 0;
        this.playerGatlingRig.group.visible = true;
        soundEngine.playCaseOhGunClip();
        this.triggerTransmission('Commander', 'I GOT A GUNN!!!', 'PLAYER', true, undefined, true);
      }
      this.emitHud();
    } else if (prompt.id === 'armory_refill') {
      this.gatlingAmmo = this.gatlingMaxAmmo;
      this.gatlingReloadTimer = 0;
      soundEngine.playGatlingAssemble(false);
      this.emitHud();
    } else if (prompt.id.startsWith('pod_') && this.phase === 'SETUP_ESCAPE_PODS') {
      const termId = prompt.id.replace('pod_', '');
      const term = this.world.setupTerminals.find((t) => t.id === termId);
      if (term && !term.completed) {
        term.completed = true;
        (term.screenMesh.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
        term.beacon.color.setHex(0x10b981);
        soundEngine.playTerminalComplete();

        if (this.world.setupTerminals.every((t) => t.completed)) {
          this.beginLaunchCountdown();
        }
        this.emitHud();
      }
    }
  }

  public triggerSonicPulse() {
    if (
      this.phase !== 'SETUP_ESCAPE_PODS' &&
      this.phase !== 'LAUNCH_COUNTDOWN' &&
      this.phase !== 'GO_TO_CAMERA_ROOM'
    ) {
      return;
    }
    if (this.pulseCooldown > 0) return;

    this.pulseCooldown = this.pulseMaxCooldown;
    this.screenShake = 0.25;
    soundEngine.playSonicPulse();

    // Stun any alive Key Alien or Possessed Crew within 9.5m
    this.keyAliens.forEach((k) => {
      if (k.dead) return;
      if (k.pos.distanceTo(this.playerPos) < 9.5) {
        k.stunTimer = 5.5;
        k.chantTimer = 0;
      }
    });
    this.crewActors.forEach((c) => {
      if (c.status === 'POSSESSED' && c.pos.distanceTo(this.playerPos) < 9.5) {
        c.stunTimer = 5.5;
      }
    });
    this.emitHud();
  }

  private beginTeleportation() {
    this.phase = 'TELEPORTING';
    this.teleportTimer = 0;
    soundEngine.playTeleport();
    this.emitHud();
  }

  private beginCameraReveal() {
    this.phase = 'CAMERA_REVEAL';
    this.cameraRevealTimer = 0;
    soundEngine.playCameraReveal();
    soundEngine.playScream('ATTACK');
    this.spawnKeyAliens();
    this.triggerTransmission('INTERCOM // CAM-04', 'Na branyo 278...', 'POSSESS', false);
    this.emitHud();
  }

  public finishCameraReveal() {
    if (this.phase !== 'CAMERA_REVEAL') return;
    this.phase = 'SETUP_ESCAPE_PODS';
    this.emitHud();
  }

  private skipCamsByCrew(crew: CrewActor) {
    if (this.phase !== 'GO_TO_CAMERA_ROOM' && this.phase !== 'CAMERA_REVEAL') return;
    if (this.keyAliens.length === 0) {
      this.spawnKeyAliens();
    }
    soundEngine.playCameraReveal();
    soundEngine.playScream('ATTACK');
    this.phase = 'SETUP_ESCAPE_PODS';
    this.camReportCooldown = 6.5;
    this.triggerTransmission(
      `CAM ROOM // ${crew.name.toUpperCase()}`,
      'AAAH! Key Aliens on the cams! Skipping cam check — set up the Escape Pods!',
      'CAM',
      true
    );
    this.emitHud();
  }

  private beginLaunchCountdown() {
    this.phase = 'LAUNCH_COUNTDOWN';
    this.countdownSeconds = 30.0;
    this.lastCountdownBeep = 31;
    this.t5AudioStarted = false;
    (this.world.escapePodThruster.material as THREE.MeshBasicMaterial).color.setHex(0x22d3ee);
    (this.world.escapePodBoardingPad.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
    this.world.escapePodBeacon.color.setHex(0x10b981);
    this.screenShake = 0.35;
    this.triggerTransmission(
      'SHIP AI // OVERRIDE',
      'Escape Pod armed! Launch in 30 seconds — get inside the Pod!',
      'SYSTEM',
      true
    );
    this.emitHud();
  }

  private formatElapsedLabel(): string {
    const secs = Math.max(0, Math.floor(this.elapsedTime));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private pushChatMessage(
    speaker: string,
    message: string,
    kind: DialogueKind,
    room: string
  ) {
    this.chatCounter += 1;
    const entry: ChatMessage = {
      id: this.chatCounter,
      speaker,
      message,
      kind,
      room,
      timeLabel: this.formatElapsedLabel(),
    };
    this.chatMessages = [...this.chatMessages.slice(-39), entry];
  }

  private triggerTransmission(
    speaker: string,
    message: string,
    kind: DialogueKind = 'SYSTEM',
    speakPriority = false,
    bubbleTarget?: { pos: THREE.Vector3; heightOffset?: number; variant?: BubbleVariant },
    skipSpeech = false
  ) {
    this.transmissionCounter += 1;
    this.transmissionAlert = {
      speaker,
      message,
      kind,
      id: this.transmissionCounter,
    };
    this.transmissionClearTimer = 4.2;
    this.pushChatMessage(speaker, message, kind, this.world.getRoomName(this.playerPos));
    if (bubbleTarget) {
      this.chatBubbles.showBubble(
        message,
        bubbleTarget.pos,
        bubbleTarget.heightOffset ?? (kind === 'POSSESS' ? 2.75 : 2.55),
        bubbleTarget.variant ?? (kind === 'POSSESS' ? 'POSSESSED' : 'CREW')
      );
    }
    if (message.toLowerCase().includes('na branyo')) {
      soundEngine.playNaBranyoChant();
    }
    if (skipSpeech) return;

    if (kind === 'PEACEFUL') {
      soundEngine.speakDialogue(message, 'PEACEFUL', speakPriority);
    } else if (kind === 'CHASE') {
      soundEngine.speakDialogue(message, 'PANIC', speakPriority);
    } else if (kind === 'KILL') {
      soundEngine.speakDialogue(message, 'DYING', speakPriority);
    } else if (kind === 'POSSESS') {
      soundEngine.speakDialogue(message, 'POSSESSED', speakPriority);
    } else if (kind === 'PLAYER') {
      soundEngine.speakDialogue(message, 'SHOUT', speakPriority);
    } else {
      soundEngine.speakDialogue(message, 'CREW', speakPriority);
    }
  }

  public attemptEscapeGrab() {
    if (this.phase !== 'GRABBED') return;
    this.escapeProgress = Math.min(1, this.escapeProgress + 0.34);
    this.screenShake = 0.25;

    if (this.escapeProgress >= 1) {
      this.escapeFromGrab();
    } else {
      this.emitHud();
    }
  }

  private beginGrab(alien: KeyAlienActor, reason: string) {
    if (
      this.phase === 'GRABBED' ||
      this.phase === 'STABBING' ||
      this.phase === 'DEAD' ||
      this.phase === 'VICTORY'
    ) {
      return;
    }
    this.phaseBeforeGrab = this.phase;
    this.phase = 'GRABBED';
    this.grabbingAlien = alien;
    this.grabbingCrew = null;
    this.grabberKind = 'KEY_ALIEN';
    this.grabTimer = this.grabDuration;
    this.escapeProgress = 0;
    this.playerOutOfCombatTimer = 0;
    this.playerHealth = Math.max(10, this.playerHealth - 15);
    this.isFiringGatling = false;
    this.pendingDeathReason = reason;

    // Position the Key Alien right in front of the player so the grab & blade windup are crystal clear
    _toTarget.subVectors(alien.pos, this.playerPos);
    _toTarget.y = 0;
    if (_toTarget.lengthSq() < 0.001) {
      _toTarget.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    } else {
      _toTarget.normalize();
    }
    alien.pos.set(
      this.playerPos.x + _toTarget.x * 1.12,
      0,
      this.playerPos.z + _toTarget.z * 1.12
    );
    alien.yaw = Math.atan2(-_toTarget.x, -_toTarget.z);
    this.yaw = Math.atan2(-_toTarget.x, -_toTarget.z);
    this.pitch = 0.04;
    this.grabbedByPos.copy(alien.pos);

    // Hide the grabbing instance and display the hero rig right in front of the player
    this.instancedKeys.setHidden(alien.index);
    this.instancedKeys.commitMatrices();
    this.heroGrabRig.root.visible = true;
    this.heroGrabRig.root.position.copy(alien.pos);
    this.heroGrabRig.root.rotation.y = alien.yaw;

    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    soundEngine.playGrabAlert();
    soundEngine.playScream('ATTACK');
    this.emitHud();
  }

  private beginPossessedGrab(crew: CrewActor, reason: string) {
    if (
      this.phase === 'GRABBED' ||
      this.phase === 'STABBING' ||
      this.phase === 'DEAD' ||
      this.phase === 'VICTORY'
    ) {
      return;
    }
    this.phaseBeforeGrab = this.phase;
    this.phase = 'GRABBED';
    this.grabbingAlien = null;
    this.grabbingCrew = crew;
    this.grabberKind = 'POSSESSED';
    this.grabTimer = this.grabDuration;
    this.escapeProgress = 0;
    this.playerOutOfCombatTimer = 0;
    this.playerHealth = Math.max(10, this.playerHealth - 15);
    this.isFiringGatling = false;
    this.pendingDeathReason = reason;

    // Position the Possessed crewmate right in front of the player
    _toTarget.subVectors(crew.pos, this.playerPos);
    _toTarget.y = 0;
    if (_toTarget.lengthSq() < 0.001) {
      _toTarget.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    } else {
      _toTarget.normalize();
    }
    crew.pos.set(
      this.playerPos.x + _toTarget.x * 1.02,
      0,
      this.playerPos.z + _toTarget.z * 1.02
    );
    crew.yaw = Math.atan2(-_toTarget.x, -_toTarget.z);
    this.yaw = Math.atan2(-_toTarget.x, -_toTarget.z);
    this.pitch = 0.02;
    this.grabbedByPos.copy(crew.pos);

    this.instancedCrew.updateInstance(
      crew.index,
      crew.pos,
      crew.yaw,
      this.elapsedTime,
      crew.phaseOffset,
      false,
      'POSSESSED',
      false,
      crew.hp / crew.maxHp,
      this.yaw
    );
    this.instancedCrew.commitMatrices();

    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    soundEngine.playGrabAlert();
    soundEngine.playScream('ATTACK');
    soundEngine.playNaBranyoChant();
    this.emitHud();
  }

  private escapeFromGrab() {
    if (this.phase !== 'GRABBED') return;
    soundEngine.playEscapeBreakFree();

    const wasPossessed = this.grabberKind === 'POSSESSED';

    if (this.grabbingAlien) {
      this.grabbingAlien.stunTimer = 5.0;
      this.grabbingAlien.chantTimer = 0;
      _toTarget.subVectors(this.grabbingAlien.pos, this.playerPos);
      _toTarget.y = 0;
      if (_toTarget.lengthSq() < 0.001) {
        _toTarget.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      } else {
        _toTarget.normalize();
      }
      this.grabbingAlien.pos.addScaledVector(_toTarget, 2.8);
      this.resolveMovementWithWalls(this.grabbingAlien.pos, this.world.shipWalls, 0.52);
    }

    // Push back & briefly stun any nearby swarming Keys so breaking free gives breathing room
    this.keyAliens.forEach((k) => {
      if (k.dead) return;
      const d = k.pos.distanceTo(this.playerPos);
      if (d < 4.2) {
        k.stunTimer = Math.max(k.stunTimer, 4.5);
        _toTarget.subVectors(k.pos, this.playerPos);
        _toTarget.y = 0;
        if (_toTarget.lengthSq() > 0.001) {
          _toTarget.normalize();
          k.pos.addScaledVector(_toTarget, 1.8);
          this.resolveMovementWithWalls(k.pos, this.world.shipWalls, 0.52);
        }
      }
    });
    this.heroGrabRig.root.visible = false;

    if (this.grabbingCrew) {
      this.grabbingCrew.stunTimer = 4.5;
      _toTarget.subVectors(this.grabbingCrew.pos, this.playerPos);
      _toTarget.y = 0;
      if (_toTarget.lengthSq() < 0.001) {
        _toTarget.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      } else {
        _toTarget.normalize();
      }
      this.grabbingCrew.pos.addScaledVector(_toTarget, 2.4);
      this.resolveMovementWithWalls(this.grabbingCrew.pos, this.world.shipWalls, 0.42);
      this.instancedCrew.updateInstance(
        this.grabbingCrew.index,
        this.grabbingCrew.pos,
        this.grabbingCrew.yaw,
        this.elapsedTime,
        this.grabbingCrew.phaseOffset,
        false,
        'POSSESSED',
        false,
        this.grabbingCrew.hp / this.grabbingCrew.maxHp,
        this.yaw
      );
      this.instancedCrew.commitMatrices();
    }

    this.grabbingAlien = null;
    this.grabbingCrew = null;
    this.grabberKind = null;
    this.grabImmunityTimer = 2.6;
    this.playerDamageCooldown = 1.5;
    this.playerHealth = Math.max(this.playerHealth, 15);
    this.escapeProgress = 0;
    this.screenShake = 0.35;
    this.camera.rotation.z = 0;
    this.phase = this.phaseBeforeGrab;
    this.triggerTransmission(
      'SUIT TELEMETRY',
      wasPossessed
        ? 'Broke free from Possessed Crew — run!'
        : 'Broke free from Key Alien grip — run!',
      'SYSTEM',
      false
    );
    this.emitHud();
  }

  private recordCrewDeath(victim: CrewActor, cause: string) {
    if (this.deceasedPhotoCooldown > 0) return;
    this.deceasedPhotoCooldown = 1.2;
    if (this.recentDeceasedTimeoutId !== null) {
      clearTimeout(this.recentDeceasedTimeoutId);
      this.recentDeceasedTimeoutId = null;
    }
    this.deceasedCounter += 1;
    this.recentDeceased = {
      id: this.deceasedCounter,
      index: victim.index,
      name: victim.name,
      role: victim.role,
      suitColor: victim.suitColor,
      cause,
      room: this.world.getRoomName(victim.pos),
    };
    this.emitHud();

    this.recentDeceasedTimeoutId = window.setTimeout(() => {
      this.recentDeceasedTimeoutId = null;
      if (this.disposed) return;
      this.recentDeceased = null;
      this.emitHud();
    }, 1000);
  }

  private triggerDeath(reason: string, attackerPos?: THREE.Vector3) {
    if (this.phase === 'DEAD' || this.phase === 'VICTORY') return;
    this.phase = 'DEAD';
    this.playerHealth = 0;
    this.deathReason = reason;
    if (attackerPos) {
      this.grabbedByPos.copy(attackerPos);
      this.camera.rotation.z = 0;
      this.camera.position.set(this.playerPos.x, 0.72, this.playerPos.z);
      this.camera.lookAt(this.grabbedByPos.x, 1.75, this.grabbedByPos.z);
    }

    let snapshotDataUrl: string | undefined;
    try {
      this.renderer.render(this.scene, this.camera);
      snapshotDataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.82);
    } catch {
      // Ignore WebGL readback restrictions if canvas cannot be captured
    }

    this.deceasedCounter += 1;
    this.playerDeceased = {
      id: this.deceasedCounter,
      index: 999,
      name: 'Commander',
      role: 'Expedition Lead',
      suitColor: '#0ea5e9',
      cause: reason,
      room: this.world.getRoomName(this.playerPos),
      snapshotDataUrl,
    };

    soundEngine.playGrabDeath();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  private triggerVictory() {
    if (this.phase === 'VICTORY' || this.phase === 'DEAD') return;
    this.phase = 'VICTORY';
    soundEngine.playLaunchVictory();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  private getActiveInteractPrompt(): InteractPrompt | null {
    if (this.phase === 'DOCK_BOARDING') {
      const dist = Math.hypot(
        this.playerPos.x - this.world.dockTeleporterPos.x,
        this.playerPos.z - this.world.dockTeleporterPos.z
      );
      if (dist < 3.6) {
        return {
          id: 'dock_teleporter',
          label: 'Quantum Teleporter Pad',
          actionText: 'Teleport into Nabrany 2-78',
          progress: 0,
        };
      }
    } else if (this.phase !== 'TELEPORTING' && this.phase !== 'TITLE' && this.phase !== 'DEAD' && this.phase !== 'VICTORY') {
      // Armory Gatling Assembly Workbench check (available in any active ship phase)
      const distBench = Math.hypot(
        this.playerPos.x - this.world.armoryBenchPos.x,
        this.playerPos.z - this.world.armoryBenchPos.z
      );
      if (distBench < 3.8) {
        if (!this.playerHasGatling) {
          const stepLabels = [
            'Assemble Gatling: Mount Barrels (1/3)',
            'Assemble Gatling: Attach Drum (2/3)',
            'Assemble Gatling: Spin Up & Equip (3/3)',
          ];
          return {
            id: 'armory_assemble',
            label: 'Gatling Workbench',
            actionText: stepLabels[Math.min(2, this.gatlingAssemblyStep)],
            progress: this.gatlingAssemblyStep / 3,
          };
        } else if (this.gatlingAmmo < this.gatlingMaxAmmo) {
          return {
            id: 'armory_refill',
            label: 'Armory Ammo Crate',
            actionText: 'Refill Gatling Drum (100)',
            progress: 1,
          };
        }
      }

      if (this.phase === 'GO_TO_CAMERA_ROOM') {
        const dist = Math.hypot(
          this.playerPos.x - this.world.cameraConsolePos.x,
          this.playerPos.z - this.world.cameraConsolePos.z
        );
        if (dist < 3.8) {
          return {
            id: 'camera_console',
            label: 'Surveillance Console',
            actionText: 'Inspect Security Cameras',
            progress: 0,
          };
        }
      } else if (this.phase === 'SETUP_ESCAPE_PODS') {
        for (const term of this.world.setupTerminals) {
          if (term.completed) continue;
          const dist = Math.hypot(this.playerPos.x - term.pos.x, this.playerPos.z - term.pos.z);
          if (dist < 3.2) {
            return {
              id: `pod_${term.id}`,
              label: term.label,
              actionText: `Calibrate ${term.label}`,
              progress: 0,
            };
          }
        }
      }
    }
    return null;
  }

  private resolveMovementWithWalls(pos: THREE.Vector3, walls: WallAABB[], radius = 0.55) {
    // Try X and Z separation cleanly
    for (const w of walls) {
      const closestX = THREE.MathUtils.clamp(pos.x, w.minX, w.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, w.minZ, w.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside box center fallback
          const leftPen = Math.abs(pos.x - w.minX);
          const rightPen = Math.abs(w.maxX - pos.x);
          const topPen = Math.abs(pos.z - w.minZ);
          const botPen = Math.abs(w.maxZ - pos.z);
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) pos.x = w.minX - radius;
          else if (minPen === rightPen) pos.x = w.maxX + radius;
          else if (minPen === topPen) pos.z = w.minZ - radius;
          else pos.z = w.maxZ + radius;
        }
      }
    }
  }

  private findNearestWaypointId(pos: THREE.Vector3): string {
    let bestId = 'HUB_C';
    let bestDist = Infinity;
    this.world.waypoints.forEach((wp, id) => {
      const d = (wp.pos.x - pos.x) ** 2 + (wp.pos.z - pos.z) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    });
    return bestId;
  }

  private findNextWaypointBFS(startId: string, goalId: string): string {
    if (startId === goalId) return goalId;
    const queue: string[][] = [[startId]];
    const visited = new Set<string>([startId]);

    while (queue.length > 0) {
      const path = queue.shift()!;
      const curr = path[path.length - 1];
      const wp: ShipWaypoint | undefined = this.world.waypoints.get(curr);
      if (!wp) continue;
      for (const nxt of wp.neighbors) {
        if (nxt === goalId) {
          return path.length >= 2 ? path[1] : nxt;
        }
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push([...path, nxt]);
        }
      }
    }
    return goalId;
  }

  private hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    if (dist < 0.5) return true;
    const steps = Math.ceil(dist / 0.8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = THREE.MathUtils.lerp(a.x, b.x, t);
      const sz = THREE.MathUtils.lerp(a.z, b.z, t);
      for (const w of this.world.shipWalls) {
        if (sx >= w.minX && sx <= w.maxX && sz >= w.minZ && sz <= w.maxZ) {
          return false;
        }
      }
    }
    return true;
  }

  private updatePlayer(dt: number) {
    // Arrow keys also allow smooth camera turning for trackpad/keyboard players
    if (this.keys['ArrowLeft']) this.yaw += 2.1 * dt;
    if (this.keys['ArrowRight']) this.yaw -= 2.1 * dt;

    let moveF = this.mobileMoveY;
    let moveR = this.mobileMoveX;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveF += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveF -= 1;
    if (this.keys['KeyD']) moveR += 1;
    if (this.keys['KeyA']) moveR -= 1;

    const wantsMove = Math.abs(moveF) > 0.08 || Math.abs(moveR) > 0.08;
    const sprinting =
      (Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']) || this.mobileSprint) &&
      wantsMove &&
      this.stamina > 3;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 28 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 20 * dt);
    }

    if (wantsMove) {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      _moveDir.set(0, 0, 0).addScaledVector(_forward, moveF).addScaledVector(_right, moveR).normalize();

      const speed = sprinting ? 7.6 : 4.8;
      this.playerPos.addScaledVector(_moveDir, speed * dt);

      const walls = this.phase === 'DOCK_BOARDING' ? this.world.dockWalls : this.world.shipWalls;
      this.resolveMovementWithWalls(this.playerPos, walls, 0.55);

      // Subtle head-bob
      this.playerPos.y = 1.7 + Math.sin(this.elapsedTime * (sprinting ? 13 : 8.5)) * 0.045;
      soundEngine.playFootstep(sprinting);
    } else {
      this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, 1.7, 10, dt);
    }

    // Auto-trigger dock teleporter when stepping directly onto the pad center
    if (this.phase === 'DOCK_BOARDING') {
      const dist = Math.hypot(
        this.playerPos.x - this.world.dockTeleporterPos.x,
        this.playerPos.z - this.world.dockTeleporterPos.z
      );
      if (dist < 1.55) {
        this.beginTeleportation();
      }
    }
  }

  private updateCrewAndAliens(dt: number) {
    if (this.possessionAlertCooldown > 0) {
      this.possessionAlertCooldown = Math.max(0, this.possessionAlertCooldown - dt);
    }
    if (this.chaseDialogueCooldown > 0) {
      this.chaseDialogueCooldown = Math.max(0, this.chaseDialogueCooldown - dt);
    }
    if (this.camReportCooldown > 0) {
      this.camReportCooldown = Math.max(0, this.camReportCooldown - dt);
    }
    if (this.armoryReportCooldown > 0) {
      this.armoryReportCooldown = Math.max(0, this.armoryReportCooldown - dt);
    }
    if (this.playerDamageCooldown > 0) {
      this.playerDamageCooldown = Math.max(0, this.playerDamageCooldown - dt);
    }
    this.playerOutOfCombatTimer += dt;
    if (
      this.playerOutOfCombatTimer >= 5.0 &&
      this.playerHealth > 0 &&
      this.playerHealth < this.playerMaxHealth &&
      this.phase !== 'GRABBED' &&
      this.phase !== 'STABBING'
    ) {
      this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + 5 * dt);
    }
    this.anyCrewUsingCams = false;

    const playerWp = this.findNearestWaypointId(this.playerPos);
    const activeThreat =
      this.phase === 'SETUP_ESCAPE_PODS' || this.phase === 'LAUNCH_COUNTDOWN';

    // 1. Update all 100 Instanced Crewmates
    for (let i = 0; i < this.crewActors.length; i++) {
      const crew = this.crewActors[i];
      if (crew.stunTimer > 0) crew.stunTimer = Math.max(0, crew.stunTimer - dt);
      if (crew.camCooldown > 0) crew.camCooldown = Math.max(0, crew.camCooldown - dt);
      if (crew.infectCooldown > 0) crew.infectCooldown = Math.max(0, crew.infectCooldown - dt);
      if (crew.gatlingCooldown > 0) crew.gatlingCooldown = Math.max(0, crew.gatlingCooldown - dt);

      const isPossessed = crew.status === 'POSSESSED';
      const isDead = crew.status === 'DEAD';
      let moving = false;

      if (!isDead && this.phase !== 'DOCK_BOARDING' && this.phase !== 'TELEPORTING') {
        if (isPossessed && crew.stunTimer <= 0 && activeThreat) {
          const distSqToPlayer =
            (crew.pos.x - this.playerPos.x) ** 2 + (crew.pos.z - this.playerPos.z) ** 2;

          // Possessed crewmate hunts player or nearby ALIVE crewmates
          let nearestAlive: CrewActor | null = null;
          let minAliveDistSq = 144; // 12m hunt radius for other crew
          for (let j = 0; j < this.crewActors.length; j++) {
            const other = this.crewActors[j];
            if (other.status !== 'ALIVE') continue;
            const dSq = (other.pos.x - crew.pos.x) ** 2 + (other.pos.z - crew.pos.z) ** 2;
            if (dSq < minAliveDistSq) {
              minAliveDistSq = dSq;
              nearestAlive = other;
            }
          }

          if (distSqToPlayer < 169 && (!nearestAlive || distSqToPlayer <= minAliveDistSq + 9)) {
            // Stalk the player
            moving = true;
            const direct = this.hasLineOfSight(crew.pos, this.playerPos);
            let targetPos = this.playerPos;
            if (!direct) {
              const cWp = this.findNearestWaypointId(crew.pos);
              const nextId = this.findNextWaypointBFS(cWp, playerWp);
              targetPos = this.world.waypoints.get(nextId)?.pos ?? this.playerPos;
            }
            _toTarget.subVectors(targetPos, crew.pos);
            _toTarget.y = 0;
            if (_toTarget.lengthSq() > 0.01) {
              _toTarget.normalize();
              crew.pos.addScaledVector(_toTarget, 2.75 * dt);
              crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
            }

            if (distSqToPlayer < 1.1 && this.grabImmunityTimer <= 0) {
              this.beginPossessedGrab(
                crew,
                `${crew.name} (possessed by "Na branyo 278") grabbed and killed you in the ${this.world.getRoomName(this.playerPos)}.`
              );
              break;
            } else if (
              distSqToPlayer < 2.5 &&
              this.grabImmunityTimer <= 0.6 &&
              this.playerDamageCooldown <= 0
            ) {
              this.playerDamageCooldown = 1.1;
              this.playerOutOfCombatTimer = 0;
              this.playerHealth = Math.max(0, this.playerHealth - 16);
              this.screenShake = Math.max(this.screenShake, 0.3);
              soundEngine.playScream('PANIC');
              if (this.playerHealth <= 0) {
                this.triggerDeath(
                  `${crew.name} (possessed by "Na branyo 278") overwhelmed you in the ${this.world.getRoomName(this.playerPos)}.`,
                  crew.pos
                );
                break;
              }
            }
          } else if (nearestAlive) {
            // Chase nearby ALIVE crewmate to damage, kill, or occasionally possess them
            moving = true;
            _toTarget.subVectors(nearestAlive.pos, crew.pos);
            _toTarget.y = 0;
            if (_toTarget.lengthSq() > 0.01) {
              _toTarget.normalize();
              crew.pos.addScaledVector(_toTarget, 2.85 * dt);
              crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
            }
          } else {
            // Roam corridors chanting "Na branyo 278"
            const wp = this.world.waypoints.get(crew.targetWaypointId);
            if (wp) {
              _toTarget.subVectors(wp.pos, crew.pos);
              _toTarget.y = 0;
              if (_toTarget.lengthSq() > 1.4) {
                moving = true;
                _toTarget.normalize();
                crew.pos.addScaledVector(_toTarget, 2.3 * dt);
                crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
              } else {
                const neighbors = wp.neighbors;
                crew.targetWaypointId = neighbors[Math.floor(Math.random() * neighbors.length)];
              }
            }
          }
          this.resolveMovementWithWalls(crew.pos, this.world.shipWalls, 0.42);

          // Possessed crewmate damages ALIVE crewmates per strike; at 0 HP kills (75%) or possesses (25%)
          if (crew.infectCooldown <= 0) {
            for (let j = 0; j < this.crewActors.length; j++) {
              const victim = this.crewActors[j];
              if (victim.status !== 'ALIVE') continue;
              const dSq = (victim.pos.x - crew.pos.x) ** 2 + (victim.pos.z - crew.pos.z) ** 2;
              if (dSq < 1.56) {
                victim.usingCamsTimer = 0;
                victim.hp = Math.max(0, victim.hp - 40);
                crew.infectCooldown = 1.6;
                if (victim.hp <= 0) {
                  if (Math.random() < 0.25) {
                    victim.status = 'POSSESSED';
                    victim.hp = victim.maxHp;
                    victim.hasGatling = false;
                    victim.infectCooldown = 2.0;
                    this.instancedCrew.setStatusColor(victim.index, 'POSSESSED');
                    if (this.possessionAlertCooldown <= 0) {
                      this.possessionAlertCooldown = 2.8;
                      this.triggerTransmission(
                        victim.name,
                        `Na branyo 278! ${victim.name} was possessed by ${crew.name}!`,
                        'POSSESS',
                        false,
                        { pos: victim.pos, heightOffset: 2.75, variant: 'POSSESSED' }
                      );
                    }
                  } else {
                    victim.status = 'DEAD';
                    victim.hp = 0;
                    victim.hasGatling = false;
                    this.instancedCrew.setStatusColor(victim.index, 'DEAD');
                    this.recordCrewDeath(victim, `Killed by ${crew.name} (Possessed)`);
                    soundEngine.playScream('KILL');
                    if (this.possessionAlertCooldown <= 0) {
                      this.possessionAlertCooldown = 2.8;
                      const line = KILL_DIALOGUES[Math.floor(Math.random() * KILL_DIALOGUES.length)];
                      this.triggerTransmission(
                        `${victim.name.toUpperCase()} // KILLED`,
                        line,
                        'KILL',
                        true
                      );
                    }
                  }
                }
                break;
              }
            }
          }
        } else if (!isPossessed) {
          // Alive crewmates: armed crew shoot Key Aliens/Possessed; unarmed assemble Gatlings in Armory, flee, use cams, or head to Escape Pod
          let nearestAlienTarget: KeyAlienActor | null = null;
          let nearestPossessedTarget: CrewActor | null = null;
          let closestDangerDistSq = 64; // 8m panic radius
          let closestShootDistSq = 169; // 13m Gatling sight range
          let fleeFrom: THREE.Vector3 | null = null;

          if (activeThreat) {
            for (let k = 0; k < this.keyAliens.length; k++) {
              const al = this.keyAliens[k];
              if (al.dead || al.stunTimer > 0) continue;
              const dSq = (al.pos.x - crew.pos.x) ** 2 + (al.pos.z - crew.pos.z) ** 2;
              if (dSq < closestDangerDistSq) {
                closestDangerDistSq = dSq;
                fleeFrom = al.pos;
              }
              if (crew.hasGatling && dSq < closestShootDistSq) {
                closestShootDistSq = dSq;
                nearestAlienTarget = al;
              }
            }
            if (nearestAlienTarget && !this.hasLineOfSight(crew.pos, nearestAlienTarget.pos)) {
              nearestAlienTarget = null;
              closestShootDistSq = 169;
            }
            for (let p = 0; p < this.crewActors.length; p++) {
              const posCrew = this.crewActors[p];
              if (posCrew.status !== 'POSSESSED' || posCrew.stunTimer > 0) continue;
              const dSq = (posCrew.pos.x - crew.pos.x) ** 2 + (posCrew.pos.z - crew.pos.z) ** 2;
              if (dSq < closestDangerDistSq && dSq < 42.25) {
                closestDangerDistSq = dSq;
                fleeFrom = posCrew.pos;
              }
              if (crew.hasGatling && !nearestAlienTarget && dSq < closestShootDistSq) {
                closestShootDistSq = dSq;
                nearestPossessedTarget = posCrew;
              }
            }
            if (nearestPossessedTarget && !this.hasLineOfSight(crew.pos, nearestPossessedTarget.pos)) {
              nearestPossessedTarget = null;
            }
          }

          if (crew.hasGatling && (nearestAlienTarget || nearestPossessedTarget)) {
            // Armed crewmate stands ground (or backs up slowly if too close) & fires Gatling bursts!
            const targetPos = nearestAlienTarget ? nearestAlienTarget.pos : nearestPossessedTarget!.pos;
            _toTarget.subVectors(targetPos, crew.pos);
            _toTarget.y = 0;
            const dSq = _toTarget.lengthSq();
            if (dSq > 0.001) {
              _toTarget.normalize();
              crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
              if (dSq < 12.25) {
                moving = true;
                crew.pos.addScaledVector(_toTarget, -2.2 * dt);
              }
            }

            if (crew.gatlingCooldown <= 0) {
              crew.gatlingCooldown = 0.16;
              _tracerStart.set(
                crew.pos.x + Math.sin(crew.yaw) * 0.75,
                1.0,
                crew.pos.z + Math.cos(crew.yaw) * 0.75
              );
              _tracerEnd.set(
                targetPos.x + (Math.random() - 0.5) * 0.22,
                1.2 + (Math.random() - 0.5) * 0.2,
                targetPos.z + (Math.random() - 0.5) * 0.22
              );
              this.spawnTracer(_tracerStart, _tracerEnd);
              soundEngine.playGatlingShot(true);

              if (nearestAlienTarget) {
                nearestAlienTarget.hp -= 1;
                nearestAlienTarget.hitFlashTimer = 0.06;
                nearestAlienTarget.pos.addScaledVector(_toTarget, 0.38);
                this.resolveMovementWithWalls(nearestAlienTarget.pos, this.world.shipWalls, 0.52);
                if (nearestAlienTarget.hp <= 0) {
                  nearestAlienTarget.stunTimer = 10.0;
                  nearestAlienTarget.hp = nearestAlienTarget.maxHp;
                }
              } else if (nearestPossessedTarget) {
                nearestPossessedTarget.hp = Math.max(0, nearestPossessedTarget.hp - 18);
                nearestPossessedTarget.pos.addScaledVector(_toTarget, 0.3);
                if (nearestPossessedTarget.hp <= 0) {
                  nearestPossessedTarget.status = 'DEAD';
                  nearestPossessedTarget.stunTimer = 0;
                  nearestPossessedTarget.hasGatling = false;
                  this.instancedCrew.setStatusColor(nearestPossessedTarget.index, 'DEAD');
                  this.recordCrewDeath(nearestPossessedTarget, 'Neutralized by Armed Crew');
                  soundEngine.playScream('KILL');
                } else if (Math.random() < 0.45) {
                  nearestPossessedTarget.stunTimer = 4.5;
                }
              }
            }
          } else if (fleeFrom) {
            crew.usingCamsTimer = 0;
            moving = true;
            _toTarget.subVectors(crew.pos, fleeFrom);
            _toTarget.y = 0;
            if (_toTarget.lengthSq() > 0.001) {
              _toTarget.normalize();
              crew.pos.addScaledVector(_toTarget, 3.45 * dt);
              crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
            }

            if (this.chaseDialogueCooldown <= 0) {
              this.chaseDialogueCooldown = 5.5;
              const line = CHASE_DIALOGUES[Math.floor(Math.random() * CHASE_DIALOGUES.length)];
              soundEngine.playScream('PANIC');
              this.triggerTransmission(
                crew.name,
                line,
                'CHASE',
                false,
                { pos: crew.pos, heightOffset: 2.55, variant: 'CREW' }
              );
            }
          } else if (crew.usingCamsTimer > 0) {
            // Operating the Surveillance Console inside the Camera Room!
            crew.usingCamsTimer = Math.max(0, crew.usingCamsTimer - dt);
            crew.yaw = -Math.PI / 2; // Face the 3 CCTV monitors (-X)
            moving = false;
            this.anyCrewUsingCams = true;

            if (this.phase === 'GO_TO_CAMERA_ROOM' || this.phase === 'CAMERA_REVEAL') {
              if (this.preAttackSeconds <= 0) {
                // Crewmate sees the Key Aliens on the cams once the 1-minute peaceful window ends
                this.skipCamsByCrew(crew);
              } else if (this.camReportCooldown <= 0) {
                this.camReportCooldown = 12.0;
                this.triggerTransmission(
                  crew.name,
                  'Camera sensors all green so far—enjoy the quiet!',
                  'PEACEFUL',
                  false,
                  { pos: crew.pos, heightOffset: 2.55, variant: 'CREW' }
                );
              }
            } else if (this.camReportCooldown <= 0 && activeThreat && this.keyAliens.length > 0) {
              const liveKeys = this.keyAliens.filter((k) => !k.dead);
              if (liveKeys.length > 0) {
                const spotted = liveKeys[Math.floor(Math.random() * liveKeys.length)];
                this.camReportCooldown = 7.5;
                this.triggerTransmission(
                  crew.name,
                  `I see a Key Alien on the cams in the ${this.world.getRoomName(spotted.pos)}!`,
                  'CAM',
                  false,
                  { pos: crew.pos, heightOffset: 2.55, variant: 'CREW' }
                );
              }
            }
          } else {
            // Check if walking past the Camera Room console -> step up & use cams!
            const distToCamSq =
              (crew.pos.x - this.world.cameraConsolePos.x) ** 2 +
              (crew.pos.z - this.world.cameraConsolePos.z) ** 2;
            const distToBenchSq =
              (crew.pos.x - this.world.armoryBenchPos.x) ** 2 +
              (crew.pos.z - this.world.armoryBenchPos.z) ** 2;

            if (distToCamSq < 12.25 && crew.camCooldown <= 0) {
              crew.usingCamsTimer = 2.8;
              crew.camCooldown = 14.0;
              crew.yaw = -Math.PI / 2;
              this.anyCrewUsingCams = true;
              if (
                (this.phase === 'GO_TO_CAMERA_ROOM' || this.phase === 'CAMERA_REVEAL') &&
                this.preAttackSeconds <= 0
              ) {
                this.skipCamsByCrew(crew);
              }
            } else if (!crew.hasGatling && distToBenchSq < 10.5 && (activeThreat || crew.index < 4)) {
              // Assemble a Gatling Gun at the Armory Workbench!
              moving = false;
              crew.yaw = Math.atan2(
                this.world.armoryBenchPos.x - crew.pos.x,
                this.world.armoryBenchPos.z + 0.8 - crew.pos.z
              );
              crew.armoryProgress += dt * 1.55;
              if (crew.armoryProgress >= 2.2) {
                crew.hasGatling = true;
                if (this.armoryReportCooldown <= 0 && activeThreat) {
                  this.armoryReportCooldown = 6.5;
                  this.triggerTransmission(
                    crew.name,
                    'Assembled a Gatling gun in the Armory! Covering the corridors!',
                    'SYSTEM',
                    false,
                    { pos: crew.pos, heightOffset: 2.55, variant: 'CREW' }
                  );
                }
              }
            } else if (!crew.hasGatling && activeThreat && crew.index % 2 === 1 && this.phase === 'SETUP_ESCAPE_PODS') {
              // Route a squad of crewmates to the Armory to assemble Gatling guns!
              const spotX = this.world.armoryBenchPos.x + ((crew.index % 5) - 2) * 0.7;
              const spotZ = this.world.armoryBenchPos.z - 1.3;
              const cWp = this.findNearestWaypointId(crew.pos);
              let navX = spotX;
              let navZ = spotZ;
              if (cWp !== 'ARMORY_N' && cWp !== 'ARMORY_W') {
                const nextId = this.findNextWaypointBFS(cWp, 'ARMORY_N');
                const nextWp = this.world.waypoints.get(nextId);
                if (nextWp) {
                  navX = nextWp.pos.x;
                  navZ = nextWp.pos.z;
                }
              }
              _toTarget.set(navX - crew.pos.x, 0, navZ - crew.pos.z);
              if (_toTarget.lengthSq() > 0.04) {
                moving = true;
                _toTarget.normalize();
                crew.pos.addScaledVector(_toTarget, crew.speed * 1.35 * dt);
                crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
              }
            } else if (
              this.phase === 'LAUNCH_COUNTDOWN' ||
              (this.phase === 'SETUP_ESCAPE_PODS' && crew.index % 2 === 0)
            ) {
              // Alive crewmates head to the Escape Pod Bay & board the Escape Pod pad!
              const ang = (crew.index * 2.39996) % (Math.PI * 2);
              const rad = 0.55 + (crew.index % 5) * 0.42;
              const podSpotX = this.world.escapePodPos.x + Math.cos(ang) * rad;
              const podSpotZ = this.world.escapePodPos.z + Math.sin(ang) * rad;
              const distToPod = Math.hypot(podSpotX - crew.pos.x, podSpotZ - crew.pos.z);

              if (distToPod < 0.65) {
                moving = false;
                crew.yaw = Math.atan2(
                  this.world.escapePodPos.x - crew.pos.x,
                  this.world.escapePodPos.z - crew.pos.z
                );
              } else {
                const cWp = this.findNearestWaypointId(crew.pos);
                let navX = podSpotX;
                let navZ = podSpotZ;
                if (cWp !== 'POD_C' && distToPod > 5.0) {
                  const nextId = this.findNextWaypointBFS(cWp, 'POD_C');
                  const nextWp = this.world.waypoints.get(nextId);
                  if (nextWp) {
                    navX = nextWp.pos.x;
                    navZ = nextWp.pos.z;
                  }
                }
                _toTarget.set(navX - crew.pos.x, 0, navZ - crew.pos.z);
                if (_toTarget.lengthSq() > 0.01) {
                  moving = true;
                  _toTarget.normalize();
                  const rushSpeed =
                    this.phase === 'LAUNCH_COUNTDOWN' ? 3.65 : crew.speed * 1.35;
                  crew.pos.addScaledVector(_toTarget, rushSpeed * dt);
                  crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
                }
              }
            } else {
              const wp = this.world.waypoints.get(crew.targetWaypointId);
              if (wp) {
                _toTarget.subVectors(wp.pos, crew.pos);
                _toTarget.y = 0;
                if (_toTarget.lengthSq() > 1.5) {
                  moving = true;
                  _toTarget.normalize();
                  crew.pos.addScaledVector(_toTarget, crew.speed * dt);
                  crew.yaw = Math.atan2(_toTarget.x, _toTarget.z);
                } else {
                  const neighbors = wp.neighbors;
                  crew.targetWaypointId = neighbors[Math.floor(Math.random() * neighbors.length)];
                }
              }
            }
          }
          this.resolveMovementWithWalls(crew.pos, this.world.shipWalls, 0.42);
        }
      }

      this.instancedCrew.updateInstance(
        crew.index,
        crew.pos,
        crew.yaw,
        this.elapsedTime,
        crew.phaseOffset,
        moving,
        crew.status,
        crew.hasGatling,
        crew.hp / crew.maxHp,
        this.yaw
      );
    }
    this.instancedCrew.commitMatrices();

    // 2. Update 68 Instanced Key Aliens (chase BOTH the Player AND the Crew!)
    _playerHead.set(this.playerPos.x, 1.55, this.playerPos.z);

    let closest1: KeyAlienActor | null = null;
    let closest2: KeyAlienActor | null = null;
    let closestDistSq1 = Infinity;
    let closestDistSq2 = Infinity;

    for (let kIdx = 0; kIdx < this.keyAliens.length; kIdx++) {
      const alien = this.keyAliens[kIdx];
      if (alien.hitFlashTimer > 0) {
        alien.hitFlashTimer = Math.max(0, alien.hitFlashTimer - dt);
      }

      if (alien.dead) {
        if (alien.deathAnim < 1) {
          alien.deathAnim = Math.min(1, alien.deathAnim + dt * 1.18);
        }
        this.instancedKeys.updateInstance(
          alien.index,
          alien.pos,
          alien.yaw,
          this.elapsedTime + alien.phaseOffset,
          0,
          _playerHead,
          false,
          false,
          null,
          false,
          alien.deathAnim,
          alien.hitFlashTimer > 0,
          0,
          this.yaw
        );
        continue;
      }

      if (alien.stunTimer > 0) {
        alien.stunTimer = Math.max(0, alien.stunTimer - dt);
      }
      if (alien.chantTimer > 0) {
        alien.chantTimer = Math.max(0, alien.chantTimer - dt);
      }
      if (alien.stabTimer > 0) {
        alien.stabTimer = Math.max(0, alien.stabTimer - dt);
      }

      const distPlayerSq =
        (alien.pos.x - this.playerPos.x) ** 2 + (alien.pos.z - this.playerPos.z) ** 2;
      if (distPlayerSq < closestDistSq1) {
        closestDistSq2 = closestDistSq1;
        closest2 = closest1;
        closestDistSq1 = distPlayerSq;
        closest1 = alien;
      } else if (distPlayerSq < closestDistSq2) {
        closestDistSq2 = distPlayerSq;
        closest2 = alien;
      }

      let currentSpeed = 0;
      if (alien.stunTimer <= 0 && activeThreat && alien.stabTimer <= 0) {
        const distPlayer = Math.sqrt(distPlayerSq);

        let nearestAlive: CrewActor | null = null;
        let minCrewDistSq = Infinity;
        for (let c = 0; c < this.crewActors.length; c++) {
          const member = this.crewActors[c];
          if (member.status !== 'ALIVE') continue;
          const dSq = (member.pos.x - alien.pos.x) ** 2 + (member.pos.z - alien.pos.z) ** 2;
          if (dSq < minCrewDistSq) {
            minCrewDistSq = dSq;
            nearestAlive = member;
          }
        }
        const distCrew = Math.sqrt(minCrewDistSq);

        // Every 4th Key prioritizes nearby player; others chase whichever is closer (player or crew)
        const chasePlayer =
          !nearestAlive ||
          distPlayer < 9.5 ||
          (kIdx % 4 === 0 && distPlayer < 20 && distPlayer <= distCrew + 5.0) ||
          distPlayer <= distCrew + 1.2;

        const targetPos = chasePlayer ? this.playerPos : nearestAlive!.pos;
        alien.repathTimer -= dt;
        let navTarget = targetPos;
        if (alien.repathTimer <= 0) {
          alien.repathTimer = 0.28 + (kIdx % 5) * 0.04;
          const directSight = this.hasLineOfSight(alien.pos, targetPos);
          if (directSight) {
            alien.targetWaypointId = '';
          } else {
            const myWp = this.findNearestWaypointId(alien.pos);
            const goalWp = chasePlayer ? playerWp : this.findNearestWaypointId(targetPos);
            alien.targetWaypointId = this.findNextWaypointBFS(myWp, goalWp);
          }
        }
        if (alien.targetWaypointId) {
          navTarget = this.world.waypoints.get(alien.targetWaypointId)?.pos ?? targetPos;
        }

        _toTarget.subVectors(navTarget, alien.pos);
        _toTarget.y = 0;
        if (_toTarget.lengthSq() > 0.01) {
          _toTarget.normalize();
          const frenzyBoost = this.phase === 'LAUNCH_COUNTDOWN' ? 1.15 : 1.0;
          currentSpeed = alien.speed * frenzyBoost;
          alien.pos.addScaledVector(_toTarget, currentSpeed * dt);
          alien.yaw = Math.atan2(_toTarget.x, _toTarget.z);
        }

        this.resolveMovementWithWalls(alien.pos, this.world.shipWalls, 0.52);

        // Grab check on Player -> Initiate Grab Struggle OR deal Key-Blade slash damage!
        const newDistPlayer = Math.hypot(
          alien.pos.x - this.playerPos.x,
          alien.pos.z - this.playerPos.z
        );
        if (newDistPlayer < 1.18 && this.grabImmunityTimer <= 0) {
          this.beginGrab(
            alien,
            `Grabbed and stabbed to death by a Key Alien in the ${this.world.getRoomName(this.playerPos)}.`
          );
          break;
        } else if (
          newDistPlayer < 2.25 &&
          this.grabImmunityTimer <= 0.6 &&
          this.playerDamageCooldown <= 0
        ) {
          this.playerDamageCooldown = 1.1;
          this.playerOutOfCombatTimer = 0;
          this.playerHealth = Math.max(0, this.playerHealth - 22);
          this.screenShake = Math.max(this.screenShake, 0.35);
          alien.stabTimer = 0.85;
          soundEngine.playKeyStab();
          if (this.playerHealth <= 0) {
            this.triggerDeath(
              `Slashed down by a Key Alien in the ${this.world.getRoomName(this.playerPos)}.`,
              alien.pos
            );
            break;
          }
        }

        // Catch check on Alive Crewmates -> Slash HP down; at 0 HP kill (90%) or possess (10%)!
        for (let c = 0; c < this.crewActors.length; c++) {
          const member = this.crewActors[c];
          if (member.status !== 'ALIVE') continue;
          const dSq = (member.pos.x - alien.pos.x) ** 2 + (member.pos.z - alien.pos.z) ** 2;
          if (dSq < 1.56) {
            member.usingCamsTimer = 0;
            member.hp = Math.max(0, member.hp - 52);
            alien.stabTimer = 1.15;
            if (member.hp <= 0) {
              if (Math.random() < 0.1) {
                member.status = 'POSSESSED';
                member.hp = member.maxHp;
                member.hasGatling = false;
                member.infectCooldown = 2.4;
                this.instancedCrew.setStatusColor(member.index, 'POSSESSED');
                alien.chantTimer = 1.8;
                alien.stabTimer = 1.65;
                if (this.possessionAlertCooldown <= 0) {
                  this.possessionAlertCooldown = 2.8;
                  this.triggerTransmission(
                    `KEY ENTITY -> ${member.name.toUpperCase()}`,
                    `Na branyo 278! ${member.name} has been possessed!`,
                    'POSSESS'
                  );
                }
              } else {
                member.status = 'DEAD';
                member.hp = 0;
                member.hasGatling = false;
                this.instancedCrew.setStatusColor(member.index, 'DEAD');
                this.recordCrewDeath(member, 'Killed by Key Alien');
                soundEngine.playScream('KILL');
                alien.stabTimer = 1.65;
                if (this.possessionAlertCooldown <= 0) {
                  this.possessionAlertCooldown = 2.8;
                  const line = KILL_DIALOGUES[Math.floor(Math.random() * KILL_DIALOGUES.length)];
                  this.triggerTransmission(
                    `${member.name.toUpperCase()} // KILLED`,
                    line,
                    'KILL',
                    true
                  );
                }
              }
            }
            break;
          }
        }
      }

      this.instancedKeys.updateInstance(
        alien.index,
        alien.pos,
        alien.yaw,
        this.elapsedTime + alien.phaseOffset,
        currentSpeed,
        _playerHead,
        alien.stunTimer > 0,
        alien.chantTimer > 0,
        alien.stabTimer > 0 ? 1 - alien.stabTimer / 1.65 : null,
        false,
        null,
        alien.hitFlashTimer > 0,
        alien.hp / alien.maxHp,
        this.yaw
      );
    }
    this.instancedKeys.commitMatrices();

    // Update 2 shared dynamic PointLights on the closest 2 Key Aliens
    const nearPair = [closest1, closest2];
    for (let l = 0; l < this.nearestKeyLights.length; l++) {
      const targetKey = nearPair[l];
      const kl = this.nearestKeyLights[l];
      if (targetKey) {
        kl.position.set(targetKey.pos.x, 2.15, targetKey.pos.z);
        kl.color.setHex(
          targetKey.chantTimer > 0
            ? 0xef4444
            : targetKey.stunTimer > 0
              ? 0x38bdf8
              : 0xf59e0b
        );
        kl.intensity = targetKey.chantTimer > 0 ? 3.2 : targetKey.stunTimer > 0 ? 1.1 : 1.9;
      } else {
        kl.intensity = 0;
      }
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3) {
    const slot = this.tracerBolts.find((b) => b.life <= 0) ?? this.tracerBolts[0];
    const attr = slot.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.setXYZ(0, start.x, start.y, start.z);
    attr.setXYZ(1, end.x, end.y, end.z);
    attr.needsUpdate = true;
    slot.line.visible = true;
    slot.life = 0.065;
  }

  private updatePlayerGatling(dt: number) {
    // Decay active tracer lines
    for (let i = 0; i < this.tracerBolts.length; i++) {
      const b = this.tracerBolts[i];
      if (b.life > 0) {
        b.life -= dt;
        if (b.life <= 0) {
          b.line.visible = false;
        }
      }
    }

    if (!this.playerHasGatling) return;

    const canOperate =
      this.phase !== 'TITLE' &&
      this.phase !== 'DEAD' &&
      this.phase !== 'VICTORY' &&
      this.phase !== 'GRABBED' &&
      this.phase !== 'STABBING' &&
      this.phase !== 'TELEPORTING' &&
      this.phase !== 'CAMERA_REVEAL';

    this.playerGatlingRig.group.visible = canOperate;
    if (!canOperate) {
      this.isFiringGatling = false;
      this.playerGatlingRig.muzzleFlash.visible = false;
      return;
    }

    if (this.gatlingReloadTimer > 0) {
      this.gatlingReloadTimer = Math.max(0, this.gatlingReloadTimer - dt);
      if (this.gatlingReloadTimer === 0) {
        this.gatlingAmmo = this.gatlingMaxAmmo;
      }
    }

    if (this.gatlingFireTimer > 0) {
      this.gatlingFireTimer = Math.max(0, this.gatlingFireTimer - dt);
    }

    if (this.gatlingMuzzleTimer > 0) {
      this.gatlingMuzzleTimer = Math.max(0, this.gatlingMuzzleTimer - dt);
      this.playerGatlingRig.muzzleFlash.visible = this.gatlingMuzzleTimer > 0;
    } else {
      this.playerGatlingRig.muzzleFlash.visible = false;
    }

    const firingNow = this.isFiringGatling && this.gatlingReloadTimer <= 0 && this.gatlingAmmo > 0;
    if (firingNow) {
      this.gatlingSpinSpeed = THREE.MathUtils.lerp(this.gatlingSpinSpeed, 32, dt * 12);
      if (this.gatlingFireTimer <= 0) {
        this.gatlingFireTimer = 0.07;
        this.gatlingAmmo -= 1;
        this.gatlingMuzzleTimer = 0.045;
        this.playerGatlingRig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
        this.screenShake = Math.max(this.screenShake, 0.04);
        soundEngine.playGatlingShot(false);

        // Compute world aim ray from camera
        this.camera.getWorldDirection(_rayDir);
        _rayDir.x += (Math.random() - 0.5) * 0.025;
        _rayDir.y += (Math.random() - 0.5) * 0.025;
        _rayDir.z += (Math.random() - 0.5) * 0.025;
        _rayDir.normalize();

        let hitDist = 28;
        let hitAlien: KeyAlienActor | null = null;
        let hitPossessed: CrewActor | null = null;

        for (let k = 0; k < this.keyAliens.length; k++) {
          const al = this.keyAliens[k];
          if (al.dead) continue;
          _toTarget.set(
            al.pos.x - this.camera.position.x,
            1.25 - this.camera.position.y,
            al.pos.z - this.camera.position.z
          );
          const proj = _toTarget.dot(_rayDir);
          if (proj <= 0.5 || proj >= hitDist) continue;
          const perpSq = _toTarget.lengthSq() - proj * proj;
          if (perpSq < 0.88 && this.hasLineOfSight(this.playerPos, al.pos)) {
            hitDist = proj;
            hitAlien = al;
            hitPossessed = null;
          }
        }

        for (let c = 0; c < this.crewActors.length; c++) {
          const cr = this.crewActors[c];
          if (cr.status !== 'POSSESSED') continue;
          _toTarget.set(
            cr.pos.x - this.camera.position.x,
            1.15 - this.camera.position.y,
            cr.pos.z - this.camera.position.z
          );
          const proj = _toTarget.dot(_rayDir);
          if (proj <= 0.5 || proj >= hitDist) continue;
          const perpSq = _toTarget.lengthSq() - proj * proj;
          if (perpSq < 0.5 && this.hasLineOfSight(this.playerPos, cr.pos)) {
            hitDist = proj;
            hitPossessed = cr;
            hitAlien = null;
          }
        }

        // Spawn golden tracer from viewmodel muzzle to hit point
        this.playerGatlingRig.muzzleFlash.getWorldPosition(_muzzleWorld);
        _tracerEnd.copy(this.camera.position).addScaledVector(_rayDir, hitDist);
        this.spawnTracer(_muzzleWorld, _tracerEnd);

        if (hitAlien) {
          hitAlien.hp -= 1;
          hitAlien.hitFlashTimer = 0.085;
          hitAlien.pos.x += _rayDir.x * 0.65;
          hitAlien.pos.z += _rayDir.z * 0.65;
          this.resolveMovementWithWalls(hitAlien.pos, this.world.shipWalls, 0.52);
          if (hitAlien.hp <= 0) {
            hitAlien.dead = true;
            hitAlien.deathAnim = 0.001;
            hitAlien.stunTimer = 0;
            hitAlien.chantTimer = 0;
            hitAlien.stabTimer = 0;
            hitAlien.yaw = Math.atan2(
              this.playerPos.x - hitAlien.pos.x,
              this.playerPos.z - hitAlien.pos.z
            );
            soundEngine.playKeyDeath();
            this.screenShake = Math.max(this.screenShake, 0.24);
          }
        } else if (hitPossessed) {
          hitPossessed.hp = Math.max(0, hitPossessed.hp - 34);
          hitPossessed.pos.x += _rayDir.x * 0.42;
          hitPossessed.pos.z += _rayDir.z * 0.42;
          this.resolveMovementWithWalls(hitPossessed.pos, this.world.shipWalls, 0.42);
          if (hitPossessed.hp <= 0) {
            hitPossessed.status = 'DEAD';
            hitPossessed.stunTimer = 0;
            hitPossessed.hasGatling = false;
            this.instancedCrew.setStatusColor(hitPossessed.index, 'DEAD');
            this.recordCrewDeath(hitPossessed, 'Neutralized (Was Possessed)');
            soundEngine.playScream('KILL');
          } else {
            hitPossessed.stunTimer = 4.5;
          }
        }

        if (this.gatlingAmmo <= 0) {
          this.beginGatlingReload();
        }
      }
    } else {
      this.gatlingSpinSpeed = THREE.MathUtils.lerp(this.gatlingSpinSpeed, 0, dt * 6);
    }

    this.playerGatlingRig.barrelCluster.rotation.z += this.gatlingSpinSpeed * dt;
    const kickZ = this.gatlingMuzzleTimer > 0 ? 0.035 : 0;
    const reloadDip = this.gatlingReloadTimer > 0 ? -0.14 : 0;
    this.playerGatlingRig.group.position.set(
      0.32,
      -0.29 + reloadDip + Math.sin(this.elapsedTime * 3.5) * 0.005,
      -0.46 + kickZ
    );
  }

  private updateWorldEffects(dt: number) {
    // Slowly rotate the featured Armory Workbench Gatling gun
    this.world.armoryDisplayGun.barrelCluster.rotation.z += dt * (this.playerHasGatling ? 0.8 : 2.2);
    this.world.armoryBenchLight.intensity = this.playerHasGatling ? 2.0 : 3.2 + Math.sin(this.elapsedTime * 4) * 0.5;
    // Rotate teleporter rings
    this.world.dockTeleporterRings.forEach((r, i) => {
      r.rotation.z = this.elapsedTime * (1.2 + i * 0.4);
    });
    this.world.shipTeleporterRings.forEach((r, i) => {
      r.rotation.z = -this.elapsedTime * (0.9 + i * 0.35);
    });

    // Slowly rotate Nabrany 2-78 Planet
    this.world.planetGroup.rotation.y += dt * 0.04;

    // Brighten Camera Room console light when a crewmate is using the cams
    this.world.cameraConsoleLight.intensity = this.anyCrewUsingCams ? 4.2 : 2.2;

    // Live CCTV monitor canvas update (~12 fps)
    this.cctvUpdateAccum += dt;
    if (this.cctvUpdateAccum > 0.085) {
      this.cctvUpdateAccum = 0;
      const alertActive =
        this.phase === 'CAMERA_REVEAL' ||
        this.phase === 'SETUP_ESCAPE_PODS' ||
        this.phase === 'LAUNCH_COUNTDOWN';
      const msg = this.transmissionAlert
        ? '>> NA BRANYO 278 <<'
        : this.anyCrewUsingCams
          ? '>> CREW ON CAMS <<'
          : null;
      this.world.cctvUpdater.update(this.elapsedTime, alertActive, msg);
    }

    // Emergency ship lighting strobe during launch countdown
    if (this.phase === 'LAUNCH_COUNTDOWN') {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 8.5);
      this.world.shipEmergencyLights.forEach((l) => {
        l.color.setHex(pulse > 0.5 ? 0xef4444 : 0xf59e0b);
        l.intensity = 1.4 + pulse * 2.4;
      });
    } else if (this.phase === 'SETUP_ESCAPE_PODS') {
      this.world.shipEmergencyLights.forEach((l, idx) => {
        l.color.setHex(idx === 3 ? 0x34d399 : idx === 4 ? 0xf59e0b : 0x94a3b8);
        l.intensity = 2.1;
      });
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsedTime += dt;

      if (this.pulseCooldown > 0) {
        this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
      }
      if (this.grabImmunityTimer > 0) {
        this.grabImmunityTimer = Math.max(0, this.grabImmunityTimer - dt);
      }
      if (this.screenShake > 0) {
        this.screenShake = Math.max(0, this.screenShake - dt * 1.4);
      }
      if (this.transmissionClearTimer > 0) {
        this.transmissionClearTimer -= dt;
        if (this.transmissionClearTimer <= 0) {
          this.transmissionAlert = null;
        }
      }
      if (this.pendingChatReplies.length > 0) {
        for (let i = this.pendingChatReplies.length - 1; i >= 0; i--) {
          const item = this.pendingChatReplies[i];
          item.delay -= dt;
          if (item.delay <= 0) {
            this.pendingChatReplies.splice(i, 1);
            soundEngine.playChatPing(true);
            this.triggerTransmission(
              item.speaker,
              item.message,
              item.kind,
              true,
              item.bubblePos
                ? {
                    pos: item.bubblePos,
                    heightOffset: item.bubbleHeight,
                    variant: item.bubbleVariant,
                  }
                : undefined
            );
            this.emitHud();
          }
        }
      }
      if (this.deceasedPhotoCooldown > 0) {
        this.deceasedPhotoCooldown = Math.max(0, this.deceasedPhotoCooldown - dt);
      }

      // Peaceful pre-attack crew dialogues while everyone is still having a good time
      if (
        (this.phase === 'DOCK_BOARDING' ||
          this.phase === 'TRANSIT_TO_PLANET' ||
          this.phase === 'GO_TO_CAMERA_ROOM') &&
        this.keyAliens.length === 0
      ) {
        this.peacefulDialogueCooldown -= dt;
        if (this.peacefulDialogueCooldown <= 0) {
          this.peacefulDialogueCooldown = 3.6;
          const line = PEACEFUL_DIALOGUES[this.peacefulDialogueIdx % PEACEFUL_DIALOGUES.length];
          this.peacefulDialogueIdx += 1;
          const speakerCrew = this.crewActors[(this.peacefulDialogueIdx * 7) % this.crewActors.length];
          this.triggerTransmission(
            speakerCrew?.name ?? 'Crew #012',
            line,
            'PEACEFUL',
            false,
            speakerCrew ? { pos: speakerCrew.pos, heightOffset: 2.55, variant: 'CREW' } : undefined
          );
        }
      }

      // Phase-specific orchestration
      if (this.phase === 'TITLE') {
        const ang = this.elapsedTime * 0.14;
        this.camera.position.set(Math.sin(ang) * 14, 7.5, 68 + Math.cos(ang) * 8);
        this.camera.lookAt(0, 3.2, 42);
      } else if (this.phase === 'TELEPORTING') {
        this.teleportTimer += dt;
        const p = Math.min(1, this.teleportTimer / 2.2);
        this.camera.fov = 72 + Math.sin(p * Math.PI) * 32;
        this.camera.updateProjectionMatrix();
        this.playerPos.x = THREE.MathUtils.lerp(this.playerPos.x, 0, dt * 4);
        this.playerPos.z = THREE.MathUtils.lerp(this.playerPos.z, 61.5, dt * 4);
        this.screenShake = 0.22;

        if (this.teleportTimer >= 2.2) {
          // Arrive inside Nabrany 2-78 Ship & begin Warp Transit to Planet!
          this.playerPos.set(0, 1.7, 16);
          this.yaw = 0;
          this.pitch = 0;
          this.camera.fov = 72;
          this.camera.updateProjectionMatrix();
          this.phase = 'TRANSIT_TO_PLANET';
          this.transitTimer = 0;
          this.preAttackSeconds = 60.0;
          this.peacefulDialogueCooldown = 3.0;
          soundEngine.playWarpTransit();
          this.triggerTransmission(
            'CREW #014 // BRIDGE',
            "Welcome aboard! Smooth flight so far—everyone's relaxing and enjoying the view!",
            'PEACEFUL',
            true
          );
          this.emitHud();
        }
      } else if (this.phase === 'TRANSIT_TO_PLANET') {
        this.updatePlayer(dt);
        this.transitTimer += dt;
        this.preAttackSeconds = Math.max(0, this.preAttackSeconds - dt);
        const t = Math.min(1, this.transitTimer / 5.5);

        // Animate warp streaks & approaching Nabrany 2-78 Planet
        const streakMat = this.world.warpStreaks.material as THREE.LineBasicMaterial;
        streakMat.opacity = t < 0.8 ? Math.sin((t / 0.8) * Math.PI) * 0.85 : 0;
        this.world.warpStreaks.position.z = ((this.elapsedTime * 120) % 140);

        this.world.planetGroup.position.z = THREE.MathUtils.lerp(-240, -84, THREE.MathUtils.smoothstep(t, 0.15, 1));
        this.world.planetGroup.position.y = THREE.MathUtils.lerp(-18, -6, t);

        if (t >= 1) {
          streakMat.opacity = 0;
          this.screenShake = 0.3;
          this.phase = 'GO_TO_CAMERA_ROOM';
          this.triggerTransmission(
            'CREW #021 // MAIN HUB',
            'Arrived at Nabrany 2-78 Planet! What a peaceful orbit—heading over to check the Camera Room.',
            'PEACEFUL',
            true
          );
          this.peacefulDialogueCooldown = 3.8;
          this.emitHud();
        }
      } else if (this.phase === 'CAMERA_REVEAL') {
        this.cameraRevealTimer += dt;
        this.updateCrewAndAliens(dt);
        if (this.cameraRevealTimer >= 4.2) {
          this.finishCameraReveal();
        }
      } else if (this.phase === 'GRABBED') {
        this.grabTimer -= dt;
        this.playerOutOfCombatTimer = 0;
        this.playerHealth = Math.max(0, this.playerHealth - 22 * dt);
        this.screenShake = 0.28;
        if (this.phaseBeforeGrab === 'LAUNCH_COUNTDOWN') {
          this.countdownSeconds = Math.max(0, this.countdownSeconds - dt);
          const ceilSec = Math.ceil(this.countdownSeconds);
          if (ceilSec < this.lastCountdownBeep && ceilSec > 0) {
            this.lastCountdownBeep = ceilSec;
            soundEngine.playCountdownBeep(ceilSec <= 10);
            if (ceilSec <= 5 && !this.t5AudioStarted) {
              this.t5AudioStarted = true;
              soundEngine.playT5CountdownClip();
            }
          }
        }

        if (this.grabbingAlien) {
          _playerHead.set(this.playerPos.x, 1.56, this.playerPos.z);
          this.heroGrabRig.root.visible = true;
          this.heroGrabRig.root.position.copy(this.grabbingAlien.pos);
          this.heroGrabRig.root.rotation.y = this.grabbingAlien.yaw;
          this.heroGrabRig.updateAnimation(
            this.elapsedTime,
            0,
            _playerHead,
            false,
            false,
            { mode: 'GRABBING', progress: 1 - Math.max(0, this.grabTimer) / this.grabDuration }
          );
        } else if (this.grabbingCrew) {
          this.instancedCrew.updateInstance(
            this.grabbingCrew.index,
            this.grabbingCrew.pos,
            this.grabbingCrew.yaw,
            this.elapsedTime * 2.4,
            this.grabbingCrew.phaseOffset,
            true,
            'POSSESSED',
            false,
            this.grabbingCrew.hp / this.grabbingCrew.maxHp,
            this.yaw
          );
          this.instancedCrew.commitMatrices();
        }

        if (this.grabTimer <= 0 || this.playerHealth <= 0) {
          this.playerHealth = 0;
          this.phase = 'STABBING';
          this.stabTimer = 0;
          this.stabSoundPlayed = false;
          this.emitHud();
        }
      } else if (this.phase === 'STABBING') {
        this.stabTimer += dt;
        const p = Math.min(1, this.stabTimer / this.stabDuration);

        if (p >= 0.32 && !this.stabSoundPlayed) {
          this.stabSoundPlayed = true;
          this.screenShake = 0.8;
          soundEngine.playKeyStab();
        }

        let camY = 1.56;
        let camPitch = 0.04;
        let camRoll = 0;
        if (p >= 0.3 && p < 0.56) {
          const t = (p - 0.3) / 0.26;
          camPitch = 0.04 + Math.sin(t * Math.PI) * 0.22;
          camRoll = 0.22 * t;
        } else if (p >= 0.56) {
          const t = (p - 0.56) / 0.44;
          camY = THREE.MathUtils.lerp(1.56, 0.55, t);
          camPitch = THREE.MathUtils.lerp(0.08, 0.44, t);
          camRoll = THREE.MathUtils.lerp(0.22, 0.46, t);
        }

        _playerHead.set(this.playerPos.x, camY, this.playerPos.z);
        if (this.grabbingAlien) {
          this.heroGrabRig.root.visible = true;
          this.heroGrabRig.root.position.copy(this.grabbingAlien.pos);
          this.heroGrabRig.root.rotation.y = this.grabbingAlien.yaw;
          this.heroGrabRig.updateAnimation(
            this.elapsedTime,
            0,
            _playerHead,
            false,
            false,
            { mode: 'STABBING', progress: p }
          );
        } else if (this.grabbingCrew) {
          // Possessed crewmate lunges violently into the player before fatal blow
          const lunge = p < 0.56 ? Math.sin((p / 0.56) * Math.PI * 0.5) * 0.42 : 0.42;
          const dirX = Math.sin(this.grabbingCrew.yaw);
          const dirZ = Math.cos(this.grabbingCrew.yaw);
          _toTarget.set(
            this.grabbingCrew.pos.x + dirX * lunge,
            0,
            this.grabbingCrew.pos.z + dirZ * lunge
          );
          this.instancedCrew.updateInstance(
            this.grabbingCrew.index,
            _toTarget,
            this.grabbingCrew.yaw,
            this.elapsedTime * 3.0,
            this.grabbingCrew.phaseOffset,
            true,
            'POSSESSED',
            false,
            this.grabbingCrew.hp / this.grabbingCrew.maxHp,
            this.yaw
          );
          this.instancedCrew.commitMatrices();
        }

        const shakeX = (Math.random() - 0.5) * this.screenShake * 0.26;
        const shakeY = (Math.random() - 0.5) * this.screenShake * 0.26;
        this.camera.position.set(this.playerPos.x + shakeX, camY + shakeY, this.playerPos.z);
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = camPitch;
        this.camera.rotation.z = camRoll;

        if (p >= 1) {
          this.camera.rotation.z = 0;
          this.triggerDeath(
            this.pendingDeathReason,
            this.grabbingAlien?.pos ?? this.grabbingCrew?.pos
          );
        }
      } else if (this.phase === 'DEAD') {
        // Dramatic camera snap toward the attacker that grabbed & killed you
        _rayDir.subVectors(this.grabbedByPos, this.playerPos);
        this.camera.rotation.z = 0;
        this.camera.position.set(this.playerPos.x, 0.72, this.playerPos.z);
        this.camera.lookAt(this.grabbedByPos.x, 1.75, this.grabbedByPos.z);
      } else if (this.phase === 'VICTORY') {
        // Escape pod blasts off away from the ship with boarded crew!
        this.world.escapePodGroup.position.y += dt * 16;
        for (let i = 0; i < this.crewActors.length; i++) {
          const crew = this.crewActors[i];
          if (crew.status !== 'ALIVE') continue;
          const dPod = Math.hypot(
            crew.pos.x - this.world.escapePodPos.x,
            crew.pos.z - this.world.escapePodPos.z
          );
          if (dPod < 3.4) {
            crew.pos.y = this.world.escapePodGroup.position.y;
            this.instancedCrew.updateInstance(
              crew.index,
              crew.pos,
              crew.yaw,
              this.elapsedTime,
              crew.phaseOffset,
              false,
              'ALIVE',
              crew.hasGatling,
              crew.hp / crew.maxHp,
              this.yaw
            );
          }
        }
        this.instancedCrew.commitMatrices();
        this.camera.position.set(
          this.world.escapePodGroup.position.x,
          this.world.escapePodGroup.position.y + 1.8,
          this.world.escapePodGroup.position.z + 0.5
        );
        this.camera.lookAt(0, this.world.escapePodGroup.position.y - 6, -30);
      } else {
        // Active FPS gameplay (DOCK_BOARDING, GO_TO_CAMERA_ROOM, SETUP_ESCAPE_PODS, LAUNCH_COUNTDOWN)
        this.updatePlayer(dt);
        this.updateCrewAndAliens(dt);
        this.updatePlayerGatling(dt);

        if (this.phase === 'GO_TO_CAMERA_ROOM') {
          this.preAttackSeconds = Math.max(0, this.preAttackSeconds - dt);
          if (this.preAttackSeconds <= 0) {
            this.beginCameraReveal();
          }
        }

        if (this.phase === 'LAUNCH_COUNTDOWN') {
          this.countdownSeconds = Math.max(0, this.countdownSeconds - dt);
          const ceilSec = Math.ceil(this.countdownSeconds);
          if (ceilSec < this.lastCountdownBeep && ceilSec > 0) {
            this.lastCountdownBeep = ceilSec;
            soundEngine.playCountdownBeep(ceilSec <= 10);
            if (ceilSec <= 5 && !this.t5AudioStarted) {
              this.t5AudioStarted = true;
              soundEngine.playT5CountdownClip();
            }
          }
          if (this.countdownSeconds <= 0) {
            const inPod =
              Math.hypot(
                this.playerPos.x - this.world.escapePodPos.x,
                this.playerPos.z - this.world.escapePodPos.z
              ) < 2.7;
            if (inPod) {
              this.triggerVictory();
            } else {
              this.triggerDeath(
                'The Escape Pod launched at T-00.0s before you reached the boarding pad!'
              );
            }
          }
        }
      }

      // Sync FPS Camera position & orientation (for active phases)
      if (
        this.phase !== 'TITLE' &&
        this.phase !== 'DEAD' &&
        this.phase !== 'VICTORY' &&
        this.phase !== 'STABBING'
      ) {
        const shakeX = (Math.random() - 0.5) * this.screenShake * 0.22;
        const shakeY = (Math.random() - 0.5) * this.screenShake * 0.22;
        this.camera.position.set(
          this.playerPos.x + shakeX,
          this.playerPos.y + shakeY,
          this.playerPos.z
        );
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = this.pitch;
        this.camera.rotation.z =
          this.phase === 'GRABBED' ? Math.sin(this.elapsedTime * 24) * 0.055 : 0;
      }

      this.chatBubbles.update(dt);
      this.updateWorldEffects(dt);
      this.renderer.render(this.scene, this.camera);

      // Throttled HUD updates (~15Hz) so React stays silky smooth
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.065) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private getObjectiveCopy(): { title: string; detail: string } {
    switch (this.phase) {
      case 'DOCK_BOARDING':
        return {
          title: 'Board the Nabrany 2-78',
          detail: 'Walk onto the cyan Quantum Teleporter Pad ahead to teleport inside the spaceship.',
        };
      case 'TELEPORTING':
        return {
          title: 'Quantum Teleportation',
          detail: 'Transmitting matter signature into the Nabrany 2-78 Receiving Bay...',
        };
      case 'TRANSIT_TO_PLANET':
        return {
          title: 'Hyper-Transit to Nabrany 2-78 Planet',
          detail: 'Head north to the Bridge Viewport as the ship drops into orbit.',
        };
      case 'GO_TO_CAMERA_ROOM': {
        const secsLeft = Math.max(0, Math.ceil(this.preAttackSeconds));
        return {
          title: 'Explore & Prepare Before Breach',
          detail: `Attack begins in ${secsLeft}s — assemble a Gatling in the Armory or inspect Camera Console [E].`,
        };
      }
      case 'CAMERA_REVEAL':
        return {
          title: 'Security Breach Detected',
          detail: 'Key-shaped entities are loose aboard the Nabrany 2-78!',
        };
      case 'SETUP_ESCAPE_PODS': {
        const done = this.world.setupTerminals.filter((t) => t.completed).length;
        return {
          title: `Set Up Escape Pod (${done}/3)`,
          detail: 'Head to the East Wing Escape Pod Bay and calibrate all 3 terminals [E]. Evade the Keys!',
        };
      }
      case 'LAUNCH_COUNTDOWN':
        return {
          title: 'Survive & Board Escape Pod',
          detail: 'Stand inside the green Escape Pod pad when the 30-second countdown reaches 00.0s!',
        };
      case 'GRABBED':
        return {
          title:
            this.grabberKind === 'POSSESSED'
              ? 'Possessed Crew Grabbed You!'
              : 'Key Alien Grabbed You!',
          detail:
            this.controlMode === 'MOBILE'
              ? this.grabberKind === 'POSSESSED'
                ? 'Tap "Escape Possessed" repeatedly before it kills you!'
                : 'Tap "Escape Key Aliens" repeatedly before it stabs you!'
              : 'Press [ESCAPE] repeatedly to break free before it kills you!',
        };
      case 'STABBING':
        return {
          title: 'Fatal Strike',
          detail: 'You could not escape in time...',
        };
      case 'VICTORY':
        return {
          title: 'Escaped Nabrany 2-78',
          detail: 'You survived the incident and launched clear of orbit.',
        };
      case 'DEAD':
        return {
          title: 'Signal Lost',
          detail: this.deathReason,
        };
      default:
        return { title: 'Nabrany 2-78 Incident', detail: '' };
    }
  }

  private emitHud() {
    const obj = this.getObjectiveCopy();
    let dangerProximity = 0;
    let keyAlienActiveCount = 0;
    for (let k = 0; k < this.keyAliens.length; k++) {
      const ka = this.keyAliens[k];
      if (ka.dead) continue;
      keyAlienActiveCount++;
      if (ka.stunTimer > 0) continue;
      const d = ka.pos.distanceTo(this.playerPos);
      if (d < 14) {
        dangerProximity = Math.max(dangerProximity, 1 - d / 14);
      }
    }
    let crewAliveCount = 0;
    let crewPossessedCount = 0;
    let crewDeadCount = 0;
    let crewEvacuatedCount = 0;
    let crewArmedCount = 0;
    for (let i = 0; i < this.crewActors.length; i++) {
      const c = this.crewActors[i];
      if (c.status === 'POSSESSED') {
        crewPossessedCount++;
        if (c.stunTimer <= 0) {
          const d = c.pos.distanceTo(this.playerPos);
          if (d < 12) {
            dangerProximity = Math.max(dangerProximity, (1 - d / 12) * 0.85);
          }
        }
      } else if (c.status === 'DEAD') {
        crewDeadCount++;
      } else {
        crewAliveCount++;
        if (c.hasGatling) {
          crewArmedCount++;
        }
        const dPod = Math.hypot(
          c.pos.x - this.world.escapePodPos.x,
          c.pos.z - this.world.escapePodPos.z
        );
        if (dPod < 3.4) {
          crewEvacuatedCount++;
        }
      }
    }

    const podTasks: PodTaskState[] = this.world.setupTerminals.map((t) => ({
      id: t.id,
      label: t.label,
      completed: t.completed,
    }));

    const inEscapePodZone =
      this.phase === 'LAUNCH_COUNTDOWN' &&
      Math.hypot(
        this.playerPos.x - this.world.escapePodPos.x,
        this.playerPos.z - this.world.escapePodPos.z
      ) < 2.7;

    this.onHudUpdate({
      phase: this.phase,
      controlMode: this.controlMode,
      objectiveTitle: obj.title,
      objectiveDetail: obj.detail,
      currentRoom: this.world.getRoomName(this.playerPos),
      playerHealth: this.playerHealth,
      playerMaxHealth: this.playerMaxHealth,
      stamina: this.stamina,
      pulseCooldown: this.pulseCooldown,
      pulseMaxCooldown: this.pulseMaxCooldown,
      preAttackSeconds: this.preAttackSeconds,
      countdownSeconds: this.countdownSeconds,
      transitProgress: Math.min(1, this.transitTimer / 5.5),
      teleportProgress: Math.min(1, this.teleportTimer / 2.2),
      escapeProgress: this.escapeProgress,
      grabTimeLeft: Math.max(0, this.grabTimer),
      grabberKind: this.grabberKind,
      stabProgress: this.phase === 'STABBING' ? Math.min(1, this.stabTimer / this.stabDuration) : 0,
      inEscapePodZone,
      pointerLocked: this.pointerLocked,
      interactPrompt: this.getActiveInteractPrompt(),
      podTasks,
      crewTotal: this.crewActors.length,
      crewAliveCount,
      crewPossessedCount,
      crewDeadCount,
      crewEvacuatedCount,
      crewArmedCount,
      keyAlienCount: this.keyAliens.length,
      keyAlienActiveCount,
      playerHasGatling: this.playerHasGatling,
      gatlingAssemblyStep: this.gatlingAssemblyStep,
      gatlingAmmo: this.gatlingAmmo,
      gatlingMaxAmmo: this.gatlingMaxAmmo,
      gatlingReloading: this.gatlingReloadTimer > 0,
      transmissionAlert: this.transmissionAlert,
      chatMessages: this.chatMessages,
      recentDeceased: this.recentDeceased,
      playerDeceased: this.playerDeceased,
      dangerProximity,
      deathReason: this.deathReason,
      muted: soundEngine.isMuted(),
      elapsedTime: this.elapsedTime,
    });
  }

  public dispose() {
    this.disposed = true;
    soundEngine.stopAllSpeech();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.recentDeceasedTimeoutId !== null) {
      clearTimeout(this.recentDeceasedTimeoutId);
      this.recentDeceasedTimeoutId = null;
    }

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.instancedCrew.dispose();
    this.instancedKeys.dispose();
    this.chatBubbles.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        const renderable = obj as THREE.Mesh | THREE.Line;
        renderable.geometry?.dispose();
        if (Array.isArray(renderable.material)) {
          renderable.material.forEach((m) => m.dispose());
        } else {
          renderable.material?.dispose();
        }
      }
    });

    this.eyeTex.dispose();
    this.shadowTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
