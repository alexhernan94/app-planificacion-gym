# Bloque Fuerza 8S — App Gym (PWA Offline v3 · Etapa 1 Multi-Cliente)

Aplicación web móvil-first (PWA **100% offline-first** sin dependencias de CDN en tiempo de ejecución) pensada para que **un entrenador diseñe entrenamientos desde Google Sheets** y sus clientes los registren desde el móvil (Android/iPhone) con sincronización bidireccional gratuita mediante **Google Apps Script v3**.

> **Seguridad**: este repositorio es público para alojar la PWA gratis en GitHub Pages. **Nunca** guardes tu URL `/exec` ni tus tokens reales dentro del repositorio. En Etapa 1 cada cliente recibe un **Magic Link** privado (con su token en el fragmento `#`, que nunca llega al servidor).

## Manuales de uso y plantillas
- **[Manual del Entrenador](./docs/GUIA_ENTRENADOR.md)**: paso a paso sin conocimientos técnicos para configurar tu panel, dar de alta clientes y añadir vídeos de YouTube.
- **[Guía del Cliente](./docs/GUIA_CLIENTE.md)**: guía rápida sin tecnicismos lista para enviar por WhatsApp a tus clientes (instalación en Android/iPhone, uso diario offline y sincronización).
- **[Plantilla `Panel_Clientes` (.xlsx)](./docs/plantilla-panel-clientes.xlsx)** *(y versión [`.csv`](./docs/plantilla-panel-clientes.csv))*: hoja maestra con fórmula automática de enlaces, pestaña `Videos` compartida y semáforo de alertas lumbares.
- **[Plantilla de Entrenamiento Cliente (.xlsx)](./docs/plantilla-entrenamiento-cliente.xlsx)**: hoja modelo en blanco (`Resumen` con fórmulas + `S1`–`S8_Descarga` + `Videos`) lista para importar en Google Sheets y duplicar por cada cliente.

---

## Arquitectura (Etapa 1)

```
.
├── index.html               # App shell semántico (sin CDN externos)
├── styles.css               # Sistema de diseño oscuro de alto contraste
├── manifest.webmanifest     # Manifiesto PWA instalable
├── sw.js                    # Service Worker (caché offline para arranque en frío)
├── icons/                   # Iconos vectoriales PWA
├── js/
│   ├── app.js               # Arranque, registro SW, Magic Link y navegación
│   ├── state.js             # Estado local + migración automática desde v2
│   ├── api.js               # DataProvider desacoplado (v3 POST + fallback v2)
│   ├── metrics.js           # 1RM Epley/RPE, doble progresión, vídeos, discos
│   ├── defaultPlan.js       # Plantilla embebida offline de respaldo
│   ├── utils.js             # Escapado HTML seguro, validación URLs y Magic Links
│   └── views/               # Vistas modulares: entreno, progreso, discos, sync
├── apps-script/
│   └── Code.gs              # Apps Script v3 (Router Multi-Cliente + Vídeos + Telemetría)
└── tests/                   # Tests unitarios (Node.js)
```

---

## Funcionalidades principales

- **PWA Offline real**: Service Worker + CSS local + `localStorage` con cola `dirtyRows` y `autoSync` con *debounce* (2,2 s). Abre incluso sin cobertura en el gimnasio.
- **Onboarding sin fricción (Magic Link)**: el entrenador genera un enlace listo para WhatsApp desde `Panel_Clientes` o **Sync → Modo Entrenador**. Al abrirlo, el cliente queda configurado y descarga su plan automáticamente.
- **Vídeos técnicos de YouTube por ejercicio (0 €)**: botón **`▶ Vídeo`** en cada ejercicio leyendo una pestaña **`Videos`** (`Ejercicio | Enlace YouTube`, compartida en `Panel_Clientes` o propia de cada cliente) y/o enlaces puntuales en la **Columna I**.
- **UX optimizada para entrenar con una mano**:
  - Inputs sin pérdida de foco al escribir.
  - **Copiar Prev en 1 toque** (por serie o por ejercicio completo).
  - **Guía automática de doble progresión**: sugiere `+1 rep` o subida de carga al cerrar el techo del rango.
  - **Selector táctil de RPE** (bottom sheet) con semáforo de color respecto al RPE objetivo.
  - **Notas por serie** para feedback al entrenador (se sincronizan en la columna H).
  - **Check-in lumbar / sensaciones por sesión** con aviso preventivo de descarga si se encadenan 2 sesiones de Pierna/Pull con molestia lumbar.
  - Auto-plegado opcional de ejercicios completados al 100%.
- **Visualización avanzada**:
  - **Progreso**: gráfica interactiva doble (`1RM Epley` + `1RM ajustado por RPE`), barras del bloque completo (`S1–S8` por Tonelaje o Adherencia %) y distribución de RPE real frente al objetivo.
  - **Discos**: esquema visual SVG de la barra olímpica / soporte por lado con colores IWF + inventario configurable de discos disponibles en tu gimnasio + calculadora rápida 1RM.

