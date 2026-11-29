// State-driven graphical scene. Gameplay remains owned by the canonical engine.
const TILE = 40;
const views = new WeakMap();
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function cameraOffset(position, worldSize, viewportSize) {
  return clamp((position + 0.5) * TILE - viewportSize / 2, 0, Math.max(0, worldSize * TILE - viewportSize));
}

export function interpolatePosition(from, to, progress) {
  const t = clamp(progress, 0, 1);
  const ease = t * t * (3 - 2 * t);
  return { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease };
}

export function viewportDimensions(worldWidth, worldHeight, containerWidth) {
  const width = Math.min(worldWidth, Math.max(1, Math.min(720, Math.floor(containerWidth) || 320)));
  return { width, height: Math.min(worldHeight, Math.max(1, Math.round(width * 0.72))) };
}

function disposeView(view) {
  if (!view) return;
  if (view.frame != null) globalThis.cancelAnimationFrame?.(view.frame);
  view.observer?.disconnect();
  view.frame = null;
}

function drawPerson(ctx, x, y, color, facing = 'down', stride = 0) {
  ctx.save();
  ctx.translate(x * TILE + TILE / 2, y * TILE + TILE / 2);
  ctx.fillStyle = '#0005';
  ctx.beginPath(); ctx.ellipse(0, 13, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26332e';
  ctx.fillRect(-7, 7, 5, 9 + stride); ctx.fillRect(2, 7, 5, 9 - stride);
  ctx.fillStyle = color; ctx.fillRect(-10, -6, 20, 15);
  ctx.fillStyle = '#e4b98b'; ctx.fillRect(-7, -16, 14, 12);
  ctx.fillStyle = '#473b29'; ctx.fillRect(-9, -19, 18, 6);
  ctx.fillStyle = '#f5d16f'; ctx.fillRect(-10, 3, 20, 3);
  if (facing !== 'up') {
    ctx.fillStyle = '#26332e';
    const offset = facing === 'left' ? -3 : facing === 'right' ? 3 : 0;
    ctx.fillRect(-4 + offset, -11, 2, 2); ctx.fillRect(2 + offset, -11, 2, 2);
  }
  ctx.restore();
}

function paintTerrain(ctx, map) {
  const interior = /greenhouse/i.test(map.id);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const px = x * TILE, py = y * TILE;
      const variant = (x * 17 + y * 31) % 3;
      ctx.fillStyle = (interior ? ['#53625a','#596860','#4c5c53'] : ['#496b3e','#4e7143','#45663b'])[variant];
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = interior ? '#ffffff09' : '#a5c77a33';
      ctx.fillRect(px + 7 + variant * 5, py + 9, 3, 6);
      ctx.fillRect(px + 24, py + 28 - variant * 4, 5, 2);
    }
  }
  for (const p of map.blocked ?? []) {
    const x = p.x * TILE, y = p.y * TILE;
    ctx.fillStyle = '#293d30'; ctx.fillRect(x + 2, y + 2, 36, 36);
    ctx.fillStyle = '#6d8056'; ctx.fillRect(x + 4, y + 4, 32, 7);
    ctx.fillStyle = '#3b513a'; ctx.fillRect(x + 8, y + 15, 24, 19);
  }
  for (const p of map.transitions ?? []) {
    const x = p.x * TILE, y = p.y * TILE;
    ctx.fillStyle = '#bc9957'; ctx.fillRect(x + 5, y + 5, 30, 30);
    ctx.fillStyle = '#59472d'; ctx.fillRect(x + 10, y + 10, 20, 25);
    ctx.fillStyle = '#ffe7a0'; ctx.fillRect(x + 22, y + 21, 4, 4);
  }
  for (const p of map.objects ?? []) {
    const x = p.x * TILE, y = p.y * TILE;
    ctx.fillStyle = '#5d3b24'; ctx.fillRect(x + 8, y + 10, 24, 24);
    ctx.fillStyle = '#c69b56'; ctx.fillRect(x + 8, y + 10, 24, 7);
    ctx.fillStyle = '#f4db8d'; ctx.fillRect(x + 18, y + 19, 4, 5);
  }
}

