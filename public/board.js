// Cold Case Hotline case board: browser calling (Twilio Voice JS SDK) + live SSE board.

const $ = (id) => document.getElementById(id);
const els = {
  people: $("people"), evidence: $("evidence"), transcript: $("transcript"), strings: $("strings"),
  cork: document.querySelector(".cork"), closed: $("closed"), rank: $("rank"),
  detective: $("detective"), clock: $("clock"), strikes: $("strikes"), evidenceCount: $("evidenceCount"),
  callBtn: $("callBtn"), callLabel: $("callLabel"), muteBtn: $("muteBtn"), callHint: $("callHint"),
  phoneNumber: $("phoneNumber"), phoneBlock: $("phoneBlock"), codeForm: $("codeForm"), codeInput: $("codeInput"),
  liveDot: $("liveDot"), toast: $("toast"), caseNo: $("caseNo"), caseTitle: $("caseTitle"),
};

const state = {
  config: null,
  device: null,
  call: null,
  events: null,
  lines: new Map(), // lineId -> { li, saidEl, speaker }
  shownClues: new Set(),
  lastState: null,
  callStartedAt: 0,
  clockTimer: null,
  speakingTimer: null,
};

// ── Identity: suspects remember this browser between calls ───────────────
function identity() {
  let id = localStorage.getItem("cch.identity");
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    id = "det_" + Array.from(bytes, (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
    localStorage.setItem("cch.identity", id);
  }
  return id;
}

// ── Rendering ────────────────────────────────────────────────────────────
function renderPeople(characters, activeSpeaker) {
  els.people.replaceChildren(
    ...characters.map((c) => {
      const li = document.createElement("li");
      li.className = "person" + (c.id === activeSpeaker ? " on-line" : "") + (c.cracked ? " cracked" : "");
      li.dataset.id = c.id;

      const portrait = document.createElement("div");
      portrait.className = "portrait";
      const initial = document.createElement("span");
      initial.className = "initial";
      initial.textContent = c.name.split(" ").map((w) => w[0]).join("").replace(".", "");
      portrait.append(initial);

      const info = document.createElement("div");
      const name = document.createElement("div");
      name.className = "person-name";
      name.textContent = c.name;
      const role = document.createElement("div");
      role.className = "person-role";
      role.textContent = c.role;
      info.append(name, role);

      if (c.isSuspect) {
        const bar = document.createElement("div");
        bar.className = "composure";
        const fill = document.createElement("i");
        fill.style.width = `${Math.round((c.composure ?? 1) * 100)}%`;
        bar.append(fill);
        const label = document.createElement("div");
        label.className = "composure-label";
        label.textContent = c.cracked ? "Cracked" : (c.composure ?? 1) > 0.66 ? "Composed" : (c.composure ?? 1) > 0.33 ? "Rattled" : "Cornered";
        info.append(bar, label);
      }

      const tag = document.createElement("span");
      tag.className = "on-line-tag";
      tag.innerHTML = '<span class="eq"><i></i><i></i><i></i></span> On the line';
      li.append(portrait, info, tag);
      return li;
    }),
  );
}

function renderEvidence(s) {
  const holderLabel = (h) => (h === "records" ? "Records" : (s.characters.find((c) => c.id === h)?.name ?? h));
  const rot = (id) => (([...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 7) - 3) * 0.7;

  const cards = s.clues.map((clue) => {
    const div = document.createElement("article");
    div.className = "clue card-paper" + (clue.holder !== "records" ? " from-person" : "");
    div.style.setProperty("--rot", `${rot(clue.id)}deg`);
    if (!state.shownClues.has(clue.id) && state.shownClues.size > 0) div.classList.add("fresh");
    if (state.shownClues.has(clue.id)) div.style.animation = "none";
    const tag = document.createElement("span");
    tag.className = "clue-tag";
    tag.textContent = holderLabel(clue.holder);
    const h = document.createElement("h3");
    h.textContent = clue.title;
    const p = document.createElement("p");
    p.style.margin = "0";
    p.textContent = clue.summary;
    div.append(tag, h, p);
    return div;
  });
  const remaining = Math.max(0, s.totalClues - s.clues.length);
  for (let i = 0; i < remaining; i++) {
    const div = document.createElement("article");
    div.className = "clue locked";
    div.style.setProperty("--rot", `${((i % 5) - 2) * 0.8}deg`);
    div.innerHTML = '<div><div class="q">?</div>Not yet uncovered</div>';
    cards.push(div);
  }
  els.evidence.replaceChildren(...cards);
  for (const c of s.clues) state.shownClues.add(c.id);
  els.cork.classList.toggle("has-evidence", s.clues.length > 1);
  requestAnimationFrame(drawStrings);
  setTimeout(drawStrings, 600);
}

/** Red string between the pins of discovered evidence, in discovery order. */
function drawStrings() {
  const pins = [...els.evidence.querySelectorAll(".clue:not(.locked)")];
  const box = els.cork.getBoundingClientRect();
  const pts = pins.map((el) => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2 - box.left + els.cork.scrollLeft, r.top + 14 - box.top + els.cork.scrollTop];
  });
  const paths = [];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1];
    const [x2, y2] = pts[i];
    const sag = 18 + Math.abs(x2 - x1) * 0.08;
    paths.push(`<path d="M${x1},${y1} Q${(x1 + x2) / 2},${Math.max(y1, y2) + sag} ${x2},${y2}"/>`);
  }
  els.strings.innerHTML = paths.join("");
}
window.addEventListener("resize", drawStrings);

