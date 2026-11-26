import React, { useLayoutEffect, useRef } from 'react';

interface DeceasedPhotoProps {
  personIndex: number;
  name: string;
  suitColor: string;
  className?: string;
}

const SKIN_TONES = ['#f3d2b8', '#e5b895', '#c8926b', '#9e6744', '#6d442d', '#f0c4a0'];
const HAIR_COLORS = ['#1e1b18', '#3f2a1d', '#6b4423', '#9a6b38', '#334155', '#111827'];

function drawDeceasedPortrait(
  canvas: HTMLCanvasElement,
  personIndex: number,
  name: string,
  suitColor: string
) {
  const w = 180;
  const h = 216;
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(2, 0, 0, 2, 0, 0);

  const seed = (personIndex + 1) * 2654435761;
  const pick = (arr: string[], shift: number) => arr[Math.abs((seed >> shift) % arr.length)];

  const skin = pick(SKIN_TONES, 2);
  const hair = pick(HAIR_COLORS, 6);
  const hairStyle = Math.abs((seed >> 10) % 5);
  const hasBeard = Math.abs((seed >> 14) % 4) === 0;
  const hasVisor = personIndex === 999 || Math.abs((seed >> 17) % 3) === 0;

  // 1. Dark studio biometric backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.4, 14, w * 0.5, h * 0.5, w * 0.85);
  bg.addColorStop(0, '#273244');
  bg.addColorStop(1, '#0b0f17');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle biometric height ruler ticks on left & right
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1;
  for (let y = 24; y < h - 24; y += 16) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(y % 32 === 0 ? 18 : 13, y);
    ctx.moveTo(w - 8, y);
    ctx.lineTo(y % 32 === 0 ? w - 18 : w - 13, y);
    ctx.stroke();
  }

  // 2. Spacesuit shoulders & armored neck ring
  ctx.fillStyle = suitColor;
  ctx.beginPath();
  ctx.moveTo(14, h);
  ctx.quadraticCurveTo(22, 150, 62, 144);
  ctx.lineTo(118, 144);
  ctx.quadraticCurveTo(158, 150, 166, h);
  ctx.closePath();
  ctx.fill();

  // Suit shoulder shading
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.moveTo(14, h);
  ctx.quadraticCurveTo(22, 150, 62, 144);
  ctx.lineTo(68, h);
  ctx.closePath();
  ctx.fill();

  // Suit metallic neck collar
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(w / 2, 146, 36, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Chest patch / badge
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(102, 168, 42, 16);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  const badge = personIndex === 999 ? 'CMD-01' : `#${String(personIndex + 1).padStart(3, '0')}`;
  ctx.fillText(badge, 123, 179);

  // 3. Neck & Head
  ctx.fillStyle = skin;
  ctx.fillRect(w / 2 - 15, 118, 30, 30);
  // Neck shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(w / 2, 128, 16, 10, 0, 0, Math.PI);
  ctx.fill();

  // Ears
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(w / 2 - 33, 92, 6, 11, 0, 0, Math.PI * 2);
  ctx.ellipse(w / 2 + 33, 92, 6, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back hair for longer styles
  if (hairStyle === 3) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(w / 2, 92, 40, 44, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face oval
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(w / 2, 88, 32, 41, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle jaw / cheek shading
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.beginPath();
  ctx.ellipse(w / 2, 104, 28, 22, 0, 0, Math.PI);
  ctx.fill();

  // 4. Facial Features (somber/closed eyes in deceased photo)
  // Eyebrows
  ctx.strokeStyle = hair;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 19, 77);
  ctx.lineTo(w / 2 - 7, 79);
  ctx.moveTo(w / 2 + 7, 79);
  ctx.lineTo(w / 2 + 19, 77);
  ctx.stroke();

  // Closed eyes (flat / downward curve)
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2 - 13, 86, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2 + 13, 86, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Nose shadow
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(w / 2, 85);
  ctx.lineTo(w / 2 - 2, 100);
  ctx.lineTo(w / 2 + 3, 101);
  ctx.stroke();

  // Stubble / beard variation
  if (hasBeard) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.beginPath();
    ctx.ellipse(w / 2, 111, 25, 17, 0, 0, Math.PI);
    ctx.fill();
  }

  // Somber mouth
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 9, 112);
  ctx.quadraticCurveTo(w / 2, 110, w / 2 + 9, 112);
  ctx.stroke();

  // 5. Hair Styles
  ctx.fillStyle = hair;
  if (hairStyle === 0) {
    // Short crew cut
    ctx.beginPath();
    ctx.arc(w / 2, 76, 33, Math.PI, Math.PI * 2);
    ctx.fill();
  } else if (hairStyle === 1) {
    // Side-swept top
    ctx.beginPath();
    ctx.ellipse(w / 2 - 2, 57, 34, 18, -0.1, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
  } else if (hairStyle === 2) {
    // Curly crown
    for (let c = -3; c <= 3; c++) {
      ctx.beginPath();
      ctx.arc(w / 2 + c * 9, 54 + Math.abs(c) * 3, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (hairStyle === 3) {
    // Bob bangs
    ctx.beginPath();
    ctx.arc(w / 2, 75, 35, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
  } // hairStyle === 4 -> buzz / shaved

  // Optional cracked helmet visor ring for EVA / Command ID
  if (hasVisor) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(w / 2, 90, 44, 52, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle glass crack on visor
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(w / 2 + 24, 60);
    ctx.lineTo(w / 2 + 10, 74);
    ctx.lineTo(w / 2 + 16, 86);
    ctx.stroke();
  }

  // 6. Desaturated monochrome/cold photographic wash + CRT scanlines
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }

  // Dark edge vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.68)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 7. Bottom ID bar
  ctx.fillStyle = 'rgba(6, 10, 18, 0.88)';
  ctx.fillRect(0, h - 22, w, 22);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(name.toUpperCase().slice(0, 18), w / 2, h - 7);

  // 8. Angled Red DECEASED Stamp across portrait
  ctx.save();
  ctx.translate(w / 2, h * 0.58);
  ctx.rotate(-0.26);
  ctx.fillStyle = 'rgba(127, 29, 29, 0.42)';
  ctx.fillRect(-66, -16, 132, 32);
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-66, -16, 132, 32);
  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DECEASED', 0, 1);
  ctx.restore();
}

export const DeceasedPhoto: React.FC<DeceasedPhotoProps> = ({
  personIndex,
  name,
  suitColor,
  className = 'h-24 w-20',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    if (canvasRef.current) {
      drawDeceasedPortrait(canvasRef.current, personIndex, name, suitColor);
    }
  }, [personIndex, name, suitColor]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={`Deceased photo of ${name}`}
      className={`rounded border border-red-500/70 object-cover shadow-md grayscale-[35%] ${className}`}
    />
  );
};
