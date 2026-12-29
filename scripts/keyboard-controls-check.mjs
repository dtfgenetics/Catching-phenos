import assert from 'node:assert/strict';
import { shouldDeferActivationToNativeControl } from '../src/ui/keyboard-controls.js';

const controlSelectors = [
  ['button', 'starter and action buttons'],
  ['a[href]', 'links'],
  ['input', 'input fields'],
  ['textarea', 'text areas'],
  ['select', 'select fields'],
  ['[role="button"]', 'ARIA buttons'],
  ['[role="link"]', 'ARIA links'],
  ['[contenteditable]:not([contenteditable="false"])', 'editable content']
];

for (const [selector, label] of controlSelectors) {
  const target = {
    closest(query) {
      return query.split(', ').includes(selector) ? { selector } : null;
    }
  };
  assert.equal(shouldDeferActivationToNativeControl(target), true, `${label} should retain native Enter/Space activation`);
}

assert.equal(shouldDeferActivationToNativeControl({ closest: () => null }), false, 'ordinary page content should allow the game shortcut');
assert.equal(shouldDeferActivationToNativeControl(null), false, 'a missing event target should not throw');

console.log('PhenoQuest keyboard control routing checks passed.');
