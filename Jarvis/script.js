const GEMINI_MODEL = "gemini-3.5-flash-lite";
const USER_NAME_EN = "Naresh";
const USER_NAME_TE = "నరేష్";

const apiModal = document.getElementById("api-modal");
const apiKeyInput = document.getElementById("api-key-input");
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

const emailToEl = document.getElementById("email-to");
const emailSubjectEl = document.getElementById("email-subject");
const draftTextEl = document.getElementById("draft-text");
const copyDraftBtn = document.getElementById("copy-draft-btn");
const sendEmailBtn = document.getElementById("send-email-btn");
const pickFileBtn = document.getElementById("pick-file-btn");
const filePickerEl = document.getElementById("file-picker");

const statusAI = document.getElementById("status-ai");
const statusNet = document.getElementById("status-net");
const statusVoice = document.getElementById("status-voice");
const statusMem = document.getElementById("status-mem");

let currentLang = "te";
try { currentLang = localStorage.getItem("jarvis_lang") || "te"; } catch (e) {}

let GEMINI_API_KEY = "";
try { GEMINI_API_KEY = localStorage.getItem("jarvis_api_key") || ""; } catch (e) {}

let isListening = false;
let isSpeaking = false;
let autoListenEnabled = true;
let hasGreeted = false;
let restartTimer = null;

