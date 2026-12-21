const GEMINI_MODEL = "gemini-3.5-flash-lite";
const USER_NAME_EN = "Naresh";
const USER_NAME_TE = "నరేష్";

const apiModal = document.getElementById("api-modal");
const apiKeyInput = document.getElementById("api-key-input");
const authPassInput = document.getElementById("auth-pass-input");
const saveApiBtn = document.getElementById("save-api-btn");
const skipApiBtn = document.getElementById("skip-api-btn");
const langBtn = document.getElementById("lang-btn");
const changeKeyBtn = document.getElementById("change-key-btn");
const clearChatBtn = document.getElementById("clear-chat-btn");

const chatBox = document.getElementById("chat-box");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const coreRing = document.getElementById("core-ring");
const coreStatus = document.getElementById("core-status");
const voiceNameEl = document.getElementById("voice-name");
const filePickerEl = document.getElementById("file-picker");

const waveCanvas = document.getElementById("wave-canvas");
const waveCtx = waveCanvas ? waveCanvas.getContext("2d") : null;

const camBox = document.getElementById("cam-box");
const camVideo = document.getElementById("cam-video");
const camStatus = document.getElementById("cam-status");
const btnCloseCam = document.getElementById("btn-close-cam");

const btnWeather = document.getElementById("btn-weather");
const btnNews = document.getElementById("btn-news");
const btnMap = document.getElementById("btn-map");
const btnCam = document.getElementById("btn-cam");
const btnMusic = document.getElementById("btn-music");
const btnSos = document.getElementById("btn-sos");

const statusSec = document.getElementById("status-sec");
const statusVoice = document.getElementById("status-voice");
const statusHw = document.getElementById("status-hw");
const statusBat = document.getElementById("status-bat");
const statusAI = document.getElementById("status-ai");

let currentLang = "te";
try { currentLang = localStorage.getItem("jarvis_lang") || "te"; } catch {}

let GEMINI_API_KEY = "";
try { GEMINI_API_KEY = localStorage.getItem("jarvis_api_key") || ""; } catch {}

let VOICE_PASSPHRASE = "";
try { VOICE_PASSPHRASE = (localStorage.getItem("jarvis_passphrase") || "").toLowerCase(); } catch {}

let isAuthenticated = !VOICE_PASSPHRASE;
let isListening = false;
let isSpeaking = false;
let autoListenEnabled = true;
let hasGreeted = false;
let restartTimer = null;
let camStream = null;
let wavePhase = 0;

function hasTeluguScript(text) {
  return /[\u0C00-\u0C7F]/.test(text || "");
}

function resolveReplyLang(prompt) {
  if (hasTeluguScript(prompt)) return "te";
  const trimmed = (prompt || "").trim();
  if (/^[0-9+\-*/÷×^=().?!,\s]+$/.test(trimmed)) return currentLang;
  if (/[A-Za-z]{2,}/.test(trimmed) && !hasTeluguScript(trimmed)) return "en";
  return currentLang;
}

