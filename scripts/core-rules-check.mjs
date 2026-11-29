import { vigorPercent, vigorLoss } from '../src/ui/combat-ui.js';
import { createCombatant, resolveAbility } from '../src/engine/battle.js';
import { chooseEnemyAction } from '../src/engine/combat-ai.js';
import { applyDialogueEffects, createDialogueSession, getCurrentDialogueLine, selectDialogueChoice } from '../src/engine/dialogue-runner.js';
import { resolveInteraction } from '../src/engine/interactions.js';
import { addItem, addMaterial } from '../src/engine/inventory.js';
import { createLineageResult } from '../src/engine/lineage-result-factory.js';
import {
  getRestorationCandidates,
  meetsRestorationQuality,
  restoreLineage
} from '../src/engine/lineage-restoration.js';
import { addLineageTimer, createLineageTimer, findLineageTimer, refreshLineageTimers } from '../src/engine/lineage-timers.js';
import { previewPairing } from '../src/engine/breeding.js';
import { hasStatus, tickStatuses } from '../src/engine/status-effects.js';
import { createDefaultSave } from '../src/engine/save.js';
import { readFile } from 'node:fs/promises';

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const defaultSave = createDefaultSave();
const dialogueRecords = await readJson('data/dialogue/mvp_dialogue.json');
const seedlingTown = await readJson('data/maps/seedling_town.json');
const abilities = await readJson('data/moves/mvp_abilities.json');
const pairingRules = await readJson('data/breeding/pairing_rules_mvp.json');
const resultUnits = await readJson('data/breeding/result_units_mvp.json');
const restorationGoals = await readJson('data/breeding/restoration_goals_mvp.json');

assert(Array.isArray(defaultSave.vaultGarden.restoredLineages), 'Default saves must include restoredLineages for migration-safe restoration progress.');

const inventorySnapshot = {
  items: [{ itemId: 'root_tonic', quantity: 1 }],
  materials: [{ speciesId: 'mango_puff', quantity: 2, tags: ['fruit'] }]
};
const itemEntryBefore = inventorySnapshot.items[0];
const materialEntryBefore = inventorySnapshot.materials[0];
const inventoryWithItem = addItem(inventorySnapshot, 'root_tonic', 2);
assert(inventorySnapshot.items[0].quantity === 1, 'Adding an item must not mutate the prior inventory snapshot.');
assert(inventoryWithItem.items[0].quantity === 3, 'Adding an item should update the returned inventory quantity.');
assert(inventoryWithItem.items[0] !== itemEntryBefore, 'Updated item entries should be copied instead of reused.');
const inventoryWithMaterial = addMaterial(inventorySnapshot, 'mango_puff', 1, ['resin']);
assert(inventorySnapshot.materials[0].quantity === 2, 'Adding material must not mutate the prior inventory snapshot.');
assert(inventorySnapshot.materials[0].tags.length === 1, 'Adding material tags must not mutate the prior tag array.');
assert(inventoryWithMaterial.materials[0].quantity === 3, 'Adding material should update the returned inventory quantity.');
assert(inventoryWithMaterial.materials[0].tags.includes('fruit') && inventoryWithMaterial.materials[0].tags.includes('resin'), 'Material tags should merge in the returned inventory.');
assert(inventoryWithMaterial.materials[0] !== materialEntryBefore, 'Updated material entries should be copied instead of reused.');

const introSession = createDialogueSession(dialogueRecords, 'calyx_intro', defaultSave);
assert(introSession.active, 'calyx_intro should start.');
assert(getCurrentDialogueLine(introSession)?.includes('Vault'), 'calyx_intro should return a line.');

const vaultChoice = selectDialogueChoice(introSession, dialogueRecords, 'ask_vault');
assert(vaultChoice.choice?.setsFlag === 'asked_about_vault', 'ask_vault choice should set asked_about_vault flag.');
assert(vaultChoice.session.record?.id === 'calyx_vault_explain', 'ask_vault should route to calyx_vault_explain.');
const choiceSave = applyDialogueEffects(defaultSave, vaultChoice.choice);
assert(choiceSave.quests.flags.asked_about_vault === true, 'Dialogue choice effect should write its flag.');

