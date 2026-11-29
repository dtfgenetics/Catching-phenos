import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getCenteredScrollLeft, shouldRecenterPlayer, mapLayoutKey } from '../src/ui/map-ui.js';

assert.equal(
  getCenteredScrollLeft({ itemCenter: 40, viewportWidth: 320, contentWidth: 520 }),
  0,
  'player near the left edge must not scroll before map origin'
);
assert.equal(
  getCenteredScrollLeft({ itemCenter: 260, viewportWidth: 320, contentWidth: 520 }),
  100,
  'player in a wide map must center inside the mobile viewport'
);
assert.equal(
  getCenteredScrollLeft({ itemCenter: 500, viewportWidth: 320, contentWidth: 520 }),
  200,
  'player near the right edge must clamp to the map maximum scroll'
);
assert.equal(
  getCenteredScrollLeft({ itemCenter: 100, viewportWidth: 520, contentWidth: 320 }),
  0,
  'maps narrower than the viewport must never scroll'
);

assert.equal(shouldRecenterPlayer({ itemCenterInViewport: 40, viewportWidth: 320 }), true);
assert.equal(shouldRecenterPlayer({ itemCenterInViewport: 160, viewportWidth: 320 }), false);
assert.equal(shouldRecenterPlayer({ itemCenterInViewport: 285, viewportWidth: 320 }), true);

const source = fs.readFileSync('src/ui/map-ui.js', 'utf8');
for (const required of [
  "grid.querySelector('.player-tile')",
  'grid.scrollWidth <= grid.clientWidth + 1',
  'getBoundingClientRect()',
  "prefers-reduced-motion: reduce",
  'grid.scrollTo({ left, behavior:',
  'globalThis.requestAnimationFrame(recenter)',
  'keepPlayerVisible(grid)'
]) {
  assert.ok(source.includes(required), `map renderer missing player-follow behavior: ${required}`);
}

const mapFiles = [
  'data/maps/seedling_town.json',
  'data/maps/greenhouse.json',
  'data/maps/terp_fields.json',
  'data/maps/aroma_trial_greenhouse.json'
];
const maps = mapFiles.map((file) => JSON.parse(fs.readFileSync(file, 'utf8')));
assert.ok(maps.some((map) => map.width >= 20), 'viewport regression must cover at least one map wider than a phone view');

console.log('PhenoQuest map viewport check passed: wide maps recenter only when the player approaches a horizontal edge.');

const map = maps[0];
assert.equal(mapLayoutKey(map), mapLayoutKey(structuredClone(map)), 'Equivalent map data must retain the same view.');
assert.notEqual(mapLayoutKey(map), mapLayoutKey({...map, blocked: [...(map.blocked ?? []), {x:2,y:2}]}), 'Changed collision layout must invalidate the view.');
assert.notEqual(mapLayoutKey(map), mapLayoutKey({...map, id:'other'}), 'Entering another region must rebuild the view.');
assert.ok(source.includes('new WeakMap()'), 'Map views must be scoped to their containers.');

import { cameraOffset, interpolatePosition, viewportDimensions } from '../src/ui/world-scene.js';
assert.equal(cameraOffset(0,20,320),0);
assert.equal(cameraOffset(19,20,320),480);
assert.equal(cameraOffset(5,5,320),0);
assert.deepEqual(interpolatePosition({x:1,y:2},{x:2,y:2},0.5),{x:1.5,y:2});
assert.deepEqual(interpolatePosition({x:1,y:2},{x:1,y:3},2),{x:1,y:3});

assert.deepEqual(viewportDimensions(800,480,320),{width:320,height:230});
assert.deepEqual(viewportDimensions(160,120,800),{width:160,height:115});
assert.deepEqual(viewportDimensions(1000,1000,900),{width:720,height:518});
assert.deepEqual(viewportDimensions(800,480,280),{width:280,height:202});