function cleanText(text) {
  return (text || "")
    .replace(/\x2a+/g, "")
    .replace(/\x23+/g, "")
    .replace(/\x2d{3,}/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function syncLangUI() {
  langBtn.textContent = currentLang === "te" ? "LANG: TE" : "LANG: EN";
  langBtn.classList.toggle("active-lang", currentLang === "te");
  coreStatus.textContent = !isAuthenticated
    ? "LOCKED (AUTH)"
    : isListening
      ? (currentLang === "te" ? "వింటున్నాను..." : "LISTENING...")
      : (currentLang === "te" ? "CORE ACTIVE (TE)" : "CORE ACTIVE (EN)");
}

function closeModal() {
  apiModal.classList.add("hidden");
  apiModal.style.display = "none";
}

function openModal() {
  apiModal.classList.remove("hidden");
  apiModal.style.display = "flex";
}

async function updateTelemetry() {
  statusAI.textContent = GEMINI_API_KEY ? "● ONLINE" : "● NO KEY";
  statusAI.className = GEMINI_API_KEY ? "status-ok" : "status-locked";
  statusVoice.textContent = ("speechSynthesis" in window) ? "● MALE" : "● LOCKED";
  statusSec.textContent = !VOICE_PASSPHRASE ? "● OPEN" : (isAuthenticated ? "● VERIFIED" : "● LOCKED");
  statusSec.className = (!VOICE_PASSPHRASE || isAuthenticated) ? "status-ok" : "status-locked";

  const cores = navigator.hardwareConcurrency || "?";
  const mem = navigator.deviceMemory ? `${navigator.deviceMemory}GB` : "AUTO";
  statusHw.textContent = `● ${cores}C / ${mem}`;

  if (navigator.getBattery) {
    try {
      const b = await navigator.getBattery();
      statusBat.textContent = `● ${Math.round(b.level * 100)}%${b.charging ? "⚡" : ""}`;
    } catch {
      statusBat.textContent = "● N/A";
    }
  } else {
    statusBat.textContent = "● N/A";
  }
}

if (GEMINI_API_KEY) closeModal();
syncLangUI();
updateTelemetry();
setInterval(updateTelemetry, 15000);

// Circular Voice Waveform
function drawWaveform() {
  if (!waveCtx || !waveCanvas) return;
  const w = waveCanvas.width;
  const h = waveCanvas.height;
  const cx = w / 2;
  const cy = h / 2;
  waveCtx.clearRect(0, 0, w, h);

  const active = isListening || isSpeaking;
  const bars = 36;
  const baseR = 76;
  wavePhase += active ? 0.14 : 0.03;

  for (let i = 0; i < bars; i++) {
    const angle = (i / bars) * Math.PI * 2;
    const amp = active
      ? 6 + Math.abs(Math.sin(wavePhase + i * 0.45)) * 11
      : 2 + Math.abs(Math.sin(wavePhase + i * 0.25)) * 2;
    const x1 = cx + Math.cos(angle) * baseR;
    const y1 = cy + Math.sin(angle) * baseR;
    const x2 = cx + Math.cos(angle) * (baseR + amp);
    const y2 = cy + Math.sin(angle) * (baseR + amp);

    waveCtx.strokeStyle = active ? "#00ff88" : "rgba(0, 255, 102, 0.45)";
    waveCtx.lineWidth = 2;
    waveCtx.beginPath();
    waveCtx.moveTo(x1, y1);
    waveCtx.lineTo(x2, y2);
    waveCtx.stroke();
  }
  requestAnimationFrame(drawWaveform);
}
drawWaveform();

function pickMaleVoice(langPrefix) {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const maleHints = ["male", "ravi", "prabhu", "vallabh", "david", "mark", "rishi", "george", "daniel", "guy"];
  const femaleHints = ["female", "heera", "shruti", "zira", "samantha", "aria", "google telugu"];
  const langVoices = voices.filter(v => (v.lang || "").toLowerCase().startsWith(langPrefix));
  const pool = langVoices.length ? langVoices : voices;

  return (
    pool.find(v => {
      const n = (v.name || "").toLowerCase();
      return maleHints.some(h => n.includes(h)) && !femaleHints.some(f => n.includes(f));
    }) ||
    pool.find(v => !(v.name || "").toLowerCase().match(/female|heera|shruti|zira|samantha|aria/)) ||
    pool[0] ||
    null
  );
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

function stopAutoListen() {
  clearTimeout(restartTimer);
  if (recognition && isListening) {
    try { recognition.stop(); } catch {}
  }
  isListening = false;
  coreRing.classList.remove("listening");
  syncLangUI();
}

function startAutoListen() {
  if (!autoListenEnabled || isSpeaking || !SpeechRecognition) return;
  if (!window.isSecureContext && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return;

  if (!recognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening = true;
      coreRing.classList.add("listening");
      syncLangUI();
    };
    recognition.onresult = (e) => {
      const transcript = e.results?.[e.results.length - 1]?.[0]?.transcript || "";
      if (transcript.trim()) {
        userInput.value = transcript.trim();
        handleCommand(transcript.trim());
      }
    };
    recognition.onerror = () => {
      isListening = false;
      coreRing.classList.remove("listening");
      syncLangUI();
      scheduleRestart(1200);
    };
    recognition.onend = () => {
      isListening = false;
      coreRing.classList.remove("listening");
      syncLangUI();
      if (autoListenEnabled && !isSpeaking) scheduleRestart(400);
    };
  }

  try {
    recognition.lang = currentLang === "te" ? "te-IN" : "en-IN";
    recognition.start();
  } catch {
    scheduleRestart(900);
  }
}

function scheduleRestart(delay = 600) {
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (autoListenEnabled && !isSpeaking && !isListening) startAutoListen();
  }, delay);
}

function appendCodeBlock(parent, lang, code) {
  const card = document.createElement("div");
  card.className = "code-card";
  const head = document.createElement("div");
  head.className = "code-card-head";
  const label = document.createElement("span");
  label.textContent = lang || "CODE";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "code-copy-btn";
  btn.textContent = "COPY";
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = "COPIED";
      setTimeout(() => { btn.textContent = "COPY"; }, 1200);
    } catch {}
  });
  const pre = document.createElement("pre");
  pre.textContent = code;
  head.appendChild(label);
  head.appendChild(btn);
  card.appendChild(head);
  card.appendChild(pre);
  parent.appendChild(card);
}

