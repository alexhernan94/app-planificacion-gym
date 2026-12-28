# Manual del Entrenador — Paso a paso (sin conocimientos técnicos)

Esta guía está pensada para que puedas usar la aplicación con todos tus clientes **sin saber nada de programación y sin pagar cuotas mensuales**.

- Tú sigues diseñando los entrenamientos en **Google Sheets** (las hojas de cálculo de Google).
- Cada cliente recibe un **enlace personal por WhatsApp** (o escanea un **código QR** en el gimnasio) y apunta sus pesos, repeticiones, sensaciones y notas desde el móvil.
- Todo lo que apunta el cliente aparece automáticamente en su hoja y, además, en tu **Panel de Control** verás en 5 segundos quién entrenó hoy, qué % de la semana lleva hecho y si alguien tiene alguna molestia.

> **Tranquilidad sobre la privacidad**: todas tus hojas de Google Drive siguen siendo **100 % privadas solo para ti**. Ningún cliente puede entrar a tu Google Drive ni ver los entrenamientos de otras personas.

> **¿Buscas la guía para enviar a tus clientes?** Reenvíales directamente [`GUIA_CLIENTE.md`](./GUIA_CLIENTE.md).

---

## Parte 1 — Preparación inicial (solo se hace 1 vez · ~10 minutos)

Esta parte solo tendrás que hacerla hoy. Cuando termines, dar de alta a cada cliente nuevo te llevará **15 segundos con 1 solo clic**.

### Paso 1. Crea tus carpetas en Google Drive
Entra en tu Google Drive (en el ordenador es mucho más cómodo) y crea una carpeta privada organizada así:

```text
📁 Entrenamientos_App
├── 📄 Panel_Clientes                (tu panel de control)
├── 📁 01_Plantillas
│   └── 📄 Plantilla_Bloque_Fuerza   (tu hoja modelo para duplicar por cliente)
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
   - **Copia el código de esta hoja modelo** desde la barra de arriba del navegador:
     ```text
     https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456789/edit
                                            ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                                            Copia SOLO este trozo (entre /d/ y /edit)
     ```
   - Vuelve a **`Panel_Clientes`** y pégalo en la **celda amarilla `O4`** (`PLANTILLA_SHEET_ID`).

En tu hoja maestra **`Panel_Clientes`** verás **3 zonas** muy claras:
- **Columnas `A` a `F` (cabecera azul oscuro)**: los datos de cada cliente.
- **Columnas `G` a `K` (cabecera verde oscuro)**: se rellenan **solas** cada vez que un cliente guarda un entreno (cuándo entrenó, qué día hizo, % de adherencia semanal, semáforo lumbar y su última nota). **No hace falta tocarlas.**
- **Columna `L` (cabecera azul medio)**: fabrica **sola** el enlace personal de cada cliente.

### Paso 3. Conecta tu hoja con la app del móvil (una sola vez)
1. Abre el archivo [`apps-script/Code.gs`](../apps-script/Code.gs) en este repositorio y pulsa el icono de **Copiar** (dos cuadraditos arriba a la derecha del código).
2. Vuelve a tu hoja **`Panel_Clientes`** en Google Sheets y en el menú superior pulsa **Extensiones → Apps Script**.
3. Se abrirá una pestaña nueva con un texto corto (`function myFunction()...`):
   - Selecciónalo todo (`Ctrl + A` en Windows o `Cmd + A` en Mac) y **bórralo**.
   - Pega lo que copiaste (`Ctrl + V` o `Cmd + V`).
   - Pulsa el icono de **Guardar** (el disquete arriba) o `Ctrl + S`.
4. Pulsa el botón azul **Implementar** (arriba a la derecha) → **Nueva implementación**:
   - Haz clic en la **ruedecita (engranaje)** junto a *Seleccionar tipo* y elige **Aplicación web**.
   - En **Ejecutar como**: deja **Yo** *(tu cuenta de Google)*.
   - En **Quién tiene acceso**: cambia a **Cualquier usuario** *(tranquilo: nadie puede entrar sin la clave personal de tu tabla; esto solo permite que el móvil se comunique con Google sin bloqueos)*.
   - Pulsa **Implementar** y luego **Autorizar acceso**.

> **¡No te asustes con el aviso de Google!**
> Al pulsar *Autorizar acceso* la primera vez, Google mostrará una pantalla de advertencia que dice **«Google no ha verificado esta aplicación»**. Es totalmente normal porque este conector lo acabas de guardar tú mismo en tu propia cuenta.
> Para continuar, sigue estos 3 clics:
> 1. Pulsa **Configuración avanzada** (texto pequeño abajo a la izquierda).
> 2. Pulsa **Ir a Proyecto sin título (no seguro)** (abajo del todo).
> 3. Pulsa **Permitir**.

5. Copia la dirección larga que aparece bajo **Aplicación web** (empieza por `https://script.google.com/...` y acaba en `/exec`) y pégala en la **celda amarilla `O3`** (`URL_ROUTER_EXEC`) de **`Panel_Clientes`**.
6. *(Opcional — tu marca personal)* En la **celda `O5`** (`MARCA_ENTRENADOR`) puedes escribir tu nombre o marca (ej. *Entrenamiento Carlos*) y en **`O6`** (`COLOR_ACENTO`) elegir el color principal de la app (`sky`, `emerald`, `amber`, `rose`, `orange`).
7. **Recarga la página de `Panel_Clientes` (`F5`)**: verás aparecer en el menú superior de Google Sheets una nueva pestaña llamada **«Entrenador»**.