function renderState(s) {
  state.lastState = s;
  els.caseNo.textContent = `CASE ${s.caseNumber}`;
  els.caseTitle.textContent = s.caseTitle;
  els.detective.textContent = s.detectiveName ?? "—";
  els.strikes.textContent = "✗".repeat(s.strikes) + "○".repeat(Math.max(0, s.maxStrikes - s.strikes));
  els.evidenceCount.textContent = `${s.clues.length} / ${s.totalClues}`;
  renderPeople(s.characters, s.activeSpeaker);
  renderEvidence(s);
  if (s.solved) {
    els.rank.textContent = s.rank ?? "Detective";
    els.closed.classList.remove("hidden");
  } else {
    els.closed.classList.add("hidden");
  }
}

function addLine({ lineId, speaker, speakerName, text }) {
  els.transcript.querySelector(".empty")?.remove();
  const li = document.createElement("li");
  li.className = "line" + (speaker === "caller" ? " caller" : "");
  li.dataset.speaker = speaker;
  const who = document.createElement("div");
  who.className = "who";
  who.textContent = speaker === "caller" ? `You${speakerName && speakerName !== "Detective" ? ` (${speakerName})` : ""}` : speakerName;
  const said = document.createElement("div");
  said.className = "said";
  said.textContent = text;
  li.append(who, said);
  els.transcript.append(li);
  state.lines.set(lineId, { li, said, speaker });
  scrollTranscript();
  if (speaker !== "caller") markSpeaking(speaker);
}

function appendToLine(lineId, text) {
  const line = state.lines.get(lineId);
  if (!line) return;
  line.said.textContent += text;
  scrollTranscript();
  markSpeaking(line.speaker);
}

function systemLine(text) {
  els.transcript.querySelector(".empty")?.remove();
  const li = document.createElement("li");
  li.className = "line system";
  li.textContent = text;
  els.transcript.append(li);
  scrollTranscript();
}

function scrollTranscript() {
  els.transcript.scrollTop = els.transcript.scrollHeight;
}

/** Equalizer animation on whoever is talking, for a moment after each chunk. */
function markSpeaking(id) {
  document.querySelectorAll(".person.speaking").forEach((el) => el.classList.remove("speaking"));
  document.querySelector(`.person[data-id="${id}"]`)?.classList.add("speaking");
  clearTimeout(state.speakingTimer);
  state.speakingTimer = setTimeout(() => {
    document.querySelectorAll(".person.speaking").forEach((el) => el.classList.remove("speaking"));
  }, 1600);
}

function toast(html, ms = 3200) {
  els.toast.innerHTML = html;
  els.toast.classList.remove("hidden");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => els.toast.classList.add("hidden"), ms);
}

function startClock() {
  state.callStartedAt = Date.now();
  clearInterval(state.clockTimer);
  state.clockTimer = setInterval(() => {
    const s = Math.floor((Date.now() - state.callStartedAt) / 1000);
    els.clock.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }, 500);
}
function stopClock() {
  clearInterval(state.clockTimer);
}

