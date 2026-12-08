# OpenList 🛒

**Tu compra, por letras.** Una web estática, rápida y sin cuentas que parte la pantalla
en dos: a la izquierda el catálogo de productos ordenado por su letra inicial y, a la
derecha, la lista definitiva de la compra.

- Sin backend, sin dependencias y sin registro.
- Interfaz en español, pensada para el móvil y para el ordenador.
- Guardado automático en el navegador.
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

## Privacidad y datos

Todo se guarda en el **almacenamiento local del navegador** con la clave `openlist.v2`.
No hay servidor, no hay cuentas y no se envía nada a internet. Si borras los datos del
sitio o usas el modo privado, la lista puede perderse. El indicador **Guardado** de la
cabecera avisa si el navegador no permite guardar.

La versión anterior guardaba todo en `openlist.v1` y no tenía catálogo. Al abrir esta
versión, los productos antiguos se migran automáticamente a `openlist.v2` y pasan a la
lista definitiva, conservando su estado de comprado.

## Estructura

```
index.html                 pantalla partida, índice de letras, formulario y plantillas
css/styles.css             split 50/50, catálogo, lista, container queries y temas
js/list.js                 lógica pura: letras, catálogo, lista, totales y migración
js/app.js                  interfaz, eventos, filtros y localStorage
assets/favicon.svg         icono
tests/list-tests.html      ejecutor de pruebas en el navegador
tests/list-tests.js        33 pruebas de la lógica v2
tests/stage.html           revisión visual en anchos y tema concretos
tools/serve.ps1            servidor estático local con opción -Lan
RESUMEN.md                 estado técnico del proyecto para retomarlo
```

## Pruebas

Abre `tests/list-tests.html` en el navegador. Se ejecutan al cargar y muestran el
resultado de cada prueba: letras iniciales, catálogo, lista definitiva, orden de alta,
cantidades, precios, totales, inmutabilidad, normalización y migración desde la versión
anterior.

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
