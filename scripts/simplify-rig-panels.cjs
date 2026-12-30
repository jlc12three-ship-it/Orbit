'use strict';

// Move existing controls, never clone or replace them. Rig engine values,
// selectors, event handlers and project serialization remain unchanged.
function simplifyRiggingPanels(posePanel, meshPartsPanel) {
  const content = posePanel.querySelector('.poseContent');
  const requireNode = (root, selector) => {
    const node = root.querySelector(selector);
    if (!node) throw new Error('Rigging layout missing ' + selector);
    return node;
  };
  const field = name => requireNode(content, '[data-pose="' + name + '"]');
  const action = name => requireNode(content, '[data-action="' + name + '"]');
  const fieldLabel = name => field(name).closest('label');
  const heading = requireNode(content, 'h4');
  const fit = requireNode(content, '.orbitFitOptions');
  fit.classList.add('orbitRigAdvanced');
  fit.dataset.rigAdvanced = 'fit';
  fit.open = false;
  requireNode(fit, 'summary').textContent = 'Advanced fitting';
  // Most users do not need legacy engine versions, test modes or manual
  // overrides on every model. Preserve all of them in the original details.
  const fitFirst = requireNode(fit, 'summary');
  fitFirst.after(fieldLabel('engineMode'), fieldLabel('tailHint'), fieldLabel('snapshotTrial'), action('snapshots'));
  fit.append(requireNode(content, '.poseScanReport'));
  const status = requireNode(content, '.poseStatus');
  heading.before(status, field('fitSummary'), fit);
  // Remove repeated header descriptions but retain them as hover hints.
  for (const panel of [posePanel, meshPartsPanel]) {
    panel.classList.add('orbitRigCompact');
    const description = panel.querySelector('summary .headerText94 small');
    if (description) {
      description.closest('summary').title = description.textContent;
      description.remove();
    }
  }
  // The advanced animation cards appear only for supported rig types.
  // Keep time, playback, export and freeze-frame controls outside the fold.
  const deck = field('clipDeck');
  const advanced = document.createElement('details');
  advanced.className = 'orbitRigAdvanced';
  advanced.dataset.rigAdvanced = 'motion';
  const summary = document.createElement('summary');
  summary.textContent = 'Advanced motion';
  const body = document.createElement('div');
  body.className = 'orbitRigAdvancedBody';
  advanced.append(summary, body);
  for (const name of ['reactBox9','match7','program8','stanceBox','detailBox']) {
    body.append(field(name));
  }
  deck.append(advanced);
  // Relocate instructional filler into tooltips; keep live warnings/status.
  const hints = [
    [fit, 'Up to 20 examples on this device.', action('keepGuide')],
    [body, 'Record to keep live reactions', action('record9')],
    [body, 'Add a cue here.', requireNode(body, '[data-pose="events8"]')],
  ];
  for (const [root, prefix, target] of hints) {
    const note = [...root.querySelectorAll('small,span,div')].find(node =>
      node.children.length === 0 && node.textContent.trim().startsWith(prefix));
    if (note) {
      target.title = [target.title, note.textContent.trim()].filter(Boolean).join(' / ');
      note.remove();
    }
  }
}

module.exports = simplifyRiggingPanels;
