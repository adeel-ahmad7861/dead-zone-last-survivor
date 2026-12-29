import * as THREE from 'three';
import type { EnemyType } from '../types/contracts';

const texCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

function finalize(key: string, canvas: HTMLCanvasElement, repeat = 2): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

/** Realistic olive tactical ripstop fabric weave + stitching for Player jacket/pants/backpack. */
export function getTacticalFabricTexture(kind: 'jacket' | 'pants' | 'pack'): THREE.CanvasTexture | null {
  const key = `fab_${kind}`;
  const hit = texCache.get(key);
  if (hit) return hit;

  const pair = makeCanvas(256);
  if (!pair) return null;
  const [c, ctx] = pair;

  // Neutral greyscale-tinted base so material.color (SkinPalette) multiplies cleanly!
  ctx.fillStyle = kind === 'pack' ? '#b8b8b2' : '#d2d2cc';
  ctx.fillRect(0, 0, 256, 256);

  // Ripstop micro-grid weave
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Subtle grime & fabric creases
  for (let i = 0; i < 160; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 6 + (i % 18);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(20,18,14,0.09)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // MOLLE webbing straps on backpack or cargo seams on jacket/pants
  if (kind === 'pack') {
    ctx.fillStyle = 'rgba(25,25,22,0.34)';
    for (let y = 24; y < 240; y += 36) {
      ctx.fillRect(0, y, 256, 12);
    }
  } else {
    ctx.strokeStyle = 'rgba(20,18,14,0.28)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 220, 220);
  }

  return finalize(key, c, kind === 'pack' ? 1 : 2);
}

/** Realistic rotting undead flesh + veins + dried blood splatters for Mixamo zombies. */
export function getZombieTexture(type: EnemyType): THREE.CanvasTexture | null {
  const key = `ztex_${type}`;
  const hit = texCache.get(key);
  if (hit) return hit;

  const pair = makeCanvas(256);
  if (!pair) return null;
  const [c, ctx] = pair;

  const palette: Partial<Record<EnemyType, { base: string; rot: string; blood: string; vein: string }>> = {
    walker: { base: '#7f8c72', rot: '#4b5442', blood: '#5c1412', vein: '#2c3326' },
    runner: { base: '#8a5d54', rot: '#4a2320', blood: '#8f1210', vein: '#2d0c0a' },
    tank: { base: '#5f6369', rot: '#32373d', blood: '#5a1614', vein: '#1f2329' },
    exploder: { base: '#6f8f48', rot: '#39521e', blood: '#9dff2e', vein: '#46cc18' },
    mutant: { base: '#6e587a', rot: '#3b2945', blood: '#5eff4a', vein: '#25172e' },
    boss_warden: { base: '#494246', rot: '#241e22', blood: '#8a1414', vein: '#171316' },
    boss_matriarch: { base: '#5e3548', rot: '#2e1220', blood: '#b8163a', vein: '#1c0913' },
  };
  const p = palette[type] ?? palette.walker!;

  // Base necrotic flesh
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, 256, 256);

  // Blotchy decaying patches & torn grime
  for (let i = 0; i < 95; i++) {
    const x = (i * 97 + 19) % 256;
    const y = (i * 53 + 41) % 256;
    const r = 8 + (i % 24);
    ctx.fillStyle = p.rot;
    ctx.globalAlpha = 0.25 + (i % 4) * 0.08;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark veins / ragged tears
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = p.vein;
  ctx.lineWidth = 2;
  for (let i = 0; i < 28; i++) {
    const x = (i * 61) % 256;
    const y = (i * 89) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 2 ? 1 : -1) * 26), y + 22);
    ctx.stroke();
  }

  // Dried blood / bio-pustule splatters
  for (let i = 0; i < 42; i++) {
    const x = (i * 113 + 7) % 256;
    const y = (i * 71 + 13) % 256;
    const r = 3 + (i % 11);
    ctx.fillStyle = p.blood;
    ctx.globalAlpha = type === 'exploder' ? 0.72 : 0.45;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return finalize(key, c, 2);
}
