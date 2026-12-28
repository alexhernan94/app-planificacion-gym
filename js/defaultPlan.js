import { ALL_PLATES } from "./metrics.js";

export const DEFAULT_SHEET_ORDER = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8_Descarga"];

const DEFAULT_DAY_NOTES = {
  "PIERNA": "Calentamiento 8-10 min movilidad cadera/tobillo. Aprox Low Bar Squat: Barra×8, 60×5, 85×3, 105×2, 117,5–120×1. Control lumbar (nota 'Dolor lumbar' desde 12/10/2026). Leg Press anotado en kg por lado.",
  "TORSO": "Llegar fresco a Bench Press. Pausa limpia de 1\" en pecho. Brazos al final en superserie (2 vueltas fijas = 5 min; 3.ª opc.).",
  "MET": "2–3 vueltas por circuito, 2–2'30\" descanso entre vueltas. Priorizar potencia sin lastrar lumbar.",
  "PULL FB": "Bisagra principal: Romanian Deadlift. Barra Low Block Row anotado en kg por lado. Curl bíceps al final: 2 series fijas rápidas (3.ª opc.).",
  "PUSH": "Multipower Bench Press anotado en kg por lado. Dumbbell Seated Military: 2–3 series según formato habitual."
};

const TEMPLATE_NORMAL_ROWS = {
  "PIERNA": [
    { exercise: "Abduction Machine — Serie 1", targetReps: "12–15 reps", rpeRest: "RPE 4–6 (RIR 4–6), 60\"" },
    { exercise: "Abduction Machine — Serie 2", targetReps: "12–15 reps", rpeRest: "RPE 4–6 (RIR 4–6), 60\"" },
    { exercise: "Low Bar Squat — Top set", targetReps: "3–5 reps", rpeRest: "RPE 7,5–8,5 (RIR 1,5–2,5), 3–4'" },
    { exercise: "Low Bar Squat — Back-off 1", targetReps: "5–7 reps", rpeRest: "RPE 7–8 (RIR 2–3), 3'" },
    { exercise: "Low Bar Squat — Back-off 2", targetReps: "5–7 reps", rpeRest: "RPE 7–8 (RIR 2–3), 3'" },
    { exercise: "Leg Press (kg/lado) — Serie 1", targetReps: "6–9 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"–3'" },
    { exercise: "Leg Press (kg/lado) — Serie 2", targetReps: "6–9 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"–3'" },
    { exercise: "Leg Press (kg/lado) — Serie 3 (opc.)", targetReps: "6–9 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"–3'" },
    { exercise: "Leg Curls — Top set", targetReps: "6–9 reps", rpeRest: "RPE 8,5–9,5 (RIR 0,5–1,5), 2–2'30\"" },
    { exercise: "Leg Curls — Back-off 1", targetReps: "9–12 reps", rpeRest: "RPE 8,5–9,5 (RIR 0,5–1,5), 2'" },
    { exercise: "Leg Curls — Back-off 2", targetReps: "9–12 reps", rpeRest: "RPE 8,5–9,5 (RIR 0,5–1,5), 2'" },
    { exercise: "Leg Extensions — Serie 1", targetReps: "10–14 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"–2' (pausa 1\")" },
    { exercise: "Leg Extensions — Serie 2", targetReps: "10–14 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"–2'" },
    { exercise: "Leg Extensions — Serie 3", targetReps: "10–14 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"–2'" },
    { exercise: "Gemelo prensa/pie (opc.) — Serie 1", targetReps: "8–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\" (pausa 1–2\")" },
    { exercise: "Gemelo prensa/pie (opc.) — Serie 2", targetReps: "8–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "Gemelo prensa/pie (opc.) — Serie 3", targetReps: "8–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "Core anti-extensión (opc.) — Serie 1", targetReps: "10–12 reps", rpeRest: "RPE 8–9 (RIR 1–2), 60–90\"" },
    { exercise: "Core anti-extensión (opc.) — Serie 2", targetReps: "10–12 reps", rpeRest: "RPE 8–9 (RIR 1–2), 60–90\"" }
  ],
  "TORSO": [
    { exercise: "Bench Press — Top set", targetReps: "3–5 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3–4'" },
    { exercise: "Bench Press — Back-off 1", targetReps: "5–7 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3'" },
    { exercise: "Bench Press — Back-off 2", targetReps: "5–7 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3'" },
    { exercise: "Pull Down — Top set", targetReps: "4–6 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"–3'" },
    { exercise: "Pull Down — Back-off 1", targetReps: "6–8 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"" },
    { exercise: "Pull Down — Back-off 2", targetReps: "6–8 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"" },
    { exercise: "Machine Row — Serie 1", targetReps: "8–11 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2–2'30\"" },
    { exercise: "Machine Row — Serie 2", targetReps: "8–11 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2'" },
    { exercise: "Machine Row — Serie 3", targetReps: "8–11 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2'" },
    { exercise: "Dumbbell Incline Bench — Top set", targetReps: "5–8 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2–2'30\"" },
    { exercise: "Dumbbell Incline Bench — Back-off 1", targetReps: "8–10 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2'" },
    { exercise: "Dumbbell Incline Bench — Back-off 2", targetReps: "8–10 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2'" },
    { exercise: "Dumbbell Lateral Raise — Serie 1", targetReps: "12–15 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Dumbbell Lateral Raise — Serie 2", targetReps: "12–15 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Dumbbell Lateral Raise — Serie 3", targetReps: "12–15 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Dumbbell Lateral Raise — Serie 4", targetReps: "12–15 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "SS Brazos: Curl bíceps — Serie 1", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 30\" → tríceps" },
    { exercise: "SS Brazos: Tríceps polea — Serie 1", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\" tras vuelta" },
    { exercise: "SS Brazos: Curl bíceps — Serie 2", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 30\" → tríceps" },
    { exercise: "SS Brazos: Tríceps polea — Serie 2", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\" tras vuelta" },
    { exercise: "SS Brazos: Curl bíceps — Serie 3 (opc.)", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 30\" → tríceps" },
    { exercise: "SS Brazos: Tríceps polea — Serie 3 (opc.)", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\" tras vuelta" }
  ],
  "MET": [
    { exercise: "Circuito 1 — Push Up", targetReps: "2–3 vueltas", rpeRest: "RPE 8–9 (RIR 1–2), 2'" },
    { exercise: "Circuito 1 — Pull Up", targetReps: "2–3 vueltas", rpeRest: "RPE 8–9 (RIR 1–2), 2'" },
    { exercise: "Circuito 1 — Goblet Squat", targetReps: "12–15 reps", rpeRest: "RPE 7–8 (RIR 2–3), 2'" },
    { exercise: "Circuito 2 — Thruster", targetReps: "10–12 reps", rpeRest: "RPE 7–8 (RIR 2–3), 2'" },
    { exercise: "Circuito 2 — Swing", targetReps: "12–15 reps", rpeRest: "Moderar/controlar lumbar, 2'" },
    { exercise: "Circuito 2 — Vs", targetReps: "15–20 reps", rpeRest: "Control, 2'" },
    { exercise: "Circuito 3 — Air bike", targetReps: "30\" (20–25\" pico)", rpeRest: "Máx esfuerzo, 30\"" },
    { exercise: "Circuito 3 — Skierg", targetReps: "30\" (20–25\" pico)", rpeRest: "Máx esfuerzo, 30\"" },
    { exercise: "Circuito 3 — Remo ergómetro", targetReps: "30\" (20–25\" pico)", rpeRest: "Máx esfuerzo, 2'" }
  ],
  "PULL FB": [
    { exercise: "Romanian Deadlift — Top set", targetReps: "5–7 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3–4'" },
    { exercise: "Romanian Deadlift — Back-off 1", targetReps: "7–9 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3'" },
    { exercise: "Romanian Deadlift — Back-off 2", targetReps: "7–9 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3'" },
    { exercise: "Leg Curls — Serie 1", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 2'" },
    { exercise: "Leg Curls — Serie 2", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 2'" },
    { exercise: "Leg Curls — Serie 3", targetReps: "10–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 2'" },
    { exercise: "Barra Low Block Row (kg/lado) — Top set", targetReps: "5–8 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2–2'30\"" },
    { exercise: "Barra Low Block Row (kg/lado) — Back-off 1", targetReps: "8–10 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2'" },
    { exercise: "Barra Low Block Row (kg/lado) — Back-off 2", targetReps: "8–10 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 2'" },
    { exercise: "Cable Close Grip Pull Up — Top set", targetReps: "6–8 reps", rpeRest: "RPE 9–10 (RIR 0–1), 2'" },
    { exercise: "Cable Close Grip Pull Up — Back-off 1", targetReps: "9–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 2'" },
    { exercise: "Cable Close Grip Pull Up — Back-off 2", targetReps: "9–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 2'" },
    { exercise: "Seal Row — Serie 1", targetReps: "6–9 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 90\"–2'" },
    { exercise: "Seal Row — Serie 2", targetReps: "6–9 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 90\"–2'" },
    { exercise: "Seal Row — Serie 3", targetReps: "6–9 reps", rpeRest: "RPE 8,5–9 (RIR 1–1,5), 90\"–2'" },
    { exercise: "Curl bíceps — Serie 1", targetReps: "8–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Curl bíceps — Serie 2", targetReps: "8–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Curl bíceps — Serie 3 (opc.)", targetReps: "8–12 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" }
  ],
  "PUSH": [
    { exercise: "Multipower Bench Press (kg/lado) — Top set", targetReps: "3–5 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3–4'" },
    { exercise: "Multipower Bench Press (kg/lado) — Back-off 1", targetReps: "5–7 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3'" },
    { exercise: "Multipower Bench Press (kg/lado) — Back-off 2", targetReps: "5–7 reps", rpeRest: "RPE 8–9 (RIR 1–2), 3'" },
    { exercise: "Dumbbell Seated Military — Top set", targetReps: "4–6 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"–3'" },
    { exercise: "Dumbbell Seated Military — Back-off 1", targetReps: "6–8 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"" },
    { exercise: "Dumbbell Seated Military — Back-off 2 (opc.)", targetReps: "6–8 reps", rpeRest: "RPE 8–9 (RIR 1–2), 2'30\"" },
    { exercise: "Front Raise — Serie 1", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Front Raise — Serie 2", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Front Raise — Serie 3", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Machine Lateral Raise (o polea) — Serie 1", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Machine Lateral Raise (o polea) — Serie 2", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "Machine Lateral Raise (o polea) — Serie 3", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 60–90\"" },
    { exercise: "PecDec — Top set", targetReps: "7–10 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "PecDec — Back-off 1", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "PecDec — Back-off 2", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "PecDec — Back-off 3", targetReps: "10–13 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "Cable Tricep Extensions — Top set", targetReps: "6–8 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"–2'" },
    { exercise: "Cable Tricep Extensions — Back-off 1", targetReps: "8–11 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "Cable Tricep Extensions — Back-off 2", targetReps: "8–11 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" },
    { exercise: "Cable Tricep Extensions — Back-off 3 (opc.)", targetReps: "8–11 reps", rpeRest: "RPE 9–10 (RIR 0–1), 90\"" }
  ]
};

const TEMPLATE_DELOAD_ROWS = {
  "PIERNA (DESCARGA)": [
    { exercise: "Abduction Machine — Serie 1", targetReps: "12 reps", rpeRest: "RPE 6 (RIR 4), 60\"" },
    { exercise: "Low Bar Squat — Top set", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "110" },
    { exercise: "Low Bar Squat — Serie 2", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "110" },
    { exercise: "Leg Press (kg/lado) — Serie 1", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'30\"", defKg: "75" },
    { exercise: "Leg Press (kg/lado) — Serie 2", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'30\"", defKg: "75" },
    { exercise: "Leg Curls — Serie 1", targetReps: "8–10 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Leg Curls — Serie 2", targetReps: "8–10 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Leg Extensions — Serie 1", targetReps: "10–12 reps", rpeRest: "RPE 6–7 (RIR 3–4), 90\"" },
    { exercise: "Leg Extensions — Serie 2", targetReps: "10–12 reps", rpeRest: "RPE 6–7 (RIR 3–4), 90\"" }
  ],
  "TORSO (DESCARGA)": [
    { exercise: "Bench Press — Top set", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "95" },
    { exercise: "Bench Press — Serie 2", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "95" },
    { exercise: "Pull Down — Top set", targetReps: "4–6 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'30\"" },
    { exercise: "Pull Down — Serie 2", targetReps: "4–6 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'30\"" },
    { exercise: "Machine Row — Serie 1", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Machine Row — Serie 2", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Dumbbell Incline Bench — Serie 1", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Dumbbell Incline Bench — Serie 2", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Dumbbell Lateral Raise — Serie 1", targetReps: "12–15 reps", rpeRest: "RPE 7 (RIR 3), 60\"" },
    { exercise: "Dumbbell Lateral Raise — Serie 2", targetReps: "12–15 reps", rpeRest: "RPE 7 (RIR 3), 60\"" }
  ],
  "MET (DESCARGA)": [
    { exercise: "Circuito 1 — Push Up", targetReps: "1–2 vueltas", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "Circuito 1 — Pull Up", targetReps: "1–2 vueltas", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "Circuito 1 — Goblet Squat", targetReps: "10–12 reps", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "Circuito 2 — Thruster", targetReps: "8 reps", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "Circuito 2 — Swing", targetReps: "12 reps", rpeRest: "Suave (control lumbar), 90\"" },
    { exercise: "Circuito 2 — Vs", targetReps: "12–15 reps", rpeRest: "Control, 90\"" },
    { exercise: "Circuito 3 — Air bike", targetReps: "20–30\"", rpeRest: "Ritmo moderado, 30\"" },
    { exercise: "Circuito 3 — Skierg", targetReps: "20–30\"", rpeRest: "Ritmo moderado, 30\"" },
    { exercise: "Circuito 3 — Remo ergómetro", targetReps: "20–30\"", rpeRest: "Ritmo moderado, 90\"" }
  ],
  "PULL FB (DESCARGA)": [
    { exercise: "Romanian Deadlift — Top set", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "105" },
    { exercise: "Romanian Deadlift — Serie 2", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "105" },
    { exercise: "Leg Curls — Serie 1", targetReps: "8–10 reps", rpeRest: "RPE 7 (RIR 3), 2'" },
    { exercise: "Leg Curls — Serie 2", targetReps: "8–10 reps", rpeRest: "RPE 7 (RIR 3), 2'" },
    { exercise: "Barra Low Block Row (kg/lado) — Serie 1", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'", defKg: "30" },
    { exercise: "Barra Low Block Row (kg/lado) — Serie 2", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'", defKg: "30" },
    { exercise: "Cable Close Grip Pull Up — Serie 1", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Cable Close Grip Pull Up — Serie 2", targetReps: "6–8 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'" },
    { exercise: "Seal Row — Serie 1", targetReps: "8 reps", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "Seal Row — Serie 2", targetReps: "8 reps", rpeRest: "RPE 7 (RIR 3), 90\"" }
  ],
  "PUSH (DESCARGA)": [
    { exercise: "Multipower Bench Press (kg/lado) — Top set", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "37.5" },
    { exercise: "Multipower Bench Press (kg/lado) — Serie 2", targetReps: "3–5 reps", rpeRest: "RPE 6–7 (RIR 3–4), 3'", defKg: "37.5" },
    { exercise: "Dumbbell Seated Military — Top set", targetReps: "4–6 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'30\"" },
    { exercise: "Dumbbell Seated Military — Serie 2", targetReps: "4–6 reps", rpeRest: "RPE 6–7 (RIR 3–4), 2'30\"" },
    { exercise: "Front Raise — Serie 1", targetReps: "10–12 reps", rpeRest: "RPE 7 (RIR 3), 60\"" },
    { exercise: "Front Raise — Serie 2", targetReps: "10–12 reps", rpeRest: "RPE 7 (RIR 3), 60\"" },
    { exercise: "Machine Lateral Raise (o polea) — Serie 1", targetReps: "10–12 reps", rpeRest: "RPE 7 (RIR 3), 60\"" },
    { exercise: "Machine Lateral Raise (o polea) — Serie 2", targetReps: "10–12 reps", rpeRest: "RPE 7 (RIR 3), 60\"" },
    { exercise: "PecDec — Serie 1", targetReps: "8–10 reps", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "PecDec — Serie 2", targetReps: "8–10 reps", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "Cable Tricep Extensions — Serie 1", targetReps: "6–8 reps", rpeRest: "RPE 7 (RIR 3), 90\"" },
    { exercise: "Cable Tricep Extensions — Serie 2", targetReps: "6–8 reps", rpeRest: "RPE 7 (RIR 3), 90\"" }
  ]
};

export function buildDefaultPlan() {
  const sheets = {};
  DEFAULT_SHEET_ORDER.forEach((w) => {
    const isDeload = w === "S8_Descarga";
    const tpl = isDeload ? TEMPLATE_DELOAD_ROWS : TEMPLATE_NORMAL_ROWS;
    const days = Object.keys(tpl).map((dayName) => {
      const baseDay = dayName.replace(/\s*\(DESCARGA\)/i, "").trim();
      const rows = tpl[dayName].map((item) => ({
        row: null,
        day: dayName,
        exercise: item.exercise,
        targetReps: item.targetReps,
        rpeRest: item.rpeRest,
        kg: item.defKg !== undefined ? String(item.defKg) : "",
        reps: "",
        rpe: "",
        done: false,
        note: "",
        videoUrl: ""
      }));
      return {
        name: dayName,
        note: DEFAULT_DAY_NOTES[baseDay] || "",
        rows
      };
    });
    sheets[w] = {
      title: isDeload ? "Semana 8 — Descarga" : `Semana ${w.replace("S", "")}`,
      subtitle: "Bloque Fuerza · Opción B",
      days
    };
  });

  return {
    schemaVersion: 3,
    client: {
      id: "",
      name: "",
      block: "Bloque Fuerza 8S"
    },
    branding: {
      brandName: "",
      accent: "sky"
    },
    sheetOrder: [...DEFAULT_SHEET_ORDER],
    sheets,
    videos: {},          // { "Low Bar Squat": "https://youtu.be/..." }
    sourceMode: "local", // "local" | "sheets"
    apiVersion: null,    // 2 | 3
    dirtyRows: {},
    dirtyCheckins: {},
    checkins: {},        // { "S1::PIERNA": { lumbar: "ok"|"mild"|"pain", note: "", updatedAt: "" } }
    settings: {
      hideOptional: false,
      collapseCompleted: false,
      showSetNotes: false,
      autoSync: false,
      syncUrl: "",
      syncToken: "",
      availablePlates: [...ALL_PLATES],
      lastPull: null,
      lastPush: null
    }
  };
}