function cleanText(text) {
  return (text || "")
    .replace(/[`]/g, "")
    .replace(/\x2a+/g, "")
    .replace(/\x23+/g, "")
    .replace(/\x2d{3,}/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function syncLangUI() {
  langBtn.textContent = currentLang === "te" ? "LANG: TE" : "LANG: EN";
  langBtn.classList.toggle("active-lang", currentLang === "te");
  coreStatus.textContent = isListening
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

function updateStatus() {
  statusAI.textContent = GEMINI_API_KEY ? "● ONLINE" : "● NO KEY";
  statusAI.className = GEMINI_API_KEY ? "status-ok" : "status-locked";
  statusNet.textContent = navigator.onLine ? "● ONLINE" : "● OFFLINE";
  statusNet.className = navigator.onLine ? "status-ok" : "status-locked";
  statusVoice.textContent = ("speechSynthesis" in window) ? "● MALE" : "● LOCKED";
  let notes = [];
  try { notes = JSON.parse(localStorage.getItem("jarvis_notes") || "[]"); } catch (e) {}
  statusMem.textContent = notes.length ? `● ${notes.length} NOTES` : "● EMPTY";
}

if (GEMINI_API_KEY) closeModal();
syncLangUI();
updateStatus();

function pickMaleVoice(langPrefix) {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const maleHints = ["male", "ravi", "prabhu", "vallabh", "david", "mark", "rishi", "george", "daniel", "guy"];
  const femaleHints = ["female", "heera", "shruti", "zira", "samantha", "aria", "google telugu"];

  const langVoices = voices.filter(v => (v.lang || "").toLowerCase().startsWith(langPrefix));
  const pool = langVoices.length ? langVoices : voices;

  const explicitMale = pool.find(v => {
    const n = (v.name || "").toLowerCase();
    return maleHints.some(h => n.includes(h)) && !femaleHints.some(f => n.includes(f));
  });
  if (explicitMale) return explicitMale;

  const nonFemale = pool.find(v => {
    const n = (v.name || "").toLowerCase();
    return !femaleHints.some(f => n.includes(f));
  });
  return nonFemale || pool[0] || null;
}

if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    const v = pickMaleVoice(currentLang === "te" ? "te" : "en");
    if (v && voiceNameEl) voiceNameEl.textContent = `MALE: ${v.name.slice(0, 14)}`;
  };
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

function stopAutoListen() {
  clearTimeout(restartTimer);
  if (recognition && isListening) {
    try { recognition.stop(); } catch (e) {}
  }
  isListening = false;
  coreRing.classList.remove("listening");
  syncLangUI();
}

function startAutoListen() {
  if (!autoListenEnabled || isSpeaking) return;
  if (!SpeechRecognition) return;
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
      if (autoListenEnabled && !isSpeaking) {
        scheduleRestart(400);
      }
    };
  }

  try {
    recognition.lang = currentLang === "te" ? "te-IN" : "en-IN";
    recognition.start();
  } catch (e) {
    scheduleRestart(900);
  }
}

function scheduleRestart(delay = 600) {
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (autoListenEnabled && !isSpeaking && !isListening) {
      startAutoListen();
    }
  }, delay);
}

function addMessage(sender, text) {
  const div = document.createElement("div");
  div.className = `msg ${sender}`;
  const finalOutput = sender === "jarvis" ? cleanText(text) : text;
  div.textContent = sender === "user" ? `${USER_NAME_EN.toUpperCase()}: ${finalOutput}` : `JARVIS: ${finalOutput}`;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function speak(text) {
  if (!("speechSynthesis" in window)) {
    scheduleRestart(400);
    return;
  }
  stopAutoListen();
  window.speechSynthesis.cancel();

  const cleaned = cleanText(text);
  const spokenText = cleaned.length > 700 ? cleaned.slice(0, 700) : cleaned;
  const utter = new SpeechSynthesisUtterance(spokenText);

  const langPrefix = currentLang === "te" ? "te" : "en";
  const maleVoice = pickMaleVoice(langPrefix);
  if (maleVoice) {
    utter.voice = maleVoice;
    if (voiceNameEl) voiceNameEl.textContent = `MALE: ${maleVoice.name.slice(0, 14)}`;
  }
  utter.lang = currentLang === "te" ? "te-IN" : "en-IN";
  utter.rate = 0.98;
  utter.pitch = 0.72;
  isSpeaking = true;

  utter.onend = () => {
    isSpeaking = false;
    scheduleRestart(350);
  };
  utter.onerror = () => {
    isSpeaking = false;
    scheduleRestart(500);
  };

  window.speechSynthesis.speak(utter);
}

function respond(text) {
  addMessage("jarvis", text);
  speak(text);
}

function greetAndListen() {
  if (hasGreeted) return;
  hasGreeted = true;
  const msg = currentLang === "te"
    ? `నమస్కారం ${USER_NAME_TE}, నేను మీ ఏజెంట్‌ను. ఏదైనా ఓపెన్ చేయమంటే చేస్తాను, ప్రశ్నలకు పూర్తి సమాచారం ఇస్తాను.`
    : `Hello ${USER_NAME_EN}, I am your agent. Ready to open apps, draft emails, and give detailed answers.`;
  addMessage("jarvis", msg);
  speak(msg);
}

window.addEventListener("load", () => {
  setTimeout(greetAndListen, 300);
});

document.addEventListener("pointerdown", async () => {
  if (navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(t => t.stop());
    } catch (e) {}
  }
  if (!hasGreeted) {
    greetAndListen();
  } else if (!isListening && !isSpeaking) {
    startAutoListen();
  }
}, { once: true });

async function copyText(val) {
  try {
    await navigator.clipboard.writeText(val);
    return true;
  } catch {
    return false;
  }
}

function launchEmailClient() {
  const to = encodeURIComponent((emailToEl.value || "").trim());
  const subject = encodeURIComponent((emailSubjectEl.value || "Message from Naresh").trim());
  const body = encodeURIComponent((draftTextEl.value || "").trim());
  window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
}

copyDraftBtn.addEventListener("click", async () => {
  const ok = await copyText(draftTextEl.value || "");
  respond(ok ? `${USER_NAME_TE}, టెక్స్ట్ కాపీ అయింది.` : `${USER_NAME_TE}, కాపీ చేయలేకపోయాను.`);
});

sendEmailBtn.addEventListener("click", () => {
  launchEmailClient();
  respond(`${USER_NAME_TE}, ఈమెయిల్ యాప్ ఓపెన్ చేశాను.`);
});

pickFileBtn.addEventListener("click", () => filePickerEl.click());
filePickerEl.addEventListener("change", () => {
  const f = filePickerEl.files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  window.open(url, "_blank", "noopener");
  respond(`${USER_NAME_TE}, ${f.name} ఫైల్ ఓపెన్ చేశాను.`);
});

function openMobileApp(target) {
  const t = (target || "").toLowerCase();
  const isAndroid = /android/i.test(navigator.userAgent);

  const map = {
    whatsapp: { pkg: "com.whatsapp", web: "https://wa.me/" },
    youtube: { pkg: "com.google.android.youtube", web: "https://www.youtube.com/" },
    instagram: { pkg: "com.instagram.android", web: "https://www.instagram.com/" },
    maps: { pkg: "com.google.android.apps.maps", web: "https://maps.google.com/" },
    gmail: { pkg: "com.google.android.gm", web: "mailto:" },
    camera: { pkg: "com.android.camera2", web: "https://www.google.com/" },
    settings: { pkg: "com.android.settings", web: "https://www.google.com/" },
    phone: { pkg: "com.android.dialer", web: "tel:" },
    dialer: { pkg: "com.android.dialer", web: "tel:" },
    files: { pkg: "com.android.documentsui", web: "https://drive.google.com/" },
    chrome: { pkg: "com.android.chrome", web: "https://www.google.com/" }
  };

  for (const key of Object.keys(map)) {
    if (t.includes(key)) {
      const { pkg, web } = map[key];
      if (isAndroid && web.startsWith("https://")) {
        const fallback = encodeURIComponent(web);
        window.location.href = `intent://#Intent;package=${pkg};S.browser_fallback_url=${fallback};end`;
      } else {
        window.open(web, "_blank", "noopener");
      }
      return currentLang === "te" ? `${USER_NAME_TE}, ${key} ఓపెన్ చేస్తున్నాను.` : `Opening ${key}, ${USER_NAME_EN}.`;
    }
  }
  return null;
}

