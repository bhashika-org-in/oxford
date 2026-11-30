/* Oxford 3000/5000 — browse/search/play UI.
   Data: /wordlists/oxford.json (built by ./oxford init). */
const RENDER_CAP = 400;
let q = "", level = "", pos = "", wlist = "", filtered = [], sel = -1;
let INDEX = [];

const $ = (s) => document.querySelector(s);
const list = $("#list"), qEl = $("#q"), countEl = $("#count"), moreEl = $("#more");
const esc = (s) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hi = (word) => {
    const w = esc(word);
    if (!q) return w;
    const i = word.toLowerCase().indexOf(q);
    return i < 0 ? w : esc(word.slice(0, i)) + "<b>" + esc(word.slice(i, i + q.length)) + "</b>" + esc(word.slice(i + q.length));
};

// ---- data -------------------------------------------------------------------
// entry: {word, pos, ox3000, ox5000, def, audio_uk, audio_us}
// effective level = Oxford 3000 level when present, else the 5000 level;
// entries beyond the Oxford 3000 (5K-only) get a "5K" badge.
function load() {
    return fetch("/wordlists/oxford.json")
        .then(r => r.json())
        .then(d => {
            INDEX = d.entries.map(e => ({
                w: e.word, p: e.pos || "",
                l: e.ox3000 || e.ox5000 || "",
                k3: !!e.ox3000,
                uk: e.audio_uk, us: e.audio_us,
            }));
            const levels = [...new Set(INDEX.map(e => e.l).filter(Boolean))].sort();
            const poses = [...new Set(INDEX.map(e => e.p).filter(Boolean))].sort();
            $("#levelChips").innerHTML = levels.map(l =>
                `<span class="chip" data-level="${esc(l)}">${esc(l)}</span>`).join("");
            $("#pos").insertAdjacentHTML("beforeend",
                poses.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join(""));
            bind();
            applyFilter();
        })
        .catch(() => { list.innerHTML = `<div class="empty">Cannot load /wordlists/oxford.json — run <code>./oxford init</code> first.</div>`; });
}

// ---- search: exact -> prefix -> substring, then alphabetical ---------------
function rank(e) {
    const w = e.w.toLowerCase();
    if (w === q) return 0;
    if (w.startsWith(q)) return 1;
    return 2;
}
function applyFilter() {
    q = qEl.value.trim().toLowerCase();
    filtered = [];
    for (const e of INDEX) {
        if (level && e.l !== level) continue;
        if (pos && e.p !== pos) continue;
        if (wlist === "3k" && !e.k3) continue;
        if (wlist === "5k" && e.k3) continue;  // 5K = beyond the 3K (matches the badge)
        if (q && !e.w.toLowerCase().includes(q)) continue;
        filtered.push(e);
    }
    if (q) filtered.sort((a, b) => rank(a) - rank(b) || a.w.localeCompare(b.w));
    sel = filtered.length ? 0 : -1;
    render();
}

