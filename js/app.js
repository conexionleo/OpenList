/*
 * OpenList — Interfaz v2
 * ----------------------
 * Izquierda: catálogo por letras + alta de productos.
 * Derecha: lista definitiva de la compra.
 * La lógica de datos vive en js/list.js.
 */
(function () {
  'use strict';

  var OP = window.OpenList;
  if (!OP) return;

  var STORAGE_KEY = 'openlist.v2';
  var LEGACY_KEY = 'openlist.v1';
  var SYNC_BASE_KEY = 'openlist.syncBase.v1';
  var SYNC_POLL_MS = 3000;
  var SYNC_PUSH_DELAY = 450;
  var FILTERS = ['all', 'pending', 'done'];

  var euro = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR'
  });

  var state = {
    list: OP.createList(),
    filter: 'all',
    letter: 'A',
    editingId: null,
    storageOk: true
  };

  var sync = {
    enabled: false,
    client: null,
    base: null,
    status: 'off',
    pushTimer: null,
    running: false,
    again: false
  };

  var toastTimer = null;

  var els = {
    saveState: byId('saveState'),
    saveStateText: byId('saveStateText'),
    newListBtn: byId('newListBtn'),

    catalogTotal: byId('catalogTotal'),
    catalogSubtitle: byId('catalogSubtitle'),
    letterIndex: byId('letterIndex'),
    letterTitle: byId('letterTitle'),
    letterCountLabel: byId('letterCountLabel'),
    catalogList: byId('catalogList'),
    catalogEmpty: byId('catalogEmpty'),

    itemForm: byId('itemForm'),
    addTitle: byId('addTitle'),
    addSubtitle: byId('addSubtitle'),
    editingBadge: byId('editingBadge'),
    nameInput: byId('nameInput'),
    qtyMinus: byId('qtyMinus'),
    qtyInput: byId('qtyInput'),
    qtyPlus: byId('qtyPlus'),
    categorySelect: byId('categorySelect'),
    priceInput: byId('priceInput'),
    letterPreview: byId('letterPreview'),
    formError: byId('formError'),
    submitBtn: byId('submitBtn'),
    cancelEditBtn: byId('cancelEditBtn'),
    deleteItemBtn: byId('deleteItemBtn'),

    listSubtitle: byId('listSubtitle'),
    progress: byId('progress'),
    progressFill: byId('progressFill'),
    progressText: byId('progressText'),
    totalValue: byId('totalValue'),
    priceNote: byId('priceNote'),
    filters: byId('filters'),
    countAll: byId('countAll'),
    countPending: byId('countPending'),
    countDone: byId('countDone'),
    clearDoneBtn: byId('clearDoneBtn'),
    listContent: byId('listContent'),
    listFooter: byId('listFooter'),
    finishBtn: byId('finishBtn'),

    toast: byId('toast'),
    catalogItemTemplate: byId('catalogItemTemplate'),
    listItemTemplate: byId('listItemTemplate')
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function el(tag, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function money(value) {
    return euro.format(value == null ? 0 : value);
  }

  function plural(count, singular, pluralForm) {
    return count + ' ' + (count === 1 ? singular : pluralForm);
  }

  function letterName(letter) {
    return letter === '#' ? 'Otros' : 'la letra ' + letter;
  }

  function categoryEmoji(id) {
    return OP.categoryById(id).emoji;
  }

  function firstUsedLetter() {
    var counts = OP.letterCounts(state.list.items);
    var all = OP.LETTERS.concat(['#']);
    for (var i = 0; i < all.length; i += 1) {
      if (counts[all[i]] > 0) return all[i];
    }
    return 'A';
  }

  // ---------- Guardado ----------

  function readList() {
    var raw = null;

    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      state.storageOk = false;
      return OP.createList();
    }

    if (raw) {
      try {
        return OP.normalizeList(JSON.parse(raw));
      } catch (error) {
        return OP.createList();
      }
    }

    var legacy = null;
    try {
      legacy = localStorage.getItem(LEGACY_KEY);
    } catch (error) {
      return OP.createList();
    }

    if (!legacy) return OP.createList();

    try {
      var migrated = OP.normalizeList(JSON.parse(legacy));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        localStorage.removeItem(LEGACY_KEY);
      } catch (error) {
        state.storageOk = false;
      }
      return migrated;
    } catch (error) {
      return OP.createList();
    }
  }

  function persistLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.list));
      state.storageOk = true;
    } catch (error) {
      state.storageOk = false;
    }
    updateSaveState();
  }

  function save() {
    persistLocal();
    schedulePush();
  }

  function updateSaveState() {
    if (!els.saveState) return;

    var label = 'Guardado';
    var title = 'Tus productos se guardan en este navegador';
    var offline = false;
    var busy = false;

    if (!state.storageOk) {
      label = 'Solo esta sesión';
      title = 'El navegador no permite guardar: los cambios se perderán al cerrar';
      offline = true;
    } else if (sync.enabled) {
      if (sync.status === 'syncing') {
        label = 'Sincronizando…';
        title = 'Compartiendo los cambios con los demás dispositivos';
        busy = true;
      } else if (sync.status === 'offline') {
        label = 'Sin conexión';
        title = 'No se puede conectar. Los cambios se guardan aquí y se enviarán al recuperar la conexión';
        offline = true;
      } else {
        label = 'Sincronizado';
        title = 'Catálogo y lista compartidos con los demás dispositivos';
      }
    }

    els.saveState.classList.toggle('is-off', offline);
    els.saveState.classList.toggle('is-busy', busy);
    els.saveStateText.textContent = label;
    els.saveState.title = title;
  }

  // ---------- Sincronización compartida ----------

  function readSyncConfig() {
    var config = window.OPENLIST_CONFIG;
    if (!config || typeof config !== 'object') return null;

    var url = String(config.url || '').trim();
    var key = String(config.key || '').trim();
    var room = String(config.room || 'casa').trim() || 'casa';

    if (!url || !key) return null;
    return { url: url, key: key, room: room };
  }

  function currentRoom() {
    return sync.client && sync.client.room ? sync.client.room : 'casa';
  }

  function loadSyncBase(room) {
    try {
      var raw = localStorage.getItem(SYNC_BASE_KEY);
      if (!raw) return null;

      var stored = JSON.parse(raw);

      // Formato actual: { room, doc }. Si la sala cambió, la base ya no sirve.
      if (stored && stored.doc) {
        if (stored.room !== room) return null;
        return OP.normalizeList(stored.doc);
      }

      // Una base antigua sin sala se ignora: se vuelve a calcular al sincronizar.
      return null;
    } catch (error) {
      return null;
    }
  }

  function saveSyncBase(room, doc) {
    try {
      if (doc) {
        localStorage.setItem(SYNC_BASE_KEY, JSON.stringify({ room: room, doc: doc }));
      } else {
        localStorage.removeItem(SYNC_BASE_KEY);
      }
    } catch (error) {
      // Si no se puede guardar la base, se seguirá fusionando con la copia en memoria.
    }
  }

  function schedulePush() {
    if (!sync.enabled) return;
    clearTimeout(sync.pushTimer);
    sync.pushTimer = setTimeout(function () {
      sync.pushTimer = null;
      runSync();
    }, SYNC_PUSH_DELAY);
  }

  function runSync() {
    if (!sync.enabled || !sync.client) return;

    if (sync.running) {
      sync.again = true;
      return;
    }

    var OLS = window.OpenListSync;
    if (!OLS) return;

    sync.running = true;
    sync.status = 'syncing';
    updateSaveState();

    var before = state.list;
    var firstRun = !sync.base;

    sync.client.sync(before, sync.base).then(function (result) {
      sync.running = false;
      sync.base = result.doc;
      saveSyncBase(currentRoom(), result.doc);

      // Conserva lo que el usuario haya cambiado mientras se sincronizaba.
      var next = OLS.applyLocalDiff(before, state.list, result.doc);
      var changed = !OLS.listsEqual(next, state.list);

      state.list = next;
      persistLocal();

      if (changed && firstRun && state.list.items.length > 0) {
        var counts = OP.letterCounts(state.list.items);
        if (!counts[state.letter]) state.letter = firstUsedLetter();
      }

      if (state.editingId && !OP.findItem(state.list, state.editingId)) {
        resetForm(true);
      }

      if (changed) renderAll();

      sync.status = 'synced';
      updateSaveState();

      if (changed || sync.again) {
        sync.again = false;
        schedulePush();
      }
    }).catch(function (error) {
      sync.running = false;
      sync.status = 'offline';
      updateSaveState();
      if (window.console && console.warn) {
        console.warn('OpenList: no se pudo sincronizar.', error && error.message);
      }
    });
  }

  function initSync() {
    var config = readSyncConfig();
    var lib = window.OpenListSync;

    if (!config || !lib) {
      sync.enabled = false;
      updateSaveState();
      return;
    }

    try {
      sync.client = lib.createClient(config);
    } catch (error) {
      sync.enabled = false;
      updateSaveState();
      return;
    }

    sync.enabled = true;
    sync.base = loadSyncBase(config.room);

    // Seguridad: si la caché local se perdió pero la base sigue teniendo
    // productos, no se interpreta como un borrado de todo. Manda el remoto.
    if (sync.base && sync.base.items.length > 0 && state.list.items.length === 0) {
      sync.base = null;
    }

    sync.status = 'syncing';
    updateSaveState();

    runSync();

    window.setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      runSync();
    }, SYNC_POLL_MS);

    window.addEventListener('online', function () {
      runSync();
    });
    window.addEventListener('focus', function () {
      runSync();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') runSync();
    });
  }

  // ---------- Avisos ----------

  function toast(message) {
    if (!els.toast) return;
    clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 2600);
  }

  // ---------- Formulario ----------

  function buildCategories() {
    OP.CATEGORIES.forEach(function (category) {
      var option = document.createElement('option');
      option.value = category.id;
      option.textContent = category.emoji + ' ' + category.label;
      els.categorySelect.appendChild(option);
    });
    els.categorySelect.value = 'otros';
  }

  function updateStepButtons() {
    var qty = OP.parseQuantity(els.qtyInput.value, 1);
    els.qtyMinus.disabled = qty <= 1;
    els.qtyPlus.disabled = qty >= OP.MAX_QTY;
  }

  function updateLetterPreview() {
    var value = OP.sanitizeName(els.nameInput.value);
    var letter = value ? OP.letterOf(value) : '·';

    els.letterPreview.textContent = letter;
    els.letterPreview.title = value
      ? 'Se guardará en ' + letterName(letter)
      : 'Letra inicial del producto';

    if (!state.editingId) {
      els.addSubtitle.textContent = value
        ? 'Se guardará en ' + letterName(letter) + '.'
        : 'Se guardará en su letra inicial.';
    }
  }

  function showFormError(message, field) {
    els.formError.textContent = message;
    els.formError.hidden = false;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }

  function clearFormError() {
    els.formError.hidden = true;
    els.formError.textContent = '';
    els.nameInput.removeAttribute('aria-invalid');
    els.priceInput.removeAttribute('aria-invalid');
  }

  function resetForm(keepCategory) {
    var category = keepCategory ? els.categorySelect.value : 'otros';

    state.editingId = null;
    els.itemForm.reset();
    els.qtyInput.value = '1';
    els.categorySelect.value = category;
    els.priceInput.value = '';
    els.submitBtn.textContent = 'Añadir producto';
    els.cancelEditBtn.hidden = true;
    els.deleteItemBtn.hidden = true;
    els.editingBadge.hidden = true;
    els.addTitle.textContent = 'Añadir producto';
    els.addSubtitle.textContent = 'Se guardará en su letra inicial.';
    els.itemForm.classList.remove('is-editing');
    clearFormError();
    updateStepButtons();
    updateLetterPreview();
  }

  function stepQuantity(delta) {
    var qty = OP.parseQuantity(els.qtyInput.value, 1) + delta;
    if (qty < 1) qty = 1;
    if (qty > OP.MAX_QTY) qty = OP.MAX_QTY;
    els.qtyInput.value = String(qty);
    updateStepButtons();
  }

  function onSubmit(event) {
    event.preventDefault();

    var name = OP.sanitizeName(els.nameInput.value);
    if (!name) {
      showFormError('Escribe el nombre del producto.', els.nameInput);
      return;
    }

    var rawPrice = els.priceInput.value.trim();
    var price = OP.parsePrice(rawPrice);
    if (rawPrice && price === null) {
      showFormError('El precio no es válido. Usa, por ejemplo, 1,25.', els.priceInput);
      return;
    }

    var qty = OP.parseQuantity(els.qtyInput.value, 1);
    var category = els.categorySelect.value;
    var addedId = null;

    if (state.editingId) {
      var editingId = state.editingId;
      state.list = OP.updateItem(state.list, editingId, {
        name: name,
        qty: qty,
        category: category,
        price: price
      });
      state.letter = OP.letterOf(name);
      save();
      resetForm(true);
      renderAll();
      focusCatalogItem(editingId);
      toast('Cambios guardados');
    } else {
      var newItemId = OP.newId();
      state.list = OP.addItem(state.list, {
        id: newItemId,
        name: name,
        qty: qty,
        category: category,
        price: price
      });
      var added = OP.findItem(state.list, newItemId) ||
        state.list.items[state.list.items.length - 1];
      addedId = added ? added.id : null;
      state.letter = OP.letterOf(name);
      save();
      resetForm(true);
      renderAll();
      if (addedId) focusCatalogItem(addedId, true);
      toast('«' + name + '» guardado en ' + letterName(state.letter));
    }
  }

  function startEdit(id) {
    var item = OP.findItem(state.list, id);
    if (!item) return;

    state.editingId = id;
    state.letter = OP.letterOf(item.name);

    els.nameInput.value = item.name;
    els.qtyInput.value = String(item.qty);
    els.categorySelect.value = item.category;
    els.priceInput.value = item.price === null ? '' : String(item.price).replace('.', ',');
    els.submitBtn.textContent = 'Guardar cambios';
    els.cancelEditBtn.hidden = false;
    els.deleteItemBtn.hidden = false;
    els.editingBadge.hidden = false;
    els.addTitle.textContent = 'Editar producto';
    els.addSubtitle.textContent = 'Cambia lo que necesites y guarda.';
    els.itemForm.classList.add('is-editing');
    clearFormError();
    updateStepButtons();
    updateLetterPreview();

    renderLetters();
    renderCatalog();

    els.nameInput.focus();
    els.itemForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function deleteEditing() {
    if (!state.editingId) return;

    var item = OP.findItem(state.list, state.editingId);
    if (!item) {
      resetForm(true);
      return;
    }

    var message = '¿Eliminar «' + item.name + '» del catálogo?' +
      (item.inList ? ' También se quitará de la lista.' : '');
    if (!window.confirm(message)) return;

    state.list = OP.removeItem(state.list, state.editingId);
    save();
    resetForm(true);
    renderAll();
    toast('«' + item.name + '» eliminado del catálogo');
  }

  // ---------- Catálogo ----------

  function buildLetterIndex() {
    var all = OP.LETTERS.concat(['#']);

    all.forEach(function (letter) {
      var button = el('button', 'letter-btn');
      button.type = 'button';
      button.dataset.letter = letter;
      button.setAttribute('aria-pressed', 'false');

      var label = el('span', 'letter-label');
      label.textContent = letter;
      label.setAttribute('aria-hidden', 'true');

      var count = el('span', 'letter-count');
      count.textContent = '0';
      count.setAttribute('aria-hidden', 'true');

      button.appendChild(label);
      button.appendChild(document.createTextNode(' '));
      button.appendChild(count);
      els.letterIndex.appendChild(button);
    });
  }

  function renderLetters() {
    var counts = OP.letterCounts(state.list.items);
    var buttons = els.letterIndex.querySelectorAll('.letter-btn');

    Array.prototype.forEach.call(buttons, function (button) {
      var letter = button.dataset.letter;
      var count = counts[letter] || 0;
      var active = letter === state.letter;
      var label = count > 0
        ? letter + ' ' + count + (count === 1 ? ' producto' : ' productos')
        : letter + ', sin productos';

      button.classList.toggle('is-active', active);
      button.classList.toggle('is-empty', count === 0);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', label);
      button.title = label;

      var badge = button.querySelector('.letter-count');
      badge.textContent = count > 0 ? String(count) : '';
      badge.hidden = count === 0;
    });
  }

  function renderCatalog() {
    var active = document.activeElement;
    var focus = null;

    if (active && els.catalogList.contains(active)) {
      var focusRow = active.closest('.catalog-item');
      if (focusRow) {
        focus = {
          id: focusRow.dataset.id,
          action: active.dataset.action || null,
          toggle: active.classList.contains('catalog-toggle')
        };
      }
    }

    var letter = state.letter;
    var items = state.list.items
      .filter(function (item) { return OP.letterOf(item.name) === letter; })
      .sort(function (a, b) {
        return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
      });

    var total = state.list.items.length;
    els.catalogTotal.textContent = String(total);
    els.catalogTotal.title = total === 1 ? '1 producto guardado' : total + ' productos guardados';
    els.catalogTotal.setAttribute('aria-label', els.catalogTotal.title);

    els.catalogSubtitle.textContent = total === 0
      ? 'Añade tu primer producto abajo.'
      : 'Elige una letra y toca un producto para pasarlo a la lista.';

    els.letterTitle.textContent = letter === '#' ? 'Otros' : letter;
    els.letterCountLabel.textContent = total === 0
      ? 'Catálogo vacío'
      : plural(items.length, 'producto', 'productos');

    els.catalogList.textContent = '';
    items.forEach(function (item) {
      els.catalogList.appendChild(buildCatalogItem(item));
    });

    var isEmpty = items.length === 0;
    els.catalogEmpty.hidden = !isEmpty;
    if (isEmpty) {
      if (total === 0) {
        els.catalogEmpty.textContent = 'El catálogo está vacío. Añade tu primer producto abajo.';
      } else if (letter === '#') {
        els.catalogEmpty.textContent = 'No hay productos que empiecen por número o símbolo.';
      } else {
        els.catalogEmpty.textContent = 'No hay productos con la letra ' + letter + '. Añade uno abajo.';
      }
    }

    if (focus) {
      var saved = els.catalogList.querySelector('.catalog-item[data-id="' + focus.id + '"]');
      if (saved) {
        var target = focus.toggle
          ? saved.querySelector('.catalog-toggle')
          : saved.querySelector('[data-action="' + focus.action + '"]');
        if (target) target.focus({ preventScroll: true });
      }
    }
  }

  function buildCatalogItem(item) {
    var node = els.catalogItemTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = item.id;
    node.classList.toggle('is-in-list', item.inList);

    var toggle = node.querySelector('.catalog-toggle');
    var action = item.inList ? 'Quitar ' : 'Añadir ';
    var suffix = item.inList ? ' de la lista' : ' a la lista';
    toggle.setAttribute('aria-pressed', String(item.inList));
    toggle.title = action + item.name + suffix;
    node.querySelector('.catalog-action').textContent = action + '«' + item.name + '»' + suffix;

    var name = node.querySelector('.catalog-name');
    name.textContent = item.name;
    name.title = item.name;

    var meta = [categoryEmoji(item.category), item.qty === 1 ? '1 ud' : item.qty + ' uds'];
    if (item.price !== null) meta.push(money(item.price) + '/ud');
    node.querySelector('.catalog-meta').textContent = meta.join(' · ');

    var edit = node.querySelector('[data-action="edit"]');
    edit.setAttribute('aria-label', 'Editar ' + item.name);
    edit.title = 'Editar ' + item.name;

    return node;
  }

  function focusCatalogItem(id, highlight) {
    var row = els.catalogList.querySelector('.catalog-item[data-id="' + id + '"]');
    if (!row) return;

    if (highlight) {
      row.classList.add('is-new');
      setTimeout(function () {
        row.classList.remove('is-new');
      }, 1400);
    }

    row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    var toggle = row.querySelector('.catalog-toggle');
    if (toggle) toggle.focus({ preventScroll: true });
  }

  // ---------- Lista definitiva ----------

  function toggleInList(id) {
    var before = OP.findItem(state.list, id);
    state.list = OP.toggleInList(state.list, id);
    var after = OP.findItem(state.list, id);
    if (!after) return;

    if (after.inList && state.filter === 'done') state.filter = 'all';

    save();
    renderAll();

    if (after.inList) {
      toast('«' + after.name + '» añadido a la lista');
      pulseListItem(after.id);
    } else {
      toast('«' + after.name + '» quitado de la lista');
    }
  }

  function removeFromList(id) {
    var item = OP.findItem(state.list, id);
    if (!item) return;

    state.list = OP.toggleInList(state.list, id);
    save();
    renderAll();
    toast('«' + item.name + '» quitado de la lista');
  }

  function toggleDone(id) {
    var before = OP.totals(state.list);
    state.list = OP.toggleItem(state.list, id);
    var after = OP.totals(state.list);

    save();
    renderAll();

    if (before.pending > 0 && after.pending === 0) {
      toast('¡Lista completada! 🎉');
    }
  }

  function clearDone() {
    var done = OP.totals(state.list).done;
    if (!done) return;

    state.list = OP.clearDone(state.list);
    if (state.filter === 'done') state.filter = 'all';

    save();
    renderAll();
    toast(done === 1
      ? 'Producto comprado quitado de la lista'
      : done + ' productos comprados quitados de la lista');
  }

  function newList() {
    var count = OP.totals(state.list).count;
    if (!count) {
      toast('La lista ya está vacía');
      return;
    }

    if (!window.confirm('¿Empezar una lista nueva? Se vaciará la lista de la compra, pero se mantendrán los productos guardados en las letras.')) {
      return;
    }

    state.list = OP.clearList(state.list);
    state.filter = 'all';
    resetForm(true);
    save();
    renderAll();
    toast('Lista nueva. Tus productos siguen en las letras.');
  }

  function finishList() {
    var totals = OP.totals(state.list);
    if (!totals.count) {
      toast('La lista ya está vacía');
      return;
    }

    var message = totals.pending > 0
      ? '¿Finalizar la compra con ' + totals.pending +
        (totals.pending === 1 ? ' producto pendiente' : ' productos pendientes') + '?'
      : '¿Finalizar la compra?';
    message += ' Se vaciará la lista, pero los productos seguirán en el catálogo.';
    if (!window.confirm(message)) return;

    state.list = OP.clearList(state.list);
    state.filter = 'all';
    resetForm(true);
    save();
    renderAll();

    var panel = document.querySelector('.shopping-panel');
    if (panel) panel.scrollTop = 0;

    toast('¡Compra finalizada! La lista está lista para empezar de nuevo.');
  }

  function pulseListItem(id) {
    var row = els.listContent.querySelector('.item[data-id="' + id + '"]');
    if (!row) return;

    row.classList.add('is-new');
    setTimeout(function () {
      row.classList.remove('is-new');
    }, 1400);
    row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ---------- Pintado ----------

  function buildListItem(item) {
    var node = els.listItemTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = item.id;
    node.classList.toggle('is-done', item.done);

    var checkbox = node.querySelector('input[type="checkbox"]');
    checkbox.checked = item.done;
    checkbox.setAttribute('aria-label',
      (item.done ? 'Desmarcar ' : 'Marcar ') + item.name +
      (item.done ? ' como pendiente' : ' como comprado'));

    var name = node.querySelector('.item-name');
    name.textContent = item.name;
    name.title = item.name;

    var meta = node.querySelector('.item-meta');
    var parts = [item.qty === 1 ? '1 ud' : item.qty + ' uds'];
    if (item.price !== null) parts.push(money(OP.itemTotal(item)));
    meta.textContent = parts.join(' · ');
    meta.title = item.price !== null
      ? money(item.price) + ' por unidad'
      : 'Sin precio';

    var edit = node.querySelector('[data-action="edit"]');
    edit.setAttribute('aria-label', 'Editar ' + item.name);
    edit.title = 'Editar ' + item.name;

    var remove = node.querySelector('[data-action="remove"]');
    remove.setAttribute('aria-label', 'Quitar ' + item.name + ' de la lista');
    remove.title = 'Quitar ' + item.name + ' de la lista';

    return node;
  }

  function buildEmpty(kind, title, text) {
    var box = el('div', 'empty');
    var icon = el('span', 'empty-icon');

    if (kind === 'cart') {
      icon.classList.add('is-cart');
      icon.innerHTML =
        '<svg viewBox="0 0 24 24" focusable="false">' +
          '<path d="M3 4h2.2l2.2 10.2h9.7l2-7.2H6.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<circle cx="9.2" cy="19" r="1.6" fill="currentColor"/>' +
          '<circle cx="16.8" cy="19" r="1.6" fill="currentColor"/>' +
        '</svg>';
    } else {
      icon.textContent = kind;
    }

    var heading = document.createElement('h3');
    heading.textContent = title;

    var paragraph = document.createElement('p');
    paragraph.textContent = text;

    box.appendChild(icon);
    box.appendChild(heading);
    box.appendChild(paragraph);
    return box;
  }

  function renderSummary() {
    var totals = OP.totals(state.list);
    var percent = totals.count ? (totals.done / totals.count) * 100 : 0;

    els.progressFill.style.width = percent.toFixed(2) + '%';
    els.progressText.textContent = totals.done + ' de ' + totals.count +
      (totals.count === 1 ? ' comprado' : ' comprados');
    els.progress.setAttribute('aria-valuemax', String(totals.count));
    els.progress.setAttribute('aria-valuenow', String(totals.done));
    els.progress.setAttribute('aria-valuetext',
      totals.done + ' de ' + totals.count + ' productos comprados');

    els.listSubtitle.textContent = totals.count === 0
      ? 'Sin productos todavía'
      : plural(totals.count, 'producto', 'productos');

    els.countAll.textContent = String(totals.count);
    els.countPending.textContent = String(totals.pending);
    els.countDone.textContent = String(totals.done);

    els.clearDoneBtn.disabled = totals.done === 0;
    if (els.listFooter) els.listFooter.hidden = totals.count === 0;

    if (totals.count === 0) {
      els.totalValue.textContent = '—';
      els.priceNote.textContent = 'Añade productos desde el catálogo';
    } else if (totals.priced === 0) {
      els.totalValue.textContent = '—';
      els.priceNote.textContent = 'Añade precios para calcularlo';
    } else {
      els.totalValue.textContent = money(totals.costPending);
      els.priceNote.textContent = totals.pricedPending === totals.pending
        ? 'En productos pendientes'
        : 'Solo productos con precio';
    }
  }

  function renderFilters() {
    var buttons = els.filters.querySelectorAll('[data-filter]');
    Array.prototype.forEach.call(buttons, function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === state.filter));
    });
  }

  function renderList() {
    var content = els.listContent;
    var active = document.activeElement;
    var focus = null;

    if (active && content.contains(active)) {
      var row = active.closest('.item');
      if (row) {
        focus = {
          id: row.dataset.id,
          action: active.dataset.action || null,
          isCheckbox: active.type === 'checkbox'
        };
      }
    }

    content.textContent = '';

    var items = OP.listItems(state.list);
    var visible = items.filter(function (item) {
      if (state.filter === 'pending') return !item.done;
      if (state.filter === 'done') return item.done;
      return true;
    });

    if (items.length === 0) {
      content.appendChild(buildEmpty('cart', 'Tu lista está vacía',
        'Toca productos del catálogo de la izquierda para añadirlos. También puedes crear uno nuevo abajo.'));
    } else if (state.filter === 'pending' && visible.length === 0) {
      content.appendChild(buildEmpty('🎉', '¡Todo comprado!',
        'No queda nada pendiente. Puedes vaciar los comprados o empezar una lista nueva.'));
    } else if (state.filter === 'done' && visible.length === 0) {
      content.appendChild(buildEmpty('🧺', 'Aún no has comprado nada',
        'Marca la casilla de un producto cuando lo tengas en el carro.'));
    } else {
      var list = el('ul', 'item-list');
      visible.forEach(function (item) {
        list.appendChild(buildListItem(item));
      });
      content.appendChild(list);
    }

    if (focus) {
      var saved = content.querySelector('.item[data-id="' + focus.id + '"]');
      if (saved) {
        var target = focus.isCheckbox
          ? saved.querySelector('input[type="checkbox"]')
          : saved.querySelector('[data-action="' + focus.action + '"]');
        if (target) target.focus({ preventScroll: true });
      } else {
        var activeFilter = els.filters.querySelector('[aria-pressed="true"]');
        if (activeFilter) activeFilter.focus({ preventScroll: true });
      }
    }
  }

  function renderAll() {
    renderLetters();
    renderCatalog();
    renderSummary();
    renderFilters();
    renderList();
  }

  // ---------- Eventos ----------

  function selectLetter(letter) {
    if (letter !== '#' && OP.LETTERS.indexOf(letter) === -1) return;
    if (letter === state.letter) return;

    state.letter = letter;
    renderLetters();
    renderCatalog();
  }

  function bindEvents() {
    els.itemForm.addEventListener('submit', onSubmit);

    els.nameInput.addEventListener('input', function () {
      clearFormError();
      updateLetterPreview();
    });
    els.priceInput.addEventListener('input', clearFormError);

    els.qtyMinus.addEventListener('click', function () { stepQuantity(-1); });
    els.qtyPlus.addEventListener('click', function () { stepQuantity(1); });

    els.qtyInput.addEventListener('input', updateStepButtons);
    els.qtyInput.addEventListener('change', function () {
      els.qtyInput.value = String(OP.parseQuantity(els.qtyInput.value, 1));
      updateStepButtons();
    });

    els.cancelEditBtn.addEventListener('click', function () {
      resetForm(true);
      els.nameInput.focus();
    });

    els.deleteItemBtn.addEventListener('click', deleteEditing);
    els.newListBtn.addEventListener('click', newList);
    els.clearDoneBtn.addEventListener('click', clearDone);
    if (els.finishBtn) els.finishBtn.addEventListener('click', finishList);

    els.letterIndex.addEventListener('click', function (event) {
      var button = event.target.closest('.letter-btn');
      if (button) selectLetter(button.dataset.letter);
    });

    els.catalogList.addEventListener('click', function (event) {
      var row = event.target.closest('.catalog-item');
      if (!row) return;

      if (event.target.closest('[data-action="edit"]')) {
        startEdit(row.dataset.id);
        return;
      }

      if (event.target.closest('.catalog-toggle')) {
        toggleInList(row.dataset.id);
      }
    });

    els.filters.addEventListener('click', function (event) {
      var button = event.target.closest('[data-filter]');
      if (!button) return;
      var filter = button.dataset.filter;
      if (FILTERS.indexOf(filter) === -1 || filter === state.filter) return;
      state.filter = filter;
      renderFilters();
      renderList();
    });

    els.listContent.addEventListener('change', function (event) {
      var checkbox = event.target;
      if (!checkbox.matches('input[type="checkbox"]')) return;
      var row = checkbox.closest('.item');
      if (row) toggleDone(row.dataset.id);
    });

    els.listContent.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action]');
      if (!button) return;
      var row = button.closest('.item');
      if (!row) return;

      if (button.dataset.action === 'edit') {
        startEdit(row.dataset.id);
      } else if (button.dataset.action === 'remove') {
        removeFromList(row.dataset.id);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && state.editingId) {
        resetForm(true);
        els.nameInput.focus();
      }
    });

    window.addEventListener('storage', function (event) {
      if (event.key === SYNC_BASE_KEY) {
        if (sync.enabled) sync.base = loadSyncBase(currentRoom());
        return;
      }

      if (event.key !== STORAGE_KEY) return;

      state.list = readList();
      if (sync.enabled) sync.base = loadSyncBase(currentRoom());
      if (state.editingId && !OP.findItem(state.list, state.editingId)) {
        resetForm(true);
      }
      renderAll();
      updateSaveState();
      toast('Lista actualizada desde otra pestaña');
    });
  }

  // ---------- Arranque ----------

  state.list = readList();
  buildCategories();
  buildLetterIndex();
  state.letter = firstUsedLetter();
  resetForm(false);
  renderAll();
  updateSaveState();
  bindEvents();
  initSync();
})();
