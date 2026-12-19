'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Logical playfield; scaled to fit any phone screen.
const W = 360, H = 640;
const PLAYER_Y = H - 110, PLAYER_R = 14;
const BEST_KEY = 'flipdash.best';

let scale = 1;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = W * scale + 'px';
  canvas.style.height = H * scale + 'px';
  canvas.width = Math.round(W * scale * dpr);
  canvas.height = Math.round(H * scale * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let state, player, obstacles, stars, particles, score, best, time, spawnIn, starIn, shake;

function loadBest() {
  try { return parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { return 0; }
}
function saveBest(v) {
  try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) { /* storage unavailable */ }
}

function reset() {
  player = { x: W / 2, dir: 1 };
  obstacles = []; stars = []; particles = [];
  score = 0; time = 0; spawnIn = 0.8; starIn = 2.5; shake = 0;
}

best = loadBest();
reset();
state = 'menu';

// Difficulty ramps with survival time and levels off.
function difficulty() { return Math.min(1, time / 60); }
function playerSpeed() { return 190 + 110 * difficulty(); }
function fallSpeed() { return 170 + 230 * difficulty(); }

function spawnObstacle() {
  const w = 50 + Math.random() * (90 + 50 * difficulty());
  obstacles.push({ x: Math.random() * (W - w), y: -24, w, h: 20, passed: false });
}
function spawnStar() {
  stars.push({ x: 30 + Math.random() * (W - 60), y: -16, r: 10 });
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 220;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, color });
  }
}

function tap() {
  if (state === 'playing') {
    player.dir *= -1;
  } else if (state === 'menu' || (state === 'over' && time > 0.4)) {
    reset();
    state = 'playing';
  }
}
canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) tap(); }
});

function circleHitsRect(cx, cy, r, o) {
  const nx = Math.max(o.x, Math.min(cx, o.x + o.w));
  const ny = Math.max(o.y, Math.min(cy, o.y + o.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}

function gameOver() {
  state = 'over';
  time = 0;
  shake = 0.35;
  burst(player.x, PLAYER_Y, '#ff5d73', 28);
  if (score > best) { best = score; saveBest(best); }
}

function update(dt) {
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter((p) => p.life > 0);
  shake = Math.max(0, shake - dt);
  time += dt;
  if (state !== 'playing') return;

  player.x += player.dir * playerSpeed() * dt;
  if (player.x < PLAYER_R) { player.x = PLAYER_R; player.dir = 1; }
  if (player.x > W - PLAYER_R) { player.x = W - PLAYER_R; player.dir = -1; }

  spawnIn -= dt;
  if (spawnIn <= 0) { spawnObstacle(); spawnIn = 0.95 - 0.5 * difficulty(); }
  starIn -= dt;
  if (starIn <= 0) { spawnStar(); starIn = 2 + Math.random() * 2; }

  const v = fallSpeed() * dt;
  for (const o of obstacles) {
    o.y += v;
    if (!o.passed && o.y > PLAYER_Y + PLAYER_R) { o.passed = true; score += 1; }
    if (circleHitsRect(player.x, PLAYER_Y, PLAYER_R - 2, o)) { gameOver(); return; }
  }
  for (const s of stars) {
    s.y += v;
    if ((s.x - player.x) ** 2 + (s.y - PLAYER_Y) ** 2 < (s.r + PLAYER_R) ** 2) {
      s.taken = true; score += 5; burst(s.x, s.y, '#ffd166', 12);
    }
  }
  obstacles = obstacles.filter((o) => o.y < H + 30);
  stars = stars.filter((s) => !s.taken && s.y < H + 30);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(str, x, y, size, color, weight) {
  ctx.font = `${weight || 700} ${size}px -apple-system, system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(str, x, y);
}

function draw() {
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * 12 * shake, (Math.random() - 0.5) * 12 * shake);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1b2550'); g.addColorStop(1, '#0d1226');
  ctx.fillStyle = g;
  ctx.fillRect(-10, -10, W + 20, H + 20);

  ctx.fillStyle = '#ff5d73';
  for (const o of obstacles) { roundRect(o.x, o.y, o.w, o.h, 8); ctx.fill(); }

  ctx.fillStyle = '#ffd166';
  for (const s of stars) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / 0.6);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  if (state !== 'over') {
    ctx.fillStyle = '#4de2c5';
    ctx.beginPath(); ctx.arc(player.x, PLAYER_Y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0d1226';
    ctx.beginPath(); ctx.arc(player.x + player.dir * 5, PLAYER_Y - 2, 3, 0, Math.PI * 2); ctx.fill();
  }

  if (state === 'playing') {
    text(String(score), W / 2, 70, 44, 'rgba(255,255,255,0.9)');
  } else if (state === 'menu') {
    text('FLIP DASH', W / 2, 230, 44, '#ffffff', 800);
    text('Tap to flip direction', W / 2, 275, 18, '#aab4e0', 500);
    text('Dodge the bars, grab the stars', W / 2, 300, 18, '#aab4e0', 500);
    text('TAP TO START', W / 2, 390, 22, '#4de2c5');
    text('Best ' + best, W / 2, 425, 16, '#aab4e0', 500);
  } else {
    text('GAME OVER', W / 2, 230, 40, '#ffffff', 800);
    text(String(score), W / 2, 300, 64, '#4de2c5', 800);
    text(score >= best && score > 0 ? 'New best!' : 'Best ' + best, W / 2, 335, 18, '#aab4e0', 500);
    text('TAP TO RETRY', W / 2, 410, 22, '#ffd166');
  }
  ctx.restore();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
