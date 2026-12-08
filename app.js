"use strict";

const REPO = "https://github.com/JamieNathaniel97/conference-finder";
const MINE_KEY = "cf-mine-v1";     // personal statuses, ratings, notes
const PREF_KEY = "cf-prefs-v1";    // remembered filters
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const TIER_LABEL = { flagship: "Flagship", solid: "Solid", niche: "Niche", avoid: "Avoid" };
const TIER_INFO = {
  flagship: "Major society meetings and top specialist meetings",
  solid: "Established and worthwhile",
  niche: "Specialist, small or trade shows",
  avoid: "Predatory or poor value (hidden by default)"
};
const DEFAULT_TIERS = ["flagship", "solid", "niche"];
// Progress stages for conferences on My list, in order. Each has its own colour (styles.css).
const STAGES = [
  ["abstract", "Abstract submitted"],
  ["accepted", "Abstract accepted"],
  ["registered", "Registered"],
  ["travel", "Travel booked"],
  ["attended", "Attended"],
];

const $ = s => document.querySelector(s);
let DATA = null;
let mine = load(MINE_KEY, {});
// Older versions used a single status dropdown; convert it to My list + progress ticks.
for (const m of Object.values(mine)) {
  if (!("status" in m)) continue;
  if (["interested", "submitted", "registered", "attended"].includes(m.status)) {
    m.onList = true;
    m.stages = m.stages || {};
    if (m.status === "submitted") m.stages.abstract = true;
    if (m.status === "registered") m.stages.registered = true;
    if (m.status === "attended") m.stages.attended = true;
  }
  delete m.status;
}
localStorage.setItem(MINE_KEY, JSON.stringify(mine));
const state = Object.assign({
  view: "all", q: "", cats: null, regions: null, tiers: null, from: "", to: "", sort: "date", past: false
}, load(PREF_KEY, {}));
state.q = "";
state.expanded = new Set();  // which topic groups are open on the filters screen (not saved)
delete state.tier;  // replaced by the tiers checkboxes

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveMine() { localStorage.setItem(MINE_KEY, JSON.stringify(mine)); }
// Sets don't survive JSON, so they are stored as lists.
function savePrefs() {
  const { q, cats, regions, tiers, expanded, pinned, catsList, regionsList, tiersList, knownCats, pinnedList, ...rest } = state;
  localStorage.setItem(PREF_KEY, JSON.stringify({
    ...rest, catsList: [...cats], regionsList: [...regions], tiersList: [...tiers], pinnedList: [...pinned],
    knownCats: Object.keys(DATA.categories)
  }));
}
function entry(id) { return mine[id] || (mine[id] = {}); }

const today = new Date().toISOString().slice(0, 10);

function fmtDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
function fmtRange(a, b) {
  if (!b || a === b) return fmtDate(a);
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  if (ya === yb && ma === mb) return `${da}–${db} ${MONTHS[ma - 1]} ${ya}`;
  if (ya === yb) return `${da} ${MONTHS[ma - 1]} – ${db} ${MONTHS[mb - 1]} ${ya}`;
  return `${fmtDate(a)} – ${fmtDate(b)}`;
}
function daysUntil(iso) {
  return Math.round((new Date(iso) - new Date(today)) / 86400000);
}
function avoidMatch(c) {
  const hay = `${c.organiser} ${c.url}`.toLowerCase();
  return DATA.avoidOrganisers.find(o => o.match.some(m => hay.includes(m)));
}
// The deadline to show: your own if you've entered one, otherwise the listed one.
function deadlineOf(c) { return (mine[c.id] && mine[c.id].deadline) || c.deadline || null; }

