import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  renderer: THREE.WebGLRenderer,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;
  return tex;
}

export function createDeckFloorTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181e29';
  ctx.fillRect(0, 0, 512, 512);

  // Grating ribs
  ctx.strokeStyle = '#232c3b';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle tread plates
  ctx.fillStyle = '#202836';
  for (let x = 16; x < 512; x += 64) {
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(x, y, 32, 32);
      ctx.fillStyle = '#121720';
      ctx.fillRect(x + 6, y + 6, 20, 20);
      ctx.fillStyle = '#202836';
    }
  }

  // Rivets
  ctx.fillStyle = '#3b485e';
  for (let x = 8; x < 512; x += 64) {
    for (let y = 8; y < 512; y += 64) {
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeColorTexture(canvas, renderer, 12, 12);
}

export function createBulkheadTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#242c3a';
  ctx.fillRect(0, 0, 512, 512);

  // Upper & lower recessed panels
  ctx.fillStyle = '#1b222e';
  ctx.fillRect(24, 24, 464, 200);
  ctx.fillRect(24, 270, 464, 180);

  // Brushed panel highlights
  ctx.strokeStyle = '#3a465c';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 464, 200);
  ctx.strokeRect(24, 270, 464, 180);

  // Amber caution stripe at base
  ctx.fillStyle = '#151a22';
  ctx.fillRect(0, 468, 512, 44);
  ctx.fillStyle = '#d97706';
  for (let x = -40; x < 560; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + 22, 512);
    ctx.lineTo(x + 44, 472);
    ctx.lineTo(x + 22, 472);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeColorTexture(canvas, renderer, 3, 1);
}

export function createPlanetTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#1e162e');
  grad.addColorStop(0.28, '#4a2b33');
  grad.addColorStop(0.5, '#8c4c27');
  grad.addColorStop(0.72, '#3d2130');
  grad.addColorStop(1, '#151024');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Swirling atmospheric bands & toxic amber storms
  for (let i = 0; i < 65; i++) {
    const y = Math.random() * 512;
    const h = 4 + Math.random() * 18;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(245, 158, 11, 0.14)'
        : i % 3 === 1
          ? 'rgba(14, 165, 233, 0.1)'
          : 'rgba(15, 10, 22, 0.28)';
    ctx.fillRect(0, y, 1024, h);
  }

  // Impact craters & glowing fissures
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 1024;
    const y = 60 + Math.random() * 392;
    const r = 6 + Math.random() * 24;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 12, 18, 0.45)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, renderer, 1, 1);
}

export function createKeyEyeTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Pale bone sclera with veins
  ctx.fillStyle = '#e7dfd3';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(185, 28, 28, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(ang) * 124, 128 + Math.sin(ang) * 124);
    ctx.quadraticCurveTo(
      128 + Math.cos(ang + 0.15) * 85,
      128 + Math.sin(ang + 0.15) * 85,
      128 + Math.cos(ang) * 58,
      128 + Math.sin(ang) * 58
    );
    ctx.stroke();
  }

  // Glowing amber-crimson iris
  const irisGrad = ctx.createRadialGradient(128, 128, 18, 128, 128, 66);
  irisGrad.addColorStop(0, '#fef08a');
  irisGrad.addColorStop(0.35, '#f59e0b');
  irisGrad.addColorStop(0.75, '#b91c1c');
  irisGrad.addColorStop(1, '#3b0712');
  ctx.beginPath();
  ctx.arc(128, 128, 66, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Vertical slit pupil
  ctx.beginPath();
  ctx.ellipse(128, 128, 13, 44, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#050507';
  ctx.fill();

  // Specular glint
  ctx.beginPath();
  ctx.arc(108, 104, 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();

  return finalizeColorTexture(canvas, renderer, 1, 1);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.3)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CctvScreenUpdater {
  texture: THREE.CanvasTexture;
  update: (time: number, alertActive: boolean, possessionMessage: string | null) => void;
}

export function createCctvMonitorTexture(renderer: THREE.WebGLRenderer): CctvScreenUpdater {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const update = (time: number, alertActive: boolean, possessionMessage: string | null) => {
    ctx.fillStyle = '#06110e';
    ctx.fillRect(0, 0, 512, 288);

    // Grainy corridor feed background
    ctx.fillStyle = '#0c1f1a';
    ctx.beginPath();
    ctx.moveTo(0, 288);
    ctx.lineTo(170, 130);
    ctx.lineTo(342, 130);
    ctx.lineTo(512, 288);
    ctx.closePath();
    ctx.fill();

    // Corridor ceiling & side bulkheads
    ctx.strokeStyle = alertActive ? '#ef4444' : '#10b981';
    ctx.lineWidth = 2;
    ctx.strokeRect(170, 55, 172, 120);

    // Draw silhouetted Key Alien on feed
    const sway = Math.sin(time * 2.4) * 14;
    const cx = 256 + sway;
    const cy = 128;

    // Key Head Bow
    ctx.strokeStyle = alertActive ? '#fbbf24' : '#34d399';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy - 30, 22, 0, Math.PI * 2);
    ctx.stroke();

    // Eye inside key head
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx, cy - 30, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.fillRect(cx - 2, cy - 36, 4, 12);

    // Key shaft body
    ctx.fillStyle = alertActive ? '#f59e0b' : '#10b981';
    ctx.fillRect(cx - 5, cy - 8, 10, 40);

    // Two key-shaped legs with teeth
    ctx.fillRect(cx - 16, cy + 30, 8, 34);
    ctx.fillRect(cx - 24, cy + 44, 10, 5);
    ctx.fillRect(cx - 24, cy + 54, 10, 5);

    ctx.fillRect(cx + 8, cy + 30, 8, 34);
    ctx.fillRect(cx + 14, cy + 44, 10, 5);
    ctx.fillRect(cx + 14, cy + 54, 10, 5);

    // Scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    for (let y = 0; y < 288; y += 4) {
      ctx.fillRect(0, y, 512, 2);
    }

    // HUD labels
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = alertActive ? '#f87171' : '#34d399';
    ctx.fillText('CAM-04 // LOWER AIRLOCK BREACH', 18, 28);
    ctx.fillText(alertActive ? 'HOSTILE KEY ENTITY DETECTED' : 'MONITORING SECTOR 2-78', 18, 268);

    if (possessionMessage) {
      ctx.fillStyle = 'rgba(127, 29, 29, 0.85)';
      ctx.fillRect(80, 200, 352, 34);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 18px monospace';
      ctx.fillText(possessionMessage, 105, 223);
    }

    texture.needsUpdate = true;
  };

  return { texture, update };
}