¡Listo! Ya no tendrás que repetir nunca más esta Parte 1.

---

## Parte 2 — Cómo dar de alta a un cliente nuevo (15 segundos)

### Forma automática (recomendada, en 1 clic)
1. En **`Panel_Clientes`**, haz clic arriba en el menú **Entrenador → `+ Nuevo cliente (crear hoja y enlace)`**.
2. Escribe el nombre del cliente (ej. `Laura`) y el nombre del bloque (ej. `Bloque Fuerza 8S`).
3. En 3 segundos, Google Sheets hace todo solo:
   - Duplica tu plantilla `Plantilla_Bloque_Fuerza` con el nombre `Laura — Bloque Fuerza 8S`.
   - Rellena automáticamente su fila en `Panel_Clientes` y le inventa una clave segura única.
   - Abre una ventana con su **código QR** (para que escanee en persona en el gimnasio) y un botón **«Copiar mensaje WhatsApp»** listo para enviarle junto con [`GUIA_CLIENTE.md`](./GUIA_CLIENTE.md).

*(Si ya tenías una hoja creada de antes para un cliente, también puedes añadir su fila `A–F` a mano y usar **Entrenador → Ver enlace y QR del cliente seleccionado**.)*

---

## Parte 3 — Tu día a día como entrenador

### 1. Revisa a todos tus clientes en 5 segundos
Abre **`Panel_Clientes`** por la mañana. Sin abrir una sola hoja individual verás de golpe:
- **Columna `G` (`ultimoSync`)**: fecha y hora de la última vez que el cliente subió su entrenamiento.
- **Columna `H` (`ultimaSesion`)**: última semana y día que entrenó (ej. `S2 — PIERNA`).
- **Columna `I` (`adherenciaSemana`)**: porcentaje de series cumplidas de esa semana (ej. `73% (64/88)`).
- **Columna `J` (`estadoLumbar`)**: se pinta sola con un semáforo:
  - **Verde (`Bien`)**: todo perfecto.
  - **Amarillo (`Fatiga leve`)**: conviene vigilar el cansancio.
  - **Rojo (`Molestia lumbar` o `ALERTA: Molestia lumbar (2 seguidas)`)**: entra en su hoja para bajar carga o adelantar la descarga.
- **Columna `K` (`ultimaNota`)**: último comentario que escribió el cliente en alguna serie.

### 2. Cómo diseñar o cambiar entrenamientos en la hoja de un cliente
Puedes editar ejercicios, series, pesos o notas en cualquier momento respetando estas **5 reglas sencillas**:

1. **Nombres de las pestañas de semanas**: deben empezar por **`S`** y un número (`S1`, `S2`, `S3`… `S8_Descarga`). `Resumen`, `Checkins` y `Videos` no se muestran como semanas.
2. **Nombre de cada día**: escríbelo en **MAYÚSCULAS** en la Columna A, dejando vacías las columnas B y C (ej. `PIERNA`, `TORSO`, `MET`, `PULL FB`, `PUSH`).
3. **Nota o calentamiento del día**: si escribes un párrafo justo debajo del nombre del día (en Columna A, con B y C vacías), le aparecerá al cliente como aviso desplegable arriba de su sesión.
4. **Cada serie de ejercicio (Columnas A, B y C)**:
   - **Columna A**: nombre del ejercicio + espacio + guion largo (`—`) + nombre de la serie (ej. `Low Bar Squat — Top set`).
   - **Columna B**: repeticiones objetivo **escribiendo siempre la palabra `reps`** (ej. `3–5 reps`) o segundos (ej. `30"`). *Si escribes solo `3-5`, Google Sheets a veces lo convierte en fecha.*
   - **Columna C**: esfuerzo objetivo y descanso recomendado (ej. `RPE 8–9 (RIR 1–2), 3–4'`).
5. **Tres etiquetas útiles en Columna A**:
   - **`(kg/lado)`**: muestra etiqueta amarilla `kg/lado` y ajusta la calculadora de discos.
   - **`(opc.)`**: serie opcional que el cliente puede ocultar si va justo de tiempo.
   - **`Top set`**: destaca el ejercicio como principal en las gráficas de progreso y récords (PRs).

> **Truco anti-errores**: después de editar varias hojas, pulsa arriba **Entrenador → Comprobar formato de hojas** y te avisará si se coló alguna fecha en Columna B o algún nombre duplicado.

### 3. Cómo añadir vídeos de YouTube a los ejercicios (gratis)
Para que a tus clientes les aparezca el botón **`▶ Vídeo`** en cada ejercicio (puedes subir tus vídeos a YouTube en modo **Oculto** para que solo los vean quienes tengan el enlace):
- **Una sola vez para todos tus clientes**: rellena la pestaña **`Videos`** de **`Panel_Clientes`** (`Columna A: Nombre del ejercicio` | `Columna B: Enlace de YouTube`). Aparecerá automáticamente en todas las semanas de todos tus clientes.
- **Excepciones para un cliente concreto**: si un alumno necesita un vídeo distinto, ponlo en la pestaña **`Videos`** de su hoja individual o en la **Columna I** de esa serie.

### 4. Empezar un bloque nuevo o dar de baja a un cliente
- **Pasar a un Bloque 2**: crea la hoja nueva del cliente, pega su nuevo código de hoja en la **columna `D`** de `Panel_Clientes` y cambia el nombre en la **columna `F`**. Cuando el cliente pulse el botón azul **Actualizar plan** en su móvil, le aparecerá el nuevo bloque sin reinstalar nada.
- **Dar de baja a un cliente**: cambia su columna `E` (`activo`) de `TRUE` a `FALSE`. Pierde acceso al instante.

---

## Parte 4 — Si algo falla (guía rápida)

| Qué pasa | Por qué ocurre | Cómo solucionarlo |
| :--- | :--- | :--- |
| No aparece el menú **«Entrenador»** arriba | Aún no se recargó la hoja tras pegar el código en Apps Script. | Pulsa recargar (`F5`) en `Panel_Clientes` y espera 3 segundos. |
| Al cliente le sale **«Token inválido»** | Se coló un espacio extra en la clave de la columna `C`. | Revisa la columna `C` y quita espacios extra. |
| Al cliente le sale **«Acceso desactivado»** | La columna `E` (`activo`) está en `FALSE` o vacía. | Pon `TRUE` en la columna `E`. |
| Cambié un ejercicio o añadí un vídeo y el cliente no lo ve | La app guarda todo en el móvil para funcionar sin cobertura. | Dile al cliente que entre en **Sync** y pulse **Actualizar plan y datos desde Sheets**. |
| Pegué una versión nueva del código en Apps Script y nada cambió | Guardar no publica la nueva versión. | **Implementar → Gestionar implementaciones → Editar (lápiz) → Versión: Nueva versión → Implementar**. |
