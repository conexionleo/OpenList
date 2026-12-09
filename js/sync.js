/*
 * OpenList — Sincronización compartida
 * ------------------------------------
 * Mantiene el catálogo y la lista iguales en varios dispositivos usando una
 * fila de Supabase (REST). Sin SDK ni dependencias.
 *
 * - Fusiona los cambios local/remoto con una base común (3 vías).
 * - Usa un número de revisión para no pisar cambios de otros dispositivos.
 * - Si dos dispositivos editan a la vez, reintenta la fusión.
 */
(function (root, factory) {
  var api = factory(root && root.OpenList);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.OpenListSync = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (OP) {
  'use strict';

  var FIELDS = [
    'name', 'qty', 'category', 'price',
    'inList', 'done', 'addedAt', 'createdAt'
  ];
  var MAX_ATTEMPTS = 5;
  var REQUEST_TIMEOUT = 12000;

  function copyItem(item) {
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

  function normalize(doc) {
    return OP.normalizeList(doc);
  }

  function byId(doc) {
    var map = {};
    doc.items.forEach(function (item) {
      map[item.id] = item;
    });
    return map;
  }

  /** Firma estable: el orden interno del array no debe provocar escrituras. */
  function signature(doc) {
    var list = normalize(doc);
    var items = list.items.slice().sort(function (a, b) {
      if (a.id === b.id) return 0;
      return a.id < b.id ? -1 : 1;
    });
    return JSON.stringify({ nextId: list.nextId, items: items });
  }

  function listsEqual(a, b) {
    return signature(a) === signature(b);
  }

  function fixItem(item) {
    if (!item.inList) {
      item.done = false;
      item.addedAt = 0;
    } else {
      item.done = !!item.done;
      if (!isFinite(item.addedAt) || item.addedAt <= 0) {
        item.addedAt = item.createdAt || Date.now();
      }
    }
    return item;
  }

  /** Fusión por campo de un producto. Local gana si ambos cambian lo mismo. */
  function mergeItem(base, local, remote) {
    if (!base) {
      if (local && remote) return copyItem(local);
      if (local) return copyItem(local);
      if (remote) return copyItem(remote);
      return null;
    }

    // Si cualquiera de los dos lo borró, se respeta el borrado.
    if (!local || !remote) return null;

    var merged = { id: base.id };

    FIELDS.forEach(function (field) {
      var localChanged = local[field] !== base[field];
      var remoteChanged = remote[field] !== base[field];

      if (localChanged && !remoteChanged) {
        merged[field] = local[field];
      } else if (remoteChanged && !localChanged) {
        merged[field] = remote[field];
      } else if (localChanged && remoteChanged) {
        merged[field] = local[field];
      } else {
        merged[field] = base[field];
      }
    });

    return fixItem(merged);
  }

  /**
   * Fusión a tres bandas. `base` es la última copia sincronizada, `local` el
   * estado actual del dispositivo y `remote` lo que hay en el servidor.
   */
  function mergeLists(base, local, remote) {
    local = normalize(local);
    remote = normalize(remote);

    if (!base) {
      // Primera conexión: si ya hay datos compartidos, mandan ellos. Si la fila
      // está vacía, se importa el catálogo local.
      if (remote.items.length > 0) return remote;
      base = OP.createList();
    } else {
      base = normalize(base);
    }

    var baseMap = byId(base);
    var localMap = byId(local);
    var remoteMap = byId(remote);
    var order = [];
    var seen = {};

    local.items.forEach(function (item) {
      if (!seen[item.id]) {
        seen[item.id] = true;
        order.push(item.id);
      }
    });
    remote.items.forEach(function (item) {
      if (!seen[item.id]) {
        seen[item.id] = true;
        order.push(item.id);
      }
    });

    var items = [];
    order.forEach(function (id) {
      var merged = mergeItem(baseMap[id], localMap[id], remoteMap[id]);
      if (merged) items.push(merged);
    });

    var nextId = Math.max(base.nextId, local.nextId, remote.nextId);
    var maxNumeric = 0;
    items.forEach(function (item) {
      if (/^i[1-9]\d*$/.test(item.id)) {
        maxNumeric = Math.max(maxNumeric, parseInt(item.id.slice(1), 10));
      }
    });

    return normalize({
      version: 2,
      nextId: Math.max(nextId, maxNumeric + 1),
      items: items
    });
  }

  /**
   * Aplica a `target` solo los cambios que el usuario hizo entre `before` y
   * `after`. Sirve para no perder ediciones hechas mientras una sincronización
   * estaba en curso.
   */
  function applyLocalDiff(before, after, target) {
    before = normalize(before);
    after = normalize(after);
    target = normalize(target);

    var beforeMap = byId(before);
    var afterMap = byId(after);
    var targetMap = byId(target);
    var result = [];

    target.items.forEach(function (item) {
      var afterItem = afterMap[item.id];
      var beforeItem = beforeMap[item.id];

      if (!afterItem && beforeItem) return; // borrado en local

      if (afterItem && !beforeItem) {
        result.push(copyItem(afterItem)); // añadido en local
        return;
      }

      if (afterItem) {
        if (!beforeItem) {
          result.push(copyItem(afterItem));
          return;
        }

        var merged = copyItem(item);
        FIELDS.forEach(function (field) {
          if (afterItem[field] !== beforeItem[field]) {
            merged[field] = afterItem[field];
          }
        });
        result.push(fixItem(merged));
      } else {
        result.push(copyItem(item));
      }
    });

    after.items.forEach(function (item) {
      if (targetMap[item.id]) return;

      if (!beforeMap[item.id]) {
        result.push(copyItem(item)); // añadido en local y no estaba en target
        return;
      }

      var locallyChanged = FIELDS.some(function (field) {
        return item[field] !== beforeMap[item.id][field];
      });

      if (locallyChanged) result.push(copyItem(item));
    });

    return normalize({
      version: 2,
      nextId: Math.max(before.nextId, after.nextId, target.nextId),
      items: result
    });
  }

  function createClient(options) {
    options = options || {};

    var url = String(options.url || '').replace(/\/+$/, '');
    var key = String(options.key || '');
    var room = String(options.room || 'casa');
    var table = options.table || 'openlist_shared';
    var fetchImpl = options.fetch || (typeof fetch === 'function' ? fetch : null);

    if (!OP) throw new Error('Falta js/list.js');
    if (!url || !key || !room) throw new Error('Falta la configuración de Supabase');
    if (!fetchImpl) throw new Error('Este navegador no permite sincronizar');

    function endpoint(query) {
      return url + '/rest/v1/' + encodeURIComponent(table) + (query ? '?' + query : '');
    }

    function headers(extra) {
      var result = {
        apikey: key,
        Authorization: 'Bearer ' + key,
        Accept: 'application/json',
        'Content-Type': 'application/json'
      };
      if (extra) {
        Object.keys(extra).forEach(function (name) {
          result[name] = extra[name];
        });
      }
      return result;
    }

    function request(input, init) {
      if (typeof AbortController === 'undefined') return fetchImpl(input, init);

      var controller = new AbortController();
      var timer = setTimeout(function () {
        controller.abort();
      }, REQUEST_TIMEOUT);

      init.signal = controller.signal;

      return fetchImpl(input, init).then(
        function (response) {
          clearTimeout(timer);
          return response;
        },
        function (error) {
          clearTimeout(timer);
          throw error;
        }
      );
    }

    function parseResponse(response) {
      return response.text().then(function (text) {
        var data = null;

        if (text) {
          try {
            data = JSON.parse(text);
          } catch (error) {
            data = null;
          }
        }

        if (!response.ok) {
          var detail = data && (data.message || data.error_description || data.hint);
          var failure = new Error(detail || 'HTTP ' + response.status);
          failure.status = response.status;
          failure.code = data && data.code;
          throw failure;
        }

        return data;
      });
    }

    function toState(row) {
      return {
        doc: OP.normalizeList(row.data),
        rev: Number(row.rev) || 1,
        updatedAt: row.updated_at || null
      };
    }

    function pull() {
      var query = 'room=eq.' + encodeURIComponent(room) + '&select=data,rev,updated_at';

      return request(endpoint(query), {
        method: 'GET',
        headers: headers(),
        cache: 'no-store'
      })
        .then(parseResponse)
        .then(function (rows) {
          return Array.isArray(rows) && rows[0] ? toState(rows[0]) : null;
        });
    }

    function create(doc) {
      return request(endpoint(), {
        method: 'POST',
        headers: headers({ Prefer: 'return=representation' }),
        body: JSON.stringify({ room: room, data: doc })
      }).then(function (response) {
        if (response.status === 409) return null;
        return parseResponse(response).then(function (rows) {
          return Array.isArray(rows) && rows[0] ? toState(rows[0]) : null;
        });
      });
    }

    function update(doc, rev) {
      var query = 'room=eq.' + encodeURIComponent(room) + '&rev=eq.' + encodeURIComponent(rev);

      return request(endpoint(query), {
        method: 'PATCH',
        headers: headers({ Prefer: 'return=representation' }),
        body: JSON.stringify({ data: doc, rev: rev + 1 })
      })
        .then(parseResponse)
        .then(function (rows) {
          return Array.isArray(rows) && rows[0] ? toState(rows[0]) : null;
        });
    }

    function attempt(local, base, remaining) {
      if (remaining <= 0) {
        return Promise.reject(new Error('Demasiados cambios simultáneos; se reintentará'));
      }

      return pull().then(function (remote) {
        if (!remote) {
          return create(local).then(function (created) {
            if (created) {
              return {
                doc: created.doc,
                base: created.doc,
                rev: created.rev,
                updatedAt: created.updatedAt
              };
            }
            return attempt(local, base, remaining - 1);
          });
        }

        var merged = mergeLists(base, local, remote.doc);

        if (listsEqual(merged, remote.doc)) {
          return {
            doc: remote.doc,
            base: remote.doc,
            rev: remote.rev,
            updatedAt: remote.updatedAt
          };
        }

        return update(merged, remote.rev).then(function (updated) {
          if (updated) {
            return {
              doc: updated.doc,
              base: updated.doc,
              rev: updated.rev,
              updatedAt: updated.updatedAt
            };
          }
          return attempt(local, base, remaining - 1);
        });
      });
    }

    function sync(local, base) {
      return attempt(
        OP.normalizeList(local),
        base ? OP.normalizeList(base) : null,
        MAX_ATTEMPTS
      );
    }

    return {
      room: room,
      pull: pull,
      sync: sync,
      create: create,
      update: update
    };
  }

  return {
    FIELDS: FIELDS,
    mergeLists: mergeLists,
    applyLocalDiff: applyLocalDiff,
    listsEqual: listsEqual,
    createClient: createClient
  };
});