/* ---------- filtering ---------- */
function visible() {
  const q = state.q.trim().toLowerCase();
  let list = DATA.conferences.filter(c => {
    const m = mine[c.id] || {};
    if (state.view !== "all") {
      // My list and Deadlines are separate from the filters: everything you've added shows.
      if (!m.onList) return false;
      if (state.view === "deadlines" && m.stages && m.stages.attended) return false;
    } else {
      if (!state.past && (c.end || c.start) < today) return false;
      if (!c.categories.some(k => state.cats.has(k))) return false;
      if (DATA.regions.includes(c.region) && !state.regions.has(c.region)) return false;  // location TBA always shows
      if (!state.tiers.has(c.tier)) return false;
      if (state.from && c.start.slice(0, 7) < state.from) return false;
      if (state.to && c.start.slice(0, 7) > state.to) return false;
    }
    if (q) {
      const hay = [c.name, c.themes, c.city, c.country, c.organiser, m.notes || ""].join(" ").toLowerCase();
      if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
    }
    return true;
  });

  if (state.view === "deadlines") {
    list.sort((a, b) => (deadlineOf(a) || "9999").localeCompare(deadlineOf(b) || "9999") || a.start.localeCompare(b.start));
  } else if (state.sort === "deadline") {
    list.sort((a, b) => (deadlineOf(a) || "9999").localeCompare(deadlineOf(b) || "9999") || a.start.localeCompare(b.start));
  } else if (state.sort === "tier") {
    const rank = { flagship: 0, solid: 1, niche: 2, avoid: 3 };
    list.sort((a, b) => rank[a.tier] - rank[b.tier] || a.start.localeCompare(b.start));
  } else if (state.sort === "name") {
    list.sort((a, b) => a.name.localeCompare(b.name));
  } else if (state.sort === "rating") {
    list.sort((a, b) => ((mine[b.id] || {}).rating || 0) - ((mine[a.id] || {}).rating || 0) || a.start.localeCompare(b.start));
  } else {
    list.sort((a, b) => a.start.localeCompare(b.start));
  }
  return list;
}

/* ---------- rendering ---------- */
function render() {
  const list = visible();
  const box = $("#list");
  box.innerHTML = "";
  const n = list.length;
  const viewWord = { all: "conferences", mine: "on your list", deadlines: "you're planning to submit to" }[state.view];
  $("#summary").textContent = state.view === "all" ? `${n} ${n === 1 ? "conference" : viewWord}` : `${n} ${viewWord}`;

  if (!n) {
    const msg = {
      all: "No conferences match these filters.",
      mine: "Nothing on your list yet. Tap \u201cAdd to My List\u201d on any conference to track it here.",
      deadlines: "Add conferences to My List to see their deadlines here. You can add your own deadline date in Notes."
    }[state.view];
    box.innerHTML = `<div class="empty">${msg}</div>`;
  }
  for (const c of list) box.appendChild(card(c));
  updateMineCount();

  const tiersDefault = state.tiers.size === DEFAULT_TIERS.length && DEFAULT_TIERS.every(t => state.tiers.has(t));
  const active = (state.cats.size < Object.keys(DATA.categories).length) + (state.regions.size < DATA.regions.length) +
    !tiersDefault + !!state.from + !!state.to + state.past;
  $("#filterCount").textContent = active || "";
  $("#openFilters").title = active ? `${active} filter${active > 1 ? "s" : ""} active` : "No filters active";
  $("#applyFilters").textContent = n === 1 ? "Show 1 conference" : `Show ${n} conferences`;
}