function openYouTubeDirect(query) {
  const cleanQuery = (query || "telugu songs").trim();
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`;
  const opened = window.open(url, "_blank", "noopener");
  if (!opened) window.location.href = url;
}

langBtn.addEventListener("click", () => {
  currentLang = currentLang === "te" ? "en" : "te";
  try { localStorage.setItem("jarvis_lang", currentLang); } catch (e) {}
  syncLangUI();
  respond(
    currentLang === "te"
      ? `నమస్కారం ${USER_NAME_TE}, ఇప్పుడు నేను తెలుగు మేల్ వాయిస్‌లో మాట్లాడుతాను.`
      : `Hello ${USER_NAME_EN}, switched to English male voice mode.`
  );
});

saveApiBtn.addEventListener("click", () => {
  const key = apiKeyInput.value.trim();
  if (!key) { alert("Please enter your Gemini API key."); return; }
  GEMINI_API_KEY = key;
  try { localStorage.setItem("jarvis_api_key", key); } catch (e) {}
  closeModal();
  updateStatus();
  respond(currentLang === "te" ? `నమస్కారం ${USER_NAME_TE}, ఏపీఐ కీ సేవ్ అయింది.` : `Hello ${USER_NAME_EN}, API Key saved.`);
});

skipApiBtn.addEventListener("click", () => {
  closeModal();
  updateStatus();
  respond(currentLang === "te" ? `${USER_NAME_TE}, ఆఫ్‌లైన్ స్కిల్స్ మోడ్‌లో రన్ అవుతోంది.` : `${USER_NAME_EN}, running in local skills mode.`);
});

changeKeyBtn.addEventListener("click", () => { apiKeyInput.value = GEMINI_API_KEY; openModal(); });
clearChatBtn.addEventListener("click", () => { chatBox.innerHTML = ""; });

async function askGemini(prompt) {
  if (!GEMINI_API_KEY) {
    return currentLang === "te"
      ? `${USER_NAME_TE}, దయచేసి CHANGE API KEY ద్వారా మీ Gemini API key ఇవ్వండి.`
      : `${USER_NAME_EN}, please set your API key using CHANGE API KEY.`;
  }
  try {
    coreStatus.textContent = currentLang === "te" ? "ఆలోచిస్తున్నాను..." : "THINKING...";

    const noMarkdownRule = currentLang === "te"
      ? " ఎటువంటి స్టార్, హ్యాష్, లేదా డ్యాష్ సింబల్స్ వాడకుండా సాదా తెలుగు టెక్స్ట్ మరియు నంబర్లతో మాత్రమే సమాధానం ఇవ్వు. "
      : " Use plain text and numbers only. Do not use stars, hashes, or horizontal dashes. ";

    const instruction = currentLang === "te"
      ? `నీవు ${USER_NAME_TE} యొక్క వ్యక్తిగత AI ఏజెంట్ జార్విస్. ఎప్పుడూ సర్/మేడమ్ అని పిలవకు, '${USER_NAME_TE}' అని మాత్రమే పిలువు.${noMarkdownRule}ప్రతి ప్రశ్నకు పూర్తి వివరాలు, ముఖ్య అంశాలు, దశలు మరియు ఉదాహరణలతో వివరంగా సమాధానం ఇవ్వు: `
      : `You are ${USER_NAME_EN}'s personal AI agent JARVIS. Never say sir/madam; always address him as ${USER_NAME_EN}.${noMarkdownRule}Give thorough, detailed answers with key points, steps, and examples: `;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${instruction}${prompt}` }] }],
          generationConfig: { maxOutputTokens: 1800, temperature: 0.7 }
        })
      }
    );
    const data = await res.json();
    syncLangUI();
    if (data.error) return `API Error: ${data.error.message}`;
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || (currentLang === "te" ? "AI నుండి సమాధానం రాలేదు." : "No response from AI core.");
  } catch (err) {
    syncLangUI();
    return `Connection Error: ${err.message}`;
  }
}