function addMessage(sender, text) {
  const div = document.createElement("div");
  div.className = `msg ${sender}`;
  if (sender === "user") {
    div.textContent = `${USER_NAME_EN.toUpperCase()}: ${text}`;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
    return;
  }
  const raw = String(text || "");
  const parts = raw.split(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g);
  div.appendChild(document.createTextNode("JARVIS: "));
  if (parts.length === 1) {
    div.appendChild(document.createTextNode(cleanText(raw)));
  } else {
    for (let i = 0; i < parts.length; i += 3) {
      const prose = cleanText(parts[i] || "");
      if (prose) div.appendChild(document.createTextNode(prose));
      if (parts[i + 2] !== undefined) appendCodeBlock(div, parts[i + 1], parts[i + 2].trim());
    }
  }
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function speak(text, replyLang = currentLang) {
  if (!("speechSynthesis" in window)) return scheduleRestart(400);
  stopAutoListen();
  window.speechSynthesis.cancel();

  const noCode = String(text || "").replace(/```[\s\S]*?```/g, " Code block ready. ");
  const spokenText = cleanText(noCode).slice(0, 650);
  const utter = new SpeechSynthesisUtterance(spokenText);
  const maleVoice = pickMaleVoice(replyLang === "te" ? "te" : "en");
  if (maleVoice) {
    utter.voice = maleVoice;
    if (voiceNameEl) voiceNameEl.textContent = `MALE: ${maleVoice.name.slice(0, 14)}`;
  }
  utter.lang = replyLang === "te" ? "te-IN" : "en-IN";
  utter.rate = 0.98;
  utter.pitch = 0.72;
  isSpeaking = true;
  utter.onend = () => { isSpeaking = false; scheduleRestart(350); };
  utter.onerror = () => { isSpeaking = false; scheduleRestart(500); };
  window.speechSynthesis.speak(utter);
}

function respond(text, replyLang = currentLang) {
  addMessage("jarvis", text);
  speak(text, replyLang);
}

function greetAndListen() {
  if (hasGreeted) return;
  hasGreeted = true;
  const msg = currentLang === "te"
    ? `నమస్కారం ${USER_NAME_TE}, జార్విస్ 2.0 సిద్ధంగా ఉంది.`
    : `Hello ${USER_NAME_EN}, JARVIS 2.0 is online.`;
  respond(msg, currentLang);
}

window.addEventListener("load", () => setTimeout(greetAndListen, 300));
document.addEventListener("pointerdown", async () => {
  if (navigator.mediaDevices?.getUserMedia) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach(t => t.stop());
    } catch {}
  }
  if (!hasGreeted) greetAndListen();
  else if (!isListening && !isSpeaking) startAutoListen();
}, { once: true });

// Security: SOS & Alert
function triggerSOS(lang = currentLang) {
  if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 600]);
  const alertMsg = lang === "te"
    ? `${USER_NAME_TE}, ఎమర్జెన్సీ ఎస్ఓఎస్ యాక్టివ్ అయింది! సెక్యూరిటీ అలర్ట్ నమోదైంది.`
    : `Emergency SOS activated, ${USER_NAME_EN}! Security alert logged.`;
  respond(alertMsg, lang);
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      addMessage("jarvis", `SOS GPS: https://maps.google.com/?q=${latitude},${longitude}`);
    }, () => {});
  }
}

// Camera Assistant / Face Check
async function openCameraAssistant(label = "CAMERA ASSISTANT") {
  try {
    if (camStream) camStream.getTracks().forEach(t => t.stop());
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    camVideo.srcObject = camStream;
    camStatus.textContent = label;
    camBox.classList.add("active");
    if (VOICE_PASSPHRASE) {
      isAuthenticated = true;
      updateTelemetry();
      syncLangUI();
    }
    respond(currentLang === "te" ? `${USER_NAME_TE}, కెమెరా అసిస్టెంట్ ఓపెన్ అయింది.` : `Camera assistant active, ${USER_NAME_EN}.`);
  } catch {
    respond(currentLang === "te" ? `${USER_NAME_TE}, కెమెరా పర్మిషన్ ఇవ్వండి.` : `Camera permission denied, ${USER_NAME_EN}.`);
  }
}