function card(c) {
  const el = $("#cardTpl").content.firstElementChild.cloneNode(true);
  const m = mine[c.id] || {};
  if ((c.end || c.start) < today) el.classList.add("past");

  const a = el.querySelector(".name");
  a.textContent = c.name; a.href = c.url;

  const badges = el.querySelector(".badges");
  badges.innerHTML = `<span class="badge ${c.tier}" title="Reputation tier">${TIER_LABEL[c.tier]}</span>` +
    (c.status === "provisional" ? `<span class="badge prov" title="Dates or venue not yet confirmed">Provisional</span>` : "") +
    (c.status === "expected" ? `<span class="badge prov" title="Recurring series; next edition not yet announced">Expected</span>` : "");

  const bad = avoidMatch(c);
  if (bad || c.tier === "avoid") {
    const w = el.querySelector(".warn");
    w.hidden = false;
    w.textContent = "⚠ Likely predatory. " + (bad ? `${bad.name}: ${bad.reason}` : "Flagged as not worth attending.");
  }

  el.querySelector(".meta").textContent =
    `${c.approx || fmtRange(c.start, c.end)} · ` +
    (c.city === "TBA" ? "Location TBA" : `${c.city}, ${c.country}`) + ` · ${c.format}` + (c.dateNote ? ` (${c.dateNote})` : "");
  el.querySelector(".themes").textContent = c.themes;

  const dl = deadlineOf(c);
  let dlText = c.deadlineNote || "TBA";
  let soon = false;
  if (dl) {
    const d = daysUntil(dl);
    dlText = fmtDate(dl) + (d >= 0 ? ` (${d} days)` : " (passed)") + (m.deadline ? " · your date" : "");
    soon = d >= 0 && d <= 30;
  }
  const credibility = [c.rank, c.society && "society-run", c.indexed && "indexed proceedings"].filter(Boolean).join(", ") || "independent / commercial";
  el.querySelector(".facts").innerHTML = "";
  const facts = [["Price", c.price], ["Deadline", dlText, soon], ["Organiser", c.organiser], ["Credibility", credibility]];
  for (const [k, v, hot] of facts) {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v; if (hot) dd.className = "soon";
    el.querySelector(".facts").append(dt, dd);
  }

  // Show the first few topic tags; big multi-discipline meetings can have 15+.
  const tagBox = el.querySelector(".tags");
  const tagHtml = k => `<span class="tag">${DATA.categories[k] || k}</span>`;
  const MAX_TAGS = 5;
  tagBox.innerHTML = c.categories.slice(0, MAX_TAGS).map(tagHtml).join("");
  if (c.categories.length > MAX_TAGS) {
    const more = document.createElement("button");
    more.className = "tag more";
    more.textContent = `+${c.categories.length - MAX_TAGS} more`;
    more.onclick = () => { tagBox.innerHTML = c.categories.map(tagHtml).join(""); };
    tagBox.appendChild(more);
  }

  // My list button: "Add to My List" on the All tab, "Remove from My List" on My list / Deadlines.
  const listBtn = el.querySelector(".listBtn");
  const drawListBtn = () => {
    const on = !!entry(c.id).onList;
    listBtn.classList.toggle("added", on && state.view === "all");
    listBtn.classList.toggle("remove", state.view !== "all");
    listBtn.textContent = state.view !== "all" ? "Remove from My List" : on ? "\u2713 On My List" : "+ Add to My List";
    listBtn.title = on && state.view === "all" ? "Tap to remove from My List" : "";
  };
  listBtn.onclick = () => {
    const e = entry(c.id);
    e.onList = !e.onList;  // progress ticks are kept, so re-adding restores them
    saveMine(); updateMineCount();
    if (state.view !== "all") render(); else drawListBtn();
  };
  drawListBtn();

  // Progress ticks, shown beside the card on My list and Deadlines.
  if (state.view !== "all" && m.onList) {
    const aside = el.querySelector(".progress");
    aside.hidden = false;
    // Ribbons on the card for the first four stages; a big stamp for Attended.
    const ribbons = document.createElement("div");
    ribbons.className = "ribbons";
    const stamp = document.createElement("div");
    stamp.className = "stamp";
    stamp.innerHTML = "<span>Attended</span>";
    el.append(ribbons, stamp);
    const paint = () => {
      const s = entry(c.id).stages || {};
      const on = STAGES.slice(0, 4).filter(([k]) => s[k]);
      ribbons.innerHTML = on.map(([k, label]) => `<div class="ribbon" data-s="${k}" title="${label}"></div>`).join("");
      if (on.length) { el.dataset.ribbons = on.length; el.style.setProperty("--nrib", on.length); }
      else { delete el.dataset.ribbons; el.style.removeProperty("--nrib"); }
      stamp.hidden = !s.attended;
    };
    for (const [key, label] of STAGES) {
      const lab = document.createElement("label");
      lab.className = "stage"; lab.dataset.s = key;
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !!(m.stages && m.stages[key]);
      lab.classList.toggle("on", box.checked);
      box.onchange = () => {
        const e = entry(c.id);
        e.stages = e.stages || {};
        e.stages[key] = box.checked;
        lab.classList.toggle("on", box.checked);
        saveMine(); paint();
      };
      const t = document.createElement("span"); t.textContent = label;
      lab.append(box, t);
      aside.appendChild(lab);
    }
    paint();
  }

  const stars = el.querySelector(".stars");
  const drawStars = () => {
    stars.innerHTML = "";
    for (let i = 1; i <= 5; i++) {
      const b = document.createElement("button");
      b.textContent = "★"; b.title = `${i} star${i > 1 ? "s" : ""}`;
      b.setAttribute("aria-label", b.title);
      if ((entry(c.id).rating || 0) >= i) b.classList.add("on");
      b.onclick = () => { const e = entry(c.id); e.rating = e.rating === i ? 0 : i; saveMine(); drawStars(); };
      stars.appendChild(b);
    }
  };
  drawStars();

  const notesBtn = el.querySelector(".notesBtn");
  const notes = el.querySelector(".notes");
  const dlWrap = document.createElement("label");
  dlWrap.className = "muted"; dlWrap.hidden = true;
  dlWrap.innerHTML = `My abstract deadline: <input type="date">`;
  const dlInput = dlWrap.querySelector("input");
  dlInput.value = m.deadline || "";
  dlInput.onchange = () => { entry(c.id).deadline = dlInput.value; saveMine(); render(); };
  notes.after(dlWrap);
  notes.value = m.notes || "";
  if (m.notes) notesBtn.textContent = "Notes ✎";
  notesBtn.onclick = () => { notes.hidden = !notes.hidden; dlWrap.hidden = notes.hidden; if (!notes.hidden) notes.focus(); };
  notes.oninput = () => { entry(c.id).notes = notes.value; saveMine(); };
  return el;
}

