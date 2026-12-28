# Manual del Entrenador — Gestión Multi-Cliente (Etapa 1)

Esta guía explica cómo configurar el sistema **una sola vez** en tu Google Drive privado (coste **0 €/mes**) y cómo dar de alta, editar y supervisar a todos tus clientes desde una única pestaña (`Panel_Clientes`) con **telemetría automática en tiempo real**.

> **¿Buscas la guía para enviar a tus clientes?** Comparte directamente [`docs/GUIA_CLIENTE.md`](./GUIA_CLIENTE.md).

---

## Arquitectura del flujo

```mermaid
flowchart LR
    Coach["Entrenador (Google Drive privado)"] --> Panel["Hoja Maestra: Panel_Clientes"]
    Coach --> SheetA["Hoja Cliente 1"]
    Coach --> SheetB["Hoja Cliente 2"]
    Panel --> Script["1 Apps Script Router (v3.1)"]
    Script --> SheetA
    Script --> SheetB
    AppA["Movil Cliente 1 (PWA)"] <-->|"Token unico"| Script
    AppB["Movil Cliente 2 (PWA)"] <-->|"Token unico"| Script
    Script -.->|"Telemetria auto (G:J)"| Panel
```

- **Privacidad total**: todas tus hojas en Google Drive siguen en modo **Restringido / Privado** solo para ti. Ningún cliente puede abrir tu Drive ni ver datos de otros clientes.
- **Un único script para todos**: cuando actualizas el código del Router en `Panel_Clientes`, la mejora aplica al instante a todos tus clientes.
- **Dashboard en tiempo real gratis**: cada vez que un cliente sincroniza su entrenamiento, el propio script actualiza su fila en `Panel_Clientes` con la fecha del último sync, la última sesión, el estado lumbar (con alerta automática) y su última nota.

---

## 1. Configuración inicial (solo 1 vez · ~10 min)

### 1.1 Estructura recomendada en Google Drive
```text
Entrenamientos_App/
├── Panel_Clientes                 <- Hoja maestra con Apps Script Router v3.1
├── 01_Plantillas/
│   └── Plantilla_Bloque_Fuerza    <- Hoja modelo para duplicar por cliente
└── 02_Clientes/
    ├── Alex — Bloque Fuerza 8S
    └── Laura — Hipertrofia 6S
```

### 1.2 Importar la plantilla lista de `Panel_Clientes` (3 clics)
En lugar de crear las columnas y fórmulas a mano, usa la plantilla incluida en el repositorio: [`docs/plantilla-panel-clientes.xlsx`](./plantilla-panel-clientes.xlsx) *(también disponible en texto plano en [`plantilla-panel-clientes.csv`](./plantilla-panel-clientes.csv))*.

1. Crea un Google Sheets nuevo llamado **`Panel_Clientes`**.
2. Ve a **Archivo → Importar → Subir** y selecciona `docs/plantilla-panel-clientes.xlsx` → elige **Reemplazar hoja de cálculo**.
3. Ya tendrás creadas automáticamente:
   - La pestaña **`Panel_Clientes`** con columnas `A–K`, formato condicional semáforo en `estadoLumbar` (verde/ámbar/rojo) y fórmula automática en `magicLink`.
   - Las celdas de configuración `M2` (`URL_APP_WEB`) y `N2` (`URL_ROUTER_EXEC`).
   - Una pestaña **`Instrucciones`** como recordatorio rápido.

#### Qué significa cada columna de `Panel_Clientes`

| Columnas | Quién las rellena | Contenido |
| :--- | :--- | :--- |
| **`A–F`** (`clientId`, `nombre`, `token`, `sheetId`, `activo`, `bloqueActual`) | **Entrenador** | Datos de acceso y control de cada cliente. |
| **`G–J`** (`ultimoSync`, `ultimaSesion`, `estadoLumbar`, `ultimaNota`) | **Automático (Apps Script)** | Telemetría actualizada al vuelo cada vez que el cliente pulsa Sync/Push. **No hace falta tocarlas.** |
| **`K`** (`magicLink`) | **Fórmula automática** | Enlace listo para copiar y pegar por WhatsApp usando `M2` y `N2`. |

### 1.3 Desplegar Apps Script Router v3.1
1. Dentro de tu hoja **`Panel_Clientes`**, abre **Extensiones → Apps Script**.
2. Borra el contenido inicial de `Código.gs` y pega el archivo [`apps-script/Code.gs`](../apps-script/Code.gs).
3. Pulsa **Guardar**.
4. Pulsa **Implementar → Nueva implementación**:
   - Tipo: **Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario** *(necesario para evitar bloqueos CORS; el acceso real queda protegido por los tokens de `Panel_Clientes`)*
5. Autoriza los permisos y **copia la URL terminada en `/exec`**.
6. Pega esa URL `/exec` en la celda **`N2`** de `Panel_Clientes` (y revisa que **`M2`** tenga tu URL de GitHub Pages).

> **Consejo para enlaces más cortos**: si alojas tu propia copia en GitHub Pages, puedes pegar tu URL `/exec` en `DEFAULT_ROUTER_URL` dentro de [`js/api.js`](../js/api.js). Así el Magic Link solo necesita `#t=TOKEN&c=Nombre`.

---

## 2. Alta de un cliente nuevo (~2 minutos)

1. **Duplica tu plantilla de entrenamiento** en `02_Clientes/`, renómbrala (ej. `Alex — Bloque Fuerza 8S`) y copia su **`sheetId`** de la barra de direcciones:
   `https://docs.google.com/spreadsheets/d/`**`SHEET_ID_DEL_CLIENTE`**`/edit`
