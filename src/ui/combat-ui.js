function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

// Presentation-only battle scene; combat rules remain authoritative.
const battleViews = new WeakMap();
const palette = {fruit:'#e4a85a',earth:'#a18b58',fuel:'#d87954',floral:'#c68aca',forest:'#79bd78',resin:'#91c9d9'};

export function vigorLoss(previous, current) {
  if (!previous || previous.unitId !== current.unitId ||
      !Number.isFinite(previous.vigor) || !Number.isFinite(current.vigor)) return 0;
  return Math.max(0, previous.vigor - current.vigor);
}

function drawCombatant(unit, side, damage) {
  const figure = element('div', 'arena-combatant arena-' + side);
  const canvas = element('canvas', 'arena-sprite');
  canvas.width = 180;
  canvas.height = 150;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const color = palette[unit.classes?.[0]] || '#8bc879';
    ctx.fillStyle = '#101b1766';
    ctx.beginPath(); ctx.ellipse(90,132,54,10,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#73533b';
    ctx.beginPath(); ctx.moveTo(62,106);ctx.lineTo(118,106);ctx.lineTo(110,134);ctx.lineTo(70,134);ctx.closePath();ctx.fill();
    ctx.strokeStyle = '#83a66d';ctx.lineWidth=7;
    ctx.beginPath();ctx.moveTo(90,111);ctx.lineTo(90,37);ctx.stroke();
    for (const [x,y,angle] of [[65,83,-.7],[113,72,.7],[65,55,-.9],[110,45,.8]]) {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.fillStyle='#568e58';ctx.beginPath();ctx.ellipse(0,0,22,9,0,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle=color;
    for (const [x,y,r] of [[90,31,15],[75,45,12],[104,49,13],[89,63,14]]) {
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#f1e6a4';ctx.beginPath();ctx.arc(x-3,y-4,3,0,Math.PI*2);ctx.fill();ctx.fillStyle=color;
    }
    ctx.fillStyle='#20372b';ctx.fillRect(82,60,4,5);ctx.fillRect(95,60,4,5);
  }
  figure.append(canvas,element('span','arena-name',unit.displayName));
  if (damage > 0) {
    figure.dataset.hit = 'true';
    figure.append(element('span','arena-damage','−'+damage));
  }
  return figure;
}

function battleArena(player, opponent, previous) {
  const arena = element('div','battle-arena');
  arena.setAttribute('aria-label','Battlefield');
  arena.append(drawCombatant(player,'player',vigorLoss(previous?.player,player)),
    drawCombatant(opponent,'opponent',vigorLoss(previous?.opponent,opponent)));
  return arena;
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

export function renderCombatPanel({ container, player, opponent, log = '', actions = [], onAction, resolving = false }) {
  if (!container) return;
  const focusedAction = container.contains(document.activeElement) ? document.activeElement?.dataset?.actionId : null;
  container.replaceChildren();
  if (!player || !opponent) { battleViews.delete(container); return; }
  const previous = battleViews.get(container);
  battleViews.set(container,{player:{...player},opponent:{...opponent}});
  const panel = element('div', 'combat-panel battle-panel');
  panel.append(element('h3', 'battle-heading', 'Wild encounter'));
  const stage = element('div', 'combat-row battle-stage');
  stage.append(fighter(player, 'player'), element('span', 'battle-versus', 'VS'), fighter(opponent, 'opponent'));
  panel.append(battleArena(player,opponent,previous),stage);
  const feed = element('pre', 'combat-log battle-feed', log || 'Choose an ability to begin.');
  feed.setAttribute('role', 'status');
  panel.append(feed, element('h4', 'battle-command-title', resolving ? 'Resolving round…' : 'Choose your ability'));
  const controls = element('div', 'action-row battle-actions');
  let locked = false;
  for (const action of actions) {
    const button = element('button', 'battle-action', action.displayName);
    button.type = 'button';
    button.disabled = resolving;
    button.dataset.actionId = action.id;
    if (action.category) button.append(element('small', 'battle-action-detail', action.category + (Number.isFinite(action.power) ? ' · Power ' + action.power : '')));
    button.addEventListener('click', () => {
      if (resolving || locked || !button.isConnected || typeof onAction !== 'function') return;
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
  battleViews.delete(container);
  const result = element('div', 'result-card battle-result');
  result.setAttribute('role', 'status');
  result.append(element('strong', '', message));
  container.replaceChildren(result);
}
