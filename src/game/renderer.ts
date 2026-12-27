import { getPaletteById } from './progression';
import { getDistrictForMeters } from './patterns';
import {
  DISTRICTS,
  PHYSICS,
  type CosmeticPalette,
  type DistrictSpec,
  type Obstacle,
} from './types';
import type { SimulationState } from './simulation';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

interface Afterimage {
  active: boolean;
  x: number;
  y: number;
  sliding: boolean;
  alpha: number;
}

interface TrafficStreak {
  x: number;
  y: number;
  speed: number;
  len: number;
  color: string;
}

const MAX_PARTICLES = 180;
const MAX_FLOATING = 16;
const MAX_AFTERIMAGES = 8;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${bl})`;
}

export class GameRenderer {
  private particles: Particle[] = [];
  private particleCursor = 0;
  private floating: FloatingText[] = [];
  private afterimages: Afterimage[] = [];
  private afterimageTimer = 0;
  private traffic: TrafficStreak[] = [];
  private scarfNodes: Array<{ x: number; y: number }> = [];
  private trauma = 0;
  private time = 0;
  private districtBlendFrom: DistrictSpec = DISTRICTS[0];
  private districtBlendTo: DistrictSpec = DISTRICTS[0];
  private districtBlendT = 1;
  private skyCacheKey = '';
  private skyGradCache: CanvasGradient | null = null;
  private orbGlowCache: CanvasGradient | null = null;
  private bannerText = '';
  private bannerTimer = 0;
  private palette: CosmeticPalette = getPaletteById('courier');

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff', gravity: 0,
      });
    }
    for (let i = 0; i < MAX_FLOATING; i++) {
      this.floating.push({ active: false, x: 0, y: 0, vy: 0, life: 0, maxLife: 1, text: '', color: '#fff' });
    }
    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      this.afterimages.push({ active: false, x: 0, y: 0, sliding: false, alpha: 0 });
    }
    for (let i = 0; i < 6; i++) {
      this.scarfNodes.push({ x: PHYSICS.PLAYER_X - i * 8, y: PHYSICS.GROUND_SCREEN_Y - 52 });
    }
    for (let i = 0; i < 14; i++) {
      const goingLeft = i % 2 === 0;
      this.traffic.push({
        x: Math.random() * PHYSICS.VIRTUAL_WIDTH,
        y: 420 + (i % 5) * 24,
        speed: goingLeft ? -(90 + Math.random() * 140) : 70 + Math.random() * 120,
        len: 28 + Math.random() * 44,
        color: goingLeft ? '#ff7d6b' : '#ffe4a8',
      });
    }
  }

  setPalette(paletteId: string): void {
    this.palette = getPaletteById(paletteId);
  }

  resetEffects(): void {
    for (const p of this.particles) p.active = false;
    for (const f of this.floating) f.active = false;
    for (const a of this.afterimages) a.active = false;
    this.trauma = 0;
    this.bannerTimer = 0;
    this.districtBlendFrom = DISTRICTS[0];
    this.districtBlendTo = DISTRICTS[0];
    this.districtBlendT = 1;
    for (let i = 0; i < this.scarfNodes.length; i++) {
      this.scarfNodes[i].x = PHYSICS.PLAYER_X - i * 8;
      this.scarfNodes[i].y = PHYSICS.GROUND_SCREEN_Y - 52;
    }
  }

  addTrauma(amount: number, allowShake: boolean): void {
    if (!allowShake) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  showDistrictBanner(name: string): void {
    this.bannerText = name;
    this.bannerTimer = 2.4;
  }

  spawnBurst(
    screenX: number,
    screenY: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    gravity = 560,
    size = 4,
    reducedMotion = false
  ): void {
    const actualCount = reducedMotion ? Math.max(1, Math.floor(count * 0.35)) : count;
    for (let i = 0; i < actualCount; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      p.active = true;
      p.x = screenX;
      p.y = screenY;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 60;
      p.maxLife = 0.25 + Math.random() * 0.32;
      p.life = p.maxLife;
      p.size = size * (0.65 + Math.random() * 0.7);
      p.color = color;
      p.gravity = gravity;
    }
  }

  spawnDust(screenX: number, screenY: number, color: string, reducedMotion: boolean): void {
    if (reducedMotion) return;
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = screenX;
    p.y = screenY - Math.random() * 6;
    p.vx = -120 - Math.random() * 140;
    p.vy = -25 - Math.random() * 60;
    p.maxLife = 0.24 + Math.random() * 0.16;
    p.life = p.maxLife;
    p.size = 3 + Math.random() * 4;
    p.color = color;
    p.gravity = -40;
  }

  spawnFloatingText(screenX: number, screenY: number, text: string, color: string): void {
    for (const f of this.floating) {
      if (!f.active) {
        f.active = true;
        f.x = screenX;
        f.y = screenY;
        f.vy = -52;
        f.maxLife = 0.85;
        f.life = 0.85;
        f.text = text;
        f.color = color;
        return;
      }
    }
  }

  updateEffects(dt: number, sim: SimulationState, reducedMotion: boolean): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.1);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    const targetDistrict = getDistrictForMeters(sim.distanceMeters);
    if (targetDistrict.id !== this.districtBlendTo.id) {
      this.districtBlendFrom = this.districtBlendTo;
      this.districtBlendTo = targetDistrict;
      this.districtBlendT = 0;
    }
    if (this.districtBlendT < 1) {
      this.districtBlendT = Math.min(1, this.districtBlendT + dt * 0.45);
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (const f of this.floating) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
    }

    // Dash afterimages
    if (sim.dashTimer > 0 && !reducedMotion) {
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.032;
        const slot = this.afterimages.find((a) => !a.active) ?? this.afterimages[0];
        slot.active = true;
        slot.x = PHYSICS.PLAYER_X;
        slot.y = PHYSICS.GROUND_SCREEN_Y + sim.playerY;
        slot.sliding = sim.slideTimer > 0 && sim.grounded;
        slot.alpha = 0.65;
      }
    }
    for (const a of this.afterimages) {
      if (!a.active) continue;
      a.x -= sim.speed * 0.55 * dt;
      a.alpha -= dt * 2.8;
      if (a.alpha <= 0) a.active = false;
    }

    // Traffic streaks
    for (const tr of this.traffic) {
      tr.x += (tr.speed - sim.speed * 0.14) * dt;
      if (tr.x < -120) tr.x = PHYSICS.VIRTUAL_WIDTH + 90;
      if (tr.x > PHYSICS.VIRTUAL_WIDTH + 120) tr.x = -90;
    }

    // Flowing scarf wave nodes attached to neck
    const sliding = sim.slideTimer > 0 && sim.grounded;
    const anchorX = PHYSICS.PLAYER_X - (sliding ? 12 : 4);
    const anchorY = PHYSICS.GROUND_SCREEN_Y + sim.playerY - (sliding ? 26 : 51);
    this.scarfNodes[0].x = anchorX;
    this.scarfNodes[0].y = anchorY;
    for (let i = 1; i < this.scarfNodes.length; i++) {
      const prev = this.scarfNodes[i - 1];
      const curr = this.scarfNodes[i];
      const wave = reducedMotion ? 0 : Math.sin(this.time * 16 - i * 0.9) * (1.8 + i * 0.55);
      curr.x += (prev.x - (9 + Math.min(4, sim.speed * 0.004)) - curr.x) * Math.min(1, dt * 22);
      curr.y += (prev.y + wave - curr.y) * Math.min(1, dt * 16);
    }

    // Subtle run dust while grounded
    if (sim.grounded && sim.alive && Math.random() < (sim.slideTimer > 0 ? 0.85 : 0.25)) {
      const dustColor = sim.slideTimer > 0 ? this.districtBlendTo.accentAlt : 'rgba(220,232,255,0.45)';
      this.spawnDust(PHYSICS.PLAYER_X - 10, PHYSICS.GROUND_SCREEN_Y + sim.playerY, dustColor, reducedMotion);
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    sim: SimulationState,
    reducedMotion: boolean
  ): void {
    ctx.save();

    // Scale virtual 1280x720 scene to cover viewport cleanly while keeping ground lane well framed
    const scaleX = viewportW / PHYSICS.VIRTUAL_WIDTH;
    const scaleY = viewportH / PHYSICS.VIRTUAL_HEIGHT;
    const scale = Math.max(scaleX, scaleY * 0.88);
    const drawW = viewportW / scale;
    const drawH = viewportH / scale;
    const offsetY = drawH - PHYSICS.VIRTUAL_HEIGHT;

    ctx.scale(scale, scale);

    // Trauma-squared decaying camera shake
    const shakeMag = reducedMotion ? 0 : this.trauma * this.trauma * 15;
    if (shakeMag > 0.2) {
      const sx = (Math.random() * 2 - 1) * shakeMag;
      const sy = (Math.random() * 2 - 1) * shakeMag;
      ctx.translate(sx, sy);
    }

    const t = this.districtBlendT;
    const dA = this.districtBlendFrom;
    const dB = this.districtBlendTo;
    const colors = {
      skyTop: lerpColor(dA.skyTop, dB.skyTop, t),
      skyMid: lerpColor(dA.skyMid, dB.skyMid, t),
      skyBottom: lerpColor(dA.skyBottom, dB.skyBottom, t),
      horizonGlow: lerpColor(dA.horizonGlow, dB.horizonGlow, t),
      accent: lerpColor(dA.accent, dB.accent, t),
      accentAlt: lerpColor(dA.accentAlt, dB.accentAlt, t),
      buildingFar: lerpColor(dA.buildingFar, dB.buildingFar, t),
      buildingMid: lerpColor(dA.buildingMid, dB.buildingMid, t),
      buildingNear: lerpColor(dA.buildingNear, dB.buildingNear, t),
      roadTop: lerpColor(dA.roadTop, dB.roadTop, t),
      roadBody: lerpColor(dA.roadBody, dB.roadBody, t),
      roadStripe: lerpColor(dA.roadStripe, dB.roadStripe, t),
      windowWarm: lerpColor(dA.windowWarm, dB.windowWarm, t),
      windowCool: lerpColor(dA.windowCool, dB.windowCool, t),
    };

    ctx.save();
    ctx.translate(0, offsetY);

    // 1. Sky gradient + moon/horizon glow (cached across frames when unchanged)
    const orbX = drawW * 0.78;
    const orbY = 148;
    const cacheKey = `${Math.round(drawW)}|${Math.round(offsetY)}|${this.districtBlendTo.id}|${Math.round(this.districtBlendT * 20)}`;
    if (cacheKey !== this.skyCacheKey || !this.skyGradCache || !this.orbGlowCache) {
      this.skyCacheKey = cacheKey;
      const sg = ctx.createLinearGradient(0, -offsetY, 0, PHYSICS.GROUND_SCREEN_Y + 40);
      sg.addColorStop(0, colors.skyTop);
      sg.addColorStop(0.58, colors.skyMid);
      sg.addColorStop(1, colors.skyBottom);
      this.skyGradCache = sg;

      const og = ctx.createRadialGradient(orbX, orbY, 20, orbX, orbY, 220);
      og.addColorStop(0, colors.horizonGlow);
      og.addColorStop(0.32, 'rgba(255, 160, 120, 0.2)');
      og.addColorStop(1, 'rgba(255, 160, 120, 0)');
      this.orbGlowCache = og;
    }

    ctx.fillStyle = this.skyGradCache;
    ctx.fillRect(-30, -offsetY - 30, drawW + 60, PHYSICS.VIRTUAL_HEIGHT + offsetY + 90);

    // Crisp atmospheric dusk sun/moon orb positioned in upper-right calm sky
    ctx.fillStyle = this.orbGlowCache;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 220, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.horizonGlow;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 2. Subtle high-altitude stars & drifting cloud bands
    ctx.fillStyle = 'rgba(245, 248, 255, 0.45)';
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 197.3 - sim.worldX * 0.01) % (drawW + 100) + drawW + 100) % (drawW + 100) - 50;
      const sy = 36 + (i * 53) % 190;
      ctx.fillRect(sx, sy, (i % 3 === 0 ? 2.5 : 1.5), (i % 3 === 0 ? 2.5 : 1.5));
    }

    // 3. Far parallax skyline
    this.drawSkylineLayer(ctx, drawW, sim.worldX * 0.09, 250, 155, 118, colors.buildingFar, colors.windowCool, 0.24, dB.id, 'far');

    // 4. Mid parallax skyline + district silhouettes
    this.drawSkylineLayer(ctx, drawW, sim.worldX * 0.22, 330, 128, 92, colors.buildingMid, colors.windowWarm, 0.42, dB.id, 'mid');

    // 5. Lower ambient traffic light ribbons
    ctx.save();
    for (const tr of this.traffic) {
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = tr.color;
      ctx.fillRect(tr.x, tr.y, tr.len, 3);
      ctx.globalAlpha = 0.22;
      ctx.fillRect(tr.x - (tr.speed < 0 ? 0 : 12), tr.y - 2, tr.len + 12, 7);
    }
    ctx.restore();

    // 6. Near parallax buildings framing the street canyon
    this.drawSkylineLayer(ctx, drawW, sim.worldX * 0.46, 425, 112, 74, colors.buildingNear, colors.windowWarm, 0.56, dB.id, 'near');

    // Subtle speed streaks at high speed
    if (!reducedMotion && (sim.speed > 560 || sim.dashTimer > 0)) {
      const intensity = sim.dashTimer > 0 ? 0.42 : Math.min(0.22, (sim.speed - 560) / 900);
      ctx.strokeStyle = colors.accent;
      ctx.globalAlpha = intensity;
      ctx.lineWidth = sim.dashTimer > 0 ? 2.5 : 1.5;
      for (let i = 0; i < 8; i++) {
        const ly = 110 + ((i * 87 + Math.floor(this.time * 40)) % 390);
        const lx = drawW - (((this.time * (sim.dashTimer > 0 ? 2200 : 1300) + i * 240) % (drawW + 260)) - 130);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx - (sim.dashTimer > 0 ? 110 : 58), ly);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 7. Rooftop road deck with gaps carved out
    this.drawGroundDeck(ctx, drawW, sim, colors);

    // 8. Obstacles (platforms first, then hazards)
    for (const ob of sim.obstacles) {
      const sx = ob.x - sim.worldX;
      if (sx + ob.w < -140 || sx > drawW + 180) continue;
      if (ob.kind === 'platform') this.drawPlatform(ctx, sx, ob, colors);
    }
    for (const ob of sim.obstacles) {
      const sx = ob.x - sim.worldX;
      if (sx + ob.w < -140 || sx > drawW + 180) continue;
      if (ob.kind === 'spike') this.drawSpikes(ctx, sx, ob, colors);
      else if (ob.kind === 'gate') this.drawGate(ctx, sx, ob, colors);
      else if (ob.kind === 'laser') this.drawLaser(ctx, sx, ob, colors);
      else if (ob.kind === 'drone') this.drawDrone(ctx, sx, ob, colors);
    }

    // 9. Coins
    for (const c of sim.coinItems) {
      if (c.collected) continue;
      const sx = c.x - sim.worldX;
      if (sx < -40 || sx > drawW + 40) continue;
      const bob = reducedMotion ? 0 : Math.sin(this.time * 5 + c.bobPhase) * 4;
      const sy = PHYSICS.GROUND_SCREEN_Y + c.y + bob;
      this.drawCoin(ctx, sx, sy, this.time + c.bobPhase);
    }

    // 10. Dash afterimages
    for (const a of this.afterimages) {
      if (!a.active) continue;
      ctx.save();
      ctx.globalAlpha = a.alpha * 0.55;
      ctx.fillStyle = this.palette.trail;
      const w = a.sliding ? 56 : 36;
      const h = a.sliding ? 30 : 68;
      ctx.beginPath();
      ctx.roundRect(a.x - w * 0.5, a.y - h, w, h, 10);
      ctx.fill();
      ctx.restore();
    }

    // 11. Expressive Cartoon Runner ("KAI")
    this.drawPlayer(ctx, sim, colors);

    // 12. Pooled Particles
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 13. Floating feedback text
    ctx.textAlign = 'center';
    ctx.font = '700 22px "Barlow Condensed", sans-serif';
    for (const f of this.floating) {
      if (!f.active) continue;
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10, 14, 28, 0.9)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    // 14. Transient district transition banner in upper calm sky
    if (this.bannerTimer > 0) {
      const a = this.bannerTimer > 1.9 ? (2.4 - this.bannerTimer) / 0.5 : Math.min(1, this.bannerTimer / 0.6);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = '700 15px "DM Sans", sans-serif';
      ctx.fillStyle = colors.accent;
      ctx.fillText('ENTERING DISTRICT', drawW * 0.5, 92);
      ctx.font = '800 42px "Barlow Condensed", sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(9, 12, 26, 0.85)';
      ctx.strokeText(this.bannerText.toUpperCase(), drawW * 0.5, 132);
      ctx.fillStyle = '#f4f1ea';
      ctx.fillText(this.bannerText.toUpperCase(), drawW * 0.5, 132);
      ctx.restore();
    }

    ctx.restore(); // offsetY
    ctx.restore(); // scale + shake
  }

  private drawSkylineLayer(
    ctx: CanvasRenderingContext2D,
    drawW: number,
    scroll: number,
    baseY: number,
    maxH: number,
    width: number,
    bodyColor: string,
    winColor: string,
    winAlpha: number,
    districtId: string,
    layer: 'far' | 'mid' | 'near'
  ): void {
    const startIdx = Math.floor(scroll / width) - 1;
    const endIdx = startIdx + Math.ceil(drawW / width) + 3;

    for (let i = startIdx; i <= endIdx; i++) {
      const hash = Math.abs(Math.sin(i * 12.9898 + (layer === 'far' ? 1 : layer === 'mid' ? 2 : 3)) * 43758.5453) % 1;
      const hash2 = Math.abs(Math.sin(i * 78.233 + 9.1) * 19234.12) % 1;
      const bw = width * (0.76 + hash * 0.28);
      const bh = 68 + hash2 * maxH;
      const bx = i * width - scroll;
      const by = baseY + (PHYSICS.GROUND_SCREEN_Y - baseY) - bh + (layer === 'near' ? 0 : -45);

      ctx.fillStyle = bodyColor;
      ctx.fillRect(bx, by, bw - 6, bh + 180);

      // Rooftop architectural accents
      if (districtId === 'rooftop' && layer === 'mid' && hash > 0.65) {
        // Water tower silhouette
        ctx.fillRect(bx + bw * 0.25, by - 28, 22, 20);
        ctx.fillRect(bx + bw * 0.25 + 4, by - 8, 3, 8);
        ctx.fillRect(bx + bw * 0.25 + 15, by - 8, 3, 8);
      } else if (districtId === 'industrial' && hash > 0.58) {
        // Factory smokestack
        ctx.fillRect(bx + bw * 0.62, by - 46, 12, 46);
      } else if (districtId === 'skyway' && hash > 0.5) {
        // Tapered glass spire
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.5 - 10, by);
        ctx.lineTo(bx + bw * 0.5, by - 44);
        ctx.lineTo(bx + bw * 0.5 + 10, by);
        ctx.fill();
      }

      // Lit window grid (larger, crisp clusters for strong silhouette & fast fill-rate)
      if (layer !== 'far' || hash > 0.45) {
        ctx.fillStyle = winColor;
        ctx.globalAlpha = winAlpha * (0.55 + hash * 0.45);
        const cols = Math.max(2, Math.min(5, Math.floor((bw - 20) / 22)));
        const rows = Math.max(2, Math.min(6, Math.floor(bh / 28)));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const lit = ((i * 7 + r * 13 + c * 5) % 4) < 2;
            if (!lit) continue;
            ctx.fillRect(bx + 11 + c * 20, by + 14 + r * 24, 9, 12);
          }
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawGroundDeck(
    ctx: CanvasRenderingContext2D,
    drawW: number,
    sim: SimulationState,
    colors: Record<string, string>
  ): void {
    const gy = PHYSICS.GROUND_SCREEN_Y;
    const deckH = 220;

    // Gather visible gap intervals in screen coordinates
    const gaps: Array<{ x1: number; x2: number }> = [];
    for (const ob of sim.obstacles) {
      if (ob.kind !== 'gap') continue;
      const x1 = ob.x - sim.worldX;
      const x2 = x1 + ob.w;
      if (x2 < -40 || x1 > drawW + 40) continue;
      gaps.push({ x1, x2 });
    }
    gaps.sort((a, b) => a.x1 - b.x1);

    // Draw dark chasm background behind gaps
    for (const g of gaps) {
      const chasm = ctx.createLinearGradient(0, gy, 0, gy + deckH);
      chasm.addColorStop(0, 'rgba(6, 9, 20, 0.96)');
      chasm.addColorStop(1, 'rgba(4, 5, 12, 1)');
      ctx.fillStyle = chasm;
      ctx.fillRect(g.x1, gy + 2, g.x2 - g.x1, deckH);
      // Warning rim posts on both edges of the gap
      ctx.fillStyle = colors.accentAlt;
      ctx.fillRect(g.x1 - 5, gy, 6, 22);
      ctx.fillRect(g.x2 - 1, gy, 6, 22);
    }

    // Draw solid rooftop segments between gaps
    let cursor = -40;
    const drawSegment = (segStart: number, segEnd: number) => {
      if (segEnd <= segStart) return;
      ctx.fillStyle = colors.roadBody;
      ctx.fillRect(segStart, gy, segEnd - segStart, deckH);
      // Illuminated top running surface lip
      ctx.fillStyle = colors.roadTop;
      ctx.fillRect(segStart, gy, segEnd - segStart, 18);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(segStart, gy, segEnd - segStart, 3);

      // Moving road dash markings
      ctx.save();
      ctx.beginPath();
      ctx.rect(segStart, gy + 18, segEnd - segStart, 22);
      ctx.clip();
      ctx.fillStyle = colors.roadStripe;
      ctx.globalAlpha = 0.72;
      const step = 92;
      const shift = sim.worldX % step;
      for (let x = -shift - step; x < drawW + step; x += step) {
        ctx.fillRect(x, gy + 26, 44, 5);
      }
      ctx.restore();
    };

    for (const g of gaps) {
      drawSegment(cursor, g.x1);
      cursor = Math.max(cursor, g.x2);
    }
    drawSegment(cursor, drawW + 60);
  }

  private drawSpikes(
    ctx: CanvasRenderingContext2D,
    sx: number,
    ob: Obstacle,
    colors: Record<string, string>
  ): void {
    const gy = PHYSICS.GROUND_SCREEN_Y + ob.y;
    const count = ob.w > 54 ? 3 : 2;
    const spikeW = ob.w / count;

    // Base caution plinth
    ctx.fillStyle = '#1b2038';
    ctx.fillRect(sx - 2, gy + ob.h - 10, ob.w + 4, 10);
    ctx.fillStyle = '#ff5d6c';
    ctx.fillRect(sx, gy + ob.h - 4, ob.w, 4);

    for (let i = 0; i < count; i++) {
      const tx = sx + i * spikeW;
      ctx.fillStyle = '#252c4a';
      ctx.beginPath();
      ctx.moveTo(tx + 1, gy + ob.h - 8);
      ctx.lineTo(tx + spikeW * 0.5, gy);
      ctx.lineTo(tx + spikeW - 1, gy + ob.h - 8);
      ctx.closePath();
      ctx.fill();

      // Bright high-contrast coral-red edge highlight so spikes read instantly
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath();
      ctx.moveTo(tx + spikeW * 0.5, gy);
      ctx.lineTo(tx + spikeW - 3, gy + ob.h - 10);
      ctx.lineTo(tx + spikeW * 0.52, gy + ob.h - 10);
      ctx.closePath();
      ctx.fill();
    }
    void colors;
  }

  private drawGate(
    ctx: CanvasRenderingContext2D,
    sx: number,
    ob: Obstacle,
    colors: Record<string, string>
  ): void {
    const topY = PHYSICS.GROUND_SCREEN_Y + ob.y;
    const botY = topY + ob.h;

    // Overhead support beam extending into sky
    ctx.fillStyle = '#1d243f';
    ctx.fillRect(sx + 10, topY - 120, 8, 120);
    ctx.fillRect(sx + ob.w - 18, topY - 120, 8, 120);

    // Main barrier sign box
    ctx.fillStyle = '#212a4a';
    ctx.strokeStyle = '#ff8b5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(sx, topY, ob.w, ob.h, 8);
    ctx.fill();
    ctx.stroke();

    // Diagonal hazard chevron stripe along lower clearance lip
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(sx + 2, botY - 22, ob.w - 4, 20, 4);
    ctx.clip();
    ctx.fillStyle = '#181c2e';
    ctx.fillRect(sx, botY - 22, ob.w, 22);
    ctx.fillStyle = '#ffb347';
    for (let cx = -20; cx < ob.w + 20; cx += 22) {
      ctx.beginPath();
      ctx.moveTo(sx + cx, botY);
      ctx.lineTo(sx + cx + 10, botY - 22);
      ctx.lineTo(sx + cx + 20, botY - 22);
      ctx.lineTo(sx + cx + 10, botY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Crisp down-arrow slide hint icon on barrier face
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 4;
    const midX = sx + ob.w * 0.5;
    const arrowY = botY - 56;
    ctx.beginPath();
    ctx.moveTo(midX - 11, arrowY - 10);
    ctx.lineTo(midX, arrowY + 2);
    ctx.lineTo(midX + 11, arrowY - 10);
    ctx.stroke();
  }

  private drawLaser(
    ctx: CanvasRenderingContext2D,
    sx: number,
    ob: Obstacle,
    colors: Record<string, string>
  ): void {
    const topY = PHYSICS.GROUND_SCREEN_Y + ob.y;
    const botY = topY + ob.h;
    const pulse = 0.78 + Math.sin(this.time * 18) * 0.22;

    // Emitter cap
    ctx.fillStyle = '#252f52';
    ctx.fillRect(sx - 6, topY - 14, ob.w + 12, 16);
    ctx.fillRect(sx - 6, botY, ob.w + 12, 10);

    // Hot laser core beam
    ctx.save();
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(sx - 8, topY, ob.w + 16, ob.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff6b85';
    ctx.fillRect(sx + 4, topY, ob.w - 8, ob.h);
    ctx.fillStyle = '#fff0f3';
    ctx.fillRect(sx + ob.w * 0.5 - 2, topY, 4, ob.h);
    ctx.restore();
    void colors;
  }

  private drawDrone(
    ctx: CanvasRenderingContext2D,
    sx: number,
    ob: Obstacle,
    colors: Record<string, string>
  ): void {
    const sy = PHYSICS.GROUND_SCREEN_Y + ob.y;
    const cx = sx + ob.w * 0.5;
    const cy = sy + ob.h * 0.5;

    // Subtle windup telegraph halo when approaching player
    if (sx > PHYSICS.PLAYER_X + 60 && sx < PHYSICS.PLAYER_X + 520) {
      const ring = 26 + ((this.time * 40) % 14);
      ctx.save();
      ctx.strokeStyle = '#ff5d6c';
      ctx.globalAlpha = Math.max(0, 1 - (ring - 26) / 14) * 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Hover thruster exhaust
    ctx.fillStyle = '#ffb35c';
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.ellipse(cx, sy + ob.h + 5, 11, 5 + Math.sin(this.time * 24) * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Drone hull
    ctx.fillStyle = '#1f2847';
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(sx, sy, ob.w, ob.h, 12);
    ctx.fill();
    ctx.stroke();

    // Glowing scanner eye
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(sx + 16, cy, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5f7';
    ctx.beginPath();
    ctx.arc(sx + 14.5, cy - 1.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Rear fin
    ctx.fillStyle = colors.accentAlt;
    ctx.fillRect(sx + ob.w - 10, sy + 7, 6, ob.h - 14);
  }

  private drawPlatform(
    ctx: CanvasRenderingContext2D,
    sx: number,
    ob: Obstacle,
    colors: Record<string, string>
  ): void {
    const sy = PHYSICS.GROUND_SCREEN_Y + ob.y;
    // Support struts
    ctx.fillStyle = 'rgba(20, 26, 48, 0.78)';
    ctx.fillRect(sx + 20, sy + ob.h, 8, PHYSICS.GROUND_SCREEN_Y - (sy + ob.h));
    ctx.fillRect(sx + ob.w - 28, sy + ob.h, 8, PHYSICS.GROUND_SCREEN_Y - (sy + ob.h));

    // Deck body
    ctx.fillStyle = '#263459';
    ctx.beginPath();
    ctx.roundRect(sx, sy, ob.w, ob.h, 6);
    ctx.fill();
    // Bright top landing strip
    ctx.fillStyle = colors.accent;
    ctx.fillRect(sx + 4, sy, ob.w - 8, 5);
  }

  private drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number): void {
    const spin = 0.55 + Math.abs(Math.cos(phase * 3.2)) * 0.45;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255, 210, 92, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(spin, 1);
    ctx.fillStyle = '#ffd059';
    ctx.strokeStyle = '#c87e12';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff5c2';
    ctx.fillRect(-2, -5.5, 4, 11);
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    colors: Record<string, string>
  ): void {
    const px = PHYSICS.PLAYER_X;
    const footY = PHYSICS.GROUND_SCREEN_Y + sim.playerY;
    const sliding = sim.slideTimer > 0 && sim.grounded;

    // Grounded contact shadow (scales smaller with height above deck)
    if (sim.playerY <= 10) {
      const heightRatio = Math.max(0.25, 1 - Math.abs(sim.playerY) / 180);
      ctx.fillStyle = 'rgba(4, 7, 16, 0.42)';
      ctx.beginPath();
      ctx.ellipse(px, PHYSICS.GROUND_SCREEN_Y + 2, 22 * heightRatio, 5.5 * heightRatio, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flowing scarf behind runner
    ctx.save();
    ctx.strokeStyle = this.palette.scarf;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(this.scarfNodes[0].x, this.scarfNodes[0].y);
    for (let i = 1; i < this.scarfNodes.length; i++) {
      ctx.lineTo(this.scarfNodes[i].x, this.scarfNodes[i].y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(px, footY);
    if (!sim.alive) {
      ctx.rotate(-0.45);
    }
    ctx.scale(sim.squashX, sim.squashY);

    const flash = sim.hitFlashTimer > 0;
    const jacket = flash ? '#ffffff' : this.palette.jacket;
    const shade = flash ? '#ffccd5' : this.palette.jacketShade;
    const visor = flash ? '#ff4d6d' : this.palette.visor;
    const sneaker = this.palette.sneaker;

    if (sliding) {
      // Dynamic baseball slide silhouette
      // Back leg bent
      ctx.strokeStyle = '#1b223a';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.lineTo(24, -6);
      ctx.stroke();
      ctx.fillStyle = sneaker;
      ctx.fillRect(20, -10, 14, 9);

      // Torso reclined
      ctx.fillStyle = jacket;
      ctx.beginPath();
      ctx.roundRect(-24, -28, 34, 19, 8);
      ctx.fill();

      // Head & visor
      ctx.fillStyle = '#1c233a';
      ctx.beginPath();
      ctx.arc(-10, -34, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = visor;
      ctx.beginPath();
      ctx.roundRect(-6, -39, 15, 8, 4);
      ctx.fill();
      // Determined eye gleam
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2, -37, 4, 3);
    } else {
      const swing = sim.grounded ? Math.sin(sim.gaitPhase) : 0.7;
      const bodyTilt = sim.dashTimer > 0 ? 0.28 : 0.12;
      ctx.rotate(bodyTilt);

      // Back arm
      ctx.strokeStyle = shade;
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -45);
      ctx.lineTo(-10 - swing * 12, -30);
      ctx.stroke();

      // Back leg
      ctx.strokeStyle = '#182038';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-2, -26);
      ctx.lineTo(-14 - swing * 16, -6 - Math.max(0, -swing) * 8);
      ctx.stroke();
      ctx.fillStyle = sneaker;
      ctx.beginPath();
      ctx.roundRect(-20 - swing * 16, -9 - Math.max(0, -swing) * 8, 16, 8, 3);
      ctx.fill();

      // Torso varsity runner jacket
      ctx.fillStyle = jacket;
      ctx.beginPath();
      ctx.roundRect(-14, -52, 28, 30, 9);
      ctx.fill();
      ctx.fillStyle = shade;
      ctx.fillRect(-14, -30, 28, 8);
      // Scarf collar
      ctx.fillStyle = this.palette.scarf;
      ctx.beginPath();
      ctx.roundRect(-14, -54, 28, 9, 4);
      ctx.fill();

      // Front leg
      ctx.strokeStyle = '#242e4d';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(2, -26);
      ctx.lineTo(6 + swing * 16, -6 - Math.max(0, swing) * 8);
      ctx.stroke();
      ctx.fillStyle = sneaker;
      ctx.beginPath();
      ctx.roundRect(0 + swing * 16, -9 - Math.max(0, swing) * 8, 17, 8.5, 3);
      ctx.fill();

      // Front arm
      ctx.strokeStyle = jacket;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(4, -44);
      ctx.lineTo(14 + swing * 12, -31);
      ctx.stroke();

      // Cartoon head & hair tuft
      ctx.fillStyle = '#1b2238';
      ctx.beginPath();
      ctx.arc(3, -64, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14192b';
      ctx.beginPath();
      ctx.moveTo(-10, -70);
      ctx.lineTo(-2, -82);
      ctx.lineTo(4, -74);
      ctx.lineTo(11, -80);
      ctx.lineTo(13, -68);
      ctx.closePath();
      ctx.fill();

      // Expressive face visor window
      ctx.fillStyle = '#f8e6d0';
      ctx.beginPath();
      ctx.roundRect(2, -71, 14, 13, 5);
      ctx.fill();

      // Expressive eyes (blink / jump wide / dash narrow / KO X)
      ctx.fillStyle = '#14192b';
      if (!sim.alive) {
        ctx.strokeStyle = '#14192b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, -67);
        ctx.lineTo(11, -62);
        ctx.moveTo(11, -67);
        ctx.lineTo(6, -62);
        ctx.stroke();
      } else if (sim.eyeBlinkTimer < 0) {
        ctx.fillRect(6, -65, 7, 2);
      } else if (sim.dashTimer > 0) {
        ctx.fillRect(6, -66, 8, 3.5);
        ctx.fillStyle = visor;
        ctx.fillRect(4, -67, 13, 2);
      } else if (!sim.grounded) {
        ctx.beginPath();
        ctx.arc(9.5, -65, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(10.5, -66.2, 1.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(9.5, -64.5, 2.4, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(10.3, -65.6, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized visor strap band
      ctx.fillStyle = visor;
      ctx.fillRect(-11, -72, 27, 4.5);
    }

    ctx.restore();

    // Active Shield hex bubble
    if (sim.shieldTimer > 0) {
      const pulse = 0.85 + Math.sin(this.time * 10) * 0.15;
      const blinkOut = sim.shieldTimer < 1.8 && Math.floor(this.time * 12) % 2 === 0;
      if (!blinkOut) {
        ctx.save();
        ctx.translate(px, footY - (sliding ? 20 : 38));
        ctx.strokeStyle = colors.accent;
        ctx.fillStyle = 'rgba(46, 230, 214, 0.14)';
        ctx.lineWidth = 3 * pulse;
        ctx.beginPath();
        const r = sliding ? 38 : 48;
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i + this.time * 0.8;
          const hx = Math.cos(ang) * r;
          const hy = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
