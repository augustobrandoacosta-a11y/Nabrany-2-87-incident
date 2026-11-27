import * as THREE from 'three';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

import { CrewStatus } from '../types';

const SUIT_COLORS = [0x0284c7, 0xd97706, 0x059669, 0x475569, 0x0ea5e9];
const VISOR_ALIVE = new THREE.Color(0x38bdf8);
const VISOR_POSSESSED = new THREE.Color(0xff2a2a);
const VISOR_DEAD = new THREE.Color(0x0f172a);
const TORSO_POSSESSED = new THREE.Color(0x7f1d1d);
const TORSO_DEAD = new THREE.Color(0x2d1115);

const HP_CREW_HIGH = new THREE.Color(0x10b981);
const HP_CREW_MID = new THREE.Color(0xf59e0b);
const HP_CREW_LOW = new THREE.Color(0xef4444);
const HP_CREW_POSSESSED = new THREE.Color(0xd946ef);

export class InstancedCrewManager {
  public readonly count: number;
  private group = new THREE.Group();

  private torsoMesh: THREE.InstancedMesh;
  private packMesh: THREE.InstancedMesh;
  private helmetMesh: THREE.InstancedMesh;
  private visorMesh: THREE.InstancedMesh;
  private leftLegMesh: THREE.InstancedMesh;
  private rightLegMesh: THREE.InstancedMesh;
  private keyCrestMesh: THREE.InstancedMesh;
  private gatlingBodyMesh: THREE.InstancedMesh;
  private gatlingBarrelMesh: THREE.InstancedMesh;
  private hpBgMesh: THREE.InstancedMesh;
  private hpFillMesh: THREE.InstancedMesh;

  private suitColors: THREE.Color[] = [];