// ── Live feed ────────────────────────────────────────────────────────────
function subscribe(query) {
  state.events?.close();
  state.lines.clear();
  els.transcript.replaceChildren();
  const es = new EventSource(`/api/board/events?${query}`);
  state.events = es;
  es.onmessage = (msg) => {
    const e = JSON.parse(msg.data);
    switch (e.type) {
      case "state": renderState(e.state); break;
      case "line": addLine(e); break;
      case "line_delta": appendToLine(e.lineId, e.text); break;
      case "interrupted": state.lines.get(e.lineId)?.li.classList.add("interrupted"); break;
      case "clue": toast(`<b>Evidence pinned:</b> ${escapeHtml(e.title)}`); break;
      case "call":
        els.liveDot.classList.toggle("on", e.status === "live");
        if (e.status === "live") { systemLine("Line connected"); if (!state.call) startClock(); }
        else { systemLine("Line disconnected"); if (!state.call) stopClock(); }
        break;
    }
  };
  es.onerror = () => {
    if (es.readyState === EventSource.CLOSED) toast("Lost the board connection. Reload the page.");
  };
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ── Browser calling ──────────────────────────────────────────────────────
async function startCall() {
  els.callBtn.disabled = true;
  els.callLabel.textContent = "Connecting…";
  try {
    const res = await fetch("/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identity: identity() }),
    });
    if (!res.ok) throw new Error((await res.json()).error ?? "Could not get a line.");
    const { token } = await res.json();

    state.device?.destroy();
    state.device = new Twilio.Device(token, { codecPreferences: ["opus", "pcmu"], logLevel: "error" });

    const boardId = crypto.randomUUID();
    subscribe(`boardId=${boardId}`);
    const call = await state.device.connect({ params: { boardId } });
    state.call = call;

    call.on("accept", () => {
      els.callBtn.disabled = false;
      els.callBtn.classList.add("live");
      els.callLabel.textContent = "Hang up";
      els.muteBtn.classList.remove("hidden");
      els.callHint.textContent = "Talk naturally. You can interrupt anyone.";
      startClock();
    });
    call.on("disconnect", endCallUi);
    call.on("cancel", endCallUi);
    call.on("error", (err) => { toast(`Call error: ${escapeHtml(err.message ?? String(err))}`); endCallUi(); });
  } catch (err) {
    toast(escapeHtml(err.message ?? String(err)));
    endCallUi();
  }
}

function endCallUi() {
  state.call = null;
  els.callBtn.disabled = !state.config?.browserCalling;
  els.callBtn.classList.remove("live");
  els.callLabel.textContent = "Call again";
  els.muteBtn.classList.add("hidden");
  els.muteBtn.textContent = "Mute";
  els.callHint.textContent = "Your progress is saved. The suspects will remember you.";
  stopClock();
}

els.callBtn.addEventListener("click", () => {
  if (state.call) state.call.disconnect();
  else startCall();
});
els.muteBtn.addEventListener("click", () => {
  if (!state.call) return;
  const muted = !state.call.isMuted();
  state.call.mute(muted);
  els.muteBtn.textContent = muted ? "Unmute" : "Mute";
});

els.codeForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const code = els.codeInput.value.trim();
  if (!/^\d{4}$/.test(code)) return toast("Case codes are four digits.");
  subscribe(`code=${code}`);
  toast(`Watching case <b>${code}</b>`);
});