---

## Convenciones de formato en Google Sheets

Para que la app lea y escriba correctamente en cada hoja de cliente:

- **Pestañas de semanas**: deben empezar por `S` seguida de número (`S1`, `S2`, ..., `S8_Descarga`). `Resumen`, `Panel_Clientes`, `Checkins` y `Videos` se ignoran como semanas.
- **Columnas**:
  - `A`: Ejercicio y serie separados por guion largo (`—`). Ej.: `Low Bar Squat — Top set`.
  - `B`: Rango objetivo en texto plano (`3–5 reps`, `6–9 reps`).
  - `C`: RPE/RIR objetivo y descanso (`RPE 8–9 (RIR 1–2), 3–4'`).
  - `D`: Kg (número).
  - `E`: Reps (número).
  - `F`: RPE (número).
  - `G`: Hecho (casilla `TRUE`/`FALSE`).
  - `H` *(opcional)*: Nota del cliente.
  - `I` *(opcional)*: Enlace de vídeo de YouTube puntual para esa fila.
- **Etiquetas especiales**:
  - `(kg/lado)` o `(por lado)` → insignia `kg/lado` y modo por lado en Discos.
  - `(opc.)` → serie opcional ocultable.
  - `Top set` → se incluye automáticamente en las gráficas de Progreso.
- **Cabeceras de día**: nombre del día en MAYÚSCULAS en Col A con B y C vacías (`PIERNA`, `TORSO`, `MET`, `PULL FB`, `PUSH`).
- **Notas del día**: texto largo justo debajo de la cabecera del día (Col A, con B y C vacías).

---

## Configuración de Google Apps Script v3 (`apps-script/Code.gs`)

El archivo [`apps-script/Code.gs`](./apps-script/Code.gs) funciona automáticamente en **dos modos**:

### Opción A — Modo Router Multi-Cliente (1 entrenador → N clientes)
1. Crea una hoja maestra en tu Drive (privada) con una pestaña llamada exactamente **`Panel_Clientes`** y estas columnas en la fila 1:

   | A (`clientId`) | B (`nombre`) | C (`token`) | D (`sheetId`) | E (`activo`) | F (`bloqueActual`) |
   | :--- | :--- | :--- | :--- | :--- | :--- |
   | `alex` | `Alex` | `cli_alex_9f3a...` | `1dJvX26w2Dzav...` | `TRUE` | `Bloque Fuerza 8S` |
   | `laura` | `Laura` | `cli_laura_4b8c...` | `1AbCdEfGhIjKl...` | `TRUE` | `Hipertrofia 6S` |

   *(El `sheetId` es el código largo entre `/d/` y `/edit` en la URL de la hoja de cada cliente).*
2. Abre **Extensiones → Apps Script** en esa hoja maestra, pega [`apps-script/Code.gs`](./apps-script/Code.gs) e impleméntalo como **Aplicación web** (*Ejecutar como: Yo*, *Quién tiene acceso: Cualquier usuario*).
3. Abre tu app en GitHub Pages → **Sync → Modo Entrenador**, pega tu URL `/exec` y el token del cliente, y pulsa **Copiar Magic Link listo para WhatsApp**.
4. *(Opcional)* Si quieres enlaces aún más cortos (`#t=TOKEN` sin URL), fija `DEFAULT_ROUTER_URL` en [`js/api.js`](./js/api.js).

### Opción B — Modo Directo (1 sola hoja personal, reemplazo directo de v2)
1. Abre tu hoja de planificación → **Extensiones → Apps Script**.
2. Pega [`apps-script/Code.gs`](./apps-script/Code.gs) y cambia `SECRET_TOKEN = "CAMBIAR_CLAVE_SECRETA"` por tu clave personal.
3. Publica una nueva versión en **Implementar → Gestionar implementaciones → Editar → Nueva versión → Implementar**.

> **Nota**: La app web v3 también mantiene compatibilidad automática con el antiguo Apps Script v2 por si aún no lo has actualizado.

---

## Despliegue gratuito en GitHub Pages e instalación móvil

1. Sube los archivos a la rama `main` y activa **Settings → Pages → Branch: `main` / `(root)`** (sin paso de build).
2. Abre `https://TU-USUARIO.github.io/app-planificacion-gym/` (o el Magic Link del cliente):
   - **Android (Chrome)**: Menú `⋮` → *Añadir a pantalla de inicio* → *Instalar*.
   - **iPhone (Safari)**: *Compartir* → *Añadir a pantalla de inicio* → *Añadir*.

---

## Tests locales

```bash
node --test tests/core.test.mjs
```