export function renderWorldScene({ container, map, player, layoutKey }) {
  if (!container || !map || !player?.position || !Number.isInteger(map.width) || !Number.isInteger(map.height) || map.width < 1 || map.height < 1 || map.width > 100 || map.height > 100) return false;
  let view = views.get(container);
  if (!view || view.key !== layoutKey || view.canvas.parentNode !== container) {
    disposeView(view);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const terrain = document.createElement('canvas');
    const terrainCtx = terrain.getContext('2d');
    if (!ctx || !terrainCtx) return false;
    canvas.className = 'world-scene';
    canvas.setAttribute('role', 'img');
    canvas.style.cssText = 'display:block;width:100%;height:auto;max-width:100%;border-radius:14px;border:1px solid #728657;image-rendering:pixelated;';
    terrain.width = map.width * TILE; terrain.height = map.height * TILE;
    paintTerrain(terrainCtx, map);
    container.replaceChildren(canvas);
    view = { key: layoutKey, canvas, ctx, terrain, position: {...player.position}, target: {...player.position}, frame: null };
    views.set(container, view);
    if (typeof globalThis.ResizeObserver === 'function') {
      view.observer = new ResizeObserver(() => {
        if (views.get(container) !== view || canvas.parentNode !== container) {
          disposeView(view);
          return;
        }
        if (!container.clientWidth || !view.latest) return;
        const dims = viewportDimensions(terrain.width, terrain.height, container.clientWidth);
        if (canvas.width !== dims.width || canvas.height !== dims.height) {
          renderWorldScene(view.latest);
        }
      });
      view.observer.observe(container);
    }
  }
  view.latest = { container, map, player, layoutKey };
  const { canvas, ctx, terrain } = view;
  canvas.setAttribute('aria-label', map.displayName + ', player at ' + player.position.x + ', ' + player.position.y + ', facing ' + (player.facing ?? 'down'));
  if (view.frame != null) globalThis.cancelAnimationFrame?.(view.frame);
  const from = {...view.position}, to = {...player.position};
  const previousTarget = view.target;
  view.target = to;
  const { width, height } = viewportDimensions(terrain.width, terrain.height, container.clientWidth);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const animate = !reduced && Math.abs(previousTarget.x-to.x)+Math.abs(previousTarget.y-to.y) <= 1 && Math.abs(from.x-to.x)+Math.abs(from.y-to.y) <= 2 && (from.x!==to.x || from.y!==to.y) && typeof globalThis.requestAnimationFrame === 'function';
  let started;
  function draw(now) {
    if (views.get(container) !== view || canvas.parentNode !== container) return;
    started ??= now;
    const t = animate ? clamp((now-started)/160,0,1) : 1;
    view.position = interpolatePosition(from,to,t);
    const ox = cameraOffset(view.position.x,map.width,width), oy = cameraOffset(view.position.y,map.height,height);
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(terrain,ox,oy,width,height,0,0,width,height);
    ctx.save(); ctx.translate(-ox,-oy);
    const actors = (map.npcs ?? []).map(n => ({...n, color:'#b27951', facing:'down'}));
    actors.push({...view.position, color:'#8aca77', facing:player.facing, isPlayer:true});
    actors.sort((a,b)=>a.y-b.y);
    for (const actor of actors) drawPerson(ctx,actor.x,actor.y,actor.color,actor.facing,actor.isPlayer && t<1 ? Math.sin(t*Math.PI*4)*3 : 0);
    ctx.restore();
    view.frame = t<1 ? globalThis.requestAnimationFrame(draw) : null;
  }
  draw(globalThis.performance?.now() ?? 0);
  return true;
}