function updateMineCount() {
  const n = Object.values(mine).filter(m => m.onList).length;
  $("#mineCount").textContent = n ? `(${n})` : "";
}

/* ---------- filters screen ---------- */
function buildChecks(container, items, set, label, sub) {
  container.innerHTML = "";
  for (const key of items) {
    const lab = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox"; box.checked = set.has(key);
    box.onchange = () => { box.checked ? set.add(key) : set.delete(key); savePrefs(); render(); };
    const text = document.createElement("span");
    text.textContent = label(key);
    if (sub) { const s = document.createElement("span"); s.className = "sub"; s.textContent = sub(key); text.appendChild(s); }
    lab.append(box, text);
    container.appendChild(lab);
  }
}
// How many upcoming conferences carry any of these topic keys (shown next to each group).
function countFor(keys) {
  return DATA.conferences.filter(c => c.tier !== "avoid" && (state.past || (c.end || c.start) >= today) &&
    c.categories.some(k => keys.includes(k))).length;
}
// A checkbox that is ticked when all of `keys` are selected, half-ticked when some are.
function masterBox(set, keys) {
  const box = document.createElement("input");
  box.type = "checkbox";
  const n = keys.filter(k => set.has(k)).length;
  box.checked = n === keys.length && n > 0;
  box.indeterminate = n > 0 && n < keys.length;
  return box;
}
function buildGroups() {
  const box = $("#cats");
  box.innerHTML = "";
  // Pinned groups first, then the rest; both alphabetical (DATA.groups is already sorted).
  const ordered = [...DATA.groups.filter(g => state.pinned.has(g.id)), ...DATA.groups.filter(g => !state.pinned.has(g.id))];
  for (const g of ordered) {
    const keys = Object.keys(g.categories);
    const wrap = document.createElement("div");
    wrap.className = "group";
    const head = document.createElement("div");
    head.className = "grouphead";
    const lab = document.createElement("label");
    const master = masterBox(state.cats, keys);
    master.onchange = () => {
      keys.forEach(k => master.checked ? state.cats.add(k) : state.cats.delete(k));
      syncControls(); savePrefs(); render();
    };
    const name = document.createElement("span");
    name.textContent = g.name;
    lab.append(master, name);
    const open = state.expanded.has(g.id);
    const exp = document.createElement("button");
    exp.className = "expand";
    exp.setAttribute("aria-expanded", open);
    exp.setAttribute("aria-label", `${open ? "Hide" : "Show"} ${g.name} subtopics`);
    exp.innerHTML = `<span>${countFor(keys)}</span><span class="chev">▸</span>`;
    exp.onclick = () => { open ? state.expanded.delete(g.id) : state.expanded.add(g.id); buildGroups(); };
    const isPinned = state.pinned.has(g.id);
    const pin = document.createElement("button");
    pin.className = "pin" + (isPinned ? " on" : "");
    pin.setAttribute("aria-pressed", isPinned);
    pin.setAttribute("aria-label", `${isPinned ? "Unpin" : "Pin"} ${g.name}`);
    pin.title = isPinned ? "Unpin" : "Pin to top";
    pin.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z" fill="${isPinned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    pin.onclick = () => { isPinned ? state.pinned.delete(g.id) : state.pinned.add(g.id); savePrefs(); buildGroups(); };
    if (isPinned) wrap.classList.add("pinned");
    head.append(lab, pin, exp);
    wrap.appendChild(head);
    if (open) {
      const subs = document.createElement("div");
      subs.className = "checks subs";
      buildChecks(subs, keys, state.cats, k => g.categories[k]);
      subs.querySelectorAll("input").forEach(i => i.addEventListener("change", buildGroups));
      wrap.appendChild(subs);
    }
    box.appendChild(wrap);
  }
}
function buildRegions() {
  const box = $("#regions");
  buildChecks(box, DATA.regions, state.regions, r => r);
  box.querySelectorAll("input").forEach(i => i.addEventListener("change", buildRegions));
  const lab = document.createElement("label");
  lab.className = "all";
  const master = masterBox(state.regions, DATA.regions);
  master.onchange = () => { state.regions = new Set(master.checked ? DATA.regions : []); buildRegions(); savePrefs(); render(); };
  const t = document.createElement("span"); t.textContent = "All regions";
  lab.append(master, t);
  box.prepend(lab);
}
function syncControls() {
  buildGroups();
  buildRegions();
  buildChecks($("#tiers"), Object.keys(TIER_LABEL), state.tiers, t => TIER_LABEL[t], t => TIER_INFO[t]);
  $("#from").value = state.from; $("#to").value = state.to;
  $("#sort").value = state.sort; $("#past").checked = state.past;
  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.view === state.view));
  // The Deadlines tab is always ordered by deadline.
  $("#sort").disabled = state.view === "deadlines";
  $("#sort").title = state.view === "deadlines" ? "The Deadlines tab is always sorted by deadline" : "";
}
function resetFilters() {
  state.cats = new Set(Object.keys(DATA.categories));
  state.regions = new Set(DATA.regions);
  state.tiers = new Set(DEFAULT_TIERS);
  state.from = state.to = ""; state.past = false;
  syncControls(); savePrefs(); render();
}

