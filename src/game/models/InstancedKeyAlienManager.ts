import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _bodyPos = new THREE.Vector3();
const _headPos = new THREE.Vector3();
const _eyePos = new THREE.Vector3();
const _localOffset = new THREE.Vector3();
const _rootQuat = new THREE.Quaternion();
const _headQuat = new THREE.Quaternion();
const _bodyQuat = new THREE.Quaternion();
const _partQuat = new THREE.Quaternion();
const _worldQuat = new THREE.Quaternion();
const _eyeQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _axisX = new THREE.Vector3(1, 0, 0);

const RIB_NORMAL = new THREE.Color(0xdc2626);
const RIB_CHANT = new THREE.Color(0xff2a2a);
const RIB_STUNNED = new THREE.Color(0x38bdf8);
const RIB_HIT = new THREE.Color(0xfef08a);
const RIB_DEAD = new THREE.Color(0x1e293b);

const EYE_NORMAL = new THREE.Color(0xffffff);
const EYE_STUNNED = new THREE.Color(0x7dd3fc);
const EYE_CHANT = new THREE.Color(0xffb4a2);
const EYE_DEAD = new THREE.Color(0x334155);

const HP_KEY_FULL = new THREE.Color(0xef4444);
const HP_KEY_LOW = new THREE.Color(0xf59e0b);
const HP_KEY_STUNNED = new THREE.Color(0x38bdf8);
const HP_KEY_HIT = new THREE.Color(0xfef08a);

