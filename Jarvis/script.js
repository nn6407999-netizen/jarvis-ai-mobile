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
const filePickerEl = document.getElementById("file-picker");

const statusAI = document.getElementById("status-ai");
const statusNet = document.getElementById("status-net");
const statusVoice = document.getElementById("status-voice");
const statusMem = document.getElementById("status-mem");

let currentLang = "te";
try { currentLang = localStorage.getItem("jarvis_lang") || "te"; } catch (e) {}

let GEMINI_API_KEY = "";
try { GEMINI_API_KEY = localStorage.getItem("jarvis_api_key") || ""; } catch (e) {}

let YOUTUBE_API_KEY = "";
try { YOUTUBE_API_KEY = localStorage.getItem("jarvis_yt_api_key") || ""; } catch (e) {}

let isListening = false;
let isSpeaking = false;
let autoListenEnabled = true;
let hasGreeted = false;
let restartTimer = null;
let lastDraftText = "";
let lastEmailTo = "";
let awaitingYouTubeQuery = false;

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

function isMathQuery(prompt) {
  return /[0-9]\s*[+\-*/÷×^=]|[÷×^]|calculate|solve|equation|fraction|percentage|లెక్క|గణితం|సమాధానం/i.test(prompt || "");
}

function normalizeMathExpression(expr) {
  return (expr || "")
    .replace(/÷/g, "/")
    .replace(/×/g, "*")
    .replace(/=\s*\??$/g, "")
    .replace(/[+\-*/^]\s*$/g, "")
    .trim();
}

function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function toFractionString(value, maxDen = 100000) {
  if (!Number.isFinite(value)) return null;
  if (Number.isInteger(value)) return `${value}`;
  const sign = value < 0 ? -1 : 1;
  const absVal = Math.abs(value);

  let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
  let b = absVal;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(b);
    const h = a * h1 + h2;
    const k = a * k1 + k2;
    if (k > maxDen) break;
    h2 = h1; h1 = h;
    k2 = k1; k1 = k;
    const diff = b - a;
    if (diff < 1e-12) break;
    b = 1 / diff;
  }
  if (k1 <= 1 || Math.abs(sign * (h1 / k1) - value) > 1e-9) return null;
  const g = gcd(h1, k1);
  return `${sign * (h1 / g)}/${k1 / g}`;
}

function evaluateMathSafe(rawPrompt) {
  const cleaned = normalizeMathExpression(rawPrompt);
  const candidateMatch = cleaned.match(/[0-9()+\-*/^.\s]+/);
  if (!candidateMatch) return null;

  let expr = candidateMatch[0].replace(/\s+/g, "");
  if (!/[0-9]/.test(expr) || !/[+\-*/^]/.test(expr)) return null;
  if (!/^[0-9()+\-*/^.]+$/.test(expr)) return null;

  const jsExpr = expr.replace(/\^/g, "**");
  try {
    const value = Function(`"use strict"; return (${jsExpr});`)();
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    const rounded = Number(value.toFixed(6));
    const fraction = toFractionString(value);
    const hasTrailingOp = /[+\-*/÷×^]\s*=?\s*\??$/.test((rawPrompt || "").trim());
    return {
      expression: expr,
      hasTrailingOp,
      decimal: Number.isInteger(rounded) ? `${rounded}` : `${rounded}`,
      exact: Number.isInteger(value) ? `${value}` : value.toFixed(8).replace(/0+$/, "").replace(/\.$/, ""),
      fraction
    };
  } catch {
    return null;
  }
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
      if (autoListenEnabled && !isSpeaking) scheduleRestart(400);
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

  const prefix = document.createElement("span");
  prefix.textContent = "JARVIS: ";
  div.appendChild(prefix);

  if (parts.length === 1) {
    div.appendChild(document.createTextNode(cleanText(raw)));
  } else {
    for (let i = 0; i < parts.length; i += 3) {
      const prose = cleanText(parts[i] || "");
      if (prose) div.appendChild(document.createTextNode(prose));
      const lang = parts[i + 1];
      const code = parts[i + 2];
      if (code !== undefined) appendCodeBlock(div, lang, code.trim());
    }
  }

  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function speak(text, replyLang = currentLang) {
  if (!("speechSynthesis" in window)) {
    scheduleRestart(400);
    return;
  }
  stopAutoListen();
  window.speechSynthesis.cancel();

  const noCode = String(text || "").replace(/```[\s\S]*?```/g, " Code block ready in output. ");
  const cleaned = cleanText(noCode);
  const spokenText = cleaned.length > 700 ? cleaned.slice(0, 700) : cleaned;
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
    ? `నమస్కారం ${USER_NAME_TE}, నేను మీ ఏజెంట్‌ను. ఏదైనా ఓపెన్ చేయమంటే చేస్తాను, పూర్తి సమాచారం మరియు కోడ్ ఇస్తాను.`
    : `Hello ${USER_NAME_EN}, I am your agent. Ready to open apps, give detailed answers, and write complete code.`;
  addMessage("jarvis", msg);
  speak(msg, currentLang);
}

window.addEventListener("load", () => setTimeout(greetAndListen, 300));

document.addEventListener("pointerdown", async () => {
  if (navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(t => t.stop());
    } catch {}
  }
  if (!hasGreeted) greetAndListen();
  else if (!isListening && !isSpeaking) startAutoListen();
}, { once: true });

