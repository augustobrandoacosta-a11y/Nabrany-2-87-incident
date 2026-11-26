import * as THREE from 'three';

export interface KeyAlienPose {
  mode: 'NORMAL' | 'GRABBING' | 'STABBING';
  progress: number;
}

export interface KeyAlienRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  eyePivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  acousticRing: THREE.Mesh;
  eyeLight: THREE.PointLight;
  updateAnimation: (
    time: number,
    speed: number,
    targetPos: THREE.Vector3,
    stunned: boolean,
    chanting: boolean,
    pose?: KeyAlienPose
  ) => void;
}

function createKeyBladeShape(length: number, width: number, teethCount: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = width * 0.5;
  s.moveTo(-hw, 0);
  s.lineTo(-hw, -length);
  s.lineTo(hw, -length);

  // Add key bitting teeth along the right edge
  const step = (length * 0.55) / teethCount;
  for (let i = 0; i < teethCount; i++) {
    const baseY = -length + i * step + 0.03;
    s.lineTo(hw + width * 0.95, baseY);
    s.lineTo(hw + width * 0.95, baseY + step * 0.48);
    s.lineTo(hw, baseY + step * 0.55);
  }

  s.lineTo(hw, 0);
  s.closePath();
  return s;
}

function createKeyLegGroup(
  brassMat: THREE.Material,
  darkIronMat: THREE.Material,
  mirrorSign: number
): THREE.Group {
  const pivot = new THREE.Group();

  // Key bow hip joint
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 10, 20), brassMat);
  bow.rotation.y = Math.PI / 2;
  bow.castShadow = true;
  pivot.add(bow);

  // Key-shaped leg blade (extruded with bitting teeth)
  const legShape = createKeyBladeShape(0.88, 0.09, 3);
  const legGeo = new THREE.ExtrudeGeometry(legShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  legGeo.translate(0, 0, -0.035);
  const legMesh = new THREE.Mesh(legGeo, brassMat);
  legMesh.scale.x = mirrorSign;
  legMesh.castShadow = true;
  pivot.add(legMesh);

  // Ward collar on shin
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 12), darkIronMat);
  collar.position.set(0, -0.45, 0);
  pivot.add(collar);

  // Key-bit foot spur grounded at y = -0.92 relative to hip pivot
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.24), darkIronMat);
  foot.position.set(mirrorSign * 0.04, -0.89, 0.06);
  foot.castShadow = true;
  pivot.add(foot);

  return pivot;
}

