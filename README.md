# OpenList 🛒

**Tu compra, por letras.** Una web estática, rápida y sin cuentas que parte la pantalla
en dos: a la izquierda el catálogo de productos ordenado por su letra inicial y, a la
derecha, la lista definitiva de la compra.

- Sin backend propio, sin dependencias y sin registro.
- Interfaz en español, pensada para el móvil y para el ordenador.
- Guardado automático en el navegador y, si se activa, catálogo y lista compartidos
  entre varios dispositivos con Supabase.
- Lista para publicar en GitHub Pages.

---

## Funciones

- **Pantalla partida 50/50**: catálogo por letras a la izquierda y lista definitiva a la
  derecha. En el móvil se mantienen las dos mitades lado a lado y se adaptan al girar el
  dispositivo; cada panel tiene su propio scroll.
- **Índice de letras A–Z, Ñ y #**: al tocar una letra se muestran los productos que
  empiezan por ella (L → Leche). Las tildes se normalizan (Á → A), la Ñ se mantiene y los
  números o símbolos van a `#`.
- **Catálogo de productos** con nombre, cantidad (1–99), categoría y precio opcional. El
  producto se guarda bajo su letra inicial.
- **Lista definitiva sin agrupar**, en el orden en que se añaden los productos. Un toque
  en un producto del catálogo lo pasa a la lista; otro toque lo quita.
- **Marcar como comprado** con la casilla: el producto se tacha y actualiza el progreso.
- **Editar** cualquier producto con el lápiz. Si está en la lista, los cambios se ven en
  las dos mitades al instante.
- **Eliminar del catálogo** desde la edición; si estaba en la lista, también se quita.
- **Filtros**: todos, pendientes y comprados, con el número de productos en cada uno.
- **Progreso**: cuántos productos llevas comprados y barra de avance.
- **Total pendiente**: suma cantidad × precio de los productos de la lista que aún
  faltan. Si algún producto no tiene precio, se indica que el total solo incluye los que
  sí lo tienen.
- **Vaciar comprados** quita de la lista los productos marcados, pero los conserva en el
  catálogo. **Nueva lista** vacía la lista definitiva y mantiene todo el catálogo.
- **Finalizada!** al final de la lista: pide confirmación, reinicia la lista de la compra
  y conserva todos los productos en el catálogo para la próxima vez.
- **Guardado automático** en `localStorage`: al recargar la página no se pierde nada.
- **Sincronización opcional** entre 2, 3 o 4 dispositivos: todos ven el mismo catálogo y
  la misma lista, y los cambios aparecen en unos segundos. El indicador de la cabecera
  muestra **Sincronizado**, **Sincronizando…** o **Sin conexión**.
- **Diseño adaptable** con tema claro u oscuro según el sistema.
- **Imprimible**: se imprime solo la lista definitiva, sin catálogo ni formulario.

## Cómo se usa

1. Elige una letra en el índice de la izquierda.
2. Si el producto no está, escríbelo abajo: se guardará en su letra inicial.
3. Toca el producto en el catálogo para pasarlo a la lista definitiva de la derecha.
4. Ajusta la cantidad con los botones **−** y **+**, elige categoría y, si quieres, el
   precio por unidad (acepta `1,25` o `1.25`).
5. Marca la casilla cuando lo tengas en el carro.
6. Usa los filtros para ver solo lo pendiente o lo comprado.

### Precios y total

El precio es opcional. El total pendiente se calcula con los productos de la lista que
tienen precio; los que no lo tienen siguen contando para el progreso, pero no para el
importe. El formato es español: `1,25 €`.

### Editar y eliminar

- **Lápiz**: carga el producto en el formulario. Cambia lo que quieras y pulsa
  **Guardar cambios**. Con **Cancelar** o `Esc` se sale sin modificar.
- **Eliminar** (dentro de la edición): borra el producto del catálogo y, si estaba en la
  lista, también de la lista. Pide confirmación.

### Nueva lista y comprados

- **Vaciar comprados** quita de la lista solo los productos marcados y los conserva en su
  letra.
- **Nueva lista** pide confirmación, vacía la lista definitiva y mantiene el catálogo.
- **Finalizada!**, al final de la lista, hace lo mismo con un solo gesto al terminar la
  compra: confirma, vacía la lista y deja el catálogo intacto.

### Imprimir

Usa la impresión del navegador (`Ctrl+P`). Se ocultan el catálogo, el formulario y los
botones; queda solo la lista definitiva con sus casillas y el total.

## Compartir la compra entre dispositivos

OpenList puede seguir siendo una web estática en GitHub Pages y guardar el catálogo y la
lista en **Supabase**, para que varios móviles o un móvil y un ordenador trabajen sobre
los mismos datos. Es opcional: si no se configura, la app funciona como siempre, solo en
ese navegador.

### 1. Crear el proyecto en Supabase