  constructor(scene: THREE.Scene, count: number) {
    this.count = count;

    const suitMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.18,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.68,
    });
    const visorMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    const crestMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xdc2626,
      emissiveIntensity: 1.4,
      metalness: 0.85,
      roughness: 0.2,
    });

    this.torsoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), suitMat, count);
    this.packMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.42, 0.14), trimMat, count);
    this.helmetMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.21, 12, 12), trimMat, count);
    this.visorMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.14, 0.12), visorMat, count);
    const legGeo = new THREE.CapsuleGeometry(0.1, 0.5, 4, 8);
    this.leftLegMesh = new THREE.InstancedMesh(legGeo, suitMat, count);
    this.rightLegMesh = new THREE.InstancedMesh(legGeo, suitMat, count);
    this.keyCrestMesh = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.15, 0.035, 8, 16),
      crestMat,
      count
    );
    const gunBodyMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      metalness: 0.72,
      roughness: 0.32,
    });
    const gunBarrelMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.9,
      roughness: 0.22,
    });
    this.gatlingBodyMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.42),
      gunBodyMat,
      count
    );
    const gunBarrelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.65, 8);
    gunBarrelGeo.rotateX(Math.PI / 2);
    this.gatlingBarrelMesh = new THREE.InstancedMesh(gunBarrelGeo, gunBarrelMat, count);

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
    this.hpBgMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.72, 0.08), hpBgMat, count);
    this.hpFillMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.66, 0.05), hpFillMat, count);

    const allMeshes = [
      this.torsoMesh,
      this.packMesh,
      this.helmetMesh,
      this.visorMesh,
      this.leftLegMesh,
      this.rightLegMesh,
      this.keyCrestMesh,
      this.gatlingBodyMesh,
      this.gatlingBarrelMesh,
      this.hpBgMesh,
      this.hpFillMesh,
    ];

    allMeshes.forEach((m) => {
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = m !== this.hpBgMesh && m !== this.hpFillMesh;
      this.group.add(m);
    });

    for (let i = 0; i < count; i++) {
      const c = new THREE.Color(SUIT_COLORS[i % SUIT_COLORS.length]);
      this.suitColors.push(c);
      this.torsoMesh.setColorAt(i, c);
      this.leftLegMesh.setColorAt(i, c);
      this.rightLegMesh.setColorAt(i, c);
      this.visorMesh.setColorAt(i, VISOR_ALIVE);
      this.hpFillMesh.setColorAt(i, HP_CREW_HIGH);
    }

    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.leftLegMesh.instanceColor) this.leftLegMesh.instanceColor.needsUpdate = true;
    if (this.rightLegMesh.instanceColor) this.rightLegMesh.instanceColor.needsUpdate = true;
    if (this.visorMesh.instanceColor) this.visorMesh.instanceColor.needsUpdate = true;
    if (this.hpFillMesh.instanceColor) this.hpFillMesh.instanceColor.needsUpdate = true;

    scene.add(this.group);
  }

  public setStatusColor(index: number, status: CrewStatus) {
    if (status === 'POSSESSED') {
      this.visorMesh.setColorAt(index, VISOR_POSSESSED);
      this.torsoMesh.setColorAt(index, TORSO_POSSESSED);
      this.leftLegMesh.setColorAt(index, TORSO_POSSESSED);
      this.rightLegMesh.setColorAt(index, TORSO_POSSESSED);
    } else if (status === 'DEAD') {
      this.visorMesh.setColorAt(index, VISOR_DEAD);
      this.torsoMesh.setColorAt(index, TORSO_DEAD);
      this.leftLegMesh.setColorAt(index, TORSO_DEAD);
      this.rightLegMesh.setColorAt(index, TORSO_DEAD);
    } else {
      this.visorMesh.setColorAt(index, VISOR_ALIVE);
      this.torsoMesh.setColorAt(index, this.suitColors[index]);
      this.leftLegMesh.setColorAt(index, this.suitColors[index]);
      this.rightLegMesh.setColorAt(index, this.suitColors[index]);
    }
    if (this.visorMesh.instanceColor) this.visorMesh.instanceColor.needsUpdate = true;
    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.leftLegMesh.instanceColor) this.leftLegMesh.instanceColor.needsUpdate = true;
    if (this.rightLegMesh.instanceColor) this.rightLegMesh.instanceColor.needsUpdate = true;
  }

  public setPossessedColor(index: number, possessed: boolean) {
    this.setStatusColor(index, possessed ? 'POSSESSED' : 'ALIVE');
  }

  public resetAllColors() {
    for (let i = 0; i < this.count; i++) {
      this.visorMesh.setColorAt(i, VISOR_ALIVE);
      this.torsoMesh.setColorAt(i, this.suitColors[i]);
      this.leftLegMesh.setColorAt(i, this.suitColors[i]);
      this.rightLegMesh.setColorAt(i, this.suitColors[i]);
    }
    if (this.visorMesh.instanceColor) this.visorMesh.instanceColor.needsUpdate = true;
    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.leftLegMesh.instanceColor) this.leftLegMesh.instanceColor.needsUpdate = true;
    if (this.rightLegMesh.instanceColor) this.rightLegMesh.instanceColor.needsUpdate = true;
  }

  public updateInstance(
    index: number,
    worldPos: THREE.Vector3,
    yaw: number,
    time: number,
    phaseOffset: number,
    moving: boolean,
    status: CrewStatus,
    hasGatling = false,
    hpRatio = 1,
    cameraYaw = 0
  ) {
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    if (status === 'DEAD') {
      // Fallen flat on the deck floor along yaw direction
      _scale.set(1, 1, 1);
      _euler.set(Math.PI / 2, yaw, 0, 'YXZ');
      _quat.setFromEuler(_euler);

      // Torso flat on floor
      _pos.set(worldPos.x, worldPos.y + 0.16, worldPos.z);
      _mat4.compose(_pos, _quat, _scale);
      this.torsoMesh.setMatrixAt(index, _mat4);

      // Backpack tucked under fallen torso
      _pos.set(worldPos.x, worldPos.y + 0.09, worldPos.z);
      _mat4.compose(_pos, _quat, _scale);
      this.packMesh.setMatrixAt(index, _mat4);

      // Helmet (+Z forward in yaw when tipped by +90 deg X)
      _pos.set(worldPos.x + sinY * 0.48, worldPos.y + 0.21, worldPos.z + cosY * 0.48);
      _mat4.compose(_pos, _quat, _scale);
      this.helmetMesh.setMatrixAt(index, _mat4);

      // Visor facing upward slightly
      _pos.set(worldPos.x + sinY * 0.5, worldPos.y + 0.34, worldPos.z + cosY * 0.5);
      _mat4.compose(_pos, _quat, _scale);
      this.visorMesh.setMatrixAt(index, _mat4);

      // Legs stretched behind torso (-Z in yaw)
      const legSpread = 0.14;
      _pos.set(
        worldPos.x - sinY * 0.55 - cosY * legSpread,
        worldPos.y + 0.12,
        worldPos.z - cosY * 0.55 + sinY * legSpread
      );
      _mat4.compose(_pos, _quat, _scale);
      this.leftLegMesh.setMatrixAt(index, _mat4);

      _pos.set(
        worldPos.x - sinY * 0.55 + cosY * legSpread,
        worldPos.y + 0.12,
        worldPos.z - cosY * 0.55 - sinY * legSpread
      );
      _mat4.compose(_pos, _quat, _scale);
      this.rightLegMesh.setMatrixAt(index, _mat4);

      // Hide spectral crest, Gatling gun, and floating health bar
      _pos.set(worldPos.x, worldPos.y + 0.1, worldPos.z);
      _scale.set(0.0001, 0.0001, 0.0001);
      _mat4.compose(_pos, _quat, _scale);
      this.keyCrestMesh.setMatrixAt(index, _mat4);
      this.gatlingBodyMesh.setMatrixAt(index, _mat4);
      this.gatlingBarrelMesh.setMatrixAt(index, _mat4);
      this.hpBgMesh.setMatrixAt(index, _mat4);
      this.hpFillMesh.setMatrixAt(index, _mat4);
      return;
    }

    const possessed = status === 'POSSESSED';

    // Torso
    _pos.set(worldPos.x, worldPos.y + 1.04, worldPos.z);
    _euler.set(0, yaw, 0);
    _quat.setFromEuler(_euler);
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    this.torsoMesh.setMatrixAt(index, _mat4);

    // Backpack (-Z in local space)
    _pos.set(worldPos.x - sinY * 0.19, worldPos.y + 1.06, worldPos.z - cosY * 0.19);
    _mat4.compose(_pos, _quat, _scale);
    this.packMesh.setMatrixAt(index, _mat4);

    // Helmet
    const headTilt = possessed ? Math.sin(time * 12 + phaseOffset) * 0.18 : 0;
    _pos.set(worldPos.x, worldPos.y + 1.54, worldPos.z);
    _euler.set(0, yaw, headTilt);
    _quat.setFromEuler(_euler);
    _mat4.compose(_pos, _quat, _scale);
    this.helmetMesh.setMatrixAt(index, _mat4);

    // Visor (+Z in local space)
    _pos.set(worldPos.x + sinY * 0.14, worldPos.y + 1.54, worldPos.z + cosY * 0.14);
    _mat4.compose(_pos, _quat, _scale);
    this.visorMesh.setMatrixAt(index, _mat4);

    // Legs stride
    const stride = moving
      ? Math.sin(time * (possessed ? 9.0 : 5.5) + phaseOffset) * 0.45
      : 0;
    const legOffset = 0.14;

    // Left leg (-X local)
    _pos.set(worldPos.x - cosY * legOffset, worldPos.y + 0.42, worldPos.z + sinY * legOffset);
    _euler.set(stride, yaw, 0, 'YXZ');
    _quat.setFromEuler(_euler);
    _mat4.compose(_pos, _quat, _scale);
    this.leftLegMesh.setMatrixAt(index, _mat4);

    // Right leg (+X local)
    _pos.set(worldPos.x + cosY * legOffset, worldPos.y + 0.42, worldPos.z - sinY * legOffset);
    _euler.set(-stride, yaw, 0, 'YXZ');
    _quat.setFromEuler(_euler);
    _mat4.compose(_pos, _quat, _scale);
    this.rightLegMesh.setMatrixAt(index, _mat4);

    // Spectral Key Crest (visible & spinning only if possessed)
    if (possessed) {
      _pos.set(worldPos.x, worldPos.y + 1.9, worldPos.z);
      _euler.set(0, time * 2.8 + phaseOffset, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
    } else {
      _pos.set(worldPos.x, worldPos.y + 1.9, worldPos.z);
      _scale.set(0.0001, 0.0001, 0.0001);
    }
    _mat4.compose(_pos, _quat, _scale);
    this.keyCrestMesh.setMatrixAt(index, _mat4);

    // Gatling Gun held forward by armed ALIVE crewmates
    if (hasGatling && !possessed) {
      _euler.set(0, yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _pos.set(
        worldPos.x + sinY * 0.36 + cosY * 0.18,
        worldPos.y + 0.94,
        worldPos.z + cosY * 0.36 - sinY * 0.18
      );
      _mat4.compose(_pos, _quat, _scale);
      this.gatlingBodyMesh.setMatrixAt(index, _mat4);

      _pos.set(
        worldPos.x + sinY * 0.72 + cosY * 0.18,
        worldPos.y + 0.94,
        worldPos.z + cosY * 0.72 - sinY * 0.18
      );
      _euler.set(0, yaw, time * 10 + phaseOffset, 'YXZ');
      _quat.setFromEuler(_euler);
      _mat4.compose(_pos, _quat, _scale);
      this.gatlingBarrelMesh.setMatrixAt(index, _mat4);
    } else {
      _pos.set(worldPos.x, worldPos.y + 0.5, worldPos.z);
      _scale.set(0.0001, 0.0001, 0.0001);
      _mat4.compose(_pos, _quat, _scale);
      this.gatlingBodyMesh.setMatrixAt(index, _mat4);
      this.gatlingBarrelMesh.setMatrixAt(index, _mat4);
    }

    // Floating Billboard Health Bar above Crewmate
    const clampedHp = Math.max(0, Math.min(1, hpRatio));
    const barY = worldPos.y + (possessed ? 2.25 : 2.02);
    _euler.set(0, cameraYaw, 0);
    _quat.setFromEuler(_euler);
    _scale.set(1, 1, 1);
    _pos.set(worldPos.x, barY, worldPos.z);
    _mat4.compose(_pos, _quat, _scale);
    this.hpBgMesh.setMatrixAt(index, _mat4);

    const cosCam = Math.cos(cameraYaw);
    const sinCam = Math.sin(cameraYaw);
    const leftShift = -(1 - clampedHp) * 0.33;
    _pos.set(
      worldPos.x + cosCam * leftShift + sinCam * 0.012,
      barY,
      worldPos.z - sinCam * leftShift + cosCam * 0.012
    );
    _scale.set(Math.max(0.001, clampedHp), 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    this.hpFillMesh.setMatrixAt(index, _mat4);

    this.hpFillMesh.setColorAt(
      index,
      possessed
        ? HP_CREW_POSSESSED
        : clampedHp > 0.55
          ? HP_CREW_HIGH
          : clampedHp > 0.25
            ? HP_CREW_MID
            : HP_CREW_LOW
    );
  }

  public commitMatrices() {
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.packMesh.instanceMatrix.needsUpdate = true;
    this.helmetMesh.instanceMatrix.needsUpdate = true;
    this.visorMesh.instanceMatrix.needsUpdate = true;
    this.leftLegMesh.instanceMatrix.needsUpdate = true;
    this.rightLegMesh.instanceMatrix.needsUpdate = true;
    this.keyCrestMesh.instanceMatrix.needsUpdate = true;
    this.gatlingBodyMesh.instanceMatrix.needsUpdate = true;
    this.gatlingBarrelMesh.instanceMatrix.needsUpdate = true;
    this.hpBgMesh.instanceMatrix.needsUpdate = true;
    this.hpFillMesh.instanceMatrix.needsUpdate = true;
    if (this.hpFillMesh.instanceColor) this.hpFillMesh.instanceColor.needsUpdate = true;
  }

  public dispose() {
    [
      this.torsoMesh,
      this.packMesh,
      this.helmetMesh,
      this.visorMesh,
      this.leftLegMesh,
      this.rightLegMesh,
      this.keyCrestMesh,
      this.gatlingBodyMesh,
      this.gatlingBarrelMesh,
      this.hpBgMesh,
      this.hpFillMesh,
    ].forEach((m) => {
      m.geometry.dispose();
      if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
      else m.material.dispose();
    });
    this.group.parent?.remove(this.group);
  }
}
