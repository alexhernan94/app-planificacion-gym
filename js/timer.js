import { getCurrentDay } from "./state.js";
import { splitExerciseName } from "./metrics.js";

let audioCtx = null;
let notifyFn = () => {};

function unlockAudio() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) {}
}

function playFinishBeep() {
  try {
    unlockAudio();
    if (audioCtx) {
      const now = audioCtx.currentTime;
      [0, 0.22, 0.44].forEach((offset, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(i === 2 ? 1046 : 784, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.2, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.19);
      });
    }
  } catch (e) {}
  try {
    navigator.vibrate?.([180, 90, 180, 90, 260]);
  } catch (e) {}
}

const timer = {
  active: false,
  paused: false,
  initialSec: 120,
  totalMs: 120000,
  endTime: 0,
  remainingMs: 120000,
  label: "Descanso",
  afterRowIdx: -1,
  intervalId: null
};

function formatMs(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getNextPendingLabel() {
  const day = getCurrentDay();
  if (!day || !Array.isArray(day.rows)) return "";
  let next = null;
  if (timer.afterRowIdx >= 0) {
    next = day.rows.slice(timer.afterRowIdx + 1).find((r) => !r.done) || null;
  }
  if (!next) {
    next = day.rows.find((r) => !r.done) || null;
  }
  if (!next) return "Sesión completada";
  const { base, setLabel } = splitExerciseName(next.exercise);
  return `Sig: ${base} (${setLabel})`;
}

function updateDom() {
  const bar = document.getElementById("timerBar");
  const display = document.getElementById("timerDisplay");
  const quickLabel = document.getElementById("quickTimerLabel");
  const quickBtn = document.getElementById("quickTimerBtn");
  const prog = document.getElementById("timerProgress");
  const nextEl = document.getElementById("timerNextSet");

  if (!bar || !display) return;
  const text = formatMs(timer.remainingMs);
  display.textContent = text;
  if (quickLabel) quickLabel.textContent = timer.active ? text : "Timer";
  if (quickBtn) quickBtn.classList.toggle("running", timer.active);
  if (nextEl) nextEl.textContent = getNextPendingLabel();

  if (prog) {
    const pct = timer.totalMs > 0 ? Math.max(0, Math.min(100, (timer.remainingMs / timer.totalMs) * 100)) : 0;
    prog.style.width = `${pct}%`;
  }
}

export function startTimer(seconds, label = "Descanso", afterRowIdx = -1) {
  unlockAudio();
  const sec = Math.max(5, Math.round(seconds));
  const ms = sec * 1000;
  timer.active = true;
  timer.paused = false;
  timer.initialSec = sec;
  timer.totalMs = ms;
  timer.remainingMs = ms;
  timer.endTime = Date.now() + ms;
  timer.label = label;
  timer.afterRowIdx = afterRowIdx;

  const bar = document.getElementById("timerBar");
  const titleEl = document.getElementById("timerTitle");
  const pauseBtn = document.getElementById("timerPauseBtn");
  if (titleEl) titleEl.textContent = label;
  if (pauseBtn) pauseBtn.textContent = "Pausar";
  if (bar) {
    bar.classList.remove("hidden", "finished");
  }

  if (timer.intervalId) clearInterval(timer.intervalId);
  tickTimer();
  timer.intervalId = setInterval(tickTimer, 250);
}

export function tickTimer() {
  if (!timer.active || timer.paused) return;
  const rem = timer.endTime - Date.now();
  timer.remainingMs = Math.max(0, rem);
  updateDom();

  if (rem <= 0) {
    clearInterval(timer.intervalId);
    timer.intervalId = null;
    timer.active = false;
    updateDom();
    const bar = document.getElementById("timerBar");
    if (bar) bar.classList.add("finished");
    playFinishBeep();
    notifyFn(`Descanso terminado (${timer.label})`);
  }
}

export function adjustTimer(deltaSec) {
  if (!timer.active && timer.remainingMs <= 0) {
    startTimer(Math.max(15, deltaSec), timer.label);
    return;
  }
  const deltaMs = deltaSec * 1000;
  if (timer.paused) {
    timer.remainingMs = Math.max(0, timer.remainingMs + deltaMs);
    timer.totalMs = Math.max(timer.totalMs, timer.remainingMs);
    updateDom();
  } else {
    timer.endTime = Math.max(Date.now(), timer.endTime + deltaMs);
    timer.totalMs = Math.max(timer.totalMs, timer.endTime - Date.now());
    tickTimer();
  }
}

export function resetTimer() {
  startTimer(timer.initialSec || 120, timer.label);
}

export function toggleTimerPause() {
  if (!timer.active) {
    startTimer(timer.initialSec || 120, timer.label);
    return;
  }
  const pauseBtn = document.getElementById("timerPauseBtn");
  if (timer.paused) {
    timer.paused = false;
    timer.endTime = Date.now() + timer.remainingMs;
    if (pauseBtn) pauseBtn.textContent = "Pausar";
    if (!timer.intervalId) timer.intervalId = setInterval(tickTimer, 250);
    tickTimer();
  } else {
    timer.paused = true;
    timer.remainingMs = Math.max(0, timer.endTime - Date.now());
    if (pauseBtn) pauseBtn.textContent = "Reanudar";
  }
}

export function closeTimer() {
  if (timer.intervalId) clearInterval(timer.intervalId);
  timer.intervalId = null;
  timer.active = false;
  timer.paused = false;
  const bar = document.getElementById("timerBar");
  if (bar) bar.classList.add("hidden", "finished");
  bar?.classList.remove("finished");
  updateDom();
}

export function initTimer(onNotify) {
  if (typeof onNotify === "function") notifyFn = onNotify;
  document.addEventListener("touchstart", unlockAudio, { once: true, passive: true });
  document.addEventListener("click", unlockAudio, { once: true });

  document.getElementById("quickTimerBtn")?.addEventListener("click", () => {
    const bar = document.getElementById("timerBar");
    if (bar && bar.classList.contains("hidden")) {
      startTimer(120, "Descanso manual");
    } else {
      closeTimer();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timer.active && !timer.paused) tickTimer();
  });
}
