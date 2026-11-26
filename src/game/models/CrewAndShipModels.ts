import * as THREE from 'three';

export interface CrewRig {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  visor: THREE.Mesh;
  keyCrest: THREE.Group;
  statusLight: THREE.PointLight;
  setPossessed: (possessed: boolean) => void;
  update: (time: number, moving: boolean, possessed: boolean) => void;
}

export function createCrewMemberModel(
  suitColorHex: number,
  shadowTexture: THREE.CanvasTexture
): CrewRig {
  const root = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({
    color: suitColorHex,
    roughness: 0.62,
    metalness: 0.15,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.7,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.8,
    clearcoat: 1.0,
  });

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.56, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.set(-0.14, 0.42, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.set(0.14, 0.42, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.28), suitMat);
  torso.position.set(0, 1.04, 0);
  torso.castShadow = true;
  root.add(torso);

  // Oxygen backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.16), trimMat);
  pack.position.set(0, 1.06, -0.2);
  pack.castShadow = true;
  root.add(pack);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.44, 6, 8);
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.33, 1.02, 0);
  leftArm.rotation.z = 0.14;
  root.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.33, 1.02, 0);
  rightArm.rotation.z = -0.14;
  root.add(rightArm);

  // Helmet + Visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), trimMat);
  helmet.position.set(0, 1.54, 0);
  helmet.castShadow = true;
  root.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 16, 16, -Math.PI * 0.35, Math.PI * 0.7, 0.3, Math.PI * 0.5),
    visorMat
  );
  visor.position.set(0, 1.54, 0.05);
  root.add(visor);

  // Spectral Key Crest (hidden until possessed by "Na branyo 278")
  const keyCrest = new THREE.Group();
  keyCrest.position.set(0, 1.88, 0);
  keyCrest.visible = false;
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
    metalness: 0.85,
    roughness: 0.2,
  });
  const crestBow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 10, 20), crestMat);
  keyCrest.add(crestBow);
  const crestEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  keyCrest.add(crestEye);
  root.add(keyCrest);

  const statusLight = new THREE.PointLight(0x38bdf8, 0.6, 3.5);
  statusLight.position.set(0, 1.6, 0.35);
  root.add(statusLight);

  const setPossessed = (possessed: boolean) => {
    keyCrest.visible = possessed;
    if (possessed) {
      visorMat.color.setHex(0xef4444);
      visorMat.emissive.setHex(0xdc2626);
      visorMat.emissiveIntensity = 1.6;
      statusLight.color.setHex(0xef4444);
      statusLight.intensity = 1.8;
    } else {
      visorMat.color.setHex(0x38bdf8);
      visorMat.emissive.setHex(0x0284c7);
      visorMat.emissiveIntensity = 0.65;
      statusLight.color.setHex(0x38bdf8);
      statusLight.intensity = 0.6;
    }
  };

  const update = (time: number, moving: boolean, possessed: boolean) => {
    if (moving) {
      const f = possessed ? 9.5 : 5.5;
      leftLeg.rotation.x = Math.sin(time * f) * 0.45;
      rightLeg.rotation.x = -Math.sin(time * f) * 0.45;
    } else {
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
    }

    if (possessed) {
      keyCrest.rotation.y = time * 2.5;
      helmet.rotation.z = Math.sin(time * 13) * 0.15;
    } else {
      helmet.rotation.z = 0;
    }
  };

  return {
    root,
    leftLeg,
    rightLeg,
    visor,
    keyCrest,
    statusLight,
    setPossessed,
    update,
  };
}

export function createTeleporterPadModel(): {
  group: THREE.Group;
  rings: THREE.Mesh[];
  beam: THREE.Mesh;
} {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.25,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.22, 24), baseMat);
  plinth.position.y = 0.11;
  plinth.receiveShadow = true;
  group.add(plinth);

  const emitterPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.06, 24), glowMat);
  emitterPlate.position.y = 0.24;
  group.add(emitterPlate);

  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.55 - i * 0.2, 0.04, 10, 32),
      glowMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.45 + i * 0.65;
    group.add(ring);
    rings.push(ring);
  }

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.35, 4.2, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 2.3;
  group.add(beam);

  const padLight = new THREE.PointLight(0x22d3ee, 2.5, 12);
  padLight.position.set(0, 1.8, 0);
  group.add(padLight);

  return { group, rings, beam };
}

export function createExternalSpaceshipModel(): THREE.Group {
  const ship = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.85,
    roughness: 0.28,
  });
  const darkHullMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    metalness: 0.78,
    roughness: 0.45,
  });
  const amberTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xb45309,
    emissiveIntensity: 0.4,
    metalness: 0.6,
    roughness: 0.3,
  });
  const engineGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Main fuselage
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 26), hullMat);
  mainHull.position.set(0, 5.5, 0);
  ship.add(mainHull);

  // Forward bridge spire
  const bridgeTower = new THREE.Mesh(new THREE.BoxGeometry(7, 4.2, 8), darkHullMat);
  bridgeTower.position.set(0, 10.5, -6);
  ship.add(bridgeTower);

  // Port & Starboard engine nacelles
  [-9.5, 9.5].forEach((x) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 8), darkHullMat);
    pylon.position.set(x * 0.72, 5.2, 4);
    ship.add(pylon);

    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 16, 16), hullMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(x, 5.2, 3);
    ship.add(nacelle);

    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 1.2, 16), engineGlowMat);
    thruster.rotation.x = Math.PI / 2;
    thruster.position.set(x, 5.2, 11.2);
    ship.add(thruster);
  });

  // Amber hull markings & stern docking bay frame
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.5, 22), amberTrimMat);
  stripe.position.set(0, 5.5, 0);
  ship.add(stripe);

  const dockFrame = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.8, 1.5), darkHullMat);
  dockFrame.position.set(0, 3.4, 13.2);
  ship.add(dockFrame);

  const dockBeacon = new THREE.PointLight(0xf59e0b, 4, 24);
  dockBeacon.position.set(0, 7, 14.5);
  ship.add(dockBeacon);

  return ship;
}

