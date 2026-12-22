🏋️ Bloque Fuerza 8S — App Gym (PWA Dinámica v2)

Aplicación web móvil-first (PWA) compatible con Android (Chrome) e iPhone (Safari) diseñada para registrar entrenamientos de fuerza en el gimnasio con soporte offline y sincronización bidireccional con Google Sheets mediante Google Apps Script v2.

En la arquitectura v2, Google Sheets es la única fuente de verdad: cualquier cambio de ejercicios, series, rangos de repeticiones, descansos o notas que hagas en tu hoja se refleja en la app al pulsar Pull, sin necesidad de volver a editar el código en GitHub.

⚠️ SEGURIDAD (MUY IMPORTANTE): Este repositorio es público para usar GitHub Pages gratis. NUNCA escribas tu URL /exec de Apps Script ni tu SECRET_TOKEN dentro de index.html ni en este README.md. Esos datos se introducen únicamente en la pestaña Sync de tu móvil (se guardan en privado en el localStorage del dispositivo).

✨ Funcionalidades principales

Estructura dinámica desde Sheets (v2): detecta automáticamente las pestañas de semanas (S1, S2... S8_Descarga), los días (PIERNA, TORSO, MET, PULL FB, PUSH), notas del día y filas de series.

Modo gimnasio offline: todo se guarda al instante en local (localStorage). Si no hay cobertura en el gimnasio, los cambios quedan en cola (Pendiente) y se suben al pulsar Push cuando vuelvas a tener señal.

Referencia de la semana anterior (Prev): muestra encima de cada serie lo que hiciste la semana previa (kg×reps @RPE).

Cronómetro real de descanso: basado en Date.now() (no se congela al bloquear la pantalla en iOS/Android), con aviso sonoro (Web Audio API) y vibración. Detecta automáticamente el tiempo de descanso desde la columna C de tu hoja.

Cálculo en vivo de 1RM y Progreso: Epley directo y Epley ajustado por RPE, con detección automática de todos los ejercicios marcados como Top set.

Calculadora de discos: modo barra olímpica (20 kg) y modo solo discos por lado (ideal para Leg Press, Multipower Bench Press y Barra Low Block Row).

Copia de seguridad local: exportación/importación en JSON y exportación a CSV.

📋 Convenciones de formato en Google Sheets

Para que la app lea y escriba correctamente al hacer Pull y Push, respeta estas reglas en las pestañas de tu Google Sheets:

Nombres de pestañas: deben empezar por S seguida de número (ej. S1, S2, ..., S8_Descarga). La pestaña Resumen se ignora automáticamente.

Columnas fijas (A–G):

Col A: Nombre del ejercicio y serie con guion largo (—). Ejemplo: Low Bar Squat — Top set o Leg Press (kg/lado) — Serie 1.

Col B: Rango objetivo en texto plano (ej. 3–5 reps, 6–9 reps) para evitar que Sheets lo convierta en fecha.

