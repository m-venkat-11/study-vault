import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';

const WIDTH = 1920;
const HEIGHT = 1080;

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawStars(ctx, count, rand, colors = ['#ffffff', '#dbeafe', '#f5d0fe', '#c7d2fe', '#fef08a']) {
  for (let i = 0; i < count; i++) {
    const x = rand() * WIDTH;
    const y = rand() * HEIGHT;
    const radius = Math.pow(rand(), 3) * 2.2 + 0.4;
    const alpha = rand() * 0.75 + 0.25;
    const color = colors[Math.floor(rand() * colors.length)];

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Occasional bright star with 4-point diffraction spike
    if (radius > 1.8 && rand() > 0.6) {
      ctx.globalAlpha = alpha * 0.6;
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.8;
      const spikeLen = radius * 7;
      ctx.beginPath();
      ctx.moveTo(x - spikeLen, y);
      ctx.lineTo(x + spikeLen, y);
      ctx.moveTo(x, y - spikeLen);
      ctx.lineTo(x, y + spikeLen);
      ctx.stroke();

      // Soft glow
      const glowGrad = ctx.createRadialGradient(x, y, 0, x, y, radius * 6);
      glowGrad.addColorStop(0, color);
      glowGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(x, y, radius * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawNebulaCloud(ctx, x, y, rx, ry, angle, colorStops) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
  for (const [pos, col] of colorStops) {
    grad.addColorStop(pos, col);
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 1. Galaxy Night: Planet horizon curvature at bottom + glowing cyan atmosphere + purple nebula
function renderGalaxyNight() {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(1042);

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, WIDTH * 0.4, HEIGHT);
  bg.addColorStop(0, '#02030d');
  bg.addColorStop(0.45, '#070b24');
  bg.addColorStop(0.85, '#130c33');
  bg.addColorStop(1, '#050214');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Stars in deep space
  drawStars(ctx, 420, rand);

  // Deep purple and blue nebula gas
  drawNebulaCloud(ctx, WIDTH * 0.25, HEIGHT * 0.35, 620, 380, -0.2, [
    [0, 'rgba(124, 58, 237, 0.42)'],
    [0.45, 'rgba(79, 70, 229, 0.22)'],
    [0.8, 'rgba(147, 51, 234, 0.08)'],
    [1, 'transparent'],
  ]);
  drawNebulaCloud(ctx, WIDTH * 0.8, HEIGHT * 0.25, 550, 420, 0.35, [
    [0, 'rgba(192, 38, 211, 0.35)'],
    [0.5, 'rgba(99, 102, 241, 0.2)'],
    [1, 'transparent'],
  ]);

  // Planet curvature at the bottom: Arc sweeping across bottom
  const planetCenterX = WIDTH * 0.48;
  const planetCenterY = HEIGHT * 2.25;
  const planetRadius = HEIGHT * 1.55;

  // Outer atmospheric glow
  const glow = ctx.createRadialGradient(
    planetCenterX,
    planetCenterY,
    planetRadius - 100,
    planetCenterX,
    planetCenterY,
    planetRadius + 180,
  );
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.85)');
  glow.addColorStop(0.18, 'rgba(14, 165, 233, 0.55)');
  glow.addColorStop(0.45, 'rgba(99, 102, 241, 0.35)');
  glow.addColorStop(0.8, 'rgba(139, 92, 246, 0.12)');
  glow.addColorStop(1, 'transparent');

  ctx.save();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(planetCenterX, planetCenterY, planetRadius + 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Planet body
  const planetGrad = ctx.createRadialGradient(
    planetCenterX,
    planetCenterY - planetRadius * 0.85,
    planetRadius * 0.1,
    planetCenterX,
    planetCenterY,
    planetRadius,
  );
  planetGrad.addColorStop(0, '#0c1b40');
  planetGrad.addColorStop(0.6, '#060a1f');
  planetGrad.addColorStop(0.95, '#02040d');
  planetGrad.addColorStop(1, '#000004');

  ctx.save();
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(planetCenterX, planetCenterY, planetRadius, 0, Math.PI * 2);
  ctx.fill();

  // Crisp electric cyan atmosphere line right on the edge
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
  ctx.lineWidth = 3.5;
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.arc(planetCenterX, planetCenterY, planetRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  return canvas.toBuffer('image/png');
}

// 2. Aurora Dream: Pastel magenta & turquoise aurora borealis + mountain silhouette
function renderAuroraDream() {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(2055);

  // Background deep twilight sky
  const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  bg.addColorStop(0, '#120d2e');
  bg.addColorStop(0.4, '#1f1647');
  bg.addColorStop(0.7, '#2b1b59');
  bg.addColorStop(1, '#150f2e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawStars(ctx, 380, rand, ['#ffffff', '#fbcfe8', '#ddd6fe', '#bae6fd']);

  // Flowing vertical wavy aurora curtains
  const curtains = [
    { x: WIDTH * 0.2, color: 'rgba(236, 72, 153, 0.45)', blurCol: '#ec4899', w: 260 },
    { x: WIDTH * 0.38, color: 'rgba(168, 85, 247, 0.55)', blurCol: '#a855f7', w: 320 },
    { x: WIDTH * 0.55, color: 'rgba(56, 189, 248, 0.48)', blurCol: '#38bdf8', w: 280 },
    { x: WIDTH * 0.72, color: 'rgba(244, 114, 182, 0.52)', blurCol: '#f472b6', w: 340 },
    { x: WIDTH * 0.88, color: 'rgba(192, 132, 252, 0.42)', blurCol: '#c084fc', w: 250 },
  ];

  ctx.save();
  for (const c of curtains) {
    const aGrad = ctx.createLinearGradient(0, HEIGHT * 0.05, 0, HEIGHT * 0.78);
    aGrad.addColorStop(0, 'transparent');
    aGrad.addColorStop(0.3, c.color);
    aGrad.addColorStop(0.7, c.color.replace('0.5', '0.25').replace('0.4', '0.2'));
    aGrad.addColorStop(1, 'transparent');

    ctx.fillStyle = aGrad;
    ctx.shadowColor = c.blurCol;
    ctx.shadowBlur = 45;

    ctx.beginPath();
    ctx.moveTo(c.x - c.w * 0.4, HEIGHT * 0.8);
    ctx.bezierCurveTo(
      c.x - c.w * 0.6,
      HEIGHT * 0.45,
      c.x + c.w * 0.4,
      HEIGHT * 0.25,
      c.x,
      HEIGHT * 0.08,
    );
    ctx.bezierCurveTo(
      c.x + c.w * 0.8,
      HEIGHT * 0.28,
      c.x + c.w * 0.2,
      HEIGHT * 0.52,
      c.x + c.w * 0.5,
      HEIGHT * 0.8,
    );
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Mountain silhouettes along the bottom
  ctx.save();
  const mountainGrad = ctx.createLinearGradient(0, HEIGHT * 0.65, 0, HEIGHT);
  mountainGrad.addColorStop(0, '#241445');
  mountainGrad.addColorStop(0.3, '#190e32');
  mountainGrad.addColorStop(1, '#0e081e');
  ctx.fillStyle = mountainGrad;

  ctx.beginPath();
  ctx.moveTo(0, HEIGHT);
  ctx.lineTo(0, HEIGHT * 0.75);

  const peaks = [
    [WIDTH * 0.1, HEIGHT * 0.68],
    [WIDTH * 0.22, HEIGHT * 0.74],
    [WIDTH * 0.35, HEIGHT * 0.63],
    [WIDTH * 0.46, HEIGHT * 0.71],
    [WIDTH * 0.58, HEIGHT * 0.65],
    [WIDTH * 0.72, HEIGHT * 0.72],
    [WIDTH * 0.84, HEIGHT * 0.62],
    [WIDTH * 0.94, HEIGHT * 0.69],
    [WIDTH, HEIGHT * 0.73],
  ];
  for (const [px, py] of peaks) {
    ctx.lineTo(px, py);
  }
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Soft purple/pink reflection on mountain ridge edge
  ctx.strokeStyle = 'rgba(236, 72, 153, 0.4)';
  ctx.lineWidth = 1.8;
  ctx.shadowColor = '#f472b6';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT * 0.75);
  for (const [px, py] of peaks) {
    ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();

  return canvas.toBuffer('image/png');
}

// 3. Nebula Pro: Ringed gas giant on right + intense neon magenta and blue nebula
function renderNebulaPro() {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(3099);

  // Deep space void
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, '#02030a');
  bg.addColorStop(0.5, '#070b22');
  bg.addColorStop(1, '#110526');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawStars(ctx, 450, rand);

  // Intense electric nebula filaments
  drawNebulaCloud(ctx, WIDTH * 0.35, HEIGHT * 0.5, 650, 450, -0.3, [
    [0, 'rgba(6, 182, 212, 0.45)'],
    [0.45, 'rgba(59, 130, 246, 0.28)'],
    [0.75, 'rgba(139, 92, 246, 0.12)'],
    [1, 'transparent'],
  ]);
  drawNebulaCloud(ctx, WIDTH * 0.65, HEIGHT * 0.65, 580, 400, 0.4, [
    [0, 'rgba(236, 72, 153, 0.42)'],
    [0.5, 'rgba(147, 51, 234, 0.25)'],
    [1, 'transparent'],
  ]);

  // Ringed planet on the right
  const planetX = WIDTH * 0.86;
  const planetY = HEIGHT * 0.42;
  const planetR = 210;

  // Planetary rings (back half)
  ctx.save();
  ctx.translate(planetX, planetY);
  ctx.rotate(-0.42);

  const ringGrad = ctx.createRadialGradient(0, 0, planetR * 1.25, 0, 0, planetR * 2.3);
  ringGrad.addColorStop(0, 'rgba(165, 180, 252, 0.1)');
  ringGrad.addColorStop(0.3, 'rgba(192, 132, 252, 0.65)');
  ringGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
  ringGrad.addColorStop(0.8, 'rgba(236, 72, 153, 0.55)');
  ringGrad.addColorStop(1, 'transparent');

  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, planetR * 2.4, planetR * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Planet sphere with illuminated crescent
  ctx.save();
  const sphereGrad = ctx.createRadialGradient(
    planetX - planetR * 0.5,
    planetY - planetR * 0.4,
    planetR * 0.1,
    planetX,
    planetY,
    planetR,
  );
  sphereGrad.addColorStop(0, '#bae6fd');
  sphereGrad.addColorStop(0.35, '#3b82f6');
  sphereGrad.addColorStop(0.7, '#1e1b4b');
  sphereGrad.addColorStop(1, '#050414');

  ctx.fillStyle = sphereGrad;
  ctx.beginPath();
  ctx.arc(planetX, planetY, planetR, 0, Math.PI * 2);
  ctx.fill();

  // Planet rim glow
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#00f0ff';
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.arc(planetX, planetY, planetR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Planetary rings (front half over planet)
  ctx.save();
  ctx.translate(planetX, planetY);
  ctx.rotate(-0.42);
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, planetR * 2.4, planetR * 0.55, 0, 0, Math.PI);
  ctx.fill();
  ctx.restore();

  return canvas.toBuffer('image/png');
}

// 4. Starlight Minimal: Soft lavender-indigo cosmos + glowing celestial orb + ethereal clouds
function renderStarlightMinimal() {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(4128);

  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, '#0c0f2b');
  bg.addColorStop(0.45, '#171a48');
  bg.addColorStop(0.8, '#26215c');
  bg.addColorStop(1, '#151740');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawStars(ctx, 350, rand, ['#ffffff', '#e0e7ff', '#f3e8ff', '#bae6fd']);

  // Soft ethereal lavender clouds
  drawNebulaCloud(ctx, WIDTH * 0.3, HEIGHT * 0.4, 600, 360, 0.2, [
    [0, 'rgba(165, 180, 252, 0.28)'],
    [0.5, 'rgba(192, 132, 252, 0.16)'],
    [1, 'transparent'],
  ]);
  drawNebulaCloud(ctx, WIDTH * 0.75, HEIGHT * 0.55, 520, 340, -0.25, [
    [0, 'rgba(129, 140, 248, 0.24)'],
    [0.6, 'rgba(147, 51, 234, 0.12)'],
    [1, 'transparent'],
  ]);

  // Glowing ethereal crescent moon/orb in upper right
  const moonX = WIDTH * 0.84;
  const moonY = HEIGHT * 0.22;
  const moonR = 85;

  ctx.save();
  // Moon glow
  const mGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.8, moonX, moonY, moonR * 2.8);
  mGlow.addColorStop(0, 'rgba(224, 231, 255, 0.6)');
  mGlow.addColorStop(0.4, 'rgba(165, 180, 252, 0.25)');
  mGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = mGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Moon body
  const moonGrad = ctx.createRadialGradient(
    moonX - moonR * 0.3,
    moonY - moonR * 0.3,
    moonR * 0.1,
    moonX,
    moonY,
    moonR,
  );
  moonGrad.addColorStop(0, '#ffffff');
  moonGrad.addColorStop(0.4, '#e0e7ff');
  moonGrad.addColorStop(0.85, '#a5b4fc');
  moonGrad.addColorStop(1, '#6366f1');

  ctx.fillStyle = moonGrad;
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return canvas.toBuffer('image/png');
}

// 5. Purple Horizon: Royal purple nebula band sweeping across horizon + deep starry sky
function renderPurpleHorizon() {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(5273);

  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, '#09041a');
  bg.addColorStop(0.4, '#1b0a38');
  bg.addColorStop(0.8, '#2a0e54');
  bg.addColorStop(1, '#110522');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawStars(ctx, 430, rand, ['#ffffff', '#f5d0fe', '#fae8ff', '#d8b4fe']);

  // Broad glowing purple nebula band
  drawNebulaCloud(ctx, WIDTH * 0.5, HEIGHT * 0.45, 900, 380, 0.12, [
    [0, 'rgba(168, 85, 247, 0.45)'],
    [0.45, 'rgba(147, 51, 234, 0.32)'],
    [0.75, 'rgba(192, 132, 252, 0.15)'],
    [1, 'transparent'],
  ]);
  drawNebulaCloud(ctx, WIDTH * 0.78, HEIGHT * 0.3, 480, 320, -0.3, [
    [0, 'rgba(236, 72, 153, 0.35)'],
    [0.55, 'rgba(126, 34, 206, 0.2)'],
    [1, 'transparent'],
  ]);

  // Horizon glow at bottom
  const hGlow = ctx.createLinearGradient(0, HEIGHT * 0.65, 0, HEIGHT);
  hGlow.addColorStop(0, 'transparent');
  hGlow.addColorStop(0.7, 'rgba(147, 51, 234, 0.22)');
  hGlow.addColorStop(1, 'rgba(192, 132, 252, 0.35)');
  ctx.fillStyle = hGlow;
  ctx.fillRect(0, HEIGHT * 0.65, WIDTH, HEIGHT * 0.35);

  return canvas.toBuffer('image/png');
}

// 6. Cosmic Slate: Deep slate obsidian cosmos + glowing blue planet + distant galaxy swirl
function renderCosmicSlate() {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(6311);

  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, '#040712');
  bg.addColorStop(0.48, '#0b1326');
  bg.addColorStop(0.85, '#111d38');
  bg.addColorStop(1, '#080d1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawStars(ctx, 400, rand, ['#ffffff', '#bae6fd', '#cbd5e1', '#93c5fd']);

  // Distant galaxy swirl in upper left
  const gx = WIDTH * 0.25;
  const gy = HEIGHT * 0.28;
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(-0.55);

  const galaxyGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 340);
  galaxyGrad.addColorStop(0, 'rgba(240, 249, 255, 0.85)');
  galaxyGrad.addColorStop(0.25, 'rgba(56, 189, 248, 0.45)');
  galaxyGrad.addColorStop(0.55, 'rgba(99, 102, 241, 0.25)');
  galaxyGrad.addColorStop(0.85, 'rgba(30, 41, 59, 0.12)');
  galaxyGrad.addColorStop(1, 'transparent');

  ctx.fillStyle = galaxyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 360, 120, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Partially eclipsed planet on lower right
  const px = WIDTH * 0.88;
  const py = HEIGHT * 0.72;
  const pr = 240;

  ctx.save();
  const pGlow = ctx.createRadialGradient(px, py, pr * 0.8, px, py, pr * 1.6);
  pGlow.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
  pGlow.addColorStop(0.4, 'rgba(30, 58, 138, 0.25)');
  pGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = pGlow;
  ctx.beginPath();
  ctx.arc(px, py, pr * 1.6, 0, Math.PI * 2);
  ctx.fill();

  const planetGrad = ctx.createRadialGradient(
    px - pr * 0.4,
    py - pr * 0.4,
    pr * 0.1,
    px,
    py,
    pr,
  );
  planetGrad.addColorStop(0, '#38bdf8');
  planetGrad.addColorStop(0.3, '#1e40af');
  planetGrad.addColorStop(0.7, '#0f172a');
  planetGrad.addColorStop(1, '#020617');

  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(147, 197, 253, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  return canvas.toBuffer('image/png');
}

async function main() {
  const publicDir = path.resolve('public', 'backgrounds');
  const distDir = path.resolve('dist', 'backgrounds');

  fs.mkdirSync(publicDir, { recursive: true });
  fs.mkdirSync(distDir, { recursive: true });

  const renders = [
    { name: 'galaxy-night.png', fn: renderGalaxyNight },
    { name: 'aurora-dream.png', fn: renderAuroraDream },
    { name: 'nebula-pro.png', fn: renderNebulaPro },
    { name: 'starlight-minimal.png', fn: renderStarlightMinimal },
    { name: 'purple-horizon.png', fn: renderPurpleHorizon },
    { name: 'cosmic-slate.png', fn: renderCosmicSlate },
  ];

  for (const { name, fn } of renders) {
    console.log(`Rendering ${name}...`);
    const buffer = fn();
    fs.writeFileSync(path.join(publicDir, name), buffer);
    fs.writeFileSync(path.join(distDir, name), buffer);
    console.log(`Saved ${name} (${(buffer.length / 1024).toFixed(1)} KB)`);
  }

  console.log('All 6 cosmic wallpapers rendered successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
