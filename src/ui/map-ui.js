import { renderWorldScene } from './world-scene.js';

function findNpcAt(map, x, y) {
  return (map.npcs ?? []).find((npc) => npc.x === x && npc.y === y) ?? null;
}

function findObjectAt(map, x, y) {
  return (map.objects ?? []).find((object) => object.x === x && object.y === y) ?? null;
}

export function getCenteredScrollLeft({ itemCenter, viewportWidth, contentWidth }) {
  const safeViewport = Math.max(0, Number(viewportWidth) || 0);
  const safeContent = Math.max(safeViewport, Number(contentWidth) || 0);
  const maxScroll = Math.max(0, safeContent - safeViewport);
  const centered = (Number(itemCenter) || 0) - safeViewport / 2;
  return Math.min(maxScroll, Math.max(0, centered));
}

export function shouldRecenterPlayer({ itemCenterInViewport, viewportWidth }) {
  const width = Math.max(0, Number(viewportWidth) || 0);
  if (!width) return false;
  const center = Number(itemCenterInViewport) || 0;
  return center < width * 0.28 || center > width * 0.72;
}

function keepPlayerVisible(grid) {
  const playerTile = grid.querySelector('.player-tile');
  if (!playerTile) return;

  const recenter = () => {
    if (grid.scrollWidth <= grid.clientWidth + 1) return;

    const gridRect = grid.getBoundingClientRect();
    const tileRect = playerTile.getBoundingClientRect();
    const itemCenterInViewport = tileRect.left - gridRect.left + tileRect.width / 2;
    if (!shouldRecenterPlayer({ itemCenterInViewport, viewportWidth: grid.clientWidth })) return;

    const itemCenter = grid.scrollLeft + itemCenterInViewport;
    const left = getCenteredScrollLeft({
      itemCenter,
      viewportWidth: grid.clientWidth,
      contentWidth: grid.scrollWidth
    });
    const reducedMotion = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (typeof grid.scrollTo === 'function') {
      grid.scrollTo({ left, behavior: reducedMotion ? 'auto' : 'smooth' });
    } else {
      grid.scrollLeft = left;
    }
  };

  if (typeof globalThis.requestAnimationFrame === 'function') globalThis.requestAnimationFrame(recenter);
  else recenter();
}

const mapViews = new WeakMap();

export function mapLayoutKey(map) {
  return JSON.stringify([map.id, map.width, map.height, map.npcs ?? [], map.objects ?? [], map.blocked ?? [], map.transitions ?? []]);
}

export function renderMapGrid({ container, map, player }) {
  if (!container || !map) return;

  const key = mapLayoutKey(map);
  if (renderWorldScene({ container, map, player, layoutKey: key })) return;
  let view = mapViews.get(container);
  if (!view || view.key !== key || view.grid.parentNode !== container) {
    const grid = document.createElement('div');
    grid.className = 'map-grid';
    grid.style.setProperty('--map-width', map.width);
    const tiles = new Map();

    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        const tile = document.createElement('div');
        tile.className = 'map-tile';
        tile.dataset.x = x;
        tile.dataset.y = y;
        const npc = findNpcAt(map, x, y);
        const object = findObjectAt(map, x, y);
        const exit = (map.transitions ?? []).find(t => t.x === x && t.y === y);
        if (npc) {
          tile.classList.add('npc-tile');
          tile.title = npc.id;
          tile.textContent = '●';
        }
        if (object) {
          tile.classList.add('object-tile');
          tile.title = object.id;
          tile.textContent = '■';
        }
        if (exit) {
          tile.classList.add('transition-tile');
          if (!tile.title) tile.title = exit.targetMap;
          if (!tile.textContent) tile.textContent = '↗';
        }
        if (map.blocked?.some(blocked => blocked.x === x && blocked.y === y)) {
          tile.classList.add('blocked-tile');
        }
        tiles.set(x + ',' + y, { tile, symbol: tile.textContent });
        grid.appendChild(tile);
      }
    }

    container.replaceChildren(grid);
    view = { key, grid, tiles, playerKey: null };
    mapViews.set(container, view);
  }

  const grid = view.grid;
  const nextKey = player?.position ? player.position.x + ',' + player.position.y : null;
  if (view.playerKey !== nextKey) {
    const previous = view.tiles.get(view.playerKey);
    if (previous) {
      previous.tile.classList.remove('player-tile');
      previous.tile.textContent = previous.symbol;
    }
    const current = view.tiles.get(nextKey);
    if (current) {
      current.tile.classList.add('player-tile');
      current.tile.textContent = '◆';
    }
    view.playerKey = nextKey;
  }
  keepPlayerVisible(grid);
}

export function renderMapLabel({ container, map, player }) {
  if (!container || !map) return;
  const facing = player.facing ? ` Facing:${player.facing}` : '';
  container.textContent = `${map.displayName} — X:${player.position.x} Y:${player.position.y}${facing}`;
}
