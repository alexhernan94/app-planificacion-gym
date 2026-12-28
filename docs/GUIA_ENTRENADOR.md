# Manual del Entrenador — Paso a paso (sin conocimientos técnicos)

Esta guía está pensada para que puedas usar la aplicación con todos tus clientes **sin saber nada de programación y sin pagar cuotas mensuales**.

- Tú sigues diseñando los entrenamientos como siempre, en **Google Sheets** (las hojas de cálculo de Google).
- Cada cliente recibe un **enlace personal por WhatsApp**, lo abre en su móvil y apunta sus pesos, repeticiones, sensaciones y notas.
- Todo lo que apunta el cliente aparece automáticamente en su hoja y, además, en tu **Panel de Control** verás en 5 segundos quién entrenó hoy y si alguien tiene alguna molestia.

> **Tranquilidad sobre la privacidad**: todas tus hojas de Google Drive siguen siendo **100 % privadas solo para ti**. Ningún cliente puede entrar a tu Google Drive ni ver los entrenamientos de otras personas.

> **¿Buscas la guía para enviar a tus clientes?** Reenvíales directamente [`GUIA_CLIENTE.md`](./GUIA_CLIENTE.md).

---

## Parte 1 — Preparación inicial (solo se hace 1 vez · ~10 minutos)

Esta parte solo tendrás que hacerla hoy. Cuando termines, dar de alta a cada cliente nuevo te llevará apenas 2 minutos.

### Paso 1. Crea tus carpetas en Google Drive
Entra en tu Google Drive (en el ordenador es mucho más cómodo) y crea una carpeta privada organizada así:

```text
📁 Entrenamientos_App
├── 📄 Panel_Clientes                (la crearemos en el Paso 2)
├── 📁 01_Plantillas
│   └── 📄 Plantilla_Bloque_Fuerza   (tu hoja modelo lista para duplicar)
└── 📁 02_Clientes
    ├── 📄 Alex — Bloque Fuerza 8S
    └── 📄 Laura — Hipertrofia 6S
```

### Paso 2. Importa tus dos plantillas listas en Google Sheets (3 clics cada una)
Ya hemos dejado preparadas **dos plantillas listas** para que no tengas que crear nada a mano:

1. **Hoja maestra (`Panel_Clientes`)**:
   - Abre [`docs/plantilla-panel-clientes.xlsx`](./plantilla-panel-clientes.xlsx) en este repositorio y pulsa el botón de **descargar** (icono de flecha hacia abajo / *Download raw file*).
   - Entra en Google Drive → **Nuevo → Hojas de cálculo de Google**, ponle de título **`Panel_Clientes`** y ve a **Archivo → Importar → Subir** → selecciona `plantilla-panel-clientes.xlsx` → **Reemplazar hoja de cálculo**.
2. **Hoja modelo de entrenamiento (`Plantilla_Bloque_Fuerza`)**:
   - Abre [`docs/plantilla-entrenamiento-cliente.xlsx`](./plantilla-entrenamiento-cliente.xlsx) en este repositorio y descárgalo igual.
   - Entra en tu carpeta `01_Plantillas` → **Nuevo → Hojas de cálculo de Google**, ponle de título **`Plantilla_Bloque_Fuerza`** y ve a **Archivo → Importar → Subir** → selecciona `plantilla-entrenamiento-cliente.xlsx` → **Reemplazar hoja de cálculo**.
   - Esta plantilla ya viene en blanco con las 8 semanas (`S1` a `S8_Descarga`), la pestaña `Resumen` con fórmulas automáticas y las columnas listas para usar. Puedes modificar los ejercicios a tu gusto y duplicarla para cada cliente nuevo.

En tu hoja maestra **`Panel_Clientes`** verás **3 zonas** muy claras:
- **Columnas `A` a `F` (cabecera azul oscuro)**: las rellenas **tú** con los datos de cada cliente.
- **Columnas `G` a `J` (cabecera verde oscuro)**: se rellenan **solas** cada vez que un cliente termina un entreno (cuándo entrenó, qué día hizo, si tiene molestia lumbar y su última nota). **No hace falta tocarlas.**
- **Columna `K` (cabecera azul medio)**: fabrica **sola** el enlace personal que enviarás por WhatsApp a cada cliente.