export function createKeyAlienModel(
  eyeTexture: THREE.Texture,
  shadowTexture: THREE.CanvasTexture
): KeyAlienRig {
  const root = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb48238,
    metalness: 0.88,
    roughness: 0.24,
  });

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x252830,
    metalness: 0.8,
    roughness: 0.48,
  });

  const bioGlowMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 1.4,
    roughness: 0.35,
    metalness: 0.2,
  });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: eyeTexture,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.35,
  });

  // Contact shadow grounded at y = 0.02
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Two Key-Shaped Legs (hips at y = 0.92)
  const leftLegPivot = createKeyLegGroup(brassMat, darkIronMat, -1);
  leftLegPivot.position.set(-0.22, 0.92, 0);
  bodyGroup.add(leftLegPivot);

  const rightLegPivot = createKeyLegGroup(brassMat, darkIronMat, 1);
  rightLegPivot.position.set(0.22, 0.92, 0);
  bodyGroup.add(rightLegPivot);

  // Pelvis ward block
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.18, 8), darkIronMat);
  pelvis.position.set(0, 0.96, 0);
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  // Torso Key Shaft
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.68, 12), brassMat);
  torso.position.set(0, 1.34, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Bio-vein core ribs
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 18), bioGlowMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(0, 1.18 + i * 0.14, 0);
    bodyGroup.add(rib);
  }

  // Shoulders crossbar (key ward guard)
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.18), darkIronMat);
  shoulders.position.set(0, 1.62, 0);
  shoulders.castShadow = true;
  bodyGroup.add(shoulders);

  // Key-Claw Arms
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.38, 1.6, 0);
  const leftArmGeo = new THREE.ExtrudeGeometry(createKeyBladeShape(0.66, 0.07, 2), {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
  });
  leftArmGeo.translate(0, 0, -0.025);
  const leftArmMesh = new THREE.Mesh(leftArmGeo, brassMat);
  leftArmMesh.rotation.y = Math.PI / 2;
  leftArmMesh.castShadow = true;
  leftArmPivot.add(leftArmMesh);
  bodyGroup.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.38, 1.6, 0);
  const rightArmMesh = new THREE.Mesh(leftArmGeo, brassMat);
  rightArmMesh.rotation.y = -Math.PI / 2;
  rightArmMesh.castShadow = true;
  rightArmPivot.add(rightArmMesh);
  bodyGroup.add(rightArmPivot);

  // Key-Shaped Head + Giant Eye inside the Key Bow
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.72, 0);
  bodyGroup.add(headPivot);

  // Neck shaft
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 10), darkIronMat);
  neck.position.set(0, 0.06, 0);
  headPivot.add(neck);

  // Ornate Key Bow Ring framing the Eye
  const headBow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 14, 32), brassMat);
  headBow.position.set(0, 0.42, 0);
  headBow.castShadow = true;
  headPivot.add(headBow);

  // Outer ornamental key ears on the bow
  const earL = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 10, 18), darkIronMat);
  earL.position.set(-0.34, 0.42, 0);
  headPivot.add(earL);
  const earR = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 10, 18), darkIronMat);
  earR.position.set(0.34, 0.42, 0);
  headPivot.add(earR);

  // Upright Key Blade Crown with jagged bitting teeth at top of head
  const crownShape = createKeyBladeShape(0.42, 0.1, 3);
  const crownGeo = new THREE.ExtrudeGeometry(crownShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
  });
  crownGeo.translate(0, 0, -0.035);
  const crownMesh = new THREE.Mesh(crownGeo, brassMat);
  crownMesh.rotation.z = Math.PI; // points upward like a key crest
  crownMesh.position.set(0, 0.72, 0);
  crownMesh.castShadow = true;
  headPivot.add(crownMesh);

  // Giant Eye inside the Key Bow
  const eyePivot = new THREE.Group();
  eyePivot.position.set(0, 0.42, 0.02);
  headPivot.add(eyePivot);

  const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), eyeMat);
  // Rotate so texture center faces +Z
  eyeball.rotation.y = -Math.PI / 2;
  eyePivot.add(eyeball);

  // Glowing red-amber eye light
  const eyeLight = new THREE.PointLight(0xf59e0b, 1.8, 7.5, 2);
  eyeLight.position.set(0, 0.42, 0.45);
  headPivot.add(eyeLight);

  // Acoustic wave ring for "Na branyo 278" possession pulse
  const acousticRing = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.48, 36),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  acousticRing.rotation.x = -Math.PI / 2;
  acousticRing.position.y = 1.2;
  root.add(acousticRing);

  const _lookTarget = new THREE.Vector3();

  const updateAnimation = (
    time: number,
    speed: number,
    targetPos: THREE.Vector3,
    stunned: boolean,
    chanting: boolean,
    pose?: KeyAlienPose
  ) => {
    const mode = pose?.mode ?? 'NORMAL';
    const progress = pose?.progress ?? 0;

    if (mode === 'GRABBING') {
      leftLegPivot.rotation.x = -0.18;
      rightLegPivot.rotation.x = 0.22;
      // Left key-claw clamps onto the victim; right key-blade raises high ready to stab
      leftArmPivot.rotation.x = -1.48 + Math.sin(time * 22) * 0.08;
      leftArmPivot.rotation.z = 0.28;
      rightArmPivot.rotation.x = -2.35 + Math.sin(time * 18) * 0.14;
      rightArmPivot.rotation.z = -0.14;

      bodyGroup.position.set(0, Math.sin(time * 18) * 0.035, 0.08);
      bodyGroup.rotation.x = 0.14;
      headPivot.rotation.z = Math.sin(time * 14) * 0.22;

      _lookTarget.copy(targetPos);
      eyePivot.lookAt(_lookTarget);
      eyeLight.color.setHex(0xef4444);
      eyeLight.intensity = 4.2 + Math.sin(time * 24) * 0.8;
      (acousticRing.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }

    if (mode === 'STABBING') {
      leftLegPivot.rotation.x = -0.25;
      rightLegPivot.rotation.x = 0.35;
      leftArmPivot.rotation.x = -1.55;
      leftArmPivot.rotation.z = 0.32;

      if (progress < 0.3) {
        // Wind-up: pull key-blade arm sharply back
        const t = progress / 0.3;
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(-2.35, -2.95, t);
        rightArmPivot.rotation.z = -0.1;
        bodyGroup.position.set(0, 0.04 * t, 0.05);
        bodyGroup.rotation.x = THREE.MathUtils.lerp(0.1, -0.18, t);
      } else if (progress < 0.56) {
        // Violent forward lunge & stab!
        const t = (progress - 0.3) / 0.26;
        const slam = 1 - (1 - t) * (1 - t);
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(-2.95, -1.46, slam);
        rightArmPivot.rotation.z = THREE.MathUtils.lerp(-0.1, 0.12, slam);
        bodyGroup.position.set(0, -0.04 * slam, THREE.MathUtils.lerp(0.05, 0.42, slam));
        bodyGroup.rotation.x = THREE.MathUtils.lerp(-0.18, 0.28, slam);
      } else {
        // Twist & wrench blade inside victim
        const t = (progress - 0.56) / 0.44;
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(-1.46, -1.78, t);
        rightArmPivot.rotation.z = 0.12 + Math.sin(t * Math.PI * 3) * 0.28;
        bodyGroup.position.set(0, -0.05, THREE.MathUtils.lerp(0.42, 0.18, t));
        bodyGroup.rotation.x = THREE.MathUtils.lerp(0.28, 0.16, t);
      }

      headPivot.rotation.z = Math.sin(time * 22) * 0.15;
      _lookTarget.copy(targetPos);
      eyePivot.lookAt(_lookTarget);
      eyeLight.color.setHex(0xff1a1a);
      eyeLight.intensity = 5.5;
      (acousticRing.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }

    // NORMAL locomotion / stunned / chanting
    bodyGroup.position.z = 0;
    bodyGroup.rotation.x = 0;
    leftArmPivot.rotation.z = 0;
    rightArmPivot.rotation.z = 0;

    const strideFreq = stunned ? 1.5 : 4.5 + speed * 1.4;
    const strideAmp = stunned ? 0.08 : Math.min(0.65, speed * 0.18);

    // Key legs scuttling gait
    leftLegPivot.rotation.x = Math.sin(time * strideFreq) * strideAmp;
    rightLegPivot.rotation.x = -Math.sin(time * strideFreq) * strideAmp;

    // Key arms reaching forward when chasing
    leftArmPivot.rotation.x = -0.65 + Math.cos(time * strideFreq) * (strideAmp * 0.6);
    rightArmPivot.rotation.x = -0.65 - Math.cos(time * strideFreq) * (strideAmp * 0.6);

    // Bobbing & eerie head tilt
    bodyGroup.position.y = Math.abs(Math.sin(time * strideFreq)) * 0.05;
    headPivot.rotation.z = stunned
      ? Math.sin(time * 18) * 0.25
      : Math.sin(time * 2.1) * 0.14;

    // Giant Eye tracks player
    _lookTarget.copy(targetPos);
    eyePivot.lookAt(_lookTarget);

    // Pulse eye light & acoustic wave when chanting "Na branyo 278"
    if (chanting) {
      eyeLight.color.setHex(0xef4444);
      eyeLight.intensity = 3.5 + Math.sin(time * 20) * 1.2;
      const ringPhase = (time * 1.6) % 1;
      acousticRing.scale.setScalar(1 + ringPhase * 9);
      (acousticRing.material as THREE.MeshBasicMaterial).opacity = (1 - ringPhase) * 0.75;
    } else if (stunned) {
      eyeLight.color.setHex(0x38bdf8);
      eyeLight.intensity = 1.2;
      (acousticRing.material as THREE.MeshBasicMaterial).opacity = 0;
    } else {
      eyeLight.color.setHex(0xf59e0b);
      eyeLight.intensity = 1.8;
      (acousticRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  };

  return {
    root,
    bodyGroup,
    headPivot,
    eyePivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    acousticRing,
    eyeLight,
    updateAnimation,
  };
}
