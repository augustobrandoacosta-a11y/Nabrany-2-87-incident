import * as THREE from 'three';
import {
  createBulkheadTexture,
  createCctvMonitorTexture,
  createDeckFloorTexture,
  createPlanetTexture,
  CctvScreenUpdater,
} from './textures';
import {
  createEscapePodModel,
  createExternalSpaceshipModel,
  createGatlingGunModel,
  createSetupTerminalModel,
  createTeleporterPadModel,
  GatlingGunRig,
} from '../models/CrewAndShipModels';

export interface WallAABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ShipWaypoint {
  id: string;
  pos: THREE.Vector3;
  neighbors: string[];
}

export interface SetupTerminalRef {
  id: string;
  label: string;
  pos: THREE.Vector3;
  screenMesh: THREE.Mesh;
  beacon: THREE.PointLight;
  completed: boolean;
}

export interface WorldRefs {
  dockTeleporterPos: THREE.Vector3;
  dockTeleporterRings: THREE.Mesh[];
  dockTeleporterBeam: THREE.Mesh;
  shipTeleporterRings: THREE.Mesh[];
  cameraConsolePos: THREE.Vector3;
  cameraConsoleLight: THREE.PointLight;
  armoryBenchPos: THREE.Vector3;
  armoryBenchLight: THREE.PointLight;
  armoryDisplayGun: GatlingGunRig;
  escapePodPos: THREE.Vector3;
  escapePodGroup: THREE.Group;
  escapePodThruster: THREE.Mesh;
  escapePodBeacon: THREE.PointLight;
  escapePodBoardingPad: THREE.Mesh;
  setupTerminals: SetupTerminalRef[];
  planetGroup: THREE.Group;
  starField: THREE.Points;
  warpStreaks: THREE.LineSegments;
  shipEmergencyLights: THREE.PointLight[];
  cctvUpdater: CctvScreenUpdater;
  dockWalls: WallAABB[];
  shipWalls: WallAABB[];
  waypoints: Map<string, ShipWaypoint>;
  getRoomName: (pos: THREE.Vector3) => string;
}