### Paso 3. Conecta tu hoja con la app del móvil (una sola vez)
Para que el móvil de tus clientes pueda leer su entrenamiento y guardar sus pesos en tu Google Drive, hay que pegar un pequeño conector dentro de `Panel_Clientes`:

1. Abre el archivo [`apps-script/Code.gs`](../apps-script/Code.gs) en este repositorio y pulsa el icono de **Copiar** (dos cuadraditos arriba a la derecha del código) para copiar todo el texto.
2. Vuelve a tu hoja **`Panel_Clientes`** en Google Sheets y en el menú superior pulsa **Extensiones → Apps Script**.
3. Se abrirá una pestaña nueva con un texto corto (`function myFunction()...`):
   - Selecciónalo todo (`Ctrl + A` en Windows o `Cmd + A` en Mac) y **bórralo**.
   - Pega lo que copiaste (`Ctrl + V` o `Cmd + V`).
   - Pulsa el icono de **Guardar** (el disquete arriba) o `Ctrl + S`.
4. Ahora publícalo para que los móviles puedan conectar:
   - Pulsa el botón azul **Implementar** (arriba a la derecha) → **Nueva implementación**.
   - Haz clic en la **ruedecita (engranaje)** que aparece a la izquierda de *Seleccionar tipo* y elige **Aplicación web**.
   - En **Ejecutar como**: deja elegido **Yo** *(tu correo de Google)*.
   - En **Quién tiene acceso**: cambia a **Cualquier usuario** *(tranquilo: nadie podrá entrar sin la clave personal que tú asignes en tu tabla; esto solo permite que el móvil se comunique con Google sin bloqueos)*.
   - Pulsa **Implementar** y luego **Autorizar acceso**.

> **¡No te asustes con el aviso de Google!**
> Al pulsar *Autorizar acceso* la primera vez, Google mostrará una pantalla de advertencia que dice **«Google no ha verificado esta aplicación»**. Es totalmente normal porque este conector lo acabas de guardar tú mismo en tu propia cuenta.
> Para continuar, sigue estos 3 clics:
> 1. Pulsa **Configuración avanzada** (texto pequeño abajo a la izquierda).
> 2. Pulsa **Ir a Proyecto sin título (no seguro)** (abajo del todo).
> 3. Pulsa **Permitir**.

5. Te aparecerá una dirección web larga bajo **Aplicación web** (empieza por `https://script.google.com/...` y acaba en `/exec`). Pulsa **Copiar**.
6. Vuelve a tu hoja **`Panel_Clientes`**, haz clic en la **celda amarilla `N2`** (`URL_ROUTER_EXEC`) y pega ahí esa dirección.
7. Comprueba que la **celda amarilla `M2`** (`URL_APP_WEB`) tiene la dirección de tu app (por ejemplo `https://alexhernan94.github.io/app-planificacion-gym/`).

¡Listo! Ya no tendrás que repetir nunca más esta Parte 1.

---

## Parte 2 — Cómo dar de alta a un cliente nuevo (2 minutos)

Cada vez que empiece contigo un cliente nuevo (por ejemplo, **Alex**), solo tienes que hacer 4 pasos:

### Paso 1. Crea su hoja de entrenamientos
En tu carpeta `01_Plantillas`, haz clic derecho sobre tu plantilla de bloque → **Hacer una copia**, muévela a `02_Clientes` y ponle un nombre claro (ej. `Alex — Bloque Fuerza 8S`).

### Paso 2. Copia el código de esa hoja
Abre la hoja nueva de Alex y mira la dirección web arriba del todo en tu navegador. Verás algo así:

```text
https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456789/edit
                                       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                                       Copia SOLO este trozo (entre /d/ y /edit)
```

### Paso 3. Añade su fila en `Panel_Clientes`
Abre **`Panel_Clientes`** y rellena una nueva fila (columnas `A` a `F`):

| `clientId` | `nombre` | `token` *(clave personal)* | `sheetId` *(código de la hoja)* | `activo` | `bloqueActual` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `alex` | `Alex` | `alex-2026-x9k4m2` | *(pega el código del Paso 2)* | `TRUE` | `Bloque Fuerza 8S` |