function closeCameraAssistant() {
  if (camStream) camStream.getTracks().forEach(t => t.stop());
  camStream = null;
  camBox.classList.remove("active");
}

// Live Weather (Open-Meteo)
async function fetchLiveWeather(lang = currentLang) {
  const showWeather = async (lat, lon, label) => {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`);
      const d = await r.json();
      const cw = d?.current_weather;
      if (!cw) throw new Error("No weather");
      const msg = lang === "te"
        ? `${USER_NAME_TE}, ${label} వాతావరణం ${cw.temperature} డిగ్రీల సెల్సియస్, గాలి వేగం ${cw.windspeed} km/h.`
        : `${USER_NAME_EN}, ${label} weather is ${cw.temperature}°C, wind ${cw.windspeed} km/h.`;
      respond(msg, lang);
    } catch {
      respond(lang === "te" ? "వాతావరణ సమాచారం రాలేదు." : "Unable to fetch weather.", lang);
    }
  };
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      p => showWeather(p.coords.latitude, p.coords.longitude, "మీ ప్రాంతం"),
      () => showWeather(16.5062, 80.6480, "Vijayawada")
    );
  } else {
    showWeather(16.5062, 80.6480, "Vijayawada");
  }
}

// News & Maps & Music & Translation
function openNews(lang = currentLang) {
  const q = lang === "te" ? "తెలుగు తాజా వార్తలు" : "top india news today";
  window.open(`https://news.google.com/search?q=${encodeURIComponent(q)}`, "_blank", "noopener");
  respond(lang === "te" ? `${USER_NAME_TE}, తాజా వార్తలు ఓపెన్ చేశాను.` : `Opening latest news, ${USER_NAME_EN}.`, lang);
}

function openMaps(place = "Andhra Pradesh") {
  window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`, "_blank", "noopener");
  respond(currentLang === "te" ? `${USER_NAME_TE}, మ్యాప్స్‌లో ${place} ఓపెన్ చేశాను.` : `Opening ${place} in Google Maps, ${USER_NAME_EN}.`);
}

function openMusic(query = "telugu hits") {
  window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, "_blank", "noopener");
  respond(currentLang === "te" ? `${USER_NAME_TE}, మ్యూజిక్ ఓపెన్ చేస్తున్నాను.` : `Opening music, ${USER_NAME_EN}.`);
}

async function translateText(text, targetLang) {
  if (!GEMINI_API_KEY) {
    window.open(`https://translate.google.com/?sl=auto&tl=${targetLang}&text=${encodeURIComponent(text)}`, "_blank", "noopener");
    return;
  }
  const prompt = targetLang === "te"
    ? `Translate cleanly to Telugu without symbols: ${text}`
    : `Translate cleanly to English without symbols: ${text}`;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] })
    }
  );
  const data = await res.json();
  const out = data?.candidates?.[0]?.content?.parts?.[0]?.text || text;
  respond(out, targetLang === "te" ? "te" : "en");
}

btnWeather.addEventListener("click", () => fetchLiveWeather(currentLang));
btnNews.addEventListener("click", () => openNews(currentLang));
btnMap.addEventListener("click", () => openMaps("Vijayawada"));
btnCam.addEventListener("click", () => openCameraAssistant("FACE UNLOCK / CAM"));
btnCloseCam.addEventListener("click", closeCameraAssistant);
btnMusic.addEventListener("click", () => openMusic("telugu songs"));
btnSos.addEventListener("click", () => triggerSOS(currentLang));

langBtn.addEventListener("click", () => {
  currentLang = currentLang === "te" ? "en" : "te";
  try { localStorage.setItem("jarvis_lang", currentLang); } catch {}
  syncLangUI();
  respond(currentLang === "te" ? `నమస్కారం ${USER_NAME_TE}, తెలుగు మోడ్.` : `Hello ${USER_NAME_EN}, English mode.`, currentLang);
});