async function handleCommand(raw) {
  const text = raw.trim();
  if (!text) return;
  const cmd = text.toLowerCase();
  addMessage("user", text);
  userInput.value = "";

  if (["stop", "stop song", "stop music", "pause", "ఆపు", "పాట ఆపు"].includes(cmd)) {
    isSpeaking = false;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    stopAutoListen();
    return respond(currentLang === "te" ? `${USER_NAME_TE}, ఆపేశాను.` : `Stopped, ${USER_NAME_EN}.`);
  }

  // Type / write text into draft box & copy
  const typeMatch = text.match(/^(?:type|write|టైప్\s*చేయి|రాయి)\s+(.+)$/i);
  if (typeMatch) {
    const content = typeMatch[1].trim();
    draftTextEl.value = content;
    await copyText(content);
    return respond(currentLang === "te" ? `${USER_NAME_TE}, డ్రాఫ్ట్‌లో టైప్ చేసి కాపీ చేశాను.` : `Typed and copied to draft, ${USER_NAME_EN}.`);
  }

  // Email composition & send
  if (cmd.includes("email") || cmd.includes("mail") || text.includes("మెయిల్") || text.includes("ఈమెయిల్")) {
    const toMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (toMatch) emailToEl.value = toMatch[0];
    const bodyMatch = text.match(/(?:body|message|saying|అని)\s+(.+)$/i);
    if (bodyMatch) draftTextEl.value = bodyMatch[1].trim();
    if (cmd.includes("send") || text.includes("పంపు") || text.includes("సెండ్")) {
      launchEmailClient();
      return respond(currentLang === "te" ? `${USER_NAME_TE}, ఈమెయిల్ రెడీ చేసి ఓపెన్ చేశాను.` : `Prepared and opened email, ${USER_NAME_EN}.`);
    }
    return respond(currentLang === "te" ? `${USER_NAME_TE}, ఈమెయిల్ ఫీల్డ్స్ అప్‌డేట్ చేశాను.` : `Updated email fields, ${USER_NAME_EN}.`);
  }

  // File picker
  if (cmd.includes("open file") || cmd.includes("files") || text.includes("ఫైల్")) {
    filePickerEl.click();
    return respond(currentLang === "te" ? `${USER_NAME_TE}, ఫైల్ సెలెక్టర్ ఓపెన్ చేశాను.` : `Opening file picker, ${USER_NAME_EN}.`);
  }

  // Direct YouTube songs/hero
  const isMediaRequest =
    (cmd.includes("youtube") && (cmd.includes("play") || cmd.includes("song") || cmd.includes("songs"))) ||
    cmd.startsWith("play ") ||
    cmd.endsWith(" songs") ||
    cmd.endsWith(" song") ||
    text.includes("పాటలు") ||
    text.includes("ప్లే చేయి");

  if (isMediaRequest) {
    let query = text
      .replace(/open\s+youtube/gi, "")
      .replace(/on\s+youtube/gi, "")
      .replace(/youtube/gi, "")
      .replace(/యూట్యూబ్/g, "")
      .replace(/ఓపెన్/g, "")
      .replace(/\bplay\b/gi, "")
      .replace(/ప్లే\s*చేయి|ప్లే/g, "")
      .trim();
    if (!query) query = "telugu songs";
    openYouTubeDirect(query);
    return respond(currentLang === "te" ? `${USER_NAME_TE}, యూట్యూబ్‌లో ${query} ఓపెన్ చేస్తున్నాను.` : `Opening ${query} in YouTube, ${USER_NAME_EN}.`);
  }

  // Any app open command
  if (cmd.startsWith("open ") || text.includes("ఓపెన్")) {
    const resApp = openMobileApp(text);
    if (resApp) return respond(resApp);
  }

  if (["hi", "hello", "hlo", "hey", "నమస్కారం", "హలో", "హాయ్"].includes(cmd)) {
    return respond(currentLang === "te" ? `నమస్కారం ${USER_NAME_TE}! చెప్పండి, ఏం చేయమంటారు?` : `Hello ${USER_NAME_EN}! How can I help?`);
  }
  if (cmd.includes("time") || text.includes("సమయం")) {
    return respond(currentLang === "te" ? `${USER_NAME_TE}, ఇప్పుడు సమయం ${new Date().toLocaleTimeString("te-IN")}.` : `${USER_NAME_EN}, current time is ${new Date().toLocaleTimeString("en-IN")}.`);
  }
  if (cmd.includes("date") || cmd.includes("day") || text.includes("తేదీ")) {
    return respond(currentLang === "te" ? `${USER_NAME_TE}, ఈరోజు ${new Date().toLocaleDateString("te-IN")}.` : `${USER_NAME_EN}, today is ${new Date().toDateString()}.`);
  }
  if (cmd.startsWith("remember ")) {
    const note = text.slice(9).trim();
    const notes = JSON.parse(localStorage.getItem("jarvis_notes") || "[]");
    notes.push(note);
    localStorage.setItem("jarvis_notes", JSON.stringify(notes));
    updateStatus();
    return respond(currentLang === "te" ? `${USER_NAME_TE}, సేవ్ చేశాను: ${note}` : `Saved, ${USER_NAME_EN}: ${note}`);
  }
  if (cmd.includes("my notes") || cmd.includes("memory")) {
    const notes = JSON.parse(localStorage.getItem("jarvis_notes") || "[]");
    return respond(notes.length ? notes.join("; ") : (currentLang === "te" ? "మెమరీ ఖాళీగా ఉంది." : "Memory is empty."));
  }
  if (cmd.startsWith("calculate ")) {
    try {
      const expr = cmd.replace("calculate ", "").replace(/[^0-9+\-*/(). ]/g, "");
      const ans = Function(`"use strict"; return (${expr})`)();
      return respond(currentLang === "te" ? `${USER_NAME_TE}, సమాధానం ${ans}.` : `${USER_NAME_EN}, answer is ${ans}.`);
    } catch { return respond("Invalid math expression."); }
  }
  if (cmd.startsWith("search ")) {
    window.open(`https://www.google.com/search?q=${encodeURIComponent(text.slice(7).trim())}`, "_blank", "noopener");
    return respond(currentLang === "te" ? `${USER_NAME_TE}, సెర్చ్ ఓపెన్ చేశాను.` : `Opening search, ${USER_NAME_EN}.`);
  }
  if (cmd.includes("battery") && navigator.getBattery) {
    const b = await navigator.getBattery();
    const p = Math.round(b.level * 100);
    return respond(currentLang === "te" ? `${USER_NAME_TE}, బ్యాటరీ ${p}% ఉంది.` : `${USER_NAME_EN}, battery is ${p}%.`);
  }
  if (cmd.startsWith("timer ")) {
    const sec = parseInt(cmd.match(/\d+/)?.[0] || "10", 10);
    setTimeout(() => respond(currentLang === "te" ? `${USER_NAME_TE}, ${sec} సెకన్ల టైమర్ పూర్తయింది!` : `${USER_NAME_EN}, timer done!`), sec * 1000);
    return respond(currentLang === "te" ? `${sec} సెకన్ల టైమర్ సెట్ చేశాను.` : `Timer set for ${sec}s.`);
  }
  if (cmd.includes("joke") || text.includes("జోక్")) {
    return respond(currentLang === "te" ? "ప్రోగ్రామర్లకు డార్క్ మోడ్ ఎందుకు ఇష్టం? ఎందుకంటే లైట్ బగ్స్ ని ఆకర్షిస్తుంది." : "Why do programmers prefer dark mode? Light attracts bugs.");
  }
  if (cmd.includes("motivate")) {
    return respond(currentLang === "te" ? `${USER_NAME_TE}, ప్రతిరోజూ కష్టపడండి, విజయం తప్పకుండా వస్తుంది.` : `Keep building, ${USER_NAME_EN}.`);
  }
  if (cmd === "help" || cmd === "skills") {
    return respond(currentLang === "te" ? `${USER_NAME_TE}, open [app], open file, type [text], email [addr] send, play [song], time, date, remember, calculate, battery, timer.` : `${USER_NAME_EN}, open [app], open file, type [text], email [addr] send, play [song], time, date, remember, calculate, battery, timer.`);
  }

  respond(await askGemini(text));
}

sendBtn.addEventListener("click", () => handleCommand(userInput.value));
userInput.addEventListener("keydown", (e) => { if (e.key === "Enter") handleCommand(userInput.value); });