filePickerEl.addEventListener("change", () => {
  const f = filePickerEl.files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  window.open(url, "_blank", "noopener");
  respond(`${USER_NAME_TE}, ${f.name} ఫైల్ ఓపెన్ చేశాను.`, "te");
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

async function openYouTubeDirect(query) {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) {
    const homeUrl = "https://www.youtube.com/";
    const opened = window.open(homeUrl, "_blank", "noopener");
    if (!opened) window.location.href = homeUrl;
    return { mode: "home", title: "YouTube" };
  }

  // If YouTube Data API key is configured, fetch first video and open watch URL directly
  if (YOUTUBE_API_KEY) {
    try {
      const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=1&q=${encodeURIComponent(cleanQuery)}&key=${encodeURIComponent(YOUTUBE_API_KEY)}`;
      const res = await fetch(apiUrl);
      const data = await res.json();
      const firstItem = data?.items?.[0];
      const videoId = firstItem?.id?.videoId;
      if (videoId) {
        const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&autoplay=1`;
        const opened = window.open(watchUrl, "_blank", "noopener");
        if (!opened) window.location.href = watchUrl;
        return { mode: "video", title: firstItem?.snippet?.title || cleanQuery };
      }
    } catch (e) {
      // Fallback to search results below
    }
  }

  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`;
  const opened = window.open(searchUrl, "_blank", "noopener");
  if (!opened) window.location.href = searchUrl;
  return { mode: "search", title: cleanQuery };
}

langBtn.addEventListener("click", () => {
  currentLang = currentLang === "te" ? "en" : "te";
  try { localStorage.setItem("jarvis_lang", currentLang); } catch {}
  syncLangUI();
  respond(currentLang === "te" ? `నమస్కారం ${USER_NAME_TE}, తెలుగు మేల్ వాయిస్ యాక్టివ్.` : `Hello ${USER_NAME_EN}, English male voice active.`, currentLang);
});

saveApiBtn.addEventListener("click", () => {
  const key = apiKeyInput.value.trim();
  if (!key) { alert("Please enter your Gemini API key."); return; }
  GEMINI_API_KEY = key;
  try { localStorage.setItem("jarvis_api_key", key); } catch {}
  closeModal();
  updateStatus();
  respond(currentLang === "te" ? `నమస్కారం ${USER_NAME_TE}, ఏపీఐ కీ సేవ్ అయింది.` : `Hello ${USER_NAME_EN}, API Key saved.`, currentLang);
});

skipApiBtn.addEventListener("click", () => {
  closeModal();
  updateStatus();
  respond(currentLang === "te" ? `${USER_NAME_TE}, ఆఫ్‌లైన్ స్కిల్స్ మోడ్.` : `${USER_NAME_EN}, offline skills mode.`, currentLang);
});

changeKeyBtn.addEventListener("click", () => { apiKeyInput.value = GEMINI_API_KEY; openModal(); });
clearChatBtn.addEventListener("click", () => { chatBox.innerHTML = ""; });

async function askGemini(prompt) {
  const replyLang = resolveReplyLang(prompt);
  const mathCalc = isMathQuery(prompt) ? evaluateMathSafe(prompt) : null;

  if (!GEMINI_API_KEY) {
    if (mathCalc) {
      const fracText = mathCalc.fraction ? ` (${mathCalc.fraction})` : "";
      return {
        text: replyLang === "te"
          ? `${USER_NAME_TE}, ${mathCalc.expression} సమాధానం ${mathCalc.decimal}${fracText}.`
          : `${USER_NAME_EN}, answer for ${mathCalc.expression} is ${mathCalc.decimal}${fracText}.`,
        lang: replyLang
      };
    }
    return {
      text: replyLang === "te"
        ? `${USER_NAME_TE}, దయచేసి CHANGE API KEY ద్వారా మీ Gemini API key ఇవ్వండి.`
        : `${USER_NAME_EN}, please set your API key using CHANGE API KEY.`,
      lang: replyLang
    };
  }
  try {
    coreStatus.textContent = replyLang === "te" ? "ఆలోచిస్తున్నాను..." : "THINKING...";
    const pLower = prompt.toLowerCase();
    const wantsCode = pLower.includes("code") || pLower.includes("script") || pLower.includes("create") || prompt.includes("కోడ్");

    const noMarkdownRule = wantsCode
      ? " Put code inside fenced code blocks (```language ... ```). Outside code blocks, do not use stars, hashes, or dashes. "
      : (replyLang === "te"
          ? " ఎటువంటి స్టార్, హ్యాష్, లేదా డ్యాష్ సింబల్స్ వాడకుండా సాదా తెలుగు టెక్స్ట్ మరియు అంకెలతో మాత్రమే సమాధానం ఇవ్వు. "
          : " Use plain text and numbers only. Do not use stars, hashes, or horizontal dashes. ");

    const verifiedMathNote = mathCalc
      ? (replyLang === "te"
          ? ` VERIFIED_MATH: Expression=${mathCalc.expression}, IncompleteTrailingOperator=${mathCalc.hasTrailingOp}, ExactDecimal=${mathCalc.exact}, Rounded=${mathCalc.decimal}, Fraction=${mathCalc.fraction || "N/A"}. చివరి సమాధానం తప్పనిసరిగా ఈ VERIFIED_MATH విలువతోనే ఉండాలి. `
          : ` VERIFIED_MATH: Expression=${mathCalc.expression}, IncompleteTrailingOperator=${mathCalc.hasTrailingOp}, ExactDecimal=${mathCalc.exact}, Rounded=${mathCalc.decimal}, Fraction=${mathCalc.fraction || "N/A"}. Final answer MUST match VERIFIED_MATH exactly. `)
      : "";

    const instruction = replyLang === "te"
      ? `నీవు ${USER_NAME_TE} యొక్క వ్యక్తిగత AI ఏజెంట్ జార్విస్. ఎప్పుడూ సర్/మేడమ్ అని పిలవకు, '${USER_NAME_TE}' అని మాత్రమే పిలువు. తప్పనిసరిగా పూర్తిగా తెలుగులో మాత్రమే సమాధానం ఇవ్వు.${noMarkdownRule}${verifiedMathNote}ప్రతి ప్రశ్నకు స్పష్టమైన దశలు మరియు ఉదాహరణలతో సమాధానం ఇవ్వు: `
      : `You are ${USER_NAME_EN}'s personal AI agent JARVIS. Never say sir/madam. Reply strictly in English.${noMarkdownRule}${verifiedMathNote}Give clear step-by-step answers with examples: `;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${instruction}${prompt}` }] }],
          generationConfig: { maxOutputTokens: 4096, temperature: mathCalc ? 0.1 : 0.7 }
        })
      }
    );
    const data = await res.json();
    syncLangUI();
    if (data.error) return { text: `API Error: ${data.error.message}`, lang: replyLang };
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || (replyLang === "te" ? "AI నుండి సమాధానం రాలేదు." : "No response from AI core.");
    return { text: reply, lang: replyLang };
  } catch (err) {
    syncLangUI();
    return { text: `Connection Error: ${err.message}`, lang: replyLang };
  }
}