const interaction = resolveInteraction({
  map: seedlingTown,
  saveData: {
    ...defaultSave,
    player: {
      ...defaultSave.player,
      position: { x: 7, y: 4 },
      facing: 'down'
    }
  },
  direction: 'down'
});
assert(interaction.type === 'npc', 'Facing Professor Calyx should resolve an NPC interaction.');
assert(interaction.dialogueId === 'calyx_intro', 'Professor Calyx should open calyx_intro dialogue.');

const lineageRule = pairingRules.find((rule) => rule.id === 'mango_puff_x_terp_toad');
const unlockedPreview = previewPairing({
  rules: pairingRules,
  parentA: lineageRule.parentA,
  parentB: lineageRule.parentB,
  playerState: { rank: 'field_scout', unlockedRegions: ['seedling_town', 'terp_fields'] }
});
assert(unlockedPreview.allowed, 'Mango Puff x Terp Toad should unlock for field_scout with Terp Fields access.');
assert(unlockedPreview.ruleId === lineageRule.id, 'Lineage preview should expose its canonical rule ID to the browser runtime.');

const lineageTimer = createLineageTimer({
  id: 'test_lineage_timer',
  pairingRuleId: lineageRule.id,
  parentA: lineageRule.parentA,
  parentB: lineageRule.parentB,
  durationSeconds: 1,
  weatherAtStart: 'sweet_wind',
  cueAtStart: 'aroma_drift'
});
const withLineageTimer = addLineageTimer(defaultSave, lineageTimer);
assert(findLineageTimer(withLineageTimer, 'test_lineage_timer')?.type === 'lineage', 'Lineage timer should be stored in save.');
const refreshedLineageSave = refreshLineageTimers(withLineageTimer, lineageTimer.startTimestamp + 2000);
assert(findLineageTimer(refreshedLineageSave, 'test_lineage_timer')?.status === 'ready', 'Lineage timer should become ready.');
const lineageResult = createLineageResult({ pairingRule: lineageRule, resultUnits, timer: lineageTimer, random: () => 0 });
assert(lineageResult.source === 'lineage_lab', 'Lineage result should record lineage_lab source.');
assert(lineageResult.parents.includes('mango_puff'), 'Lineage result should preserve parent IDs.');
assert(lineageResult.quality === 'stable', 'Low weighted roll should produce the stable lineage quality.');

const keeperLineageResult = createLineageResult({ pairingRule: lineageRule, resultUnits, timer: lineageTimer, random: () => 0.99 });
assert(keeperLineageResult.quality === 'keeper_candidate', 'High weighted roll should reach the keeper-candidate quality band.');
assert(keeperLineageResult.isKeeper === true, 'Keeper-candidate lineage results should be flagged as keepers.');

assert(meetsRestorationQuality('stable', 'stable'), 'Stable offspring should satisfy a stable archive requirement.');
assert(!meetsRestorationQuality('stable', 'strong'), 'Stable offspring must not satisfy a strong archive requirement.');
assert(meetsRestorationQuality('keeper_candidate', 'strong'), 'Keeper-candidate offspring should satisfy a strong archive requirement.');

const aromaGoal = restorationGoals.find((goal) => goal.id === 'restore_aroma_echo');
const restorationSave = {
  ...defaultSave,
  vaultGarden: {
    ...defaultSave.vaultGarden,
    rootedUnits: [lineageResult]
  }
};
const restorationCandidates = getRestorationCandidates({ saveData: restorationSave, goals: restorationGoals });
const aromaCandidate = restorationCandidates.find((entry) => entry.goal.id === aromaGoal.id);
assert(aromaCandidate.qualifyingUnit?.id === lineageResult.id, 'A qualifying Lineage Lab offspring should be offered to its matching archive goal.');