1. Entra en [supabase.com](https://supabase.com) y crea un proyecto gratuito.
2. Abre **SQL Editor → New query**, pega el contenido de `supabase/setup.sql` y pulsa
   **Run**. Crea la tabla `openlist_shared`, el trigger de fecha y los permisos.

### 2. Configurar `js/config.js`

En **Settings → API** copia la **Project URL** y la clave pública **anon**:

```js
window.OPENLIST_CONFIG = {
  url: 'https://TU-PROYECTO.supabase.co',
  key: 'TU-CLAVE-ANON',
  room: 'casa'
};
```

- `room` es el nombre del espacio compartido. Cambia `casa` por uno propio si quieres
  separarte de otras instalaciones del mismo proyecto.
- La clave `anon` es pública y está pensada para usarse en el navegador. No uses la clave
  `service_role`.
- La primera vez, si la fila remota ya tiene productos, esos productos mandan; si está
  vacía, se sube el catálogo que ya tuvieras en ese dispositivo.

### 3. Subir a GitHub Pages

Sube también `js/sync.js`, `js/config.js` y `supabase/setup.sql`. Todos los dispositivos
que abran la misma URL usarán la misma `room` y verán el mismo catálogo y la misma lista.

### Cómo funciona

- Los cambios se guardan primero en el navegador (`openlist.v2`) y se envían a Supabase
  con un pequeño retardo.
- Cada dispositivo consulta si hay cambios cada ~3 segundos y también al volver a la
  pestaña o recuperar la conexión.
- La fusión es por campo: si un móvil cambia la cantidad y otro el precio, se conservan
  los dos cambios. Si ambos cambian lo mismo, gana el cambio local de ese dispositivo y
  el otro se actualiza al siguiente sondeo.
- Los borrados se respetan.
- La última copia sincronizada se guarda en `openlist.syncBase.v1` para poder fusionar.
- Si no hay conexión, se sigue guardando en local y se reintenta automáticamente.

> Es una lista doméstica sin cuentas: cualquiera que tenga la URL y la clave pública puede
> leer y editar la sala. No la uses para datos sensibles.

## Privacidad y datos

- **Modo local (sin configurar Supabase):** todo se guarda en el **almacenamiento local
  del navegador** con la clave `openlist.v2`. No hay servidor ni cuentas y no se envía
  nada a internet.
- **Modo compartido:** además de guardarse en el navegador, el catálogo y la lista se
  envían a tu proyecto de Supabase y los reciben los dispositivos de la misma `room`.
- Si borras los datos del sitio o usas el modo privado, la copia local puede perderse; el
  siguiente sondeo la recupera si hay conexión y la fila compartida tiene datos.
- El indicador de la cabecera avisa si el navegador no permite guardar o si no hay
  conexión.

La versión anterior guardaba todo en `openlist.v1` y no tenía catálogo. Al abrir esta
versión, los productos antiguos se migran automáticamente a `openlist.v2` y pasan a la
lista definitiva, conservando su estado de comprado.

## Estructura

```
index.html                 pantalla partida, índice de letras, formulario y plantillas
css/styles.css             split 50/50, catálogo, lista, container queries y temas
js/list.js                 lógica pura: letras, catálogo, lista, totales y migración
js/sync.js                 cliente Supabase, fusión de cambios y control de versiones
js/config.js               URL, clave anon y sala compartida (vacío por defecto)
js/app.js                  interfaz, eventos, filtros, localStorage y sincronización
assets/favicon.svg         icono
supabase/setup.sql         tabla, trigger y permisos para Supabase
tests/list-tests.html      ejecutor de pruebas en el navegador
tests/list-tests.js        50 pruebas de lógica, fusión y sincronización
tests/stage.html           revisión visual en anchos y tema concretos
tools/serve.ps1            servidor estático local con opción -Lan
RESUMEN.md                 estado técnico del proyecto para retomarlo
```

## Pruebas

Abre `tests/list-tests.html` en el navegador. Se ejecutan al cargar y muestran el
resultado de cada prueba: letras iniciales, catálogo, lista definitiva, orden de alta,
cantidades, precios, totales, inmutabilidad, normalización, migración desde la versión
anterior, identificadores únicos, fusión de cambios entre dispositivos y sincronización
con un Supabase simulado (incluidos dos clientes que editan a la vez).

## Servidor local

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\serve.ps1 -Port 8124
```

Y abre `http://localhost:8124`.

Para probarlo desde el móvil en la misma red:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\serve.ps1 -Port 8124 -Lan
```

El servidor muestra las direcciones disponibles. Si el firewall bloquea la conexión,
habrá que permitir el puerto 8124 en la red privada.

## Publicar en GitHub Pages

1. Crea un repositorio público y sube el contenido del proyecto.
2. En **Settings → Pages**, elige la rama `main` y la carpeta `/ (root)`.
3. La web quedará en `https://TU-USUARIO.github.io/TU-REPOSITORIO/`.

No hace falta compilar nada: son archivos estáticos.

## Compatibilidad

Funciona en versiones actuales de Chrome, Edge, Firefox y Safari, tanto en escritorio
como en móvil. Usa `localStorage`, `Intl.NumberFormat`, container queries y CSS moderno;
no necesita conexión una vez cargada la página.