2. **Rellena una fila (`A–F`) en `Panel_Clientes`**:

   | `clientId` | `nombre` | `token` | `sheetId` | `activo` | `bloqueActual` |
   | :--- | :--- | :--- | :--- | :--- | :--- |
   | `alex` | `Alex` | `cli_alex_8f4k2m9p7q` | `1AbCdEfGhIjKlMn...` | `TRUE` | `Bloque Fuerza 8S` |

   - Usa siempre un **token aleatorio largo y único** por cliente.
   - Asegúrate de dejar `activo` en `TRUE`.
3. **Copia el Magic Link** que acaba de aparecer automáticamente en la **columna `K`** *(también puedes generarlo desde la app en Sync → Modo Entrenador)*.
4. **Envíalo al cliente por WhatsApp** junto con la [`Guía del Cliente`](./GUIA_CLIENTE.md):
   > *¡Hola! Aquí tienes tu enlace personal de la app de entrenamientos:*
   > *[PEGAR MAGIC LINK DE LA COLUMNA K]*
   > *Ábrelo en Chrome (Android) o Safari (iPhone), espera 2 segundos a que descargue tu plan y dale a «Añadir a pantalla de inicio».*

---

## 3. Día a día diseñando y supervisando clientes

### 3.1 Supervisión rápida en 5 segundos (Telemetría en `Panel_Clientes`)
Cada vez que abres **`Panel_Clientes`** ves de un vistazo el estado de toda tu cartera sin abrir las hojas una por una:
- **`ultimoSync` (`G`)**: te permite detectar quién lleva varios días sin registrar entrenamientos.
- **`ultimaSesion` (`H`)**: muestra la última semana y día que subió (ej. `S2 — PIERNA`).
- **`estadoLumbar` (`I`)**: se colorea automáticamente:
  - **Verde (`Bien`)**: sin incidencias.
  - **Ámbar (`Fatiga leve`)**: vigilar volumen/recuperación.
  - **Rojo (`Molestia lumbar` o `ALERTA: Molestia lumbar (2 seguidas)`)**: entrar en su hoja para ajustar cargas o adelantar `S8_Descarga`.
- **`ultimaNota` (`J`)**: último comentario que dejó el cliente en alguna serie (ej. `Leg Press: máquina ocupada, hice unilateral`). No se borra si el cliente sincroniza después sin escribir notas nuevas.

### 3.2 Reglas de formato en la hoja de cada cliente
| Elemento | Regla obligatoria | Ejemplo |
| :--- | :--- | :--- |
| **Pestañas de semanas** | Empiezan por `S` + número (`Resumen`, `Panel_Clientes` y `Checkins` se ignoran) | `S1`, `S2`, ..., `S8_Descarga` |
| **Cabecera de día** | Texto en **MAYÚSCULAS** en Col A, con Col B y Col C vacías | `PIERNA`, `TORSO`, `PULL FB` |
| **Nota del día** | Texto largo justo debajo de la cabecera del día (Col A, con B y C vacías) | *Calentamiento 8-10 min...* |
| **Filas de series (A–C)** | Col A: `Ejercicio — Serie` · Col B: rango en texto · Col C: RPE y descanso | `Low Bar Squat — Top set` \| `3–5 reps` \| `RPE 7,5–8,5, 3–4'` |
| **Etiquetas inteligentes** | `(kg/lado)` activa modo por lado · `(opc.)` ocultable · `Top set` va a Progreso | `Leg Press (kg/lado) — Serie 1` |

> **Importante en Columna B**: incluye siempre texto (ej. `3–5 reps`) o formato texto plano para que Google Sheets no convierta `3-5` en una fecha.

### 3.3 Detalle dentro de la hoja individual del cliente
Cuando entres en la hoja de un cliente concreto encontrarás:
- **Columnas `D–G`**: `Kg`, `Reps`, `RPE` y casilla `Hecho`.
- **Columna `H` (`Nota cliente`)**: comentarios concretos serie a serie.
- **Pestaña `Checkins`**: histórico completo de estado lumbar/fatiga por sesión.
- **Pestaña `Resumen`**: adherencia semanal, tonelaje y evolución de 1RM recalculados por las fórmulas.

### 3.4 Cambiar de bloque o dar de baja a un cliente
- **Nuevo bloque (ej. Bloque 2)**: crea la nueva hoja del cliente, actualiza su `sheetId` y `bloqueActual` en `Panel_Clientes` y avísale para que pulse **Sync → Pull** en su app *(no necesita un nuevo enlace)*.
- **Dar de baja**: cambia `activo` a `FALSE` en `Panel_Clientes`. El acceso se revoca al instante.

---

## 4. Solución rápida de problemas

| Problema | Causa habitual | Solución |
| :--- | :--- | :--- |
| **Token inválido** | Espacio extra en el token, falta la fila en `Panel_Clientes` o no se publicó una nueva versión del script. | Revisar columna `C` y confirmar implementación activa en Apps Script. |
| **Acceso desactivado** | Columna `E` (`activo`) está en `FALSE` o vacía. | Marcar `TRUE` en `Panel_Clientes`. |
| **Falta `kg/lado` o `↩ Prev`** | Se renombró el ejercicio entre semanas sin mantener `(kg/lado)` o el mismo nombre base. | Mantener nombres consistentes y la etiqueta `(kg/lado)` cuando se registren discos por lado. |
| **Cambios en `Code.gs` no se aplican** | Guardar el archivo en Apps Script no actualiza el despliegue `/exec`. | **Implementar → Gestionar implementaciones → Editar (lápiz) → Versión: Nueva versión → Implementar**. |