async function handleCommand(raw) {
  const text = raw.trim();
  if (!text) return;
  const cmd = text.toLowerCase();
  const replyLang = resolveReplyLang(text);
  addMessage("user", text);
  userInput.value = "";

  // Save YouTube Data API key quickly via command: ytkey AIza...
  if (cmd.startsWith("ytkey ")) {
    const key = text.slice(6).trim();
    YOUTUBE_API_KEY = key;
    try { localStorage.setItem("jarvis_yt_api_key", key); } catch {}
    return respond(
      replyLang === "te"
        ? `${USER_NAME_TE}, యూట్యూబ్ API కీ సేవ్ చేశాను. ఇకపై నేరుగా మొదటి వీడియో ప్లే అవుతుంది.`
        : `YouTube API key saved, ${USER_NAME_EN}. I will now open the first matching video directly.`,
      replyLang
    );
  }

  if (["stop", "stop song", "stop music", "pause", "ఆపు", "పాట ఆపు"].includes(cmd)) {
    awaitingYouTubeQuery = false;
    isSpeaking = false;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    stopAutoListen();
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ఆపేశాను.` : `Stopped, ${USER_NAME_EN}.`, replyLang);
  }

  // Step 2: After "open youtube", next spoken/typed query plays first video (or opens search fallback)
  if (awaitingYouTubeQuery) {
    awaitingYouTubeQuery = false;
    const query = text.replace(/^(?:play|search|open|ప్లే|సెర్చ్|ఓపెన్)\s+/i, "").trim() || text;
    const ytRes = await openYouTubeDirect(query);
    return respond(
      replyLang === "te"
        ? (ytRes.mode === "video"
            ? `${USER_NAME_TE}, ${ytRes.title} వీడియోను నేరుగా ప్లే చేస్తున్నాను.`
            : `${USER_NAME_TE}, యూట్యూబ్‌లో ${ytRes.title} సెర్చ్ ఓపెన్ చేస్తున్నాను.`)
        : (ytRes.mode === "video"
            ? `Playing ${ytRes.title} directly on YouTube, ${USER_NAME_EN}.`
            : `Opening YouTube search for ${ytRes.title}, ${USER_NAME_EN}.`),
      replyLang
    );
  }

  // Step 1: "open youtube" alone
  if (cmd === "open youtube" || cmd === "youtube" || text === "యూట్యూబ్ ఓపెన్" || text === "ఓపెన్ యూట్యూబ్") {
    awaitingYouTubeQuery = true;
    await openYouTubeDirect("");
    return respond(
      replyLang === "te"
        ? `${USER_NAME_TE}, యూట్యూబ్ ఓపెన్ చేశాను. ఏ వీడియో లేదా పాట ప్లే చేయాలి?`
        : `YouTube opened, ${USER_NAME_EN}. Which video or song should I play?`,
      replyLang
    );
  }

  // One-shot YouTube song/video play
  const isMediaRequest =
    (cmd.includes("youtube") && (cmd.includes("play") || cmd.includes("search") || cmd.includes("song") || cmd.includes("songs") || cmd.includes("video"))) ||
    cmd.startsWith("play ") || cmd.endsWith(" songs") || cmd.endsWith(" song") ||
    text.includes("పాటలు") || text.includes("ప్లే చేయి");

  if (isMediaRequest) {
    awaitingYouTubeQuery = false;
    const query = text
      .replace(/open\s+youtube/gi, "").replace(/on\s+youtube/gi, "")
      .replace(/youtube/gi, "").replace(/యూట్యూబ్/g, "").replace(/ఓపెన్/g, "")
      .replace(/\b(play|search|video)\b/gi, "").replace(/ప్లే\s*చేయి|ప్లే|సెర్చ్/g, "").trim() || "telugu songs";

    const ytRes = await openYouTubeDirect(query);
    return respond(
      replyLang === "te"
        ? (ytRes.mode === "video"
            ? `${USER_NAME_TE}, ${ytRes.title} వీడియోను నేరుగా ప్లే చేస్తున్నాను.`
            : `${USER_NAME_TE}, యూట్యూబ్‌లో ${ytRes.title} సెర్చ్ ఓపెన్ చేస్తున్నాను.`)
        : (ytRes.mode === "video"
            ? `Playing ${ytRes.title} directly on YouTube, ${USER_NAME_EN}.`
            : `Opening YouTube search for ${ytRes.title}, ${USER_NAME_EN}.`),
      replyLang
    );
  }

  const typeMatch = text.match(/^(?:type|write|టైప్\s*చేయి|రాయి)\s+(.+)$/i);
  if (typeMatch) {
    lastDraftText = typeMatch[1].trim();
    try { await navigator.clipboard.writeText(lastDraftText); } catch {}
    return respond(replyLang === "te" ? `${USER_NAME_TE}, టెక్స్ట్ కాపీ చేశాను: ${lastDraftText}` : `Copied text, ${USER_NAME_EN}: ${lastDraftText}`, replyLang);
  }

  if (cmd.includes("email") || cmd.includes("mail") || text.includes("మెయిల్") || text.includes("ఈమెయిల్")) {
    const toMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (toMatch) lastEmailTo = toMatch[0];
    const bodyMatch = text.match(/(?:body|message|saying|అని)\s+(.+)$/i);
    if (bodyMatch) lastDraftText = bodyMatch[1].trim();
    if (cmd.includes("send") || text.includes("పంపు") || text.includes("సెండ్")) {
      window.location.href = `mailto:${encodeURIComponent(lastEmailTo)}?subject=${encodeURIComponent("Message from Naresh")}&body=${encodeURIComponent(lastDraftText)}`;
      return respond(replyLang === "te" ? `${USER_NAME_TE}, ఈమెయిల్ యాప్ ఓపెన్ చేశాను.` : `Opening mail app, ${USER_NAME_EN}.`, replyLang);
    }
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ఈమెయిల్ డ్రాఫ్ట్ సేవ్ చేశాను.` : `Saved email draft, ${USER_NAME_EN}.`, replyLang);
  }

  if (cmd.includes("open file") || cmd.includes("files") || text.includes("ఫైల్")) {
    filePickerEl.click();
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ఫైల్ సెలెక్టర్ ఓపెన్ చేశాను.` : `Opening file picker, ${USER_NAME_EN}.`, replyLang);
  }

  if (cmd.startsWith("open ") || text.includes("ఓపెన్")) {
    const resApp = openMobileApp(text);
    if (resApp) return respond(resApp, replyLang);
  }

  if (["hi", "hello", "hlo", "hey", "నమస్కారం", "హలో", "హాయ్"].includes(cmd)) {
    return respond(replyLang === "te" ? `నమస్కారం ${USER_NAME_TE}! చెప్పండి, ఏం చేయమంటారు?` : `Hello ${USER_NAME_EN}! How can I help?`, replyLang);
  }
  if (cmd.includes("time") || text.includes("సమయం")) {
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ఇప్పుడు సమయం ${new Date().toLocaleTimeString("te-IN")}.` : `${USER_NAME_EN}, current time is ${new Date().toLocaleTimeString("en-IN")}.`, replyLang);
  }
  if (cmd.includes("date") || cmd.includes("day") || text.includes("తేదీ")) {
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ఈరోజు ${new Date().toLocaleDateString("te-IN")}.` : `${USER_NAME_EN}, today is ${new Date().toDateString()}.`, replyLang);
  }
  if (cmd.startsWith("remember ")) {
    const note = text.slice(9).trim();
    const notes = JSON.parse(localStorage.getItem("jarvis_notes") || "[]");
    notes.push(note);
    localStorage.setItem("jarvis_notes", JSON.stringify(notes));
    updateStatus();
    return respond(replyLang === "te" ? `${USER_NAME_TE}, సేవ్ చేశాను: ${note}` : `Saved, ${USER_NAME_EN}: ${note}`, replyLang);
  }
  if (cmd.includes("my notes") || cmd.includes("memory")) {
    const notes = JSON.parse(localStorage.getItem("jarvis_notes") || "[]");
    return respond(notes.length ? notes.join("; ") : (replyLang === "te" ? "మెమరీ ఖాళీగా ఉంది." : "Memory is empty."), replyLang);
  }
  if (cmd.startsWith("calculate ")) {
    const calc = evaluateMathSafe(cmd.replace("calculate ", ""));
    if (calc) {
      const fracText = calc.fraction ? ` (${calc.fraction})` : "";
      return respond(replyLang === "te" ? `${USER_NAME_TE}, సమాధానం ${calc.decimal}${fracText}.` : `${USER_NAME_EN}, answer is ${calc.decimal}${fracText}.`, replyLang);
    }
    return respond("Invalid math expression.", replyLang);
  }
  if (cmd.startsWith("search ")) {
    window.open(`https://www.google.com/search?q=${encodeURIComponent(text.slice(7).trim())}`, "_blank", "noopener");
    return respond(replyLang === "te" ? `${USER_NAME_TE}, సెర్చ్ ఓపెన్ చేశాను.` : `Opening search, ${USER_NAME_EN}.`, replyLang);
  }
  if (cmd.includes("battery") && navigator.getBattery) {
    const b = await navigator.getBattery();
    const p = Math.round(b.level * 100);
    return respond(replyLang === "te" ? `${USER_NAME_TE}, బ్యాటరీ ${p}% ఉంది.` : `${USER_NAME_EN}, battery is ${p}%.`, replyLang);
  }
  if (cmd.startsWith("timer ")) {
    const sec = parseInt(cmd.match(/\d+/)?.[0] || "10", 10);
    setTimeout(() => respond(replyLang === "te" ? `${USER_NAME_TE}, ${sec} సెకన్ల టైమర్ పూర్తయింది!` : `${USER_NAME_EN}, timer done!`, replyLang), sec * 1000);
    return respond(replyLang === "te" ? `${sec} సెకన్ల టైమర్ సెట్ చేశాను.` : `Timer set for ${sec}s.`, replyLang);
  }
  if (cmd.includes("joke") || text.includes("జోక్")) {
    return respond(replyLang === "te" ? "ప్రోగ్రామర్లకు డార్క్ మోడ్ ఎందుకు ఇష్టం? ఎందుకంటే లైట్ బగ్స్ ని ఆకర్షిస్తుంది." : "Why do programmers prefer dark mode? Light attracts bugs.", replyLang);
  }
  if (cmd.includes("motivate")) {
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ప్రతిరోజూ కష్టపడండి, విజయం తప్పకుండా వస్తుంది.` : `Keep building, ${USER_NAME_EN}.`, replyLang);
  }
  if (cmd === "help" || cmd === "skills") {
    return respond(replyLang === "te" ? `${USER_NAME_TE}, ytkey [key], open youtube, play [song], open [app], open file, type [text], email [addr] send, time, date, remember, calculate, battery, timer.` : `${USER_NAME_EN}, ytkey [key], open youtube, play [song], open [app], open file, type [text], email [addr] send, time, date, remember, calculate, battery, timer.`, replyLang);
  }

  const aiResult = await askGemini(text);
  respond(aiResult.text, aiResult.lang);
}

sendBtn.addEventListener("click", () => handleCommand(userInput.value));
userInput.addEventListener("keydown", (e) => { if (e.key === "Enter") handleCommand(userInput.value); });