// ---- rendering --------------------------------------------------------------
function rowHTML(e, i) {
    const btn = (acc, cls, label, dis) =>
        `<button class="${cls}" data-i="${i}" data-acc="${acc}" ${dis ? "disabled" : ""}>${label}</button>`;
    return `<div class="row${i === sel ? " sel" : ""}" data-i="${i}">
    <span class="w">${hi(e.w)}</span>
    <span class="meta">${esc(e.p)}</span>
    ${e.k3 ? "" : `<span class="k5">5K</span>`}
    <span class="lvl">${esc(e.l || "—")}</span>
    <span class="play">
      ${btn("uk", "uk", "🇬🇧", !e.uk)}${btn("us", "us", "🇺🇸", !e.us)}${btn("both", "uk", "⇄", !e.uk && !e.us)}
    </span></div>`;
}
function render() {
    countEl.textContent = `${filtered.length} of ${INDEX.length}`;
    const shown = filtered.slice(0, RENDER_CAP);
    list.innerHTML = shown.map(rowHTML).join("");
    if (filtered.length > RENDER_CAP) {
        moreEl.style.display = "";
        moreEl.textContent = `… ${filtered.length - RENDER_CAP} more — refine your search to see them`;
    } else moreEl.style.display = "none";
    if (!filtered.length) list.innerHTML = `<div class="empty">No matches for “${esc(q)}”</div>`;
    if (sel >= 0) scrollSel();
}
function scrollSel() {
    const el = list.querySelector(`.row[data-i="${sel}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
}

// ---- audio -------------------------------------------------------------------
let audio = null, token = 0;
function stopAudio() { token++; if (audio) { audio.pause(); audio = null; } }
function playSeq(urls) {
    stopAudio();
    const my = token;
    const next = () => {
        if (my !== token || !urls.length) { if (my === token) audio = null; return; }
        audio = new Audio(urls.shift());
        audio.onended = next;
        audio.play().catch(() => { });
    };
    next();
}
function play(i, acc) {
    const e = filtered[i];
    if (!e) return;
    sel = i; render();
    if (acc === "uk") { if (e.uk) playSeq(["/audio/" + e.uk]); }
    else if (acc === "us") { if (e.us) playSeq(["/audio/" + e.us]); }
    else playSeq([e.uk ? "/audio/" + e.uk : null, e.us ? "/audio/" + e.us : null].filter(Boolean));
}

// ---- events -------------------------------------------------------------------
function bind() {
    list.addEventListener("click", (ev) => {
        const b = ev.target.closest("button[data-acc]");
        if (b) { play(+b.dataset.i, b.dataset.acc); return; }
        const row = ev.target.closest(".row");
        if (row) { sel = +row.dataset.i; render(); }
    });
    qEl.addEventListener("input", applyFilter);
    qEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && sel >= 0) {
            play(sel, "both");
            qEl.blur();  // hand focus back so ↑/↓ work right after Enter
            ev.preventDefault();
        } else if (ev.key === "Escape") {
            qEl.blur();
            ev.preventDefault();
        }
    });
    document.addEventListener("keydown", (ev) => {
        if (ev.target === qEl) return;
        if (ev.key === "/") { qEl.focus(); qEl.select(); ev.preventDefault(); }
        else if (ev.key === "ArrowDown") { sel = Math.min(sel + 1, filtered.length - 1); render(); ev.preventDefault(); }
        else if (ev.key === "ArrowUp") { sel = Math.max(sel - 1, 0); render(); ev.preventDefault(); }
        else if (ev.key === "Enter") { if (sel >= 0) play(sel, "both"); }
        else if (ev.key === "u" || ev.key === "U") { if (sel >= 0) play(sel, "uk"); }
        else if (ev.key === "s" || ev.key === "S") { if (sel >= 0) play(sel, "us"); }
        else if (ev.key === "Escape") { qEl.value = ""; applyFilter(); }  // Esc clears
    });
    $("#random").addEventListener("click", () => {
        if (!filtered.length) return;
        sel = Math.floor(Math.random() * filtered.length);
        render(); scrollSel(); play(sel, "both");
    });

    // level chips
    document.querySelectorAll(".chip[data-level]").forEach(ch => {
        ch.addEventListener("click", () => {
            document.querySelectorAll(".chip[data-level]").forEach(c => c.classList.remove("on"));
            ch.classList.add("on");
            level = ch.dataset.level;
            applyFilter();
        });
    });
    // wordlist chips: all / 3K / 5K (5K = words beyond the 3K, as badged)
    document.querySelectorAll(".chip[data-wlist]").forEach(ch => {
        ch.addEventListener("click", () => {
            document.querySelectorAll(".chip[data-wlist]").forEach(c => c.classList.remove("on"));
            ch.classList.add("on");
            wlist = ch.dataset.wlist;
            applyFilter();
        });
    });
    $("#pos").addEventListener("change", () => { pos = $("#pos").value; applyFilter(); });
}

// ---- theme override: system / light / dark, persisted ------------------------
function setupTheme() {
    const details = $("#theme");
    const buttons = details.querySelectorAll(".menu button");
    const setTheme = (t) => {
        if (t) document.documentElement.dataset.theme = t;
        else delete document.documentElement.dataset.theme;
        try { localStorage.setItem("theme", t); } catch (e) { /* private mode */ }
        buttons.forEach(b => b.classList.toggle("on", b.dataset.themeSet === t));
    };
    buttons.forEach(b => b.addEventListener("click", () => {
        setTheme(b.dataset.themeSet);
        details.removeAttribute("open");
    }));
    document.addEventListener("click", (ev) => {
        if (!details.contains(ev.target)) details.removeAttribute("open");
    });
    let saved = "";
    try { saved = localStorage.getItem("theme") || ""; } catch (e) {}
    setTheme(saved);
}

setupTheme();
load();
