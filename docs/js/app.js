/* أثر — تطبيق ويب ثابت. كل بيانات المستخدم تبقى في المتصفح (localStorage) على جهازه. */
(() => {
  "use strict";

  const KEY = "athar:v1";
  const nf = new Intl.NumberFormat("ar-u-nu-arab");
  const dayFmt = new Intl.DateTimeFormat("ar-u-nu-arab", { weekday: "long", day: "numeric", month: "long" });
  const shortFmt = new Intl.DateTimeFormat("ar-u-nu-arab", { day: "numeric", month: "long" });

  const view = document.getElementById("view");
  const toastEl = document.getElementById("toast");
  const dialog = document.getElementById("attemptDialog");
  const attemptForm = document.getElementById("attemptForm");
  const importFile = document.getElementById("importFile");
  const installBtn = document.getElementById("installBtn");

  let content = { items: [], topics: [], notice: "" };
  let state = load();
  let installEvent = null;
  let topicFilter = "all";
  let freshId = null;
  let toastTimer = null;
  let noteTimer = null;
  let attemptFor = null;

  /* ---------- الحالة ---------- */
  function blank() { return { v: 1, saved: [], actions: {}, notes: {}, history: [] }; }
  function valid(s) {
    return !!s && s.v === 1 && Array.isArray(s.saved) && Array.isArray(s.history) &&
      s.actions && typeof s.actions === "object" && s.notes && typeof s.notes === "object";
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      return valid(s) ? s : blank();
    } catch (e) { return blank(); }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* التخزين غير متاح */ }
  }

  /* ---------- أدوات ---------- */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const item = (id) => content.items.find((i) => i.id === id);
  const topicLabel = (id) => (content.topics.find((t) => t.id === id) || {}).label || "";
  const fmtDay = (iso) => shortFmt.format(new Date(iso));

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function todayItem() {
    const d = new Date();
    const dayNumber = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return content.items[dayNumber % content.items.length];
  }
  function recordToday(it) {
    const key = todayKey();
    if (!state.history.some((h) => h.date === key)) {
      state.history.push({ date: key, id: it.id });
      persist();
    }
  }
  function refText(it) {
    return it.surah && it.ayah ? "سورة " + it.surah + "، الآية " + nf.format(it.ayah) : "السورة، رقم الآية";
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("toast--on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("toast--on"), 2600);
  }

  /* ---------- مكونات العرض ---------- */
  function verseBlock(it) {
    const verse = it.verse_text
      ? '<p class="verse" lang="ar">﴿ ' + esc(it.verse_text) + " ﴾</p>"
      : '<p class="verse verse--empty">هنا يظهر نص الآية. يُدرج من مصدر قرآني موثق بعد التحقق والمراجعة.</p>';
    return verse + '<p class="ref">' + esc(refText(it)) + "</p>";
  }

  function trail(it, lead) {
    const act = state.actions[it.id];
    const saved = state.saved.includes(it.id);
    const fresh = freshId === it.id;
    const steps = (it.steps || []).map((s) => '<li class="steps__item">' + esc(s) + "</li>").join("");
    const obstacles = (it.obstacles || []).map((o) =>
      '<details class="obstacle"><summary class="obstacle__sum">عقبة محتملة: ' + esc(o.problem) +
      '</summary><p class="obstacle__tip">' + esc(o.tip) + "</p></details>").join("");

    const actionControls = act
      ? '<p class="plain">بدأت هذا العمل في ' + esc(fmtDay(act.startedAt)) + ".</p>" +
        '<div class="btn-row"><button class="btn" type="button" data-act="attempt" data-id="' + esc(it.id) + '">سجّل محاولة</button>' +
        '<a class="btn btn--quiet" href="#/actions">أعمالي</a></div>'
      : '<div class="btn-row"><button class="btn" type="button" data-act="start" data-id="' + esc(it.id) + '">ابدأ هذا العمل</button>' +
        '<button class="btn btn--quiet" type="button" data-act="save" data-id="' + esc(it.id) + '" aria-pressed="' + saved + '">' +
        (saved ? "الآية محفوظة" : "احفظ الآية") + "</button></div>" +
        '<p class="plain">يمكنك حفظ الآية دون بدء عمل.</p>';

    return '<div class="trail">' +
      '<section class="stop" aria-labelledby="st1"><h2 class="stop__title" id="st1">' + esc(lead) + "</h2>" +
        verseBlock(it) +
      "</section>" +
      '<section class="stop" aria-labelledby="st2"><h2 class="stop__title" id="st2">الهداية</h2>' +
        '<p class="stop__body">' + esc(it.guidance_focus) + "</p>" +
        (it.life_context ? '<p class="stop__body stop__body--muted">' + esc(it.life_context) + "</p>" : "") +
      "</section>" +
      '<section class="stop" aria-labelledby="st3"><h2 class="stop__title" id="st3">كيف أطبقها؟</h2>' +
        '<ol class="steps">' + steps + "</ol>" + obstacles +
      "</section>" +
      '<section class="stop' + (act ? " stop--marked" : "") + (fresh ? " stop--fresh" : "") + '" aria-labelledby="st4"><h2 class="stop__title" id="st4">عمل أبدأ به</h2>' +
        '<p class="stop__body">' + esc(it.starter_action) + "</p>" + actionControls +
      "</section>" +
      '<section class="stop stop--last" aria-labelledby="st5"><h2 class="stop__title" id="st5">مساحتي</h2>' +
        '<label class="field" for="note"><span class="plain">ملاحظاتك تبقى على جهازك فقط.</span></label>' +
        '<textarea class="input" id="note" data-id="' + esc(it.id) + '" rows="4" placeholder="اكتب ما خطر لك">' + esc(state.notes[it.id] || "") + "</textarea>" +
      "</section></div>";
  }

  function rowLink(it, meta) {
    return '<a class="row" href="#/item/' + esc(it.id) + '"><div class="row__title">' + esc(it.guidance_focus) +
      '</div><div class="row__meta">' + esc(meta) + "</div></a>";
  }

  function backButton() {
    return '<button class="back" type="button" data-act="back">الرجوع</button>';
  }

  /* ---------- الشاشات ---------- */
  function renderHome() {
    const it = todayItem();
    recordToday(it);

    const active = Object.keys(state.actions).filter((id) => state.actions[id].status === "active" && item(id) && id !== it.id);
    const past = state.history.filter((h) => h.id !== it.id && item(h.id)).slice(-5).reverse();

    let html = trail(it, "آية اليوم");

    if (active.length) {
      html += '<h2 class="sec-title">أعمال تتابعها</h2>' +
        active.map((id) => rowLink(item(id), "بدأت في " + fmtDay(state.actions[id].startedAt))).join("");
    }
    if (past.length) {
      html += '<h2 class="sec-title">هدايات سابقة</h2>' +
        past.map((h) => rowLink(item(h.id), fmtDay(h.date))).join("");
    }
    html += '<h2 class="sec-title">تصفّح</h2>' +
      '<a class="row" href="#/discover"><div class="row__title">اكتشف الهدايات حسب الموضوع</div></a>' +
      '<a class="row" href="#/library"><div class="row__title">مكتبتي</div><div class="row__meta">الآيات المحفوظة والنسخ الاحتياطي</div></a>';
    return html;
  }

  function renderItem(id) {
    const it = item(id);
    if (!it) return backButton() + '<p class="empty">لم نجد هذه المادة. ارجع إلى الرئيسية واختر مادة أخرى.</p>';
    return backButton() + trail(it, "الآية");
  }

  function renderDiscover() {
    const chips = [{ id: "all", label: "الكل" }].concat(content.topics).map((t) =>
      '<button class="chip" type="button" data-act="topic" data-topic="' + esc(t.id) + '" aria-pressed="' + (topicFilter === t.id) + '">' + esc(t.label) + "</button>").join("");
    const list = content.items.filter((i) => topicFilter === "all" || i.topic === topicFilter);
    return '<h1 class="page-title">اكتشف</h1><p class="page-sub">تصفّح الهدايات حسب مجال الحياة.</p>' +
      '<div class="chips" role="group" aria-label="الموضوعات">' + chips + "</div>" +
      (list.length ? list.map((i) => rowLink(i, topicLabel(i.topic) + "، " + refText(i))).join("")
        : '<p class="empty">لا توجد مواد في هذا الموضوع بعد.</p>');
  }

  function renderActions() {
    const ids = Object.keys(state.actions).filter((id) => item(id));
    const active = ids.filter((id) => state.actions[id].status === "active");
    const done = ids.filter((id) => state.actions[id].status === "done");

    const card = (id) => {
      const it = item(id), a = state.actions[id], n = a.attempts.length;
      const attempts = n
        ? '<details><summary class="attempts__sum">المحاولات (' + nf.format(n) + ")</summary><ul class=\"attempts\">" +
          a.attempts.slice().reverse().map((t) =>
            '<li class="attempts__item"><strong>' + esc(fmtDay(t.at)) + "</strong>" +
            (t.did ? "<div>" + esc(t.did) + "</div>" : "") +
            (t.hard ? '<div class="work__meta">الصعوبة: ' + esc(t.hard) + "</div>" : "") + "</li>").join("") +
          "</ul></details>"
        : "";
      const buttons = a.status === "active"
        ? '<button class="btn" type="button" data-act="attempt" data-id="' + esc(id) + '">سجّل محاولة</button>' +
          '<button class="btn btn--quiet" type="button" data-act="finish" data-id="' + esc(id) + '">أنهيت هذا العمل</button>'
        : '<button class="btn btn--quiet" type="button" data-act="reopen" data-id="' + esc(id) + '">أعد العمل إلى المتابعة</button>';
      return '<article class="work"><a class="row__title" href="#/item/' + esc(id) + '" style="text-decoration:none;color:inherit">' + esc(it.guidance_focus) + "</a>" +
        '<div class="work__meta">بدأت في ' + esc(fmtDay(a.startedAt)) + "</div>" + attempts +
        '<div class="btn-row">' + buttons + "</div></article>";
    };

    let html = '<h1 class="page-title">أعمالي</h1><p class="page-sub">تابع ما بدأته بالسرعة التي تناسبك. يمكنك العودة في أي وقت.</p>';
    if (!ids.length) {
      return html + '<div class="empty"><p>لم تبدأ عملاً بعد. افتح آية اليوم واختر خطوة صغيرة.</p>' +
        '<div class="btn-row"><a class="btn" href="#/home">افتح آية اليوم</a></div></div>';
    }
    if (active.length) html += '<h2 class="sec-title">قيد المتابعة</h2>' + active.map(card).join("");
    if (done.length) html += '<h2 class="sec-title">أنهيتها</h2>' + done.map(card).join("");
    return html;
  }

  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }

  function renderLibrary() {
    const saved = state.saved.filter(item);
    const noted = Object.keys(state.notes).filter((id) => item(id) && state.notes[id].trim());

    let install;
    if (isStandalone()) install = '<p class="plain">أثر مثبّت على جهازك.</p>';
    else if (installEvent) install = '<div class="btn-row"><button class="btn" type="button" data-act="install">ثبّت التطبيق</button></div>';
    else install = '<p class="plain">في Chrome: افتح القائمة واختر «تثبيت التطبيق». في Safari على آيفون: اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».</p>';

    return '<h1 class="page-title">مكتبتي</h1>' +
      '<h2 class="sec-title">الآيات المحفوظة</h2>' +
      (saved.length ? saved.map((id) => rowLink(item(id), refText(item(id)))).join("")
        : '<p class="empty">لم تحفظ آية بعد. اضغط «احفظ الآية» في أي مادة.</p>') +
      (noted.length ? '<h2 class="sec-title">ملاحظاتي</h2>' + noted.map((id) => rowLink(item(id), state.notes[id].slice(0, 60))).join("") : "") +
      '<h2 class="sec-title">التثبيت على الشاشة الرئيسية</h2>' + install +
      '<h2 class="sec-title">بياناتي</h2>' +
      '<p class="plain">كل ما تحفظه هنا يبقى على هذا الجهاز ولا يُرسل إلى أي خادم. احتفظ بنسخة احتياطية إن أردت نقله.</p>' +
      '<div class="btn-row"><button class="btn btn--quiet" type="button" data-act="export">نزّل نسخة احتياطية</button>' +
      '<button class="btn btn--quiet" type="button" data-act="import">استرجع نسخة</button>' +
      '<button class="btn btn--danger" type="button" data-act="wipe">امسح بياناتي</button></div>';
  }

  /* ---------- التوجيه ---------- */
  const TITLES = { home: "الرئيسية", discover: "اكتشف", actions: "أعمالي", library: "مكتبتي", item: "الهداية" };

  function route(keepScroll) {
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    const name = TITLES[parts[0]] ? parts[0] : "home";
    let html;
    if (name === "discover") html = renderDiscover();
    else if (name === "actions") html = renderActions();
    else if (name === "library") html = renderLibrary();
    else if (name === "item") html = renderItem(decodeURIComponent(parts[1] || ""));
    else html = renderHome();

    view.innerHTML = html;
    freshId = null;
    document.title = "أثر | " + TITLES[name];
    document.querySelectorAll(".tab").forEach((a) => {
      const on = a.dataset.tab === (name === "item" ? "home" : name);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (keepScroll !== true) window.scrollTo(0, 0);
  }

  /* ---------- الأحداث ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const id = t.dataset.id;
    switch (t.dataset.act) {
      case "back":
        if (history.length > 1) history.back(); else location.hash = "#/home";
        break;
      case "topic":
        topicFilter = t.dataset.topic; route(); break;
      case "save": {
        const i = state.saved.indexOf(id);
        if (i === -1) { state.saved.push(id); toast("حُفظت الآية في مكتبتك."); }
        else { state.saved.splice(i, 1); toast("أُزيلت الآية من مكتبتك."); }
        persist(); route(); break;
      }
      case "start":
        state.actions[id] = { status: "active", startedAt: new Date().toISOString(), attempts: [] };
        persist(); freshId = id; rerenderKeepScroll(); toast("بدأت العمل. تجده في أعمالي."); break;
      case "attempt":
        attemptFor = id; attemptForm.reset(); dialog.showModal(); break;
      case "finish":
        state.actions[id].status = "done"; persist(); route(); toast("أنهيت العمل."); break;
      case "reopen":
        state.actions[id].status = "active"; persist(); route(); toast("عاد العمل إلى المتابعة."); break;
      case "export": exportData(); break;
      case "import": importFile.click(); break;
      case "wipe":
        if (confirm("سيُمسح كل ما حفظته على هذا الجهاز. هل تريد المتابعة؟")) {
          state = blank(); persist(); route(); toast("مُسحت بياناتك.");
        }
        break;
      case "install":
        if (installEvent) { installEvent.prompt(); installEvent = null; installBtn.hidden = true; }
        break;
    }
  });

  function rerenderKeepScroll() {
    const y = window.scrollY;
    route(true);
    window.scrollTo(0, y);
  }

  view.addEventListener("input", (e) => {
    if (e.target.id !== "note") return;
    const id = e.target.dataset.id, val = e.target.value;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      if (val.trim()) state.notes[id] = val; else delete state.notes[id];
      persist();
    }, 400);
  });

  attemptForm.addEventListener("submit", (e) => {
    if (e.submitter && e.submitter.value === "save" && attemptFor && state.actions[attemptFor]) {
      const fd = new FormData(attemptForm);
      state.actions[attemptFor].attempts.push({
        at: new Date().toISOString(),
        did: String(fd.get("did") || "").trim(),
        hard: String(fd.get("hard") || "").trim()
      });
      persist(); route(); toast("حُفظت المحاولة.");
    }
  });

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "athar-backup-" + todayKey() + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  importFile.addEventListener("change", () => {
    const file = importFile.files[0];
    importFile.value = "";
    if (!file) return;
    file.text().then((txt) => {
      let data;
      try { data = JSON.parse(txt); } catch (err) { data = null; }
      if (!valid(data)) { toast("الملف ليس نسخة احتياطية صالحة من أثر."); return; }
      if (confirm("ستحل هذه النسخة محل بياناتك الحالية. هل تريد المتابعة؟")) {
        state = data; persist(); route(); toast("استُرجعت النسخة الاحتياطية.");
      }
    });
  });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    if (!isStandalone()) installBtn.hidden = false;
    if (location.hash === "#/library") route();
  });
  installBtn.addEventListener("click", () => {
    if (installEvent) { installEvent.prompt(); installEvent = null; installBtn.hidden = true; }
  });
  window.addEventListener("appinstalled", () => { installBtn.hidden = true; installEvent = null; });
  window.addEventListener("hashchange", () => route());

  /* ---------- البدء ---------- */
  document.getElementById("date").textContent = dayFmt.format(new Date());

  fetch("data/content.json")
    .then((r) => r.json())
    .then((data) => {
      content = data;
      const noticeEl = document.getElementById("notice");
      if (data.notice && data.items.some((i) => i.status === "design-sample")) {
        noticeEl.textContent = data.notice; noticeEl.hidden = false;
      }
      route();
    })
    .catch(() => {
      view.innerHTML = '<p class="empty">تعذّر تحميل المحتوى. تحقق من اتصالك ثم أعد فتح التطبيق.</p>';
    });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