// The filters screen gets its own history entry, so the phone's Back button closes it.
function openFilters() {
  $("#filterPanel").hidden = false;
  document.body.classList.add("noscroll");
  history.pushState({ filters: true }, "");
}
function closeFilters(fromHistory) {
  if ($("#filterPanel").hidden) return;
  $("#filterPanel").hidden = true;
  document.body.classList.remove("noscroll");
  if (!fromHistory && history.state && history.state.filters) history.back();
  // Filters apply to the main list, so always land back there.
  if (state.view !== "all") { state.view = "all"; syncControls(); savePrefs(); render(); }
  window.scrollTo(0, 0);
}

function wire() {
  $("#q").oninput = e => { state.q = e.target.value; render(); };
  for (const id of ["from", "to", "sort"]) $("#" + id).onchange = e => { state[id] = e.target.value; savePrefs(); render(); };
  $("#past").onchange = e => { state.past = e.target.checked; savePrefs(); buildGroups(); render(); };
  document.querySelectorAll("[data-bulk]").forEach(b => b.onclick = () => {
    state.cats = new Set(b.dataset.on === "1" ? Object.keys(DATA.categories) : []);
    syncControls(); savePrefs(); render();
  });
  $("#openFilters").onclick = openFilters;
  $("#closeFilters").onclick = () => closeFilters();
  $("#applyFilters").onclick = () => closeFilters();
  $("#resetFilters").onclick = resetFilters;
  window.addEventListener("popstate", () => closeFilters(true));
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeFilters(); });
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => {
    state.view = b.dataset.view; syncControls(); savePrefs(); render(); window.scrollTo(0, 0);
  });

  const body = "Conference name:\nDates:\nLocation:\nWebsite:\n\nCorrection / rating suggestion (flagship, solid, niche, avoid) and why:\n";
  $("#suggest").href = `${REPO}/issues/new?title=${encodeURIComponent("Conference suggestion: ")}&body=${encodeURIComponent(body)}`;

  $("#export").onclick = () => {
    const blob = new Blob([JSON.stringify({ app: "conference-finder", exported: today, mine }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `conference-finder-${today}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $("#importBtn").onclick = () => $("#importFile").click();
  $("#importFile").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.mine || typeof data.mine !== "object") throw new Error("not an export file");
      for (const [id, v] of Object.entries(data.mine)) mine[id] = Object.assign(entry(id), v);
      saveMine();
      alert(`Imported data for ${Object.keys(data.mine).length} conferences.`);
      location.reload();  // reload so older exports get converted to the current format
    } catch (err) { alert("Couldn't import that file: " + err.message); }
    e.target.value = "";
  };
}

/* ---------- start ---------- */
async function start() {
  try {
    const res = await fetch("data/conferences.json", { cache: "no-cache" });
    DATA = await res.json();
  } catch {
    $("#list").innerHTML = `<div class="empty">Couldn't load the conference list. Check your connection and reload.</div>`;
    return;
  }
  // Topics come in groups (Ocean, Computer science…); flatten them for tag labels and filtering.
  // Show topic groups, and the subtopics inside each, in alphabetical order.
  const abc = (x, y) => x.localeCompare(y, undefined, { sensitivity: "base" });
  DATA.groups.sort((g, h) => abc(g.name, h.name));
  for (const g of DATA.groups) {
    g.categories = Object.fromEntries(Object.entries(g.categories).sort((x, y) => abc(x[1], y[1])));
  }
  DATA.categories = Object.assign({}, ...DATA.groups.map(g => g.categories));
  const saved = load(PREF_KEY, {});
  state.cats = new Set(Array.isArray(saved.catsList) ? saved.catsList : Object.keys(DATA.categories));
  // Topics added since your last visit start ticked, so new groups aren't silently hidden.
  const known = new Set(Array.isArray(saved.knownCats) ? saved.knownCats : Object.keys((DATA.groups.find(g => g.id === "ocean") || DATA.groups[0]).categories));
  Object.keys(DATA.categories).forEach(k => { if (!known.has(k)) state.cats.add(k); });
  state.regions = new Set(Array.isArray(saved.regionsList) ? saved.regionsList : DATA.regions);
  state.tiers = new Set(Array.isArray(saved.tiersList) ? saved.tiersList : DEFAULT_TIERS);
  state.pinned = new Set(Array.isArray(saved.pinnedList) ? saved.pinnedList : []);
  $("#updated").textContent = fmtDate(DATA.updated);
  syncControls(); wire(); render();
}

// If anything goes wrong, show a way out instead of a blank page:
// clear the offline copy and reload the latest version.
function showRecovery(err) {
  console.error(err);
  $("#list").innerHTML = `<div class="empty">Something went wrong loading the app.<br><br>
    <button class="primary" id="repair" style="max-width:280px">Reload latest version</button></div>`;
  $("#repair").onclick = async () => {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations() || [];
      await Promise.all(regs.map(r => r.unregister()));
      await Promise.all((await caches.keys()).map(k => caches.delete(k)));
    } finally { location.reload(); }
  };
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
start().catch(showRecovery);