// ── #demo: replays a scripted game on the board (no call, no credits) ────
// Handy for checking the design and recording b-roll. Open /#demo
async function runDemo(cfg) {
  const chars = (active, comp = {}, cracked = []) =>
    cfg.characters.map((c) => ({ ...c, composure: comp[c.id] ?? 1, cracked: cracked.includes(c.id) }));
  const base = { caseNumber: cfg.caseNumber, caseTitle: cfg.caseTitle, caseCode: "4172", detectiveName: "Priya", strikes: 0, maxStrikes: 3, solved: false, closedUnsolved: false, rank: null, totalClues: cfg.totalClues };
  const C = {
    T1: { id: "T1", title: "Toxicology report", holder: "records", summary: "Digoxin (a heart medication) found in Victor's glass, not in the bottle." },
    R3: { id: "R3", title: "Bar inventory ledger", holder: "records", summary: "Fourteen bottles of '96 Bellamy Reserve unaccounted for." },
    L1: { id: "L1", title: "Leo's champagne racket", holder: "leo", summary: "Leo was selling the vintage on the side. The bottle he took up was already open." },
    L2: { id: "L2", title: "Leo's sighting", holder: "leo", summary: "At 11:50 Leo saw Dr. Elena Marsh on the service stairs with her medical bag." },
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let id = 1;
  const say = async (speaker, speakerName, text) => {
    const words = text.split(" ");
    const lineId = id++;
    addLine({ lineId, speaker, speakerName, text: words[0] });
    for (const w of words.slice(1)) { await wait(speaker === "caller" ? 40 : 110); appendToLine(lineId, " " + w); }
    await wait(500);
  };
  els.transcript.replaceChildren();
  els.liveDot.classList.add("on");
  startClock();
  renderState({ ...base, activeSpeaker: "dispatcher", characters: chars("dispatcher"), clues: [C.T1] });
  await say("dispatcher", "Sam Reyes", "Detective Priya. Back on the Harrow House file? Where do you want to start?");
  await say("caller", "Priya", "Pull the bar's inventory for me.");
  renderState({ ...base, activeSpeaker: "dispatcher", characters: chars("dispatcher", { leo: 0.67 }), clues: [C.T1, C.R3] });
  toast("<b>Evidence pinned:</b> Bar inventory ledger");
  await say("dispatcher", "Sam Reyes", "Fourteen bottles of the good stuff, gone. Want me to put you through to the bartender?");
  await say("caller", "Priya", "Yes. Get me Leo.");
  renderState({ ...base, activeSpeaker: "leo", characters: chars("leo", { leo: 0.67 }), clues: [C.T1, C.R3] });
  await say("leo", "Leo Vance", "Leo's Last Call, best tacos in Port Bellamy. Oh. It's the detective.");
  await say("caller", "Priya", "Fourteen bottles, Leo. Where did they go?");
  renderState({ ...base, activeSpeaker: "leo", characters: chars("leo", { leo: 0.33 }, ["leo"]), clues: [C.T1, C.R3, C.L1] });
  toast("<b>Evidence pinned:</b> Leo's champagne racket");
  await say("leo", "Leo Vance", "Look, look, look. Okay. I sold a few. The bottle I took up was already open. But I didn't kill anybody.");
  await say("caller", "Priya", "Then who else was on those stairs?");
  renderState({ ...base, activeSpeaker: "leo", characters: chars("leo", { leo: 0, elena: 0.6 }, ["leo"]), clues: [C.T1, C.R3, C.L1, C.L2] });
  toast("<b>Evidence pinned:</b> Leo's sighting");
  await say("leo", "Leo Vance", "Dr. Marsh. Ten to midnight, going up, with that black bag of hers. I figured somebody was sick.");
  await wait(1200);
  renderState({ ...base, activeSpeaker: "dispatcher", characters: chars("dispatcher", { leo: 0, elena: 0, margaret: 0.5 }, ["leo", "elena"]), clues: [C.T1, C.R3, C.L1, C.L2], solved: true, rank: "Inspector" });
}

// ── Boot ─────────────────────────────────────────────────────────────────
(async function boot() {
  const cfg = await (await fetch("/api/config")).json();
  state.config = cfg;
  els.caseNo.textContent = `CASE ${cfg.caseNumber}`;
  els.caseTitle.textContent = cfg.caseTitle;
  renderPeople(cfg.characters.map((c) => ({ ...c, composure: 1, cracked: false })), null);
  renderEvidence({ clues: [], totalClues: cfg.totalClues, characters: cfg.characters });
  els.evidenceCount.textContent = `0 / ${cfg.totalClues}`;

  if (cfg.phoneNumber) {
    els.phoneNumber.textContent = cfg.phoneNumber.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3");
    els.phoneNumber.href = `tel:${cfg.phoneNumber}`;
  } else {
    els.phoneBlock.classList.add("hidden");
  }
  if (cfg.browserCalling && window.Twilio?.Device) {
    els.callBtn.disabled = false;
  } else {
    els.callHint.textContent = "Browser calling isn't configured. Dial the number instead.";
  }
  if (location.hash === "#demo") runDemo(cfg);
})();