Col C: RPE/RIR objetivo y descanso (ej. RPE 8–9 (RIR 1–2), 3–4'). La app lee el descanso de aquí.

Col D: Kg (solo número).

Col E: Reps (solo número).

Col F: RPE (solo número).

Col G: Hecho (casilla de verificación TRUE/FALSE).

Etiquetas especiales que entiende la app:

(kg/lado) o (por lado) en el nombre del ejercicio → activa la insignia visual kg/lado y abre la calculadora de discos en modo por lado.

(opc.) en el nombre de la serie → permite ocultarla/mostrarla con el botón Ocultar opc.

Top set en el nombre de la serie → incluye automáticamente el ejercicio en las gráficas de la pestaña Progreso.

Cabeceras de día: una fila con el nombre del día en MAYÚSCULAS en la Columna A y las Columnas B y C vacías (ej. PIERNA, TORSO, MET, PULL FB, PUSH).

Notas del día: cualquier texto largo colocado justo debajo de la cabecera del día (Columna A, con B y C vacías) aparece como banner desplegable en la app.

⚙️ Configuración de Google Apps Script (v2)

Abre tu hoja de Google Sheets en el ordenador (el archivo en Drive debe permanecer Restringido / Privado solo para ti).

Ve a Extensiones → Apps Script.

Pega el siguiente código en Código.gs y cambia MI_CLAVE_SECRETA_2026 por tu clave personal:

const SECRET_TOKEN = "MI_CLAVE_SECRETA_2026";
const IGNORE_SHEETS = ["Resumen"];

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getWeekSheetNames(ss) {
  return ss.getSheets()
    .map(sh => sh.getName())
    .filter(name => IGNORE_SHEETS.indexOf(name) === -1 && /^S\d+/i.test(name));
}

function doGet(e) {
  const token = (e.parameter && e.parameter.token) || "";
  if (token !== SECRET_TOKEN) return jsonOut({ ok: false, error: "Token inválido" });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetOrder = getWeekSheetNames(ss);
  const action = (e.parameter && e.parameter.action) || "ping";

  if (action === "ping") {
    return jsonOut({ ok: true, status: "connected", version: 2, sheets: sheetOrder });
  }

  if (action === "pull") {
    const sheets = {};
    sheetOrder.forEach(name => {
      const sh = ss.getSheetByName(name);
      if (!sh) return;
      const values = sh.getDataRange().getValues();
      const title = String((values[0] && values[0][0]) || name).trim();
      const subtitle = String((values[1] && values[1][0]) || "").trim();
      const days = [];
      let currentDay = null;

      for (let i = 2; i < values.length; i++) {
        const colA = String(values[i][0] || "").trim();
        const colB = String(values[i][1] || "").trim();
        const colC = String(values[i][2] || "").trim();
        if (!colA) continue;

        if (!colB && !colC && /^[A-ZÁÉÍÓÚÑ0-9\s()\/-]+$/.test(colA) && colA === colA.toUpperCase() && colA.length <= 35 && colA !== "EJERCICIO") {
          currentDay = { name: colA, note: "", rows: [] };
          days.push(currentDay);
          continue;
        }
        if (colA.toLowerCase() === "ejercicio") continue;

        if (currentDay && !colB && !colC && currentDay.rows.length === 0) {
          currentDay.note = currentDay.note ? (currentDay.note + " " + colA) : colA;
          continue;
        }

        if (currentDay) {
          currentDay.rows.push({
            row: i + 1,
            day: currentDay.name,
            exercise: colA,
            targetReps: colB,
            rpeRest: colC,
            kg: values[i][3],
            reps: values[i][4],
            rpe: values[i][5],
            done: Boolean(values[i][6])
          });
        }
      }
      sheets[name] = { title, subtitle, days };
    });
    return jsonOut({ ok: true, version: 2, sheetOrder, sheets });
  }
  return jsonOut({ ok: false, error: "Acción no soportada" });
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    if (payload.token !== SECRET_TOKEN) return jsonOut({ ok: false, error: "Token inválido" });
    if (payload.action !== "syncRows") return jsonOut({ ok: false, error: "Acción no soportada" });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(payload.sheet);
    if (!sh) return jsonOut({ ok: false, error: "No existe la pestaña " + payload.sheet });

    const lastRow = sh.getLastRow();
    const colA = sh.getRange(1, 1, lastRow, 1).getValues();
    const rowIndexMap = {};
    for (let i = 0; i < colA.length; i++) {
      const key = String(colA[i][0] || "").trim();
      if (key) rowIndexMap[key] = i + 1;
    }

    let updated = 0;
    const notFound = [];
    (payload.rows || []).forEach(r => {
      let targetRow = null;
      if (r.row && r.row <= lastRow && String(colA[r.row - 1][0] || "").trim() === r.exercise) {
        targetRow = r.row;
      } else if (rowIndexMap[r.exercise]) {
        targetRow = rowIndexMap[r.exercise];
      }

      if (targetRow) {
        sh.getRange(targetRow, 4, 1, 4).setValues([[
          r.kg === "" ? "" : r.kg,
          r.reps === "" ? "" : r.reps,
          r.rpe === "" ? "" : r.rpe,
          Boolean(r.done)
        ]]);
        updated++;
      } else {
        notFound.push(r.exercise);
      }
    });

    return jsonOut({ ok: true, updated, notFound });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}


Implementar (primera vez):

Pulsa Implementar → Nueva implementación → Aplicación web.

Ejecutar como: Yo.

Quién tiene acceso: Cualquier usuario (necesario para evitar bloqueos CORS desde GitHub Pages; el acceso real queda protegido por SECRET_TOKEN y tu Drive sigue privado).

Autoriza permisos y copia la URL terminada en /exec.

Actualizar el código en el futuro (sin cambiar la URL):

Pulsa Implementar → Gestionar implementaciones → icono del lápiz (Editar) → Versión: Nueva versión → Implementar.

📱 Instalación en Android e iPhone

Sube index.html a la rama main del repositorio y activa Settings → Pages → Branch: main / (root).

Abre tu URL de GitHub Pages (https://TU-USUARIO.github.io/TU-REPO/):

Android (Chrome): Menú ⋮ → Añadir a pantalla de inicio → Instalar.

iPhone (Safari): Botón Compartir → Añadir a pantalla de inicio → Añadir.

Abre la app instalada, entra en la pestaña Sync, pega tu URL /exec y tu SECRET_TOKEN, pulsa Probar conexión y luego Actualizar plan y datos desde Sheets (Pull).

🛠️ Flujo diario y resolución de problemas

Cambiar un ejercicio o añadir series: edítalo directamente en tu Google Sheets y pulsa Pull en la app. Si tienes series locales sin subir, la app te ofrecerá hacer Push + Pull para no perder datos.

Error Token inválido: revisa que SECRET_TOKEN en Apps Script coincida exactamente (sin espacios ni mayúsculas automáticas del teclado) con el campo de la app, y verifica que publicaste una Nueva versión tras editar el script.

Aviso Apps Script es v1: asegúrate de tener pegado el código v2 en Apps Script, haber seleccionado Nueva versión en Gestionar implementaciones y estar usando esa misma URL /exec en la app.

Cambios en index.html no aparecen en el móvil: GitHub Pages tarda 1–2 minutos en publicar; cierra la app por completo y vuelve a abrirla (o recarga).
