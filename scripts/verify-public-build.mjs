import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const repoRoot = process.cwd();
const gameRoot = path.join(repoRoot, 'dist', 'games', 'phenoquest');
const entryPath = path.join(gameRoot, 'game.js');
const lineageEntryPath = path.join(gameRoot, 'lineage-runtime.js');
const experienceEntryPath = path.join(gameRoot, 'experience-v2.js');

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else files.push(fullPath);
  }
  return files;
}

for (const required of [
  'index.html',
  'style.css',
  'experience-v2.css',
  'lineage-restoration-v1.css',
  'game.js',
  'lineage-runtime.js',
  'experience-v2.js',
  'build-meta.json',
  '_runtime/src/engine/battle.js',
  '_runtime/src/engine/breeding.js',
  '_runtime/src/engine/first-session.js',
  '_runtime/src/engine/lineage-timers.js',
  '_runtime/src/engine/lineage-result-factory.js',
  '_runtime/src/engine/lineage-restoration.js',
  '_runtime/src/engine/save.js',
  '_runtime/src/ui/combat-ui.js',
  '_runtime/src/ui/world-scene.js',
  '_runtime/src/ui/first-session-ui.js',
  '_runtime/src/ui/lineage-lab-ui.js',
  '_runtime/src/ui/lineage-restoration-ui.js',
  '_runtime/data/phenos/mvp_units.json',
  '_runtime/data/encounters/terp_fields.json',
  '_runtime/data/breeding/pairing_rules_mvp.json',
  '_runtime/data/breeding/result_units_mvp.json',
  '_runtime/data/breeding/restoration_goals_mvp.json'
]) {
  const fullPath = path.join(gameRoot, required);
  if (!await exists(fullPath)) throw new Error(`Production package missing required file: ${required}`);
}

if (await exists(path.join(repoRoot, 'dist', 'src')) || await exists(path.join(repoRoot, 'dist', 'data'))) {
  throw new Error('Production package leaked src or data into the site root. Runtime must remain route-local.');
}

const indexHtml = await readFile(path.join(gameRoot, 'index.html'), 'utf8');
for (const marker of ['./style.css', './experience-v2.css', './lineage-restoration-v1.css', './game.js', './lineage-runtime.js', './experience-v2.js']) {
  if (!indexHtml.includes(marker)) throw new Error(`Production index is missing route-local asset ${marker}.`);
}
if (!indexHtml.includes('first-session-guide') || !indexHtml.includes('journey-nav')) {
  throw new Error('Production index is missing guided first-session surfaces.');
}

const style = await readFile(path.join(gameRoot, 'style.css'), 'utf8');
if (/html\s*,\s*body\s*\{[^}]*overflow-x\s*:\s*hidden/i.test(style)) {
  throw new Error('Production PhenoQuest must fix intrinsic widths instead of hiding page-level horizontal overflow.');
}
for (const marker of ['min-width: 0', 'min-height: 44px', 'overscroll-behavior-inline: contain', '@media (max-width:390px)']) {
  if (!style.includes(marker)) throw new Error(`Production responsive contract is missing: ${marker}`);
}
const experienceCss = await readFile(path.join(gameRoot, 'experience-v2.css'), 'utf8');
const experienceJs = await readFile(path.join(gameRoot, 'experience-v2.js'), 'utf8');
if (!experienceCss.includes('top:calc(var(--dtf-global-header-height,74px) + 8px)')) {
  throw new Error('PhenoQuest sticky journey nav must clear the DTF global header.');
}
if (!experienceCss.includes('.journey-nav button{flex:0 0 auto;min-height:44px')) {
  throw new Error('PhenoQuest journey navigation must retain 44px touch targets.');
}
if (!experienceJs.includes("prefers-reduced-motion: reduce") || !experienceJs.includes("reducedMotion ? 'auto' : 'smooth'")) {
  throw new Error('PhenoQuest journey navigation must respect reduced-motion scrolling.');
}

for (const browserEntryPath of [entryPath, lineageEntryPath, experienceEntryPath]) {
  const source = await readFile(browserEntryPath, 'utf8');
  if (source.includes('../../../src/') || source.includes('../../../data/')) {
    throw new Error(`Production entry ${path.basename(browserEntryPath)} contains repository-relative paths.`);
  }
  if (!source.includes('./_runtime/src/')) {
    throw new Error(`Production entry ${path.basename(browserEntryPath)} is not wired to the route-local source runtime.`);
  }
}

for (const dataEntryPath of [entryPath, lineageEntryPath]) {
  const source = await readFile(dataEntryPath, 'utf8');
  if (!source.includes('./_runtime/data/')) {
    throw new Error(`Production entry ${path.basename(dataEntryPath)} is not wired to route-local data.`);
  }
}

const experienceEntry = await readFile(experienceEntryPath, 'utf8');
if (!experienceEntry.includes('first-session.js') || !experienceEntry.includes('first-session-ui.js')) {
  throw new Error('Guided experience runtime is not wired to canonical first-session modules.');
}

const entry = await readFile(entryPath, 'utf8');
const javascriptFiles = (await walk(gameRoot)).filter((file) => file.endsWith('.js'));
const importPattern = /(?:import|export)\s+(?:[^'";]+?\s+from\s+)?['"]([^'"]+)['"]/g;
let importCount = 0;

for (const file of javascriptFiles) {
  const source = await readFile(file, 'utf8');
  for (const match of source.matchAll(importPattern)) {
    const specifier = match[1];
    if (!specifier.startsWith('.')) continue;
    importCount += 1;
    const resolved = path.resolve(path.dirname(file), specifier);
    if (!await exists(resolved)) {
      throw new Error(`Broken relative import in ${path.relative(gameRoot, file)}: ${specifier}`);
    }
  }
}

const dataMatches = [...entry.matchAll(/['"](\.\/_runtime\/data\/[^'"]+\.json)['"]/g)].map((match) => match[1]);
if (dataMatches.length < 10) {
  throw new Error(`Expected the production entry to reference the canonical MVP data set; found ${dataMatches.length} JSON paths.`);
}
for (const dataPath of dataMatches) {
  const resolved = path.resolve(path.dirname(entryPath), dataPath);
  if (!await exists(resolved)) throw new Error(`Missing production data dependency: ${dataPath}`);
}

const lineageEntry = await readFile(lineageEntryPath, 'utf8');
for (const lineageDataMarker of ['pairing_rules_mvp.json', 'result_units_mvp.json', 'restoration_goals_mvp.json']) {
  if (!lineageEntry.includes(lineageDataMarker)) {
    throw new Error(`Production lineage runtime is missing canonical data: ${lineageDataMarker}`);
  }
}
if (!lineageEntry.includes('lineage-restoration.js') || !lineageEntry.includes('lineage-restoration-ui.js')) {
  throw new Error('Production lineage runtime is not wired to canonical restoration engine and UI modules.');
}

console.log(`Verified PhenoQuest production package: ${javascriptFiles.length} JavaScript files, ${importCount} relative module imports, ${dataMatches.length} core JSON dependencies, responsive containment, guided first run, Lineage Lab and restoration runtime included.`);
