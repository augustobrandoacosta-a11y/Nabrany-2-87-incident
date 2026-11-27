import * as THREE from 'three';

export type BubbleVariant = 'CREW' | 'POSSESSED' | 'KEY';

interface BubbleSlot {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  trackPos: THREE.Vector3 | null;
  heightOffset: number;
  life: number;
  maxLife: number;
  aspect: number;
}

function wrapBubbleLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= 2) break;
    }
  }
  if (current && lines.length < 2) {
    lines.push(current);
  }
  if (lines.length === 2 && words.join(' ').length > lines.join(' ').length + 2) {
    lines[1] = lines[1].replace(/[.,!?\s]*$/, '') + '...';
  }
  return lines.length > 0 ? lines : ['...'];
}

export class ChatBubblePool {
  private slots: BubbleSlot[] = [];
  private group = new THREE.Group();

  constructor(scene: THREE.Scene, poolSize = 8) {
    for (let i = 0; i < poolSize; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 176;
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;

      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      this.group.add(sprite);

      this.slots.push({
        sprite,
        canvas,
        ctx,
        texture,
        material,
        trackPos: null,
        heightOffset: 2.55,
        life: 0,
        maxLife: 3.8,
        aspect: canvas.width / canvas.height,
      });
    }
    scene.add(this.group);
  }

  public showBubble(
    text: string,
    trackPos: THREE.Vector3,
    heightOffset = 2.55,
    variant: BubbleVariant = 'CREW',
    duration = 3.8
  ) {
    // Reuse an existing slot for the same tracked position, or pick idle / oldest slot
    let slot = this.slots.find((s) => s.life > 0 && s.trackPos === trackPos);
    if (!slot) {
      slot =
        this.slots.find((s) => s.life <= 0) ??
        this.slots.reduce((oldest, curr) => (curr.life < oldest.life ? curr : oldest));
    }

    const { canvas, ctx } = slot;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const lines = wrapBubbleLines(ctx, text, 420);

    let maxLineW = 0;
    for (let i = 0; i < lines.length; i++) {
      maxLineW = Math.max(maxLineW, ctx.measureText(lines[i]).width);
    }

    const padX = 28;
    const padY = 18;
    const lineH = 34;
    const boxW = Math.min(488, Math.max(120, maxLineW + padX * 2));
    const boxH = lines.length * lineH + padY * 2;
    const boxX = (canvas.width - boxW) * 0.5;
    const tailH = 22;
    const boxY = canvas.height - tailH - boxH - 4;
    const r = 20;

    // Bubble fill & border (Roblox white BubbleChat for crew, dark crimson for hostile/possessed)
    const isHostile = variant === 'POSSESSED' || variant === 'KEY';
    ctx.fillStyle = isHostile ? 'rgba(30, 10, 14, 0.96)' : 'rgba(255, 255, 255, 0.97)';
    ctx.strokeStyle = isHostile ? 'rgba(248, 113, 113, 0.95)' : 'rgba(203, 213, 225, 0.95)';
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(boxX + r, boxY);
    ctx.lineTo(boxX + boxW - r, boxY);
    ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
    ctx.lineTo(boxX + boxW, boxY + boxH - r);
    ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
    // Bottom-center Roblox bubble tail
    const midX = canvas.width * 0.5;
    ctx.lineTo(midX + 14, boxY + boxH);
    ctx.lineTo(midX, boxY + boxH + tailH);
    ctx.lineTo(midX - 14, boxY + boxH);
    ctx.lineTo(boxX + r, boxY + boxH);
    ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
    ctx.lineTo(boxX, boxY + r);
    ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
    ctx.closePath();

    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isHostile ? '#fecaca' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const firstLineY = boxY + padY + lineH * 0.5;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], midX, firstLineY + i * lineH);
    }

    slot.texture.needsUpdate = true;
    slot.trackPos = trackPos;
    slot.heightOffset = heightOffset;
    slot.life = duration;
    slot.maxLife = duration;
    slot.material.opacity = 1;
    slot.sprite.visible = true;
    slot.sprite.position.set(trackPos.x, trackPos.y + heightOffset, trackPos.z);
  }

  public update(dt: number) {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (slot.life <= 0) continue;

      slot.life -= dt;
      if (slot.life <= 0 || !slot.trackPos) {
        slot.life = 0;
        slot.sprite.visible = false;
        slot.trackPos = null;
        continue;
      }

      const elapsed = slot.maxLife - slot.life;
      const pop = elapsed < 0.14 ? 0.55 + (elapsed / 0.14) * 0.45 : 1;
      const baseW = 2.35 * pop;
      const baseH = (2.35 / slot.aspect) * pop;
      slot.sprite.scale.set(baseW, baseH, 1);
      slot.sprite.position.set(
        slot.trackPos.x,
        slot.trackPos.y + slot.heightOffset + Math.sin(elapsed * 2.5) * 0.03,
        slot.trackPos.z
      );

      slot.material.opacity = slot.life < 0.45 ? Math.max(0, slot.life / 0.45) : 1;
    }
  }

  public clearAll() {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].life = 0;
      this.slots[i].sprite.visible = false;
      this.slots[i].trackPos = null;
    }
  }

  public dispose() {
    this.clearAll();
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].texture.dispose();
      this.slots[i].material.dispose();
    }
    this.group.parent?.remove(this.group);
  }
}