- **En `token` (clave personal)**: invéntate una clave diferente para cada cliente, mezclando letras y números, **sin espacios ni tildes** (por ejemplo `laura-2026-p7q3n8`).
- **En `activo`**: deja elegido `TRUE`.

### Paso 4. Envíale su enlace por WhatsApp
En cuanto rellenes la fila, verás que en la **columna `K` (`magicLink`)** aparece automáticamente un enlace largo para ese cliente. Cópialo y envíaselo por WhatsApp junto con la [`Guía del Cliente`](./GUIA_CLIENTE.md):

> *¡Hola Alex! Aquí tienes tu enlace personal para llevar tu rutina en el móvil:*
> *[PEGAR ENLACE DE LA COLUMNA K]*
> *Ábrelo en Chrome (si tienes Android) o en Safari (si tienes iPhone), espera 2 segundos a que cargue tu plan y dale a «Añadir a pantalla de inicio» para tenerla como una app normal.*

---

## Parte 3 — Tu día a día como entrenador

### 1. Revisa a todos tus clientes en 5 segundos
Abre **`Panel_Clientes`** por la mañana. Sin abrir una sola hoja individual verás de golpe:
- **Columna `G` (`ultimoSync`)**: fecha y hora de la última vez que el cliente subió su entrenamiento. Así sabes al instante quién está entrenando al día y quién lleva varios días sin registrar nada.
- **Columna `H` (`ultimaSesion`)**: última semana y día que entrenó (por ejemplo `S2 — PIERNA`).
- **Columna `I` (`estadoLumbar`)**: se pinta sola con un semáforo:
  - **Verde (`Bien`)**: todo perfecto.
  - **Amarillo (`Fatiga leve`)**: conviene vigilar el cansancio.
  - **Rojo (`Molestia lumbar` o `ALERTA: Molestia lumbar (2 seguidas)`)**: entra en su hoja para bajar carga o adelantar la semana de descarga.
- **Columna `J` (`ultimaNota`)**: último comentario que escribió el cliente en alguna serie (ej. *"Leg Press: máquina ocupada, hice prensa unilateral"*).

### 2. Cómo diseñar o cambiar entrenamientos en la hoja de un cliente
Puedes editar ejercicios, series, pesos o notas en cualquier momento en la hoja del cliente. Solo respeta estas **5 reglas sencillas** para que la app del móvil lo entienda perfectamente:

1. **Nombres de las pestañas de semanas**: deben empezar por **`S`** y un número (`S1`, `S2`, `S3`… `S8_Descarga`). Las pestañas `Resumen` y `Checkins` se quedan aparte y la app no las muestra como semanas.
2. **Nombre de cada día**: escríbelo en **MAYÚSCULAS** en la Columna A, dejando vacías las columnas B y C (ej. `PIERNA`, `TORSO`, `MET`, `PULL FB`, `PUSH`).
3. **Nota o calentamiento del día**: si escribes un párrafo justo debajo del nombre del día (en la Columna A, dejando B y C vacías), le aparecerá al cliente como aviso desplegable arriba de su sesión.
4. **Cada serie de ejercicio (Columnas A, B y C)**:
   - **Columna A**: nombre del ejercicio + espacio + guion largo (`—`) + nombre de la serie.
     Ejemplo: `Low Bar Squat — Top set` o `Leg Press (kg/lado) — Serie 1`.
   - **Columna B**: repeticiones objetivo **escribiendo siempre la palabra `reps`** (ej. `3–5 reps`, `8–12 reps`). *Truco: si escribes solo `3-5`, Google Sheets a veces cree que es la fecha «3 de mayo».*
   - **Columna C**: esfuerzo objetivo y tiempo de descanso recomendado (ej. `RPE 8–9 (RIR 1–2), 3–4'`).
5. **Tres etiquetas útiles que la app entiende sola** si las escribes en la Columna A:
   - **`(kg/lado)`**: le avisa al cliente con una etiqueta amarilla que anote solo el peso de un lado (ideal para prensa, multipower o remo en barra) y ajusta su calculadora de discos.
   - **`(opc.)`**: marca la serie como opcional para que el cliente pueda ocultarla si va justo de tiempo.
   - **`Top set`**: mete ese ejercicio automáticamente en las gráficas de evolución de fuerza del cliente.

