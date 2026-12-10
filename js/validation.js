/**
 * Initialize accessible form validation syncing (:user-invalid <-> aria-invalid + aria-describedby)
 * and progressive-enhancement fallbacks for dialog[closedby="any"] and :user-invalid.
 */
export function initAccessibilityEnhancements(announcerEl) {
  const flagged = new WeakSet();
  const announced = new WeakSet();
  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const dirtyState = new WeakMap();
  let announceTimer = null;
  let announcedField = null;

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
      n.replaceWith(`${n.getAttribute('aria-label')}: `);
    });
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };

  const announceError = (el) => {
    if (!announcerEl) return;
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
    clearTimeout(announceTimer);
    announcerEl.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcerEl.textContent = label + spokenText(error);
    }, 500);
  };

  const isFieldUserInvalid = (el) => {
    if (el.classList.contains('user-invalid-fallback')) {
      return !el.validity.valid;
    }
    if (supportsUserInvalid) {
      return el.matches(':user-invalid');
    }
    return false;
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea')) return;
    if (el.validity?.valid) {
      el.classList.remove('user-invalid-fallback');
    }
    const invalid = isFieldUserInvalid(el);
    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el && announcerEl) {
        clearTimeout(announceTimer);
        announcerEl.textContent = '';
      }
    }
  };

  if (!supportsUserInvalid) {
    const updateFallback = (input) => {
      const valid = input.validity.valid;
      input.classList.toggle('user-invalid-fallback', !valid);
      input.classList.toggle('user-valid-fallback', valid);
    };

    document.addEventListener(
      'blur',
      (e) => {
        const input = e.target;
        if (!input.checkValidity) return;
        const st = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
        st.hasBlurred = true;
        dirtyState.set(input, st);
        if (st.hasInteracted) updateFallback(input);
      },
      true,
    );

    document.addEventListener('input', (e) => {
      const input = e.target;
      if (!input.checkValidity) return;
      const st = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
      st.hasInteracted = true;
      dirtyState.set(input, st);
      if (st.hasBlurred) updateFallback(input);
    });

    document.addEventListener(
      'invalid',
      (e) => {
        const input = e.target;
        if (!input.checkValidity) return;
        dirtyState.set(input, { hasInteracted: true, hasBlurred: true });
        updateFallback(input);
      },
      true,
    );

    document.addEventListener(
      'reset',
      (e) => {
        for (const ctrl of e.target.elements || []) {
          dirtyState.delete(ctrl);
          ctrl.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        }
      },
      true,
    );
  }

  document.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

  document.addEventListener('blur', (e) => syncAria(e.target, true), true);
  document.addEventListener('input', (e) => {
    if (e.target.hasAttribute?.('aria-invalid')) syncAria(e.target);
  });
  document.addEventListener('change', (e) => syncAria(e.target, true), true);
  document.addEventListener(
    'invalid',
    (e) => {
      announced.add(e.target);
      syncAria(e.target);
    },
    true,
  );
  document.addEventListener(
    'reset',
    (e) => {
      setTimeout(() => {
        [...(e.target.elements || [])].forEach((el) => syncAria(el));
      });
    },
    true,
  );

  // Fallback for dialog[closedby="any"] in browsers without native closedBy support
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (event, dialog) => {
      const r = dialog.getBoundingClientRect();
      return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
    };

    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) {
          dialog.close('');
        }
      });
    }
  }

  return {
    resetFormValidation(form) {
      form.reset();
      for (const ctrl of form.elements || []) {
        dirtyState.delete(ctrl);
        ctrl.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        if (ctrl.matches?.('input, select, textarea')) {
          ctrl.setAttribute('aria-invalid', 'false');
          linkError(ctrl, false);
        }
      }
    },
    triggerInvalidSubmit(form) {
      const controls = [...(form.elements || [])];
      let firstInvalid = null;
      for (const ctrl of controls) {
        if (!ctrl.willValidate) continue;
        if (!ctrl.checkValidity()) {
          if (!firstInvalid) firstInvalid = ctrl;
          dirtyState.set(ctrl, { hasInteracted: true, hasBlurred: true });
          ctrl.classList.add('user-invalid-fallback');
          ctrl.classList.remove('user-valid-fallback');
          syncAria(ctrl);
        }
      }
      if (firstInvalid) {
        firstInvalid.focus();
        return false;
      }
      return true;
    },
  };
}
