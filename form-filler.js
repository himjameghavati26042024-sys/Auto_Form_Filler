(function() {
  function normalize(text) {
    return String(text || '')
      .trim()
      .toLowerCase()
      .replace(/[\u2000-\u206F\u2E00-\u2E7F'".,;:!?(){}\[\]\/\\]/g, '')
      .replace(/\s+/g, ' ');
  }

  function parseInstructions(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) {
      return {};
    }

    if (/^[\[{]/.test(trimmed)) {
      try {
        const data = JSON.parse(trimmed);
        if (typeof data === 'object' && data !== null) {
          return data;
        }
      } catch (error) {
        // fallback to line parsing
      }
    }

    const instructions = {};
    trimmed.split(/\r?\n/).forEach(line => {
      const pure = line.trim();
      if (!pure) return;
      const separator = pure.includes(':') ? ':' : pure.includes('=') ? '=' : null;
      if (!separator) return;
      const parts = pure.split(separator);
      const key = parts.shift().trim();
      const value = parts.join(separator).trim();
      if (key && value) {
        instructions[key] = value;
      }
    });

    return instructions;
  }

  function getFieldLabels(field) {
    const descriptors = [];
    const candidates = [];

    if (field.id) {
      candidates.push(field.id);
    }
    if (field.name) {
      candidates.push(field.name);
    }
    if (field.placeholder) {
      candidates.push(field.placeholder);
    }
    if (field.getAttribute('aria-label')) {
      candidates.push(field.getAttribute('aria-label'));
    }
    if (field.dataset && field.dataset.label) {
      candidates.push(field.dataset.label);
    }

    const label = field.closest('label');
    if (label) {
      candidates.push(label.textContent);
    }

    if (field.id) {
      const explicit = document.querySelector(`label[for="${field.id}"]`);
      if (explicit) {
        candidates.push(explicit.textContent);
      }
    }

    candidates.forEach(value => {
      const normalized = normalize(value);
      if (normalized && !descriptors.includes(normalized)) {
        descriptors.push(normalized);
      }
    });

    return descriptors;
  }

  function chooseBestKey(fieldKeys, instructionKeys) {
    let best = null;
    let bestScore = -1;

    fieldKeys.forEach(fieldKey => {
      instructionKeys.forEach(instrKey => {
        const normalizedInstrKey = normalize(instrKey);
        if (!normalizedInstrKey) return;

        if (fieldKey === normalizedInstrKey) {
          if (3 > bestScore) {
            bestScore = 3;
            best = instrKey;
          }
          return;
        }

        if (fieldKey.includes(normalizedInstrKey) || normalizedInstrKey.includes(fieldKey)) {
          if (2 > bestScore) {
            bestScore = 2;
            best = instrKey;
          }
          return;
        }

        const parts = normalizedInstrKey.split(' ').filter(Boolean);
        const matches = parts.filter(part => fieldKey.includes(part));
        if (matches.length === parts.length && parts.length > 0) {
          if (2 > bestScore) {
            bestScore = 2;
            best = instrKey;
          }
          return;
        }

        if (matches.length > 0) {
          const score = matches.length;
          if (score > bestScore) {
            bestScore = score;
            best = instrKey;
          }
        }
      });
    });

    return best;
  }

  function fillField(field, value) {
    if (field.disabled) {
      return false;
    }

    const tagName = field.tagName.toLowerCase();
    if (tagName === 'select') {
      const option = Array.from(field.options).find(opt => normalize(opt.textContent) === normalize(value) || normalize(opt.value) === normalize(value));
      if (option) {
        field.value = option.value;
        return true;
      }
      field.value = value;
      return true;
    }

    const type = field.type && field.type.toLowerCase();
    if (type === 'checkbox' || type === 'radio') {
      const truthy = ['yes', 'true', '1', 'checked', 'on'];
      field.checked = truthy.includes(normalize(value));
      return true;
    }

    field.value = value;
    return true;
  }

  function fillForm(form, instructions) {
    const normalizedInstructions = {};
    Object.keys(instructions).forEach(key => {
      normalizedInstructions[key] = instructions[key];
    });

    const fields = Array.from(form.querySelectorAll('input, textarea, select')).filter(field => {
      const type = field.type && field.type.toLowerCase();
      return !field.disabled && type !== 'button' && type !== 'submit' && type !== 'reset' && type !== 'file';
    });

    const filled = [];
    const skipped = [];

    fields.forEach(field => {
      const descriptors = getFieldLabels(field);
      const bestKey = chooseBestKey(descriptors, Object.keys(normalizedInstructions));
      if (bestKey) {
        const value = normalizedInstructions[bestKey];
        if (fillField(field, value)) {
          filled.push({ field, key: bestKey, value });
        } else {
          skipped.push({ field, key: bestKey, value });
        }
      } else {
        skipped.push({ field });
      }
    });

    return { filled, skipped };
  }

  function renderStatus(statusElement, result, label) {
    if (!statusElement) {
      return;
    }

    const lines = [];
    if (label) {
      lines.push(`<strong>${label}</strong>`);
    }

    lines.push(`<strong>Filled:</strong> ${result.filled.length}`);
    lines.push(`<strong>Skipped:</strong> ${result.skipped.length}`);

    if (result.filled.length) {
      lines.push(`<em>${result.filled.map(item => item.key).join(', ')}</em>`);
    }

    if (result.skipped.length) {
      const names = result.skipped.map(item => item.field.name || item.field.id || item.field.placeholder || item.key || 'unknown');
      lines.push(`<strong>Skipped fields:</strong> ${names.join(', ')}`);
    }

    statusElement.innerHTML = `<p>${lines.join('</p><p>')}</p>`;
  }

  function readInstructions(sourceSelector) {
    const selector = sourceSelector || '#form-instructions';
    const instructionsElement = document.querySelector(selector);
    if (!instructionsElement) {
      return {};
    }
    return parseInstructions(instructionsElement.textContent || instructionsElement.innerText || '');
  }

  function getStatusElement(button, statusSelector) {
    if (statusSelector) {
      return document.querySelector(statusSelector);
    }
    const form = button.closest('form');
    if (form) {
      return form.querySelector('.form-fill-status');
    }
    return document.getElementById('form-fill-status');
  }

  function getFormElement(button) {
    if (button.dataset.target) {
      return document.querySelector(button.dataset.target);
    }
    return button.closest('form') || document.querySelector('form.auto-fill-form') || document.getElementById('example-form');
  }

  function fillSingleForm(button) {
    const form = getFormElement(button);
    if (!form) return;

    const instructions = readInstructions(button.dataset.instructions || '#form-instructions');
    const result = fillForm(form, instructions);
    const statusElement = getStatusElement(button, button.dataset.status);
    renderStatus(statusElement, result, form.getAttribute('id') || form.getAttribute('name') || 'Form');
  }

  function fillAllForms(button) {
    const forms = Array.from(document.querySelectorAll('form.auto-fill-form'));
    const instructions = readInstructions(button.dataset.instructions || '#form-instructions');
    const statusElement = getStatusElement(button, button.dataset.status);

    const summary = [];
    forms.forEach(form => {
      const result = fillForm(form, instructions);
      summary.push(`${form.getAttribute('id') || form.getAttribute('name') || 'Form'}: ${result.filled.length} filled, ${result.skipped.length} skipped`);
    });

    if (statusElement) {
      statusElement.innerHTML = `<p><strong>Auto-fill all forms results:</strong></p><p>${summary.join('</p><p>')}</p>`;
    }
  }

  function attachButtonListeners() {
    const buttons = Array.from(document.querySelectorAll('[data-auto-fill-button], .auto-fill-button, #auto-fill-button'));
    buttons.forEach(button => {
      button.addEventListener('click', function() {
        fillSingleForm(button);
      });
    });

    const fillAllButton = document.querySelector('[data-action="fill-all"]');
    if (fillAllButton) {
      fillAllButton.addEventListener('click', function() {
        fillAllForms(fillAllButton);
      });
    }
  }

  document.addEventListener('DOMContentLoaded', attachButtonListeners);
})();