function createKeyBladeShape(length: number, width: number, teethCount: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = width * 0.5;
  s.moveTo(-hw, 0);
  s.lineTo(-hw, -length);
  s.lineTo(hw, -length);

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

function prepPart(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  geo.dispose();
  return g;
}

function buildKeyLegGeometries(mirrorSign: number): {
  brass: THREE.BufferGeometry;
  iron: THREE.BufferGeometry;
} {
  const bow = new THREE.TorusGeometry(0.11, 0.035, 8, 16);
  bow.rotateY(Math.PI / 2);

  const legShape = createKeyBladeShape(0.88, 0.09, 3);
  const legBlade = new THREE.ExtrudeGeometry(legShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  legBlade.translate(0, 0, -0.035);
  if (mirrorSign < 0) {
    legBlade.rotateY(Math.PI);
  }

  const brass = mergeGeometries([prepPart(bow), prepPart(legBlade)], false);

  const collar = new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10);
  collar.translate(0, -0.45, 0);

  const foot = new THREE.BoxGeometry(0.16, 0.06, 0.24);
  foot.translate(mirrorSign * 0.04, -0.89, 0.06);

  const iron = mergeGeometries([prepPart(collar), prepPart(foot)], false);
  return { brass, iron };
}

export class InstancedKeyAlienManager {
  public readonly count: number;
  private group = new THREE.Group();

  private shadowMesh: THREE.InstancedMesh;
  private torsoBrassMesh: THREE.InstancedMesh;
  private torsoIronMesh: THREE.InstancedMesh;
  private bioRibsMesh: THREE.InstancedMesh;
  private leftLegBrassMesh: THREE.InstancedMesh;
  private leftLegIronMesh: THREE.InstancedMesh;
  private rightLegBrassMesh: THREE.InstancedMesh;
  private rightLegIronMesh: THREE.InstancedMesh;
  private leftArmMesh: THREE.InstancedMesh;
  private rightArmMesh: THREE.InstancedMesh;
  private headBrassMesh: THREE.InstancedMesh;
  private headIronMesh: THREE.InstancedMesh;
  private eyeMesh: THREE.InstancedMesh;
  private acousticRingMesh: THREE.InstancedMesh;
  private hpBgMesh: THREE.InstancedMesh;
  private hpFillMesh: THREE.InstancedMesh;

  private allMeshes: THREE.InstancedMesh[] = [];

  constructor(
    scene: THREE.Scene,
    count: number,
    eyeTexture: THREE.Texture,
    shadowTexture: THREE.CanvasTexture
  ) {
    this.count = count;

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
      color: 0xffffff,
      emissive: 0x991b1b,
      emissiveIntensity: 1.35,
      roughness: 0.35,
      metalness: 0.2,
    });

    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: eyeTexture,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.35,
    });

    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 1. Contact shadow
    const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    this.shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, count);

    // 2. Torso brass shaft
    const torsoGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.68, 10);
    torsoGeo.translate(0, 1.34, 0);
    this.torsoBrassMesh = new THREE.InstancedMesh(torsoGeo, brassMat, count);

    // 3. Pelvis + Shoulders iron
    const pelvisGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.18, 8);
    pelvisGeo.translate(0, 0.96, 0);
    const shouldersGeo = new THREE.BoxGeometry(0.76, 0.12, 0.18);
    shouldersGeo.translate(0, 1.62, 0);
    const torsoIronGeo = mergeGeometries([prepPart(pelvisGeo), prepPart(shouldersGeo)], false);
    this.torsoIronMesh = new THREE.InstancedMesh(torsoIronGeo, darkIronMat, count);

    // 4. Bio-vein core ribs
    const ribParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.TorusGeometry(0.14, 0.022, 6, 14);
      rib.rotateX(Math.PI / 2);
      rib.translate(0, 1.18 + i * 0.14, 0);
      ribParts.push(prepPart(rib));
    }
    this.bioRibsMesh = new THREE.InstancedMesh(mergeGeometries(ribParts, false), bioGlowMat, count);

    // 5. Key Legs
    const leftLegGeos = buildKeyLegGeometries(-1);
    this.leftLegBrassMesh = new THREE.InstancedMesh(leftLegGeos.brass, brassMat, count);
    this.leftLegIronMesh = new THREE.InstancedMesh(leftLegGeos.iron, darkIronMat, count);

    const rightLegGeos = buildKeyLegGeometries(1);
    this.rightLegBrassMesh = new THREE.InstancedMesh(rightLegGeos.brass, brassMat, count);
    this.rightLegIronMesh = new THREE.InstancedMesh(rightLegGeos.iron, darkIronMat, count);

    // 6. Key-Claw Arms
    const armShape = createKeyBladeShape(0.66, 0.07, 2);
    const leftArmGeo = new THREE.ExtrudeGeometry(armShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    leftArmGeo.translate(0, 0, -0.025);
    leftArmGeo.rotateY(Math.PI / 2);
    this.leftArmMesh = new THREE.InstancedMesh(leftArmGeo, brassMat, count);

    const rightArmGeo = new THREE.ExtrudeGeometry(armShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    rightArmGeo.translate(0, 0, -0.025);
    rightArmGeo.rotateY(-Math.PI / 2);
    this.rightArmMesh = new THREE.InstancedMesh(rightArmGeo, brassMat, count);

    // 7. Key Head (Brass Bow + Crown, Iron Neck + Ears)
    const headBowGeo = new THREE.TorusGeometry(0.32, 0.065, 10, 24);
    headBowGeo.translate(0, 0.42, 0);

    const crownGeo = new THREE.ExtrudeGeometry(createKeyBladeShape(0.42, 0.1, 3), {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 1,
    });
    crownGeo.translate(0, 0, -0.035);
    crownGeo.rotateZ(Math.PI);
    crownGeo.translate(0, 0.72, 0);

    const headBrassGeo = mergeGeometries([prepPart(headBowGeo), prepPart(crownGeo)], false);
    this.headBrassMesh = new THREE.InstancedMesh(headBrassGeo, brassMat, count);

    const neckGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.18, 8);
    neckGeo.translate(0, 0.06, 0);
    const earLGeo = new THREE.TorusGeometry(0.11, 0.035, 8, 14);
    earLGeo.translate(-0.34, 0.42, 0);
    const earRGeo = new THREE.TorusGeometry(0.11, 0.035, 8, 14);
    earRGeo.translate(0.34, 0.42, 0);
    const headIronGeo = mergeGeometries(
      [prepPart(neckGeo), prepPart(earLGeo), prepPart(earRGeo)],
      false
    );
    this.headIronMesh = new THREE.InstancedMesh(headIronGeo, darkIronMat, count);

    // 8. Giant Eye (iris centered on +Z)
    const eyeGeo = new THREE.SphereGeometry(0.24, 16, 16);
    eyeGeo.rotateY(-Math.PI / 2);
    this.eyeMesh = new THREE.InstancedMesh(eyeGeo, eyeMat, count);

    // 9. Acoustic Chant Ring
    const ringGeo = new THREE.RingGeometry(0.35, 0.48, 24);
    this.acousticRingMesh = new THREE.InstancedMesh(ringGeo, ringMat, count);

    // 10. Floating Billboard Health Bar (Bg + Fill)
    const hpBgMat = new THREE.MeshBasicMaterial({
      color: 0x090d16,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const hpFillMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.hpBgMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.86, 0.09), hpBgMat, count);
    this.hpFillMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.8, 0.056), hpFillMat, count);

    this.allMeshes = [
      this.shadowMesh,
      this.torsoBrassMesh,
      this.torsoIronMesh,
      this.bioRibsMesh,
      this.leftLegBrassMesh,
      this.leftLegIronMesh,
      this.rightLegBrassMesh,
      this.rightLegIronMesh,
      this.leftArmMesh,
      this.rightArmMesh,
      this.headBrassMesh,
      this.headIronMesh,
      this.eyeMesh,
      this.acousticRingMesh,
      this.hpBgMesh,
      this.hpFillMesh,
    ];

    this.allMeshes.forEach((m) => {
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow =
        m !== this.shadowMesh &&
        m !== this.acousticRingMesh &&
        m !== this.hpBgMesh &&
        m !== this.hpFillMesh;
      this.group.add(m);
    });

    for (let i = 0; i < count; i++) {
      this.bioRibsMesh.setColorAt(i, RIB_NORMAL);
      this.eyeMesh.setColorAt(i, EYE_NORMAL);
      this.hpFillMesh.setColorAt(i, HP_KEY_FULL);
      this.setHidden(i);
    }
    this.commitMatrices();
    scene.add(this.group);
  }

  public setHidden(index: number) {
    _pos.set(0, -50, 0);
    _rootQuat.identity();
    _scale.set(0.0001, 0.0001, 0.0001);
    _mat4.compose(_pos, _rootQuat, _scale);
    for (let m = 0; m < this.allMeshes.length; m++) {
      this.allMeshes[m].setMatrixAt(index, _mat4);
    }
  }

  public updateInstance(
    index: number,
    worldPos: THREE.Vector3,
    yaw: number,
    time: number,
    speed: number,
    lookTarget: THREE.Vector3,
    stunned: boolean,
    chanting: boolean,
    stabbingProgress: number | null,
    hidden = false,
    deathProgress: number | null = null,
    hitFlash = false,
    hpRatio = 1,
    cameraYaw = 0
  ) {
    if (hidden) {
      this.setHidden(index);
      return;
    }

    _rootQuat.setFromAxisAngle(_up, yaw);
    _scale.set(1, 1, 1);

    const isDead = deathProgress !== null;
    let bodyY = 0;
    let bodyPitchX = 0;
    let leftLegRotX = 0;
    let rightLegRotX = 0;
    let leftArmRotX = 0;
    let rightArmRotX = 0;
    let leftArmRotZ = 0;
    let rightArmRotZ = 0;
    let headRotZ = 0;

    if (isDead) {
      const p = Math.min(1, Math.max(0, deathProgress));
      // Accelerating backward topple onto the floor, then metallic bounce & settle
      const fallT = Math.min(1, p / 0.58);
      const fallEase = fallT * fallT;
      const bounce =
        p > 0.58 && p < 0.86 ? Math.sin(((p - 0.58) / 0.28) * Math.PI) * 0.14 : 0;

      bodyPitchX = -fallEase * (Math.PI / 2 - 0.04) + bounce;
      bodyY = fallEase * 0.17 + bounce * 0.45;

      // Legs kick violently during fall, then relax flat
      const flailFade = 1 - Math.min(1, Math.max(0, (p - 0.55) / 0.35));
      leftLegRotX = Math.sin(p * 18) * 0.45 * flailFade + 0.14 * fallEase;
      rightLegRotX = -Math.sin(p * 18) * 0.45 * flailFade - 0.08 * fallEase;

      // Key-claw arms fling upward & splay wide outward as it crashes back
      const armFling = Math.sin(Math.min(1, p / 0.45) * Math.PI);
      leftArmRotX = THREE.MathUtils.lerp(-0.6, -2.2, armFling) + 0.35 * fallEase;
      rightArmRotX = THREE.MathUtils.lerp(-0.6, -1.9, armFling) + 0.25 * fallEase;
      leftArmRotZ = 0.52 * fallEase;
      rightArmRotZ = -0.52 * fallEase;
      headRotZ = 0.42 * fallEase + Math.sin(p * 24) * 0.18 * flailFade;

      // Elongate shadow slightly along fallen body
      _localOffset.set(0, 0, -0.75 * fallEase).applyQuaternion(_rootQuat);
      _pos.set(worldPos.x + _localOffset.x, 0.02, worldPos.z + _localOffset.z);
      _euler.set(-Math.PI / 2, yaw, 0, 'YXZ');
      _partQuat.setFromEuler(_euler);
      _scale.set(1.15, 1.45 * fallEase + (1 - fallEase), 1);
      _mat4.compose(_pos, _partQuat, _scale);
      this.shadowMesh.setMatrixAt(index, _mat4);
      _scale.set(1, 1, 1);
    } else {
      // Contact shadow on floor
      _pos.set(worldPos.x, 0.02, worldPos.z);
      _euler.set(-Math.PI / 2, yaw, 0, 'YXZ');
      _partQuat.setFromEuler(_euler);
      _mat4.compose(_pos, _partQuat, _scale);
      this.shadowMesh.setMatrixAt(index, _mat4);

      const strideFreq = stunned ? 1.5 : 4.5 + speed * 1.4;
      const strideAmp = stunned ? 0.08 : Math.min(0.65, speed * 0.18);

      leftLegRotX = Math.sin(time * strideFreq) * strideAmp;
      rightLegRotX = -Math.sin(time * strideFreq) * strideAmp;

      leftArmRotX = -0.65 + Math.cos(time * strideFreq) * (strideAmp * 0.6);
      rightArmRotX = -0.65 - Math.cos(time * strideFreq) * (strideAmp * 0.6);
      if (stabbingProgress !== null) {
        leftArmRotX = -1.35;
        rightArmRotX =
          stabbingProgress < 0.4
            ? THREE.MathUtils.lerp(-2.5, -1.2, stabbingProgress / 0.4)
            : THREE.MathUtils.lerp(-1.2, -0.7, (stabbingProgress - 0.4) / 0.6);
      }

      bodyY = Math.abs(Math.sin(time * strideFreq)) * 0.05;
      headRotZ =
        (stunned ? Math.sin(time * 18) * 0.25 : Math.sin(time * 2.1) * 0.14) +
        (hitFlash ? 0.24 : 0);
    }

    // Body group transform (torso, iron frame, ribs)
    _bodyPos.set(worldPos.x, worldPos.y + bodyY, worldPos.z);
    _partQuat.setFromAxisAngle(_axisX, bodyPitchX);
    _bodyQuat.copy(_rootQuat).multiply(_partQuat);
    _mat4.compose(_bodyPos, _bodyQuat, _scale);
    this.torsoBrassMesh.setMatrixAt(index, _mat4);
    this.torsoIronMesh.setMatrixAt(index, _mat4);
    this.bioRibsMesh.setMatrixAt(index, _mat4);

    // Left Leg (-0.22, 0.92, 0)
    _localOffset.set(-0.22, 0.92, 0).applyQuaternion(_bodyQuat);
    _pos.copy(_bodyPos).add(_localOffset);
    _partQuat.setFromAxisAngle(_axisX, leftLegRotX);
    _worldQuat.copy(_bodyQuat).multiply(_partQuat);
    _mat4.compose(_pos, _worldQuat, _scale);
    this.leftLegBrassMesh.setMatrixAt(index, _mat4);
    this.leftLegIronMesh.setMatrixAt(index, _mat4);

    // Right Leg (+0.22, 0.92, 0)
    _localOffset.set(0.22, 0.92, 0).applyQuaternion(_bodyQuat);
    _pos.copy(_bodyPos).add(_localOffset);
    _partQuat.setFromAxisAngle(_axisX, rightLegRotX);
    _worldQuat.copy(_bodyQuat).multiply(_partQuat);
    _mat4.compose(_pos, _worldQuat, _scale);
    this.rightLegBrassMesh.setMatrixAt(index, _mat4);
    this.rightLegIronMesh.setMatrixAt(index, _mat4);

    // Left Arm (-0.38, 1.60, 0)
    _localOffset.set(-0.38, 1.6, 0).applyQuaternion(_bodyQuat);
    _pos.copy(_bodyPos).add(_localOffset);
    _euler.set(leftArmRotX, 0, leftArmRotZ, 'YXZ');
    _partQuat.setFromEuler(_euler);
    _worldQuat.copy(_bodyQuat).multiply(_partQuat);
    _mat4.compose(_pos, _worldQuat, _scale);
    this.leftArmMesh.setMatrixAt(index, _mat4);

    // Right Arm (+0.38, 1.60, 0)
    _localOffset.set(0.38, 1.6, 0).applyQuaternion(_bodyQuat);
    _pos.copy(_bodyPos).add(_localOffset);
    _euler.set(rightArmRotX, 0, rightArmRotZ, 'YXZ');
    _partQuat.setFromEuler(_euler);
    _worldQuat.copy(_bodyQuat).multiply(_partQuat);
    _mat4.compose(_pos, _worldQuat, _scale);
    this.rightArmMesh.setMatrixAt(index, _mat4);

    // Head (0, 1.72, 0) with eerie tilt
    _localOffset.set(0, 1.72, 0).applyQuaternion(_bodyQuat);
    _headPos.copy(_bodyPos).add(_localOffset);
    _euler.set(0, 0, headRotZ);
    _partQuat.setFromEuler(_euler);
    _headQuat.copy(_bodyQuat).multiply(_partQuat);
    _mat4.compose(_headPos, _headQuat, _scale);
    this.headBrassMesh.setMatrixAt(index, _mat4);
    this.headIronMesh.setMatrixAt(index, _mat4);

    // Giant Eye inside Bow (tracks player when alive; stares lifelessly upward when dead)
    _localOffset.set(0, 0.42, 0.02).applyQuaternion(_headQuat);
    _eyePos.copy(_headPos).add(_localOffset);
    if (isDead) {
      _mat4.compose(_eyePos, _headQuat, _scale);
    } else {
      _mat4.lookAt(lookTarget, _eyePos, _up);
      _eyeQuat.setFromRotationMatrix(_mat4);
      _mat4.compose(_eyePos, _eyeQuat, _scale);
    }
    this.eyeMesh.setMatrixAt(index, _mat4);

    // Acoustic Chant Ring (only when alive & chanting)
    if (chanting && !isDead) {
      const ringPhase = (time * 1.6) % 1;
      const ringScale = 1 + ringPhase * 9;
      _pos.set(worldPos.x, 1.2, worldPos.z);
      _euler.set(-Math.PI / 2, 0, 0);
      _partQuat.setFromEuler(_euler);
      _scale.set(ringScale, ringScale, ringScale);
      _mat4.compose(_pos, _partQuat, _scale);
    } else {
      _pos.set(worldPos.x, 1.2, worldPos.z);
      _partQuat.identity();
      _scale.set(0.0001, 0.0001, 0.0001);
      _mat4.compose(_pos, _partQuat, _scale);
    }
    this.acousticRingMesh.setMatrixAt(index, _mat4);

    // Visual state colors (hit flash -> dead -> stunned -> chanting -> normal)
    this.bioRibsMesh.setColorAt(
      index,
      hitFlash
        ? RIB_HIT
        : isDead
          ? RIB_DEAD
          : stunned
            ? RIB_STUNNED
            : chanting
              ? RIB_CHANT
              : RIB_NORMAL
    );
    this.eyeMesh.setColorAt(
      index,
      isDead ? EYE_DEAD : stunned ? EYE_STUNNED : chanting ? EYE_CHANT : EYE_NORMAL
    );

    // Floating Billboard Health Bar (hidden when dead)
    if (isDead) {
      _pos.set(worldPos.x, -50, worldPos.z);
      _partQuat.identity();
      _scale.set(0.0001, 0.0001, 0.0001);
      _mat4.compose(_pos, _partQuat, _scale);
      this.hpBgMesh.setMatrixAt(index, _mat4);
      this.hpFillMesh.setMatrixAt(index, _mat4);
    } else {
      const clampedHp = Math.max(0, Math.min(1, hpRatio));
      const barY = worldPos.y + 2.95;
      _partQuat.setFromAxisAngle(_up, cameraYaw);
      _scale.set(1, 1, 1);
      _pos.set(worldPos.x, barY, worldPos.z);
      _mat4.compose(_pos, _partQuat, _scale);
      this.hpBgMesh.setMatrixAt(index, _mat4);

      const cosCam = Math.cos(cameraYaw);
      const sinCam = Math.sin(cameraYaw);
      const leftShift = -(1 - clampedHp) * 0.4;
      _pos.set(
        worldPos.x + cosCam * leftShift + sinCam * 0.012,
        barY,
        worldPos.z - sinCam * leftShift + cosCam * 0.012
      );
      _scale.set(Math.max(0.001, clampedHp), 1, 1);
      _mat4.compose(_pos, _partQuat, _scale);
      this.hpFillMesh.setMatrixAt(index, _mat4);

      this.hpFillMesh.setColorAt(
        index,
        hitFlash
          ? HP_KEY_HIT
          : stunned
            ? HP_KEY_STUNNED
            : clampedHp <= 0.35
              ? HP_KEY_LOW
              : HP_KEY_FULL
      );
    }
  }

  public commitMatrices() {
    for (let m = 0; m < this.allMeshes.length; m++) {
      this.allMeshes[m].instanceMatrix.needsUpdate = true;
    }
    if (this.bioRibsMesh.instanceColor) this.bioRibsMesh.instanceColor.needsUpdate = true;
    if (this.eyeMesh.instanceColor) this.eyeMesh.instanceColor.needsUpdate = true;
    if (this.hpFillMesh.instanceColor) this.hpFillMesh.instanceColor.needsUpdate = true;
  }

  public dispose() {
    this.allMeshes.forEach((m) => {
      m.geometry.dispose();
      if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
      else m.material.dispose();
    });
    this.group.parent?.remove(this.group);
  }
}
