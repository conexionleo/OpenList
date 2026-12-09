/*
 * OpenList — Lógica v2
 * --------------------
 * Catálogo de productos guardado por letra inicial + lista definitiva de la
 * compra. Módulo puro: ninguna función modifica la lista que recibe.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.OpenList = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = 2;
  var MAX_NAME = 48;
  var MAX_QTY = 99;
  var MAX_PRICE = 9999.99;

  var CATEGORIES = [
    { id: 'frutas', label: 'Frutas y verduras', emoji: '🥦' },
    { id: 'carniceria', label: 'Carnicería', emoji: '🥩' },
    { id: 'pescaderia', label: 'Pescadería', emoji: '🐟' },
    { id: 'lacteos', label: 'Lácteos y huevos', emoji: '🥛' },
    { id: 'panaderia', label: 'Panadería', emoji: '🥖' },
    { id: 'despensa', label: 'Despensa', emoji: '🥫' },
    { id: 'bebidas', label: 'Bebidas', emoji: '🧃' },
    { id: 'congelados', label: 'Congelados', emoji: '❄️' },
    { id: 'limpieza', label: 'Limpieza', emoji: '🧽' },
    { id: 'higiene', label: 'Higiene', emoji: '🧴' },
    { id: 'otros', label: 'Otros', emoji: '📦' }
  ];

  var LETTERS = [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
    'N', 'Ñ', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'
  ];

  var CATEGORY_IDS = CATEGORIES.map(function (category) {
    return category.id;
  });

  function sanitizeName(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NAME);
  }

  function parseQuantity(value, fallback) {
    var n = Number(value);
    if (!isFinite(n)) n = fallback === undefined ? 1 : fallback;
    n = Math.floor(n);
    if (n < 1) n = 1;
    if (n > MAX_QTY) n = MAX_QTY;
    return n;
  }

  function parsePrice(value) {
    if (value === null || value === undefined) return null;

    var text;
    if (typeof value === 'number') {
      text = String(value);
    } else {
      text = String(value).trim();
      if (!text) return null;
      text = text.replace(/€/g, '').replace(/\s+/g, '');
      if (text.indexOf(',') !== -1) {
        text = text.replace(/\./g, '').replace(',', '.');
      }
    }

    if (!/^\d+(\.\d+)?$/.test(text)) return null;
    var n = Number(text);
    if (!isFinite(n) || n <= 0 || n > MAX_PRICE) return null;
    return Math.round(n * 100) / 100;
  }

  function parseCategory(value) {
    return CATEGORY_IDS.indexOf(value) !== -1 ? value : 'otros';
  }

  function categoryById(id) {
    for (var i = 0; i < CATEGORIES.length; i += 1) {
      if (CATEGORIES[i].id === id) return CATEGORIES[i];
    }
    return CATEGORIES[CATEGORIES.length - 1];
  }

  /** Letra inicial del producto: A–Z, Ñ, o # para números y símbolos. */
  function letterOf(value) {
    var name = sanitizeName(value);
    if (!name) return '#';

    var first = name.charAt(0).toUpperCase();
    if (first === 'Ñ') return 'Ñ';

    var base = first;
    if (base.normalize) {
      base = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    return /^[A-Z]$/.test(base) ? base : '#';
  }

  function createList() {
    return { version: VERSION, nextId: 1, items: [] };
  }

  /** Identificadores seguros para compartir entre dispositivos. */
  function isValidId(value) {
    return typeof value === 'string' && /^i[0-9a-z]{1,40}$/.test(value);
  }

  /** Identificador único basado en tiempo + aleatorio (base 36). */
  function newId() {
    var time = Date.now().toString(36);
    var random = Math.random().toString(36).slice(2, 8);
    while (random.length < 4) random += '0';
    return 'i' + time + random;
  }

  function cloneItem(item) {
    return {
      id: item.id,
      name: item.name,
      qty: item.qty,
      category: item.category,
      price: item.price,
      inList: item.inList,
      done: item.done,
      addedAt: item.addedAt,
      createdAt: item.createdAt
    };
  }

  function withItems(list, items, nextId) {
    return {
      version: VERSION,
      nextId: nextId === undefined ? list.nextId : nextId,
      items: items
    };
  }

  function findItem(list, id) {
    for (var i = 0; i < list.items.length; i += 1) {
      if (list.items[i].id === id) return list.items[i];
    }
    return null;
  }

  function byName(a, b) {
    return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
  }

  /** Añade al catálogo. No entra en la lista definitiva. */
  function addItem(list, data) {
    data = data || {};
    var name = sanitizeName(data.name);
    if (!name) return list;

    var nextId = Number(list.nextId);
    if (!isFinite(nextId) || nextId < 1) nextId = 1;
    nextId = Math.floor(nextId);

    var createdAt = Number(data.createdAt);
    if (!isFinite(createdAt) || createdAt <= 0) createdAt = Date.now();

    var itemId = isValidId(data.id) && !findItem(list, data.id) ? data.id : null;
    if (!itemId) {
      do {
        itemId = 'i' + nextId;
        nextId += 1;
      } while (findItem(list, itemId));
    }

    var item = {
      id: itemId,
      name: name,
      qty: parseQuantity(data.qty, 1),
      category: parseCategory(data.category),
      price: parsePrice(data.price),
      inList: false,
      done: false,
      addedAt: 0,
      createdAt: Math.floor(createdAt)
    };

    return withItems(list, list.items.concat([item]), nextId);
  }

  /** Actualiza el catálogo conservando estado, orden y fecha. */
  function updateItem(list, id, data) {
    data = data || {};
    var changed = false;

    var items = list.items.map(function (item) {
      if (item.id !== id) return item;

      var name = data.name === undefined ? item.name : sanitizeName(data.name);
      if (!name) return item;

      changed = true;
      return {
        id: item.id,
        name: name,
        qty: data.qty === undefined ? item.qty : parseQuantity(data.qty, item.qty),
        category: data.category === undefined ? item.category : parseCategory(data.category),
        price: data.price === undefined ? item.price : parsePrice(data.price),
        inList: item.inList,
        done: item.done,
        addedAt: item.addedAt,
        createdAt: item.createdAt
      };
    });

    return changed ? withItems(list, items) : list;
  }

  /** Añade o quita el producto de la lista definitiva. */
  function toggleInList(list, id) {
    var maxAdded = 0;
    list.items.forEach(function (item) {
      if (item.inList && item.addedAt > maxAdded) maxAdded = item.addedAt;
    });

    var changed = false;
    var items = list.items.map(function (item) {
      if (item.id !== id) return item;

      changed = true;
      var copy = cloneItem(item);

      if (copy.inList) {
        copy.inList = false;
        copy.done = false;
        copy.addedAt = 0;
      } else {
        copy.inList = true;
        copy.done = false;
        copy.addedAt = Math.max(Date.now(), maxAdded + 1);
      }

      return copy;
    });

    return changed ? withItems(list, items) : list;
  }

  /** Marca o desmarca como comprado (solo si está en la lista). */
  function toggleItem(list, id) {
    var changed = false;

    var items = list.items.map(function (item) {
      if (item.id !== id || !item.inList) return item;

      changed = true;
      var copy = cloneItem(item);
      copy.done = !copy.done;
      return copy;
    });

    return changed ? withItems(list, items) : list;
  }

  /** Elimina del catálogo (y por tanto de la lista). */
  function removeItem(list, id) {
    var items = list.items.filter(function (item) {
      return item.id !== id;
    });
    return items.length === list.items.length ? list : withItems(list, items);
  }

  /** Quita los comprados de la lista, pero los conserva en el catálogo. */
  function clearDone(list) {
    var changed = false;

    var items = list.items.map(function (item) {
      if (!item.inList || !item.done) return item;

      changed = true;
      var copy = cloneItem(item);
      copy.inList = false;
      copy.done = false;
      copy.addedAt = 0;
      return copy;
    });

    return changed ? withItems(list, items) : list;
  }

  /** Vacía la lista definitiva y conserva todo el catálogo. */
  function clearList(list) {
    var changed = false;

    var items = list.items.map(function (item) {
      if (!item.inList) return item;

      changed = true;
      var copy = cloneItem(item);
      copy.inList = false;
      copy.done = false;
      copy.addedAt = 0;
      return copy;
    });

    return changed ? withItems(list, items) : list;
  }

  function clearAll() {
    return createList();
  }

  function itemTotal(item) {
    if (!item || item.price === null || item.price === undefined) return null;
    return Math.round(item.price * parseQuantity(item.qty, 1) * 100) / 100;
  }

  /** Productos de la lista definitiva, en el orden en que se añadieron. */
  function listItems(list) {
    return list.items
      .filter(function (item) { return item.inList; })
      .sort(function (a, b) {
        if (a.addedAt !== b.addedAt) return a.addedAt - b.addedAt;
        if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
        return byName(a, b);
      });
  }

  /** Recuento, progreso y costes solo de la lista definitiva. */
  function totals(list) {
    var items = listItems(list);
    var count = items.length;
    var done = 0;
    var priced = 0;
    var pricedPending = 0;
    var costPending = 0;
    var costAll = 0;

    items.forEach(function (item) {
      var total = itemTotal(item);
      if (item.done) done += 1;
      if (total !== null) {
        priced += 1;
        costAll += total;
        if (!item.done) {
          pricedPending += 1;
          costPending += total;
        }
      }
    });

    return {
      count: count,
      done: done,
      pending: count - done,
      priced: priced,
      pricedPending: pricedPending,
      costPending: Math.round(costPending * 100) / 100,
      costAll: Math.round(costAll * 100) / 100
    };
  }

  /** Agrupa el catálogo por letra en orden español. */
  function groupByLetter(items) {
    var groups = [];

    LETTERS.forEach(function (letter) {
      var groupItems = items
        .filter(function (item) { return letterOf(item.name) === letter; })
        .sort(byName);
      if (groupItems.length) {
        groups.push({ letter: letter, label: letter, items: groupItems });
      }
    });

    var other = items
      .filter(function (item) { return letterOf(item.name) === '#'; })
      .sort(byName);
    if (other.length) {
      groups.push({ letter: '#', label: 'Otros', items: other });
    }

    return groups;
  }

  /** Número de productos por letra (incluye #). */
  function letterCounts(items) {
    var counts = { '#': 0 };
    LETTERS.forEach(function (letter) { counts[letter] = 0; });
    items.forEach(function (item) { counts[letterOf(item.name)] += 1; });
    return counts;
  }

  /** Valida y reconstruye el guardado. Migra v1 (todo iba a la lista). */
  function normalizeList(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var rawItems = Array.isArray(source.items) ? source.items : [];
    var sourceVersion = parseInt(source.version, 10);
    var defaultInList = sourceVersion >= 2 ? false : true;
    var used = {};
    var prepared = [];
    var maxId = 0;

    rawItems.forEach(function (entry) {
      if (!entry || typeof entry !== 'object') return;

      var name = sanitizeName(entry.name);
      if (!name) return;

      var id = isValidId(entry.id) ? entry.id : null;
      if (id && used[id]) id = null;
      if (id) {
        used[id] = true;
        if (/^i[1-9]\d*$/.test(id)) {
          maxId = Math.max(maxId, parseInt(id.slice(1), 10));
        }
      }

      var createdAt = Number(entry.createdAt);
      if (!isFinite(createdAt) || createdAt <= 0) createdAt = Date.now();
      createdAt = Math.floor(createdAt);

      var inList = typeof entry.inList === 'boolean' ? entry.inList : defaultInList;
      var addedAt = Number(entry.addedAt);
      if (!inList) {
        addedAt = 0;
      } else if (!isFinite(addedAt) || addedAt <= 0) {
        addedAt = createdAt;
      }

      prepared.push({
        id: id,
        name: name,
        qty: parseQuantity(entry.qty, 1),
        category: parseCategory(entry.category),
        price: parsePrice(entry.price),
        inList: inList,
        done: inList && !!entry.done,
        addedAt: addedAt,
        createdAt: createdAt
      });
    });

    var rawNext = parseInt(source.nextId, 10);
    var nextId = Math.max(maxId + 1, isFinite(rawNext) && rawNext > 0 ? rawNext : 1);

    prepared.forEach(function (item) {
      if (item.id) return;
      while (used['i' + nextId]) nextId += 1;
      item.id = 'i' + nextId;
      used[item.id] = true;
      nextId += 1;
    });

    maxId = 0;
    Object.keys(used).forEach(function (id) {
      if (/^i[1-9]\d*$/.test(id)) {
        maxId = Math.max(maxId, parseInt(id.slice(1), 10));
      }
    });

    return {
      version: VERSION,
      nextId: Math.max(nextId, maxId + 1),
      items: prepared
    };
  }

  return {
    VERSION: VERSION,
    MAX_NAME: MAX_NAME,
    MAX_QTY: MAX_QTY,
    CATEGORIES: CATEGORIES,
    LETTERS: LETTERS,
    sanitizeName: sanitizeName,
    parseQuantity: parseQuantity,
    parsePrice: parsePrice,
    parseCategory: parseCategory,
    categoryById: categoryById,
    letterOf: letterOf,
    isValidId: isValidId,
    newId: newId,
    createList: createList,
    normalizeList: normalizeList,
    addItem: addItem,
    updateItem: updateItem,
    toggleInList: toggleInList,
    toggleItem: toggleItem,
    removeItem: removeItem,
    clearDone: clearDone,
    clearList: clearList,
    clearAll: clearAll,
    findItem: findItem,
    itemTotal: itemTotal,
    listItems: listItems,
    totals: totals,
    groupByLetter: groupByLetter,
    letterCounts: letterCounts
  };
});