export function createEscapePodModel(): {
  group: THREE.Group;
  thrusterGlow: THREE.Mesh;
  beaconLight: THREE.PointLight;
  boardingPad: THREE.Mesh;
} {
  const group = new THREE.Group();

  const whiteHull = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.72,
    roughness: 0.22,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.35,
  });
  const accentOrange = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    metalness: 0.35,
    roughness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    metalness: 0.2,
    roughness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });

  // Launch cradle ring
  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 0.35, 24), darkMetal);
  cradle.position.y = 0.175;
  cradle.receiveShadow = true;
  group.add(cradle);

  // Pod body shell (arched frame so player can step into the boarding pad!)
  const podUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 3.4, 16, 1, true, Math.PI * 0.25, Math.PI * 1.5), whiteHull);
  podUpper.material.side = THREE.DoubleSide;
  podUpper.position.y = 2.1;
  podUpper.castShadow = true;
  group.add(podUpper);

  // Nose cone roof
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.8, 16), accentOrange);
  nose.position.y = 4.65;
  nose.castShadow = true;
  group.add(nose);

  // Canopy window
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), glassMat);
  canopy.position.set(0, 3.4, 0.4);
  group.add(canopy);

  // Support struts
  [-1.9, 1.9].forEach((x) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 0.45), darkMetal);
    strut.position.set(x, 2.0, 0);
    strut.castShadow = true;
    group.add(strut);
  });

  // Thruster core beneath floor grate
  const thrusterGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.7, 0.25, 20),
    new THREE.MeshBasicMaterial({ color: 0x334155 })
  );
  thrusterGlow.position.y = 0.36;
  group.add(thrusterGlow);

  // Boarding Pad indicator ring
  const boardingPad = new THREE.Mesh(
    new THREE.RingGeometry(1.45, 1.9, 32),
    new THREE.MeshBasicMaterial({
      color: 0x334155,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    })
  );
  boardingPad.rotation.x = -Math.PI / 2;
  boardingPad.position.y = 0.4;
  group.add(boardingPad);

  const beaconLight = new THREE.PointLight(0xf59e0b, 1.8, 14);
  beaconLight.position.set(0, 4.2, 0);
  group.add(beaconLight);

  return { group, thrusterGlow, beaconLight, boardingPad };
}

export function createSetupTerminalModel(): {
  group: THREE.Group;
  screenMesh: THREE.Mesh;
  beacon: THREE.PointLight;
} {
  const group = new THREE.Group();

  const pedestal = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.15, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
  );
  pedestal.position.y = 0.575;
  pedestal.castShadow = true;
  group.add(pedestal);

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.36),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  screenMesh.position.set(0, 1.18, 0.14);
  screenMesh.rotation.x = -Math.PI * 0.28;
  group.add(screenMesh);

  const beacon = new THREE.PointLight(0xf59e0b, 1.2, 6);
  beacon.position.set(0, 1.6, 0.3);
  group.add(beacon);

  return { group, screenMesh, beacon };
}

export interface GatlingGunRig {
  group: THREE.Group;
  barrelCluster: THREE.Group;
  muzzleFlash: THREE.Mesh;
}

export function createGatlingGunModel(): GatlingGunRig {
  const group = new THREE.Group();

  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.88,
    roughness: 0.28,
  });
  const darkReceiver = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.78,
    roughness: 0.42,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.85,
    roughness: 0.25,
  });
  const ammoMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x9a3412,
    emissiveIntensity: 0.35,
    metalness: 0.5,
    roughness: 0.35,
  });

  // Main receiver housing
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.42), darkReceiver);
  receiver.position.set(0, 0, 0.05);
  receiver.castShadow = true;
  group.add(receiver);

  // Rear motor pack & top carry handle
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 12), gunMetal);
  motor.rotation.x = Math.PI / 2;
  motor.position.set(0, 0.01, 0.32);
  group.add(motor);

  const handleTop = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.22), brassMat);
  handleTop.position.set(0, 0.15, 0.03);
  group.add(handleTop);
  const handlePostF = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.07, 0.035), darkReceiver);
  handlePostF.position.set(0, 0.12, -0.06);
  group.add(handlePostF);
  const handlePostR = handlePostF.clone();
  handlePostR.position.z = 0.12;
  group.add(handlePostR);

  // Side ammo drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16), ammoMat);
  drum.rotation.z = Math.PI / 2;
  drum.position.set(-0.14, -0.06, 0.04);
  drum.castShadow = true;
  group.add(drum);

  // 6-barrel rotating cluster pointing toward -Z
  const barrelCluster = new THREE.Group();
  barrelCluster.position.set(0, 0.01, -0.16);
  group.add(barrelCluster);

  const barrelGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.66, 8);
  const ringCount = 6;
  const radius = 0.052;
  for (let i = 0; i < ringCount; i++) {
    const ang = (i / ringCount) * Math.PI * 2;
    const barrel = new THREE.Mesh(barrelGeo, gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(Math.cos(ang) * radius, Math.sin(ang) * radius, -0.33);
    barrel.castShadow = true;
    barrelCluster.add(barrel);
  }

  // Brass rotary clamp rings
  [-0.24, -0.56].forEach((zOff) => {
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.04, 14), brassMat);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.set(0, 0, zOff);
    barrelCluster.add(clamp);
  });

  // Muzzle flash cone (toggled on while firing)
  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.34, 8),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
    })
  );
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.01, -0.96);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  return { group, barrelCluster, muzzleFlash };
}