### 3. Cómo añadir vídeos de YouTube a los ejercicios (gratis)
Para que a tus clientes les aparezca un botón rojo **`▶ Vídeo`** en cada ejercicio (que abre tu explicación directamente en YouTube —incluso si el vídeo está en modo **Oculto** para que solo lo vean quienes tienen el enlace—):

- **Forma más rápida (1 vez para todos tus clientes)**:
  Abre la pestaña **`Videos`** de tu hoja maestra **`Panel_Clientes`** y escribe una fila por ejercicio:
  - Columna A: el nombre del ejercicio (ej. `Low Bar Squat`, `Bench Press`, `Leg Press`).
  - Columna B: el enlace de YouTube (ej. `https://youtu.be/...` o YouTube Shorts).
  Automáticamente aparecerá el botón **`▶ Vídeo`** en **todas las semanas (`S1` a `S8`) de todos tus clientes** que tengan ese ejercicio.
- **Si un cliente concreto necesita un vídeo diferente**:
  Puedes crear una pestaña **`Videos`** dentro de la hoja de ese cliente, o pegar un enlace puntual en la **Columna I** de la fila del ejercicio. El enlace específico del cliente siempre tiene prioridad sobre el general.

> Cuando hagas un cambio en la hoja de un cliente o añadas vídeos nuevos, simplemente avísale por WhatsApp: *«Te he actualizado la rutina, entra en Sync y dale al botón azul de Actualizar plan»*.

### 4. Qué verás dentro de la hoja individual del cliente
Si entras en la hoja de un cliente concreto verás:
- **Columnas `D`, `E`, `F`, `G`**: los kilos, repeticiones, esfuerzo (RPE) y casilla de hecho que ha ido apuntando.
- **Columna `H` (`Nota cliente`)**: sus comentarios serie por serie *(aparece sola cuando escribe su primera nota)*.
- **Columna `I` (`Video`, opcional)**: si pegas aquí un enlace puntual de YouTube, el cliente lo verá en esa serie.
- **Pestaña `Checkins`**: el historial completo de cómo ha sentido la espalda / fatiga en cada sesión.
- **Pestaña `Resumen`**: gráficas y cálculos automáticos del bloque completo.

### 5. Empezar un bloque nuevo o dar de baja a un cliente
- **Pasar a un Bloque 2**: crea la hoja nueva del cliente en `02_Clientes`, pega su nuevo código de hoja en la **columna `D`** de `Panel_Clientes` y cambia el nombre en la **columna `F`** (`bloqueActual`). Cuando el cliente pulse el botón azul **Actualizar plan** en su móvil, le aparecerá el nuevo bloque sin tener que volver a instalar nada.
- **Dar de baja a un cliente**: cambia su columna `E` (`activo`) de `TRUE` a `FALSE`. En ese mismo instante deja de tener acceso.

---

## Parte 4 — Si algo falla (guía rápida)

| Qué pasa | Por qué ocurre | Cómo solucionarlo |
| :--- | :--- | :--- |
| Al cliente le sale **«Token inválido»** | Falta su fila en `Panel_Clientes` o se coló un espacio al principio/final de la clave en la columna `C`. | Revisa la columna `C` y quita espacios extra. |
| Al cliente le sale **«Acceso desactivado»** | La columna `E` (`activo`) está en `FALSE` o vacía. | Pon `TRUE` en la columna `E`. |
| Un ejercicio no muestra la etiqueta `kg/lado` ni lo de la semana pasada | Se cambió el nombre del ejercicio de una semana a otra o se olvidó escribir `(kg/lado)`. | Pon el mismo nombre en ambas semanas y añade `(kg/lado)` si se anota por lado. |
| Cambié un ejercicio en Sheets pero el cliente aún ve el antiguo | La app guarda todo en el móvil para funcionar sin cobertura. | Dile al cliente que entre en la pestaña **Sync** y pulse **Actualizar plan y datos desde Sheets**. |
| Pegué una versión nueva del código en Apps Script y nada cambió | En Apps Script, pulsar *Guardar* no publica el cambio. | Pulsa **Implementar → Gestionar implementaciones → icono del lápiz (Editar) → Versión: Nueva versión → Implementar**. |
