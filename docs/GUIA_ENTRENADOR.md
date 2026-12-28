# Manual del Entrenador — Gestión Multi-Cliente (Etapa 1)

Esta guía explica cómo configurar el sistema **una sola vez** en tu Google Drive privado (coste **0 €/mes**) y cómo dar de alta, editar y supervisar a tus clientes sin que ninguno tenga que tocar configuraciones técnicas.

> **¿Buscas la guía para enviar a tus clientes?** Comparte directamente [`docs/GUIA_CLIENTE.md`](./GUIA_CLIENTE.md).

---

## Arquitectura del flujo

```mermaid
flowchart LR
    Coach["Entrenador (Google Drive privado)"] --> Panel["Hoja Maestra: Panel_Clientes"]
    Coach --> SheetA["Hoja Cliente 1"]
    Coach --> SheetB["Hoja Cliente 2"]
    Panel --> Script["1 Apps Script Router (v3)"]
    Script --> SheetA
    Script --> SheetB
    AppA["Movil Cliente 1 (PWA)"] <-->|"Token unico"| Script
    AppB["Movil Cliente 2 (PWA)"] <-->|"Token unico"| Script
```

- **Privacidad total**: todas tus hojas en Google Drive siguen en modo **Restringido / Privado** solo para ti. Ningún cliente puede abrir tu Drive ni ver datos de otros clientes.
- **Un único script para todos**: cuando actualizas el código del Router en `Panel_Clientes`, la mejora aplica al instante a todos tus clientes.

---

## 1. Configuración inicial (solo 1 vez · ~10 min)

### 1.1 Estructura recomendada en Google Drive
```text
Entrenamientos_App/
├── Panel_Clientes                 <- Hoja maestra con Apps Script Router v3
├── 01_Plantillas/
│   └── Plantilla_Bloque_Fuerza    <- Hoja modelo para duplicar por cliente
└── 02_Clientes/
    ├── Alex — Bloque Fuerza 8S
    └── Laura — Hipertrofia 6S
```

### 1.2 Crear la hoja maestra `Panel_Clientes`
1. Crea un Google Sheets nuevo llamado **`Panel_Clientes`**.
2. Renombra la primera pestaña exactamente como **`Panel_Clientes`**.
3. Añade estos encabezados en la **fila 1**:

| Col A | Col B | Col C | Col D | Col E | Col F | Col G *(opcional)* |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `clientId` | `nombre` | `token` | `sheetId` | `activo` | `bloqueActual` | `Magic Link` |

4. *(Opcional recomendado)* Guarda tu URL `/exec` en la celda `I1` y pon esta fórmula en `G2` (arrastrable hacia abajo) para generar automáticamente el Magic Link de cada cliente:

```excel
=SI(C2="";"";"https://TU-USUARIO.github.io/app-planificacion-gym/#t=" & ENCODEURL(C2) & "&u=" & ENCODEURL($I$1) & "&c=" & ENCODEURL(B2))
```
*(En hojas en inglés sustituye `SI` por `IF`.)*

### 1.3 Desplegar Apps Script Router v3
1. Dentro de **`Panel_Clientes`**, abre **Extensiones → Apps Script**.
2. Borra el contenido inicial de `Código.gs` y pega el código de [`apps-script/Code.gs`](../apps-script/Code.gs).
3. Pulsa **Guardar**.
4. Pulsa **Implementar → Nueva implementación**:
   - Tipo: **Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario** *(necesario para evitar bloqueos CORS; el acceso real queda protegido por los tokens de `Panel_Clientes`)*
5. Autoriza los permisos y copia la URL terminada en `/exec` (pégala en la celda `I1`).

> **Consejo para enlaces más cortos**: si alojas tu propia copia en GitHub Pages, puedes pegar tu URL `/exec` en `DEFAULT_ROUTER_URL` dentro de [`js/api.js`](../js/api.js). Así el Magic Link solo necesita `#t=TOKEN&c=Nombre`.

---

## 2. Alta de un cliente nuevo (~2 minutos)

1. **Duplica tu plantilla** en `02_Clientes/`, renómbrala (ej. `Alex — Bloque Fuerza 8S`) y copia su **`sheetId`** de la URL:
   `https://docs.google.com/spreadsheets/d/`**`SHEET_ID_DEL_CLIENTE`**`/edit`
2. **Añade una fila en `Panel_Clientes`**:

   | `clientId` | `nombre` | `token` | `sheetId` | `activo` | `bloqueActual` |
   | :--- | :--- | :--- | :--- | :--- | :--- |
   | `alex` | `Alex` | `cli_alex_8f4k2m9p7q` | `1AbCdEfGhIjKlMn...` | `TRUE` | `Bloque Fuerza 8S` |

   - Usa siempre un **token aleatorio largo y único** por cliente.
   - Marca la casilla `activo` como `TRUE`.
3. **Copia el Magic Link** desde la columna `G` de `Panel_Clientes` (o desde la propia app en **Sync → Modo Entrenador → Generar Magic Link**).
4. **Envíalo al cliente por WhatsApp** junto con la [`Guía del Cliente`](./GUIA_CLIENTE.md):
   > *¡Hola! Aquí tienes tu enlace personal de la app de entrenamientos:*
   > *[PEGAR MAGIC LINK]*
   > *Ábrelo en Chrome (Android) o Safari (iPhone), espera 2 segundos a que descargue tu plan y dale a «Añadir a pantalla de inicio».*

---

## 3. Día a día diseñando y revisando entrenamientos

### 3.1 Reglas de formato en la hoja del cliente
| Elemento | Regla obligatoria | Ejemplo |
| :--- | :--- | :--- |
| **Pestañas de semanas** | Empiezan por `S` + número (`Resumen`, `Panel_Clientes` y `Checkins` se ignoran) | `S1`, `S2`, ..., `S8_Descarga` |
| **Cabecera de día** | Texto en **MAYÚSCULAS** en Col A, con Col B y Col C vacías | `PIERNA`, `TORSO`, `PULL FB` |
| **Nota del día** | Texto largo justo debajo de la cabecera del día (Col A, con B y C vacías) | *Calentamiento 8-10 min...* |
| **Filas de series (A–C)** | Col A: `Ejercicio — Serie` · Col B: rango en texto · Col C: RPE y descanso | `Low Bar Squat — Top set` \| `3–5 reps` \| `RPE 7,5–8,5, 3–4'` |
| **Etiquetas inteligentes** | `(kg/lado)` activa modo por lado · `(opc.)` ocultable · `Top set` va a Progreso | `Leg Press (kg/lado) — Serie 1` |

> **Importante en Columna B**: incluye siempre texto (ej. `3–5 reps`) o formato texto plano para que Google Sheets no convierta `3-5` en una fecha.

### 3.2 Datos que devuelve automáticamente la app del cliente
- **Columnas `D–G`**: `Kg`, `Reps`, `RPE` y casilla `Hecho`.
- **Columna `H` (`Nota cliente`)**: comentarios por serie que haya escrito el cliente *(se añade automáticamente en cuanto el cliente escribe su primera nota)*.
- **Pestaña `Checkins`**: registro automático del estado lumbar/fatiga de cada sesión.
- **Pestaña `Resumen`**: adherencia, tonelaje y 1RM recalculados por las fórmulas de tu hoja.

### 3.3 Cambiar de bloque o dar de baja a un cliente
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
