function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

export function vigorPercent(combatant) {
  const max = Number(combatant.maxVigor);
  const current = Number(combatant.vigor);
  return Number.isFinite(max) && max > 0 && Number.isFinite(current)
    ? Math.max(0, Math.min(100, current / max * 100)) : 0;
}

function fighter(combatant, side) {
  const card = element('section', 'combat-card battle-fighter battle-' + side);
  card.append(element('small', 'battle-side', side === 'player' ? 'Your Pheno' : 'Wild Pheno'));
  card.append(element('strong', 'battle-name', combatant.displayName));
  const classes = Array.isArray(combatant.classes) ? combatant.classes.join(' / ') : '';
  card.append(element('span', 'battle-class', [classes, combatant.level == null ? '' : 'Lv. ' + combatant.level].filter(Boolean).join(' · ')));
  const meter = element('div', 'battle-meter');
  meter.setAttribute('role', 'progressbar');
  meter.setAttribute('aria-label', combatant.displayName + ' vigor');
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', '100');
  const percent = vigorPercent(combatant);
  meter.setAttribute('aria-valuenow', String(Math.round(percent)));
  const fill = element('div', 'battle-meter-fill');
  fill.style.width = percent + '%';
  fill.dataset.critical = String(percent <= 25);
  meter.append(fill);
  card.append(meter, element('span', 'battle-stat', 'Vigor: ' + combatant.vigor + '/' + combatant.maxVigor),
    element('span', 'battle-stat', 'Stability: ' + combatant.stability));
  const statuses = element('div', 'battle-statuses');
  for (const status of combatant.statuses ?? []) {
    statuses.append(element('span', 'battle-status', status.id + ' (' + status.duration + ')'));
  }
  if (!statuses.childNodes.length) statuses.append(element('span', 'battle-status', 'No active effects'));
  card.append(statuses);
  return card;
}

export function renderCombatPanel({ container, player, opponent, log = '', actions = [], onAction }) {
  if (!container) return;
  const focusedAction = container.contains(document.activeElement) ? document.activeElement?.dataset?.actionId : null;
  container.replaceChildren();
  if (!player || !opponent) return;
  const panel = element('div', 'combat-panel battle-panel');
  panel.append(element('h3', 'battle-heading', 'Wild encounter'));
  const stage = element('div', 'combat-row battle-stage');
  stage.append(fighter(player, 'player'), element('span', 'battle-versus', 'VS'), fighter(opponent, 'opponent'));
  panel.append(stage);
  const feed = element('pre', 'combat-log battle-feed', log || 'Choose an ability to begin.');
  feed.setAttribute('role', 'status');
  panel.append(feed, element('h4', 'battle-command-title', 'Choose your ability'));
  const controls = element('div', 'action-row battle-actions');
  let locked = false;
  for (const action of actions) {
    const button = element('button', 'battle-action', action.displayName);
    button.type = 'button';
    button.dataset.actionId = action.id;
    if (action.category) button.append(element('small', 'battle-action-detail', action.category + (Number.isFinite(action.power) ? ' · Power ' + action.power : '')));
    button.addEventListener('click', () => {
      if (locked || typeof onAction !== 'function') return;
      locked = true;
      try { onAction(action.id); } finally { locked = false; }
    });
    controls.append(button);
  }
  panel.append(controls);
  container.append(panel);
  if (focusedAction) {
    Array.from(controls.children).find(button => button.dataset.actionId === focusedAction)?.focus({ preventScroll: true });
  }
}

export function renderCombatResult({ container, message }) {
  if (!container) return;
  const result = element('div', 'result-card battle-result');
  result.setAttribute('role', 'status');
  result.append(element('strong', '', message));
  container.replaceChildren(result);
}
