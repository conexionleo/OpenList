/* Pruebas de la lógica de OpenList v2 (sin DOM). */
(function () {
  'use strict';

  var OP = window.OpenList;
  var OS = window.OpenListSync;
  var total = 0;
  var passed = 0;
  var failed = 0;
  var results = document.getElementById('results');

  function test(name, fn) {
    total += 1;
    try {
      fn();
      passed += 1;
      addResult(name, true, '');
    } catch (error) {
      failed += 1;
      addResult(name, false, error && error.message ? error.message : String(error));
    }
  }

  function addResult(name, ok, detail) {
    var li = document.createElement('li');
    li.className = ok ? 'pass' : 'fail';

    var mark = document.createElement('span');
    mark.className = 'mark';
    mark.textContent = ok ? '✓' : '✕';

    var body = document.createElement('span');
    body.textContent = name;

    if (!ok && detail) {
      var extra = document.createElement('span');
      extra.className = 'detail';
      extra.textContent = detail;
      body.appendChild(extra);
    }

    li.appendChild(mark);
    li.appendChild(body);
    results.appendChild(li);
  }

  function eq(actual, expected, label) {
    var a = JSON.stringify(actual);
    var b = JSON.stringify(expected);
    if (a !== b) {
      throw new Error((label ? label + ': ' : '') + 'esperado ' + b + ', recibido ' + a);
    }
  }

  function ok(value, label) {
    if (!value) throw new Error(label || 'se esperaba un valor verdadero');
  }

  function render() {
    document.getElementById('total').textContent = total + ' pruebas';
    document.getElementById('passed').textContent = passed + ' correctas';
    document.getElementById('failed').textContent = failed + ' fallidas';
  }

  function makeItem(overrides) {
    return Object.assign({
      id: 'i1',
      name: 'Producto',
      qty: 1,
      category: 'otros',
      price: null,
      inList: false,
      done: false,
      addedAt: 0,
      createdAt: 1000
    }, overrides || {});
  }

  ok(OP && typeof OP.addItem === 'function', 'falta js/list.js');
  ok(OS && typeof OS.mergeLists === 'function', 'falta js/sync.js');

  test('Crea una lista v2 vacía', function () {
    var list = OP.createList();
    eq(list.version, 2);
    eq(list.nextId, 1);
    eq(list.items, []);
  });

  test('sanitizeName limpia espacios y limita a 48 caracteres', function () {
    eq(OP.sanitizeName('  Leche   entera  '), 'Leche entera');
    eq(OP.sanitizeName('Pan\tde\nmolde'), 'Pan de molde');
    eq(OP.sanitizeName(null), '');
    eq(OP.sanitizeName(new Array(61).join('a')).length, 48);
  });

  test('parseQuantity acepta números y textos y limita 1–99', function () {
    eq(OP.parseQuantity(3), 3);
    eq(OP.parseQuantity('5'), 5);
    eq(OP.parseQuantity(2.9), 2);
    eq(OP.parseQuantity(0), 1);
    eq(OP.parseQuantity(-4), 1);
    eq(OP.parseQuantity(500), 99);
    eq(OP.parseQuantity('abc'), 1);
    eq(OP.parseQuantity('abc', 4), 4);
  });

  test('parsePrice acepta coma y punto y rechaza valores inválidos', function () {
    eq(OP.parsePrice('1,25'), 1.25);
    eq(OP.parsePrice('2.5'), 2.5);
    eq(OP.parsePrice('1.234,56'), 1234.56);
    eq(OP.parsePrice('3 €'), 3);
    eq(OP.parsePrice(0.85), 0.85);
    eq(OP.parsePrice('1,239'), 1.24);
    eq(OP.parsePrice(''), null);
    eq(OP.parsePrice('   '), null);
    eq(OP.parsePrice('abc'), null);
    eq(OP.parsePrice('-2'), null);
    eq(OP.parsePrice('0'), null);
    eq(OP.parsePrice('10000'), null);
    eq(OP.parsePrice(null), null);
  });

  test('parseCategory cae en «otros» si no existe', function () {
    eq(OP.parseCategory('frutas'), 'frutas');
    eq(OP.parseCategory('limpieza'), 'limpieza');
    eq(OP.parseCategory('fantasia'), 'otros');
    eq(OP.parseCategory(null), 'otros');
  });

  test('letterOf usa la inicial, quita tildes y separa la Ñ', function () {
    eq(OP.letterOf('Leche'), 'L');
    eq(OP.letterOf('  pan  '), 'P');
    eq(OP.letterOf('Ácido'), 'A');
    eq(OP.letterOf('éclair'), 'E');
    eq(OP.letterOf('Índice'), 'I');
    eq(OP.letterOf('Ñu'), 'Ñ');
    eq(OP.letterOf('ñandú'), 'Ñ');
    eq(OP.letterOf('Üva'), 'U');
    eq(OP.letterOf('1 litro'), '#');
    eq(OP.letterOf('· raro'), '#');
    eq(OP.letterOf(''), '#');
    eq(OP.letterOf(null), '#');
  });

  test('LETTERS contiene el alfabeto español en orden', function () {
    eq(OP.LETTERS.slice(0, 3), ['A', 'B', 'C']);
    eq(OP.LETTERS.indexOf('Ñ'), 14);
    eq(OP.LETTERS.length, 27);
  });

  test('addItem añade al catálogo, fuera de la lista', function () {
    var list = OP.addItem(OP.createList(), { name: '  Leche  ' });
    eq(list.items.length, 1);
    eq(list.nextId, 2);
    eq(list.items[0].name, 'Leche');
    eq(list.items[0].id, 'i1');
    eq(list.items[0].qty, 1);
    eq(list.items[0].category, 'otros');
    eq(list.items[0].price, null);
    eq(list.items[0].inList, false);
    eq(list.items[0].done, false);
    eq(list.items[0].addedAt, 0);
    ok(list.items[0].createdAt > 0, 'createdAt debe existir');
  });

  test('addItem ignora nombres vacíos', function () {
    var base = OP.createList();
    eq(OP.addItem(base, {}), base);
    eq(OP.addItem(base, { name: '   ' }), base);
    eq(OP.addItem(base, null), base);
    eq(base.items.length, 0);
  });

  test('addItem no modifica la lista original', function () {
    var base = OP.createList();
    var next = OP.addItem(base, { name: 'Pan' });
    eq(base.items.length, 0);
    eq(next.items.length, 1);
    next.items[0].name = 'Cambiado';
    eq(base.items.length, 0);
  });

  test('addItem asigna identificadores únicos y crecientes', function () {
    var list = OP.createList();
    list = OP.addItem(list, { name: 'Uno' });
    list = OP.addItem(list, { name: 'Dos' });
    list = OP.addItem(list, { name: 'Tres' });
    eq(list.items.map(function (item) { return item.id; }), ['i1', 'i2', 'i3']);
    eq(list.nextId, 4);
  });

  test('addItem valida cantidad, categoría y precio', function () {
    var list = OP.addItem(OP.createList(), {
      name: 'Leche', qty: 500, category: 'inventada', price: '2,50'
    });
    eq(list.items[0].qty, 99);
    eq(list.items[0].category, 'otros');
    eq(list.items[0].price, 2.5);
  });

  test('toggleInList añade con orden y sin marcar como comprado', function () {
    var base = OP.addItem(OP.createList(), { name: 'Leche' });
    var next = OP.toggleInList(base, 'i1');
    eq(next.items[0].inList, true);
    eq(next.items[0].done, false);
    ok(next.items[0].addedAt > 0, 'addedAt debe existir');
    eq(base.items[0].inList, false);
  });

  test('toggleInList quita de la lista y limpia estado', function () {
    var base = OP.addItem(OP.createList(), { name: 'Leche' });
    base = OP.toggleInList(base, 'i1');
    base = OP.toggleItem(base, 'i1');
    var next = OP.toggleInList(base, 'i1');
    eq(next.items[0].inList, false);
    eq(next.items[0].done, false);
    eq(next.items[0].addedAt, 0);
    eq(base.items[0].inList, true);
  });

  test('toggleInList ignora identificadores desconocidos', function () {
    var base = OP.addItem(OP.createList(), { name: 'Pan' });
    eq(OP.toggleInList(base, 'i9'), base);
  });

  test('toggleItem solo actúa sobre productos de la lista', function () {
    var base = OP.addItem(OP.createList(), { name: 'Pan' });
    eq(OP.toggleItem(base, 'i1'), base);

    base = OP.toggleInList(base, 'i1');
    var done = OP.toggleItem(base, 'i1');
    eq(done.items[0].done, true);
    eq(base.items[0].done, false);
    eq(OP.toggleItem(base, 'i9'), base);
  });

  test('updateItem conserva lista, estado, orden y fecha', function () {
    var base = OP.addItem(OP.createList(), {
      name: 'Pan', qty: 1, category: 'panaderia', price: 1, createdAt: 5000
    });
    base = OP.toggleInList(base, 'i1');
    base = OP.toggleItem(base, 'i1');
    var addedAt = base.items[0].addedAt;
    var next = OP.updateItem(base, 'i1', {
      name: '  Pan integral ', qty: 2, category: 'despensa', price: '1,20'
    });
    var item = next.items[0];
    eq(item.id, 'i1');
    eq(item.name, 'Pan integral');
    eq(item.qty, 2);
    eq(item.category, 'despensa');
    eq(item.price, 1.2);
    eq(item.inList, true);
    eq(item.done, true);
    eq(item.addedAt, addedAt);
    eq(item.createdAt, 5000);
    eq(base.items[0].name, 'Pan');
  });

  test('updateItem sin campos conserva los actuales', function () {
    var base = OP.addItem(OP.createList(), {
      name: 'Pan', qty: 2, category: 'panaderia', price: 1.5
    });
    var next = OP.updateItem(base, 'i1', { name: 'Pan de pueblo' });
    eq(next.items[0].qty, 2);
    eq(next.items[0].category, 'panaderia');
    eq(next.items[0].price, 1.5);
  });

  test('updateItem ignora nombres vacíos', function () {
    var base = OP.addItem(OP.createList(), { name: 'Pan' });
    eq(OP.updateItem(base, 'i1', { name: '   ' }), base);
  });

  test('removeItem elimina solo el producto indicado', function () {
    var base = OP.createList();
    base = OP.addItem(base, { name: 'Uno' });
    base = OP.addItem(base, { name: 'Dos' });
    base = OP.addItem(base, { name: 'Tres' });
    var next = OP.removeItem(base, 'i2');
    eq(next.items.map(function (item) { return item.name; }), ['Uno', 'Tres']);
    eq(next.nextId, base.nextId);
    eq(base.items.length, 3);
    eq(OP.removeItem(base, 'i9'), base);
  });

  test('clearDone quita comprados de la lista y conserva el catálogo', function () {
    var base = OP.createList();
    base = OP.addItem(base, { name: 'Uno' });
    base = OP.addItem(base, { name: 'Dos' });
    base = OP.addItem(base, { name: 'Tres' });
    base = OP.toggleInList(base, 'i1');
    base = OP.toggleInList(base, 'i2');
    base = OP.toggleInList(base, 'i3');
    base = OP.toggleItem(base, 'i2');

    var next = OP.clearDone(base);
    eq(next.items.length, 3);
    eq(OP.listItems(next).map(function (item) { return item.name; }), ['Uno', 'Tres']);
    eq(next.items[1].inList, false);
    eq(next.items[1].done, false);
    eq(next.items[1].addedAt, 0);
    eq(OP.totals(base).done, 1);
  });

  test('clearList vacía la lista definitiva y conserva el catálogo', function () {
    var base = OP.createList();
    base = OP.addItem(base, { name: 'Uno' });
    base = OP.addItem(base, { name: 'Dos' });
    base = OP.toggleInList(base, 'i1');
    base = OP.toggleInList(base, 'i2');

    var next = OP.clearList(base);
    eq(next.items.length, 2);
    eq(OP.listItems(next), []);
    eq(next.items[0].inList, false);
    eq(next.items[1].inList, false);
    eq(base.items[0].inList, true);
  });

  test('itemTotal multiplica cantidad por precio', function () {
    eq(OP.itemTotal(makeItem({ qty: 3, price: 0.85 })), 2.55);
    eq(OP.itemTotal(makeItem({ qty: 2, price: 1.15 })), 2.3);
    eq(OP.itemTotal(makeItem({ price: null })), null);
  });

  test('listItems filtra la lista y respeta el orden de alta', function () {
    var list = OP.createList();
    list.items = [
      makeItem({ id: 'i1', name: 'Pan', inList: true, addedAt: 20 }),
      makeItem({ id: 'i2', name: 'Leche', inList: false, addedAt: 0 }),
      makeItem({ id: 'i3', name: 'Agua', inList: true, addedAt: 10 })
    ];
    eq(OP.listItems(list).map(function (item) { return item.name; }), ['Agua', 'Pan']);
  });

  test('totals cuenta solo los productos de la lista definitiva', function () {
    var list = OP.createList();
    list.items = [
      makeItem({ id: 'i1', qty: 2, price: 1.5, inList: true, done: true, addedAt: 1 }),
      makeItem({ id: 'i2', price: null, inList: true, done: false, addedAt: 2 }),
      makeItem({ id: 'i3', qty: 3, price: 0.5, inList: false, done: false }),
      makeItem({ id: 'i4', qty: 3, price: 0.5, inList: true, done: false, addedAt: 3 })
    ];

    var t = OP.totals(list);
    eq(t.count, 3);
    eq(t.done, 1);
    eq(t.pending, 2);
    eq(t.priced, 2);
    eq(t.pricedPending, 1);
    eq(t.costPending, 1.5);
    eq(t.costAll, 4.5);
  });

  test('groupByLetter respeta el orden español y omite letras vacías', function () {
    var items = [
      makeItem({ id: 'i1', name: 'Ñu' }),
      makeItem({ id: 'i2', name: 'Leche' }),
      makeItem({ id: 'i3', name: 'Ácido' }),
      makeItem({ id: 'i4', name: '1 litro' }),
      makeItem({ id: 'i5', name: 'Limón' })
    ];
    var groups = OP.groupByLetter(items);
    eq(groups.map(function (group) { return group.letter; }), ['A', 'L', 'Ñ', '#']);
    eq(groups[1].items.map(function (item) { return item.name; }), ['Leche', 'Limón']);
    eq(groups[3].label, 'Otros');
  });

  test('letterCounts cuenta todas las letras y #', function () {
    var items = [
      makeItem({ name: 'Leche' }),
      makeItem({ name: 'Limón' }),
      makeItem({ name: 'Ácido' }),
      makeItem({ name: '1 litro' })
    ];
    var counts = OP.letterCounts(items);
    eq(counts.L, 2);
    eq(counts.A, 1);
    eq(counts['#'], 1);
    eq(counts.Z, 0);
  });

  test('normalizeList rechaza datos inválidos', function () {
    var empty = OP.createList();
    eq(OP.normalizeList(null), empty);
    eq(OP.normalizeList({}), empty);
    eq(OP.normalizeList({ items: 'nada' }), empty);
    eq(OP.normalizeList({ items: [null, {}, { name: '  ' }] }), empty);
  });

  test('normalizeList migra v1: todo pasa a la lista definitiva', function () {
    var list = OP.normalizeList({
      version: 1,
      nextId: 2,
      items: [{ id: 'i1', name: 'Leche', qty: 2, done: true, createdAt: 900 }]
    });
    eq(list.version, 2);
    eq(list.items[0].inList, true);
    eq(list.items[0].done, true);
    eq(list.items[0].addedAt, 900);
  });

  test('normalizeList v2 respeta inList y limpia los no incluidos', function () {
    var list = OP.normalizeList({
      version: 2,
      items: [
        { id: 'i1', name: 'Pan', inList: false, done: true, addedAt: 500 },
        { id: 'i2', name: 'Leche', inList: true, done: true, addedAt: 700 }
      ]
    });
    eq(list.items[0].inList, false);
    eq(list.items[0].done, false);
    eq(list.items[0].addedAt, 0);
    eq(list.items[1].inList, true);
    eq(list.items[1].done, true);
    eq(list.items[1].addedAt, 700);
  });

  test('normalizeList conserva y valida los campos', function () {
    var list = OP.normalizeList({
      version: 2,
      items: [
        { id: 'i1', name: ' Leche ', qty: 2, category: 'lacteos', price: '1,10', inList: true, createdAt: 900 },
        { id: 'i3', name: 'Pan', qty: 0, category: 'inventada', price: 'x', inList: false }
      ]
    });

    eq(list.items.length, 2);
    eq(list.items[0].name, 'Leche');
    eq(list.items[0].qty, 2);
    eq(list.items[0].price, 1.1);
    eq(list.items[1].qty, 1);
    eq(list.items[1].category, 'otros');
    eq(list.items[1].price, null);
  });

  test('normalizeList deduplica ids y rellena los que faltan', function () {
    var list = OP.normalizeList({
      version: 2,
      nextId: 2,
      items: [
        { id: 'i1', name: 'Uno' },
        { id: 'i1', name: 'Duplicado' },
        { name: 'Sin id' }
      ]
    });

    var ids = list.items.map(function (item) { return item.id; });
    eq(ids.length, 3);
    eq(ids[0], 'i1');
    ok(ids[1] !== 'i1', 'el id duplicado debe cambiar');
    ok(ids[2] !== 'i1' && ids[2] !== ids[1], 'el id nuevo debe ser único');
    ok(list.nextId > 1, 'nextId debe quedar por delante');
    eq(list.items.map(function (item) { return item.name; }),
      ['Uno', 'Duplicado', 'Sin id']);
  });

  test('normalizeList respeta un nextId alto', function () {
    var list = OP.normalizeList({
      version: 2,
      nextId: 10,
      items: [{ id: 'i1', name: 'Uno' }]
    });
    eq(list.nextId, 10);
    eq(OP.addItem(list, { name: 'Dos' }).items[1].id, 'i10');
  });

  // ---------- Sincronización ----------

  function listOf(items) {
    return OP.normalizeList({ version: 2, items: items });
  }

  function names(list) {
    return list.items.map(function (item) { return item.name; });
  }

  test('newId genera identificadores únicos y válidos', function () {
    var seen = {};
    for (var i = 0; i < 1000; i += 1) {
      var id = OP.newId();
      ok(OP.isValidId(id), 'id inválido: ' + id);
      ok(!seen[id], 'id repetido: ' + id);
      seen[id] = true;
    }
    ok(!OP.isValidId('i'), 'un id solo con la letra i no vale');
    ok(!OP.isValidId('x1'), 'debe empezar por i');
    ok(!OP.isValidId('i1!'), 'no admite símbolos');
    ok(OP.isValidId('i1'), 'acepta ids numéricos antiguos');
    ok(OP.isValidId('iabc123'), 'acepta ids base 36');
  });

  test('addItem respeta un id generado por el dispositivo', function () {
    var list = OP.addItem(OP.createList(), { id: 'iabc123', name: 'Leche' });
    eq(list.items[0].id, 'iabc123');
    eq(list.items[0].name, 'Leche');
  });

  test('normalizeList conserva ids base 36', function () {
    var list = OP.normalizeList({
      version: 2,
      items: [{ id: 'iabc123', name: 'Leche' }]
    });
    eq(list.items[0].id, 'iabc123');
  });

  test('mergeLists: en la primera conexión manda el remoto con productos', function () {
    var local = listOf([makeItem({ id: 'ia', name: 'Local' })]);
    var remote = listOf([makeItem({ id: 'ib', name: 'Remoto' })]);
    var merged = OS.mergeLists(null, local, remote);
    eq(names(merged), ['Remoto']);
  });

  test('mergeLists: en la primera conexión se importa el catálogo local si no hay remoto', function () {
    var local = listOf([makeItem({ id: 'ia', name: 'Local' })]);
    var merged = OS.mergeLists(null, local, OP.createList());
    eq(names(merged), ['Local']);
  });

  test('mergeLists combina campos cambiados en dispositivos distintos', function () {
    var base = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 1 })]);
    var local = listOf([makeItem({ id: 'ia', name: 'Leche entera', qty: 1 })]);
    var remote = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 2 })]);
    var merged = OS.mergeLists(base, local, remote);
    eq(merged.items[0].name, 'Leche entera');
    eq(merged.items[0].qty, 2);
  });

  test('mergeLists: si ambos cambian el mismo campo gana el local', function () {
    var base = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 1 })]);
    var local = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 2 })]);
    var remote = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 3 })]);
    eq(OS.mergeLists(base, local, remote).items[0].qty, 2);
  });

  test('mergeLists respeta el borrado hecho en local', function () {
    var base = listOf([makeItem({ id: 'ia', name: 'Leche' })]);
    var local = OP.createList();
    var remote = listOf([makeItem({ id: 'ia', name: 'Leche' })]);
    eq(OS.mergeLists(base, local, remote).items.length, 0);
  });

  test('mergeLists respeta el borrado hecho en remoto', function () {
    var base = listOf([makeItem({ id: 'ia', name: 'Leche' })]);
    var local = listOf([makeItem({ id: 'ia', name: 'Leche' })]);
    var remote = OP.createList();
    eq(OS.mergeLists(base, local, remote).items.length, 0);
  });

  test('mergeLists une altas hechas en paralelo', function () {
    var base = listOf([makeItem({ id: 'ia', name: 'Base' })]);
    var local = OP.addItem(base, { id: 'ib', name: 'De A' });
    var remote = OP.addItem(base, { id: 'ic', name: 'De B' });
    var merged = OS.mergeLists(base, local, remote);
    eq(names(merged).sort(), ['Base', 'De A', 'De B']);
  });

  test('applyLocalDiff conserva un alta hecha durante la sincronización', function () {
    var before = listOf([makeItem({ id: 'ia', name: 'Leche' })]);
    var after = OP.addItem(before, { id: 'ib', name: 'Pan' });
    var target = OP.addItem(before, { id: 'ic', name: 'Huevos' });
    var result = OS.applyLocalDiff(before, after, target);
    eq(names(result).sort(), ['Huevos', 'Leche', 'Pan']);
  });

  test('applyLocalDiff conserva una edición local y un cambio remoto', function () {
    var before = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 1, done: false, inList: true, addedAt: 10 })]);
    var after = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 2, done: false, inList: true, addedAt: 10 })]);
    var target = listOf([makeItem({ id: 'ia', name: 'Leche', qty: 1, done: true, inList: true, addedAt: 10 })]);
    var result = OS.applyLocalDiff(before, after, target);
    eq(result.items[0].qty, 2);
    eq(result.items[0].done, true);
  });

  test('listsEqual no depende del orden interno', function () {
    var a = listOf([makeItem({ id: 'ia', name: 'Leche' }), makeItem({ id: 'ib', name: 'Pan' })]);
    var b = listOf([makeItem({ id: 'ib', name: 'Pan' }), makeItem({ id: 'ia', name: 'Leche' })]);
    ok(OS.listsEqual(a, b), 'deben considerarse iguales');
  });

  function fakeSupabase() {
    var store = {};
    var requests = { get: 0, post: 0, patch: 0 };

    function respond(status, body) {
      return Promise.resolve({
        ok: status >= 200 && status < 300,
        status: status,
        text: function () {
          return Promise.resolve(body === undefined ? '' : JSON.stringify(body));
        }
      });
    }

    function row(room) {
      var item = store[room];
      if (!item) return null;
      return { data: item.data, rev: item.rev, updated_at: item.updated_at };
    }

    function fetchImpl(url, init) {
      init = init || {};
      var parsed = new URL(url);
      var method = init.method || 'GET';
      var roomParam = parsed.searchParams.get('room');
      var room = roomParam ? roomParam.replace(/^eq\./, '') : null;

      if (method === 'GET') {
        requests.get += 1;
        var found = row(room);
        return respond(200, found ? [found] : []);
      }

      if (method === 'POST') {
        requests.post += 1;
        var created = JSON.parse(init.body);
        if (store[created.room]) return respond(409, { message: 'duplicate key' });
        store[created.room] = {
          data: created.data,
          rev: 1,
          updated_at: '2026-12-08T00:00:01Z'
        };
        return respond(201, [row(created.room)]);
      }

      if (method === 'PATCH') {
        requests.patch += 1;
        var revParam = parsed.searchParams.get('rev');
        var expected = Number(revParam ? revParam.replace(/^eq\./, '') : NaN);
        var current = store[room];
        var payload = JSON.parse(init.body);

        if (!current) return respond(404, { message: 'not found' });
        if (current.rev !== expected) return respond(200, []);

        current.data = payload.data;
        current.rev = payload.rev;
        current.updated_at = '2026-12-08T00:00:0' + current.rev + 'Z';
        return respond(200, [row(room)]);
      }

      return respond(405, { message: 'method not allowed' });
    }

    return { fetch: fetchImpl, store: store, requests: requests };
  }

  function clientFor(server) {
    return OS.createClient({
      url: 'https://fake.supabase.test',
      key: 'anon-key',
      room: 'casa',
      fetch: server.fetch
    });
  }

  var asyncTests = [];

  function testAsync(name, fn) {
    total += 1;
    var run = Promise.resolve().then(fn);
    asyncTests.push(run.then(
      function () {
        passed += 1;
        addResult(name, true, '');
      },
      function (error) {
        failed += 1;
        addResult(name, false, error && error.message ? error.message : String(error));
      }
    ));
  }

  testAsync('pull devuelve null cuando la sala está vacía', function () {
    var server = fakeSupabase();
    return clientFor(server).pull().then(function (state) {
      eq(state, null);
    });
  });

  testAsync('sync crea la fila y pull la recupera', function () {
    var server = fakeSupabase();
    var client = clientFor(server);
    var local = listOf([makeItem({ id: 'ia', name: 'Leche' })]);

    return client.sync(local, null).then(function (result) {
      eq(result.rev, 1);
      eq(names(result.doc), ['Leche']);
      eq(server.store.casa.data.items[0].name, 'Leche');
      return client.pull();
    }).then(function (state) {
      ok(state, 'debe existir la fila');
      eq(state.rev, 1);
      eq(names(state.doc), ['Leche']);
    });
  });

  testAsync('dos dispositivos comparten catálogo y lista', function () {
    var server = fakeSupabase();
    var a = clientFor(server);
    var b = clientFor(server);
    var remote = null;

    return a.sync(listOf([
      makeItem({ id: 'ia', name: 'Leche', inList: true, done: false, addedAt: 10 })
    ]), null).then(function (result) {
      remote = result.doc;
      return b.sync(OP.createList(), null);
    }).then(function (result) {
      eq(names(result.doc), ['Leche']);
      var local = OP.addItem(result.doc, { id: 'ib', name: 'Pan' });
      local = OP.toggleInList(local, 'ib');
      return b.sync(local, result.doc);
    }).then(function () {
      return a.pull();
    }).then(function (state) {
      eq(names(state.doc).sort(), ['Leche', 'Pan']);
      eq(OP.totals(state.doc).count, 2);
      ok(state.rev > 1, 'la revisión debe haber subido');
    });
  });

  testAsync('dos cambios simultáneos no se pisan', function () {
    var server = fakeSupabase();
    var a = clientFor(server);
    var b = clientFor(server);

    return a.sync(listOf([makeItem({ id: 'ia', name: 'Base' })]), null).then(function (result) {
      var base = result.doc;
      var localA = OP.addItem(base, { id: 'ib', name: 'De A' });
      var localB = OP.addItem(base, { id: 'ic', name: 'De B' });
      return Promise.all([a.sync(localA, base), b.sync(localB, base)]);
    }).then(function (results) {
      eq(server.store.casa.data.items.length, 3);
      eq(server.store.casa.data.items.map(function (item) {
        return item.name;
      }).sort(), ['Base', 'De A', 'De B']);
      results.forEach(function (result) {
        ok(result.doc.items.length >= 2, 'cada resultado conserva al menos su cambio');
      });
      return a.pull();
    }).then(function (state) {
      eq(state.doc.items.length, 3);
      eq(names(state.doc).sort(), ['Base', 'De A', 'De B']);
    });
  });

  Promise.all(asyncTests).then(render);
})();