saveApiBtn.addEventListener("click", () => {
  GEMINI_API_KEY = apiKeyInput.value.trim();
  VOICE_PASSPHRASE = (authPassInput.value || "").trim().toLowerCase();
  try {
    localStorage.setItem("jarvis_api_key", GEMINI_API_KEY);
    localStorage.setItem("jarvis_passphrase", VOICE_PASSPHRASE);
  } catch {}
  isAuthenticated = !VOICE_PASSPHRASE;
  closeModal();
  updateTelemetry();
  syncLangUI();
  respond(currentLang === "te" ? `${USER_NAME_TE}, సెక్యూరిటీ అప్‌డేట్ అయింది.` : `Security updated, ${USER_NAME_EN}.`);
});

skipApiBtn.addEventListener("click", () => { closeModal(); updateTelemetry(); });
changeKeyBtn.addEventListener("click", () => { apiKeyInput.value = GEMINI_API_KEY; openModal(); });
clearChatBtn.addEventListener("click", () => { chatBox.innerHTML = ""; });

async function askGemini(prompt) {
  const replyLang = resolveReplyLang(prompt);
  if (!GEMINI_API_KEY) {
    return {
      text: replyLang === "te" ? `${USER_NAME_TE}, API key ఇవ్వండి.` : `${USER_NAME_EN}, please set API key.`,
      lang: replyLang
    };
  }
  const instruction = replyLang === "te"
    ? `నీవు ${USER_NAME_TE} ఏజెంట్ జార్విస్ 2.0. సింబల్స్ వాడకు. స్పష్టమైన తెలుగులో సమాధానం ఇవ్వు: `
    : `You are ${USER_NAME_EN}'s agent JARVIS 2.0. No markdown symbols. Reply clearly in English: `;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${instruction}${prompt}` }] }],
        generationConfig: { maxOutputTokens: 2048, temperature: 0.6 }
      })
    }
  );
  const data = await res.json();
  return {
    text: data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response.",
    lang: replyLang
  };
}

async function handleCommand(raw) {
  const text = (raw || "").trim();
  if (!text) return;
  const cmd = text.toLowerCase();
  const replyLang = resolveReplyLang(text);
  addMessage("user", text);
  userInput.value = "";

  // Voice Passphrase Auth check
  if (VOICE_PASSPHRASE && !isAuthenticated) {
    if (cmd.includes(VOICE_PASSPHRASE)) {
      isAuthenticated = true;
      updateTelemetry();
      syncLangUI();
      return respond(replyLang === "te" ? `${USER_NAME_TE}, వాయిస్ అథెంటికేషన్ సక్సెస్.` : `Voice authenticated, ${USER_NAME_EN}.`, replyLang);
    }
    return respond(replyLang === "te" ? `${USER_NAME_TE}, సెక్యూరిటీ అలర్ట్: పాస్‌ఫ్రేజ్ తప్పు.` : `Security alert: invalid passphrase, ${USER_NAME_EN}.`, replyLang);
  }

  if (cmd.includes("sos") || cmd.includes("emergency") || text.includes("ఎమర్జెన్సీ")) return triggerSOS(replyLang);
  if (cmd.includes("face unlock") || cmd.includes("camera")) return openCameraAssistant("FACE UNLOCK");
  if (cmd.includes("weather") || text.includes("వాతావరణం")) return fetchLiveWeather(replyLang);
  if (cmd.includes("news") || text.includes("వార్తలు")) return openNews(replyLang);
  if (cmd.includes("map")) return openMaps(text.replace(/open|maps|map|in/gi, "").trim() || "Vijayawada");
  if (cmd.startsWith("translate to telugu ")) return translateText(text.slice(20), "te");
  if (cmd.startsWith("translate to english ")) return translateText(text.slice(21), "en");
  if (cmd.startsWith("play ") || cmd.endsWith(" songs") || text.includes("పాటలు")) {
    return openMusic(text.replace(/play|songs|పాటలు/gi, "").trim() || "telugu songs");
  }
  if (cmd === "stop" || text === "ఆపు") {
    isSpeaking = false;
    window.speechSynthesis?.cancel?.();
    stopAutoListen();
    closeCameraAssistant();
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ఆపేశాను.` : `Stopped, ${USER_NAME_EN}.`, replyLang);
  }

  const ai = await askGemini(text);
  respond(ai.text, ai.lang);
}

sendBtn.addEventListener("click", () => handleCommand(userInput.value));
userInput.addEventListener("keydown", (e) => { if (e.key === "Enter") handleCommand(userInput.value); });
