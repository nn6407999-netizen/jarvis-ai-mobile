:root {
  --bg: #020804;
  --panel: #041208;
  --green: #00ff66;
  --green-dim: #00aa44;
  --green-glow: rgba(0, 255, 102, 0.55);
  --red: #ff3b3b;
  --text: #b8ffcf;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  font-family: "Courier New", Courier, monospace;
}

body {
  background: var(--bg);
  color: var(--text);
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 12px;
}

.jarvis-container {
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

header {
  text-align: center;
}

.title {
  color: var(--green);
  font-size: 2rem;
  letter-spacing: 8px;
  text-shadow: 0 0 12px var(--green-glow), 0 0 24px var(--green-glow);
}

.subtitle {
  color: var(--green-dim);
  font-size: 0.72rem;
  letter-spacing: 4px;
  margin-top: 2px;
}

/* Core Ring */
.core-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.core-ring.outer {
  width: 160px;
  height: 160px;
  border-radius: 50%;
  border: 3px solid var(--green);
  box-shadow: 0 0 20px var(--green-glow), inset 0 0 20px var(--green-glow);
  display: flex;
  justify-content: center;
  align-items: center;
  animation: pulse 2.5s infinite ease-in-out;
}

.core-ring.middle {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  border: 2px dashed var(--green-dim);
  display: flex;
  justify-content: center;
  align-items: center;
  animation: spin 8s linear infinite;
}

.core-dot {
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--green), #006629);
  box-shadow: 0 0 25px var(--green);
}

.core-ring.listening {
  box-shadow: 0 0 38px #00ff88, inset 0 0 30px #00ff88;
  transform: scale(1.06);
}

.core-label {
  color: var(--green-dim);
  font-size: 0.85rem;
  letter-spacing: 4px;
}

@keyframes pulse {
  0%, 100% { box-shadow: 0 0 18px var(--green-glow), inset 0 0 14px var(--green-glow); }
  50% { box-shadow: 0 0 34px var(--green), inset 0 0 26px var(--green); }
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* Status Box */
.status-box {
  background: var(--panel);
  border: 1px solid var(--green-dim);
  padding: 12px 14px;
  box-shadow: inset 0 0 12px rgba(0, 255, 102, 0.12);
}

.status-box h3 {
  color: var(--green);
  font-size: 0.9rem;
  letter-spacing: 2px;
  margin-bottom: 8px;
}

.status-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.8rem;
  padding: 3px 0;
  color: #7ee8a3;
}

.status-ok { color: var(--green); }
.status-locked { color: var(--red); }

/* Chat Box */
.chat-box {
  background: #010502;
  border: 1px solid var(--green-dim);
  height: 190px;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 0.82rem;
}

.msg {
  line-height: 1.4;
  word-wrap: break-word;
}

.msg.user { color: #d8ffe5; text-align: right; }
.msg.jarvis { color: var(--green); text-align: left; }

/* Input Bar */
.input-bar {
  display: flex;
  gap: 8px;
}

#user-input {
  flex: 1;
  background: #010502;
  border: 1px solid var(--green-dim);
  color: var(--green);
  padding: 10px;
  font-size: 0.9rem;
  outline: none;
}

#user-input::placeholder {
  color: #3f7a55;
}

#send-btn, #mic-btn {
  background: var(--green);
  color: #011006;
  border: none;
  font-weight: bold;
  padding: 10px 14px;
  cursor: pointer;
  letter-spacing: 1px;
  box-shadow: 0 0 10px var(--green-glow);
}

#mic-btn {
  background: var(--panel);
  color: var(--green);
  border: 1px solid var(--green);
}

.footer-tools {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.footer-tools button {
  flex: 1;
  background: transparent;
  border: 1px solid #1b4d2e;
  color: #5ea879;
  padding: 6px;
  font-size: 0.7rem;
  cursor: pointer;
}

/* API Modal */
.modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.92);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 999;
  padding: 16px;
}

.modal.hidden { display: none; }

.modal-box {
  background: var(--panel);
  border: 1px solid var(--green);
  box-shadow: 0 0 24px var(--green-glow);
  padding: 20px;
  width: 100%;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: center;
}

.modal-box h2 {
  color: var(--green);
  font-size: 1rem;
  letter-spacing: 2px;
}

.modal-box p {
  font-size: 0.78rem;
  color: #8ee0ab;
}

#api-key-input {
  background: #010502;
  border: 1px solid var(--green);
  color: var(--green);
  padding: 10px;
  outline: none;
}

.modal-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.modal-actions button {
  background: var(--green);
  color: #011006;
  border: none;
  padding: 10px;
  font-weight: bold;
  cursor: pointer;
}

.modal-actions button.secondary {
  background: transparent;
  color: var(--green);
  border: 1px solid var(--green-dim);
}