export function buildGameWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): WorldRefs {
  const floorTex = createDeckFloorTexture(renderer);
  const wallTex = createBulkheadTexture(renderer);
  const planetTex = createPlanetTexture(renderer);
  const cctvUpdater = createCctvMonitorTexture(renderer);

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.35,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.55,
    metalness: 0.45,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x0f141d,
    roughness: 0.85,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.22,
  });

  // =========================================================
  // 1. DEEP SPACE BACKDROP, STARS, WARP STREAKS & PLANET 2-78
  // =========================================================
  const starCount = 1600;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 120 + Math.random() * 260;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    starPos[i * 3 + 2] = r * Math.cos(phi);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starField = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.75, sizeAttenuation: true })
  );
  scene.add(starField);

  // Warp streak lines (visible during TRANSIT_TO_PLANET)
  const streakCount = 180;
  const streakPos = new Float32Array(streakCount * 6);
  for (let i = 0; i < streakCount; i++) {
    const sx = (Math.random() - 0.5) * 90;
    const sy = (Math.random() - 0.5) * 50 + 4;
    const sz = -28 - Math.random() * 140;
    streakPos[i * 6] = sx;
    streakPos[i * 6 + 1] = sy;
    streakPos[i * 6 + 2] = sz;
    streakPos[i * 6 + 3] = sx;
    streakPos[i * 6 + 4] = sy;
    streakPos[i * 6 + 5] = sz - 12;
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const warpStreaks = new THREE.LineSegments(
    streakGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 })
  );
  scene.add(warpStreaks);

  // Nabrany 2-78 Planet (starts far away, looms close during transit)
  const planetGroup = new THREE.Group();
  planetGroup.position.set(8, -12, -240);
  const planetSphere = new THREE.Mesh(
    new THREE.SphereGeometry(42, 48, 48),
    new THREE.MeshStandardMaterial({
      map: planetTex,
      roughness: 0.85,
      metalness: 0.1,
      emissive: 0x451a03,
      emissiveIntensity: 0.25,
    })
  );
  planetGroup.add(planetSphere);

  // Orbital rings around Nabrany 2-78
  const planetRing = new THREE.Mesh(
    new THREE.RingGeometry(52, 76, 64),
    new THREE.MeshBasicMaterial({
      color: 0xd97706,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.28,
    })
  );
  planetRing.rotation.x = Math.PI * 0.42;
  planetRing.rotation.y = 0.22;
  planetGroup.add(planetRing);

  const planetAtmo = new THREE.Mesh(
    new THREE.SphereGeometry(43.5, 36, 36),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide,
    })
  );
  planetGroup.add(planetAtmo);
  scene.add(planetGroup);

  // =========================================================
  // 2. ZONE A: ORBITAL BOARDING DOCK & EXTERNAL SPACESHIP
  // =========================================================
  const dockGroup = new THREE.Group();
  scene.add(dockGroup);

  const dockFloor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 24), floorMat);
  dockFloor.position.set(0, -0.25, 68);
  dockFloor.receiveShadow = true;
  dockGroup.add(dockFloor);

  // Guard rails & dock stanchions
  const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 });
  [
    [-9.8, 1.0, 68, 0.2, 2.0, 24],
    [9.8, 1.0, 68, 0.2, 2.0, 24],
    [0, 1.0, 79.8, 20, 2.0, 0.2],
    [0, 1.0, 56.2, 20, 2.0, 0.2],
  ].forEach(([x, y, z, w, h, d]) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), railMat);
    rail.position.set(x, y, z);
    dockGroup.add(rail);
  });

  // External Nabrany 2-78 Spaceship hovering in front of the dock
  const extShip = createExternalSpaceshipModel();
  extShip.position.set(0, -1.5, 38);
  dockGroup.add(extShip);

  // Dock Teleporter Pad
  const dockTeleporterPos = new THREE.Vector3(0, 0, 61.5);
  const dockTeleporter = createTeleporterPadModel();
  dockTeleporter.group.position.copy(dockTeleporterPos);
  dockGroup.add(dockTeleporter.group);

  // Dock spotlight
  const dockLight = new THREE.DirectionalLight(0xe0f2fe, 1.8);
  dockLight.position.set(12, 24, 72);
  dockGroup.add(dockLight);

  const dockWalls: WallAABB[] = [
    { minX: -11, maxX: -9.5, minZ: 55, maxZ: 81 },
    { minX: 9.5, maxX: 11, minZ: 55, maxZ: 81 },
    { minX: -11, maxX: 11, minZ: 79.4, maxZ: 81 },
    { minX: -11, maxX: 11, minZ: 55, maxZ: 56.6 },
  ];

  // =========================================================
  // 3. ZONE B: NABRANY 2-78 INTERIOR
  // =========================================================
  const shipGroup = new THREE.Group();
  scene.add(shipGroup);

  const shipWalls: WallAABB[] = [];
  const addWallBox = (cx: number, cz: number, w: number, d: number, h = 4.4, yBase = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    mesh.position.set(cx, yBase + h * 0.5, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shipGroup.add(mesh);

    if (yBase < 1.5) {
      shipWalls.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
      });
    }
  };

  // Main ship floor & ceiling
  const shipFloor = new THREE.Mesh(new THREE.BoxGeometry(48, 0.5, 46), floorMat);
  shipFloor.position.set(0, -0.25, 0);
  shipFloor.receiveShadow = true;
  shipGroup.add(shipFloor);

  const shipCeiling = new THREE.Mesh(new THREE.BoxGeometry(48, 0.4, 46), ceilingMat);
  shipCeiling.position.set(0, 4.6, 0);
  shipGroup.add(shipCeiling);

  // Outer perimeter bulkheads
  addWallBox(-23.5, 0.5, 1, 45); // West outer wall (Camera Room + Armory)
  addWallBox(23.5, -5.5, 1, 33); // East outer wall (Escape Pod Bay)

  // North wall with Panoramic Bridge Glass Window (x: -6.5 to +6.5)
  addWallBox(-15, -22, 18, 1); // NW wall
  addWallBox(15, -22, 18, 1); // NE wall
  addWallBox(0, -22, 13, 0.8, 1.05, 0); // Bridge window sill
  addWallBox(0, -22, 13, 0.8, 0.9, 3.5); // Bridge window header
  const bridgeGlass = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.5), glassMat);
  bridgeGlass.position.set(0, 2.3, -22);
  bridgeGlass.material.side = THREE.DoubleSide;
  shipGroup.add(bridgeGlass);

  // South outer walls & Armory / Teleporter Receiving Bay walls
  // SW bulkhead (z = 10.5) has a 5m doorway into the Armory at x: [-19, -14]
  addWallBox(-21.5, 10.5, 5, 1);
  addWallBox(-10.25, 10.5, 7.5, 1);
  addWallBox(-15, 22.5, 18, 1); // Armory South outer wall
  addWallBox(15, 10.5, 18, 1); // SE wall
  // Teleporter Bay West wall (x = -6.5) has a 4m doorway into the Armory at z: [14, 18]
  addWallBox(-6.5, 12.25, 1, 3.5);
  addWallBox(-6.5, 20.25, 1, 4.5);
  addWallBox(6.5, 16.5, 1, 13); // Teleporter Bay East
  addWallBox(0, 22.5, 14, 1); // Teleporter Bay South

  // Four interior structural blocks forming the Figure-8 Corridor Loops
  // NW Block: x[-12, -7], z[-14, -10]
  addWallBox(-9.5, -12, 5, 4);
  // SW Block: x[-12, -7], z[-2, +4]
  addWallBox(-9.5, 1, 5, 6);
  // NE Block: x[+7, +12], z[-14, -10]
  addWallBox(9.5, -12, 5, 4);
  // SE Block: x[+7, +12], z[-2, +4]
  addWallBox(9.5, 1, 5, 6);

  // Helper for crisp 3D canvas bulkhead signage
  const addSign = (
    text: string,
    accentHex: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    w = 3.2,
    h = 0.72
  ) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0b1019';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    scene.add(sign);
  };

  // External ship hull sign & Interior navigation signs
  addSign('NABRANY 2-78', '#f59e0b', 0, 6.4, 51.3, 0, 5.2, 1.15);
  addSign('◄ CAMERA ROOM', '#34d399', -6.8, 3.6, -6, Math.PI / 2);
  addSign('ESCAPE POD BAY ►', '#f59e0b', 6.8, 3.6, -6, -Math.PI / 2);
  addSign('BRIDGE VIEWPORT', '#38bdf8', 0, 3.9, -21.5, 0, 3.8, 0.65);
  addSign('ARMORY // GATLING ▼', '#f97316', -16.5, 3.6, 9.9, 0, 3.8, 0.68);
  addSign('◄ ARMORY BAY', '#f97316', -5.9, 3.6, 16, Math.PI / 2, 3.2, 0.68);

  // Glowing floor directional conduit strips (offset y = 0.02 + polygonOffset to avoid Z-fighting)
  const addFloorStrip = (x: number, z: number, w: number, d: number, color: number) => {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.02, z);
    shipGroup.add(strip);
  };
  addFloorStrip(0, -1, 0.25, 32, 0x38bdf8); // Main spine cyan
  addFloorStrip(-9.5, -6, 12, 0.25, 0x34d399); // West to Camera Room emerald
  addFloorStrip(9.5, -6, 12, 0.25, 0xf59e0b); // East to Escape Pod Bay amber
  addFloorStrip(-16.5, 11.5, 0.25, 11, 0xf97316); // SW corridor to Armory orange
  addFloorStrip(-8.5, 16, 14, 0.25, 0xf97316); // Teleporter Bay to Armory orange

  // Receiving Teleporter Pad inside ship (South Bay)
  const shipTeleporter = createTeleporterPadModel();
  shipTeleporter.group.position.set(0, 0, 18);
  shipGroup.add(shipTeleporter.group);

  // =========================================================
  // 4. CAMERA ROOM (WEST WING) & LIVE CCTV MONITORS
  // =========================================================
  const cameraConsolePos = new THREE.Vector3(-19.5, 0, -6);

  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.05, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 })
  );
  desk.position.set(-20.4, 0.525, -6);
  desk.castShadow = true;
  shipGroup.add(desk);
  shipWalls.push({ minX: -21.6, maxX: -19.2, minZ: -8.4, maxZ: -3.6 });

  // 3 Curved CCTV Monitors displaying live procedural key-alien feed
  const screenMat = new THREE.MeshBasicMaterial({ map: cctvUpdater.texture });
  [-1.4, 0, 1.4].forEach((zOff, i) => {
    const mon = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.85), screenMat);
    mon.position.set(-20.6, 1.65, -6 + zOff);
    mon.rotation.y = Math.PI / 2 + (i - 1) * -0.22;
    shipGroup.add(mon);
  });

  const cameraConsoleLight = new THREE.PointLight(0x10b981, 2.2, 11);
  cameraConsoleLight.position.set(-18.8, 2.6, -6);
  shipGroup.add(cameraConsoleLight);

  // =========================================================
  // 4B. ARMORY & GATLING ASSEMBLY BAY (SOUTH-WEST WING)
  // =========================================================
  const armoryBenchPos = new THREE.Vector3(-16.5, 0, 18.8);
  const benchMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.8,
    roughness: 0.3,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x9a3412,
    emissiveIntensity: 0.45,
    metalness: 0.4,
    roughness: 0.4,
  });

  // Heavy Gatling Assembly Workbench
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 1.8), benchMat);
  bench.position.set(-16.5, 0.5, 19.6);
  bench.castShadow = true;
  bench.receiveShadow = true;
  shipGroup.add(bench);
  shipWalls.push({ minX: -18.5, maxX: -14.5, minZ: 18.6, maxZ: 20.6 });

  const benchTrim = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.1, 1.86), orangeMat);
  benchTrim.position.set(-16.5, 0.98, 19.6);
  shipGroup.add(benchTrim);

  // Featured Gatling Gun mounted on the Assembly Workbench
  const armoryDisplayGun = createGatlingGunModel();
  armoryDisplayGun.group.position.set(-16.5, 1.24, 19.55);
  armoryDisplayGun.group.rotation.y = Math.PI * 0.35;
  armoryDisplayGun.group.scale.setScalar(1.25);
  shipGroup.add(armoryDisplayGun.group);

  // Weapon Racks & Ammo Crates along West Wall of Armory
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.5, 5.2), benchMat);
  rack.position.set(-22.4, 1.25, 16.5);
  rack.castShadow = true;
  shipGroup.add(rack);
  shipWalls.push({ minX: -23.1, maxX: -21.7, minZ: 13.8, maxZ: 19.2 });

  [14.8, 16.5, 18.2].forEach((zOff) => {
    const rackGun = createGatlingGunModel();
    rackGun.group.position.set(-21.65, 1.35, zOff);
    rackGun.group.rotation.y = -Math.PI / 2;
    rackGun.group.rotation.x = 0.35;
    shipGroup.add(rackGun.group);
  });

  // Ammo crates near the South-East Armory corner
  [-11.5, -10.2].forEach((cx, idx) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.85, 1.0), orangeMat);
    crate.position.set(cx, 0.425, 20.9 - idx * 0.25);
    crate.castShadow = true;
    shipGroup.add(crate);
    shipWalls.push({ minX: cx - 0.55, maxX: cx + 0.55, minZ: 20.1, maxZ: 21.6 });
  });

  const armoryBenchLight = new THREE.PointLight(0xf97316, 2.8, 14);
  armoryBenchLight.position.set(-16.5, 2.9, 17.8);
  shipGroup.add(armoryBenchLight);

  // =========================================================
  // 5. ESCAPE POD BAY (EAST WING) & 3 SETUP TERMINALS
  // =========================================================
  const escapePodPos = new THREE.Vector3(17.5, 0, -6);
  const escapePod = createEscapePodModel();
  escapePod.group.position.copy(escapePodPos);
  shipGroup.add(escapePod.group);

  const terminalDefs = [
    { id: 'fuel', label: 'Fuel Core Prime', pos: new THREE.Vector3(14, 0, -14.5), rotY: 0.4 },
    { id: 'nav', label: 'Nav Coordinates Lock', pos: new THREE.Vector3(21.6, 0, -6), rotY: -Math.PI / 2 },
    { id: 'clamp', label: 'Hatch & Clamp Override', pos: new THREE.Vector3(14, 0, 2.5), rotY: Math.PI - 0.4 },
  ];

  const setupTerminals: SetupTerminalRef[] = terminalDefs.map((def) => {
    const t = createSetupTerminalModel();
    t.group.position.copy(def.pos);
    t.group.rotation.y = def.rotY;
    shipGroup.add(t.group);
    return {
      id: def.id,
      label: def.label,
      pos: def.pos,
      screenMesh: t.screenMesh,
      beacon: t.beacon,
      completed: false,
    };
  });

  // =========================================================
  // 6. SHIP INTERIOR LIGHTING (<= 3 SHADOW CASTERS, BALANCED)
  // =========================================================
  const shipEmergencyLights: THREE.PointLight[] = [];
  const lightPositions: Array<[number, number, number, number]> = [
    [0, 3.8, 16, 0x38bdf8], // Teleporter bay
    [0, 3.8, -6, 0xe2e8f0], // Central Spine
    [0, 3.8, -17, 0x38bdf8], // Bridge
    [-16, 3.8, -6, 0x34d399], // Camera room
    [17, 3.8, -6, 0xf59e0b], // Escape pod bay
    [-16, 3.8, 7, 0x94a3b8],
    [16, 3.8, 7, 0x94a3b8],
    [-15, 3.8, 16.5, 0xf97316], // Armory warm light
  ];

  lightPositions.forEach(([x, y, z, color]) => {
    const pt = new THREE.PointLight(color, 2.6, 22, 1.6);
    pt.position.set(x, y, z);
    shipGroup.add(pt);
    shipEmergencyLights.push(pt);
  });

  // =========================================================
  // 7. CONNECTED WAYPOINT GRAPH FOR AI PATHING
  // =========================================================
  const waypoints = new Map<string, ShipWaypoint>();
  const wpDefs: Array<[string, number, number, string[]]> = [
    ['TELE', 0, 15, ['HUB_S', 'ARMORY_N']],
    ['HUB_S', 0, 7, ['TELE', 'HUB_C', 'CAM_S', 'POD_S']],
    ['HUB_C', 0, -6, ['HUB_S', 'HUB_N', 'CORR_W', 'CORR_E']],
    ['HUB_N', 0, -17, ['HUB_C', 'CAM_N', 'POD_N']],
    ['CORR_W', -9.5, -6, ['HUB_C', 'CAM_C']],
    ['CORR_E', 9.5, -6, ['HUB_C', 'POD_C']],
    ['CAM_N', -16.5, -17, ['HUB_N', 'CAM_C']],
    ['CAM_C', -16.5, -6, ['CAM_N', 'CAM_S', 'CORR_W']],
    ['CAM_S', -16.5, 7, ['CAM_C', 'HUB_S', 'ARMORY_N']],
    ['ARMORY_N', -16.5, 15.2, ['CAM_S', 'ARMORY_W', 'TELE']],
    ['ARMORY_W', -19.2, 17.5, ['ARMORY_N']],
    ['POD_N', 16.5, -17, ['HUB_N', 'POD_C']],
    ['POD_C', 16.5, -6, ['POD_N', 'POD_S', 'CORR_E']],
    ['POD_S', 16.5, 7, ['POD_C', 'HUB_S']],
  ];
  wpDefs.forEach(([id, x, z, neighbors]) => {
    waypoints.set(id, { id, pos: new THREE.Vector3(x, 0, z), neighbors });
  });

  const getRoomName = (pos: THREE.Vector3): string => {
    if (pos.z > 40) return 'Orbital Boarding Dock';
    if (pos.x < -6.5 && pos.z > 10.5) return 'Armory & Weapons Bay';
    if (pos.z > 10.5) return 'Teleporter Receiving Bay';
    if (pos.x < -12) return 'Camera & Security Room';
    if (pos.x > 12) return 'Escape Pod Bay';
    if (pos.z < -13.5 && Math.abs(pos.x) < 7.5) return 'Forward Bridge Viewport';
    return 'Central Ship Corridor';
  };

  return {
    dockTeleporterPos,
    dockTeleporterRings: dockTeleporter.rings,
    dockTeleporterBeam: dockTeleporter.beam,
    shipTeleporterRings: shipTeleporter.rings,
    cameraConsolePos,
    cameraConsoleLight,
    armoryBenchPos,
    armoryBenchLight,
    armoryDisplayGun,
    escapePodPos,
    escapePodGroup: escapePod.group,
    escapePodThruster: escapePod.thrusterGlow,
    escapePodBeacon: escapePod.beaconLight,
    escapePodBoardingPad: escapePod.boardingPad,
    setupTerminals,
    planetGroup,
    starField,
    warpStreaks,
    shipEmergencyLights,
    cctvUpdater,
    dockWalls,
    shipWalls,
    waypoints,
    getRoomName,
  };
}