const restored = restoreLineage(restorationSave, aromaGoal, lineageResult.id, 123456);
assert(restored.ok, 'A qualifying Lineage Lab offspring should restore its archive goal.');
assert(restored.saveData.vaultGarden.rootedUnits.length === 1, 'Restoration must preserve the living offspring in the Vault Garden.');
assert(restored.saveData.vaultGarden.rootedUnits[0].restorationIds.includes(aromaGoal.id), 'Restored living offspring should record the archive goal it proved.');
assert(restored.saveData.vaultGarden.restoredLineages.length === 1, 'Restoration should persist one archive record.');
assert(restored.saveData.world.archiveProgress.fruit_branch === 100, 'Restoration should advance its canonical archive branch progress.');
const duplicateRestore = restoreLineage(restored.saveData, aromaGoal, lineageResult.id, 123457);
assert(!duplicateRestore.ok && duplicateRestore.reason === 'already_restored', 'The same archive goal must not be restored twice.');

const frostedGoal = restorationGoals.find((goal) => goal.id === 'restore_frosted_orchard');
const underQualityUnit = {
  ...lineageResult,
  id: 'frosted_mango_test',
  speciesId: frostedGoal.resultSpeciesId,
  sourceRule: frostedGoal.sourceRule,
  quality: 'stable'
};
const underQualityAttempt = restoreLineage({
  ...defaultSave,
  vaultGarden: { ...defaultSave.vaultGarden, rootedUnits: [underQualityUnit] }
}, frostedGoal, underQualityUnit.id);
assert(!underQualityAttempt.ok && underQualityAttempt.reason === 'quality_too_low', 'Archive quality thresholds must reject under-qualified offspring.');

const sampleUnit = {
  id: 'sample_unit',
  displayName: 'Sample Unit',
  classes: ['fruit'],
  baseStats: { vigor: 20, power: 5, terps: 5, roots: 5, speed: 5, stability: 5 }
};

const attacker = createCombatant(sampleUnit, 1);
const defender = createCombatant(sampleUnit, 1);
const stickyTongue = abilities.find((ability) => ability.id === 'sticky_tongue');
const statusTurn = resolveAbility({ attacker, defender, ability: stickyTongue });
assert(hasStatus(statusTurn.defender, 'rootbound'), 'sticky_tongue should apply rootbound status.');

const resinGuard = abilities.find((ability) => ability.id === 'resin_guard');
const guardTurn = resolveAbility({ attacker, defender, ability: resinGuard });
assert(hasStatus(guardTurn.attacker, 'shielded'), 'resin_guard should apply shielded status.');
assert(!hasStatus(tickStatuses(guardTurn.attacker), 'shielded'), 'shielded should expire after one status tick.');

const chosenAction = chooseEnemyAction({
  opponent: attacker,
  player: defender,
  actions: abilities.filter((ability) => ['quick_sprout', 'root_bump'].includes(ability.id))
});
assert(chosenAction.id === 'root_bump', 'Enemy AI should choose stronger basic action when no special condition applies.');

console.log('Core gameplay rule check complete.');

assert(vigorPercent({vigor: 5, maxVigor: 20}) === 25, 'Battle HUD shows actual vigor ratio.');
assert(vigorPercent({vigor: -5, maxVigor: 20}) === 0, 'Battle HUD clamps depleted vigor.');
assert(vigorPercent({vigor: 30, maxVigor: 20}) === 100, 'Battle HUD clamps overfilled vigor.');
assert(vigorPercent({vigor: 5, maxVigor: 0}) === 0, 'Battle HUD handles invalid maximum.');
assert(vigorPercent({vigor: NaN, maxVigor: 20}) === 0, 'Battle HUD handles invalid vigor.');

assert(vigorLoss({unitId:'a',vigor:20},{unitId:'a',vigor:12}) === 8, 'Damage feedback reflects actual vigor loss.');
assert(vigorLoss({unitId:'a',vigor:12},{unitId:'a',vigor:20}) === 0, 'Recovery must not appear as damage.');
assert(vigorLoss({unitId:'a',vigor:20},{unitId:'b',vigor:12}) === 0, 'New combatants must not inherit old damage.');
assert(vigorLoss(null,{unitId:'a',vigor:12}) === 0, 'First encounter has no previous damage.');
