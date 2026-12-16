"use strict";
/* 読書クエスト — ポモドーロ×ゲーミフィケーション読書アプリ（PWA） */
const SAVE_KEY = "reading-quest-v1";
const $ = (id) => document.getElementById(id);
const els = {
  levelLabel: $("levelLabel"), coinLabel: $("coinLabel"), streakLabel: $("streakLabel"),
  xpFill: $("xpFill"), xpText: $("xpText"),
  timerMode: $("timerMode"), timerText: $("timerText"), timerBook: $("timerBook"),
  ringFill: $("ringFill"), timerBookSelect: $("timerBookSelect"),
  timerStart: $("timerStart"), timerReset: $("timerReset"), timerSkip: $("timerSkip"),
  todayMinutes: $("todayMinutes"), todayPages: $("todayPages"),
  goalMinutesLabel: $("goalMinutesLabel"), goalPagesLabel: $("goalPagesLabel"),
  goalMinutesFill: $("goalMinutesFill"), goalPagesFill: $("goalPagesFill"),
  goalMinutesInput: $("goalMinutesInput"), goalPagesInput: $("goalPagesInput"), goalSave: $("goalSave"),
  dailyQuests: $("dailyQuests"), weeklyQuests: $("weeklyQuests"),
  pastMemo: $("pastMemo"), pastMemoBtn: $("pastMemoBtn"),
  bookForm: $("bookForm"), bookTitle: $("bookTitle"), bookAuthor: $("bookAuthor"),
  bookTotalPages: $("bookTotalPages"), bookStatus: $("bookStatus"), bookList: $("bookList"),
  finishedMonth: $("finishedMonth"), finishedYear: $("finishedYear"),
  finishedTotal: $("finishedTotal"), favoriteCount: $("favoriteCount"),
  finishedMonthList: $("finishedMonthList"), finishedYearList: $("finishedYearList"),
  heatmap: $("heatmap"), journeyText: $("journeyText"), journeyFill: $("journeyFill"),
  badgeList: $("badgeList"), shopList: $("shopList"),
  manualForm: $("manualForm"), manualMinutes: $("manualMinutes"), manualPages: $("manualPages"),
  manualBookSelect: $("manualBookSelect"), manualMemo: $("manualMemo"),
  exportBtn: $("exportBtn"), importFile: $("importFile"),
  sessionModal: $("sessionModal"), sessionSummary: $("sessionSummary"),
  sessionForm: $("sessionForm"), sessionPages: $("sessionPages"),
  sessionBookSelect: $("sessionBookSelect"), sessionMemo: $("sessionMemo"),
  sessionSkip: $("sessionSkip"), toast: $("toast"),
  presetBtns: [...document.querySelectorAll("[data-focus]")],
  filterBtns: [...document.querySelectorAll("[data-filter]")],
};

function defaultState() {
  return {
    books: [], sessions: [], xp: 0, coins: 0,
    goalMinutes: 25, goalPages: 10,
    claimedQuests: {}, badges: [], freeze: 0, freezeDates: [],
    themes: ["default"], theme: "default", focusMinutes: 25,
  };
}
function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    return raw ? Object.assign(defaultState(), raw) : defaultState();
  } catch { return defaultState(); }
}
let state = loadState();
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }

// ---------- 日付 ----------
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayKey = () => dayKey(new Date());
function sessionsOn(key) { return state.sessions.filter((s) => s.date === key); }
function minutesOn(key) { return sessionsOn(key).reduce((a, s) => a + s.minutes, 0); }
function pagesOn(key) { return sessionsOn(key).reduce((a, s) => a + s.pages, 0); }
function lastNDays(n) {
  const days = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(); d.setDate(d.getDate() - i); days.push(dayKey(d));
  }
  return days;
}
function streak() {
  let count = 0;
  const d = new Date();
  if (minutesOn(dayKey(d)) === 0 && !state.freezeDates.includes(dayKey(d))) d.setDate(d.getDate() - 1);
  while (minutesOn(dayKey(d)) > 0 || state.freezeDates.includes(dayKey(d))) {
    count += 1; d.setDate(d.getDate() - 1);
  }
  return count;
}

// ---------- レベル ----------
const TITLES = ["読書見習い", "本の探検家", "ページの旅人", "物語の騎士", "知識の賢者", "読書マスター", "伝説の読書家"];
function levelInfo() {
  let level = 1, rest = state.xp, need = 100;
  while (rest >= need) { rest -= need; level += 1; need = Math.round(100 * Math.pow(level, 1.25)); }
  return { level, rest, need, title: TITLES[Math.min(level - 1, TITLES.length - 1)] };
}

// ---------- トースト ----------
let toastTimer = null;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 3200);
}

// ---------- クエスト ----------
function questDefs() {
  const t = todayKey();
  const week = lastNDays(7);
  const weekMinutes = week.reduce((a, k) => a + minutesOn(k), 0);
  const weekPages = week.reduce((a, k) => a + pagesOn(k), 0);
  const weekDays = week.filter((k) => minutesOn(k) > 0).length;
  return {
    daily: [
      { id: `d-session-${t}`, label: "読書セッションを1回完了", cur: sessionsOn(t).length, goal: 1, coins: 10 },
      { id: `d-min-${t}`, label: `今日${state.goalMinutes}分読む`, cur: minutesOn(t), goal: state.goalMinutes, coins: 20 },
      { id: `d-pages-${t}`, label: `今日${state.goalPages}ページ読む`, cur: pagesOn(t), goal: state.goalPages, coins: 20 },
      { id: `d-memo-${t}`, label: "今日の1行を残す", cur: sessionsOn(t).filter((s) => s.memo).length, goal: 1, coins: 15 },
    ],
    weekly: [
      { id: `w-days-${week[0]}`, label: "今週5日読む", cur: weekDays, goal: 5, coins: 80 },
      { id: `w-min-${week[0]}`, label: "今週150分読む", cur: weekMinutes, goal: 150, coins: 80 },
      { id: `w-pages-${week[0]}`, label: "今週100ページ読む", cur: weekPages, goal: 100, coins: 80 },
    ],
  };
}
function checkQuests() {
  const { daily, weekly } = questDefs();
  [...daily, ...weekly].forEach((q) => {
    if (q.cur >= q.goal && !state.claimedQuests[q.id]) {
      state.claimedQuests[q.id] = true;
      state.coins += q.coins;
      toast(`クエスト達成！「${q.label}」🪙+${q.coins}`);
    }
  });
}

// ---------- バッジ ----------
const BADGES = [
  { id: "first-session", icon: "🌱", name: "はじめの一歩", desc: "初めてのセッション", test: () => state.sessions.length >= 1 },
  { id: "streak-3", icon: "🔥", name: "3日連続", desc: "3日連続で読書", test: () => streak() >= 3 },
  { id: "streak-7", icon: "🏆", name: "1週間皆勤", desc: "7日連続で読書", test: () => streak() >= 7 },
  { id: "streak-30", icon: "👑", name: "読書の王", desc: "30日連続で読書", test: () => streak() >= 30 },
  { id: "finish-1", icon: "📖", name: "初読了", desc: "本を1冊読了", test: () => finishedBooks().length >= 1 },
  { id: "finish-10", icon: "📚", name: "10冊読了", desc: "累計10冊読了", test: () => finishedBooks().length >= 10 },
  { id: "pages-1000", icon: "🗺️", name: "千ページの旅", desc: "累計1000ページ", test: () => totalPages() >= 1000 },
  { id: "minutes-1000", icon: "⏳", name: "千分の集中", desc: "累計1000分", test: () => totalMinutes() >= 1000 },
  { id: "memo-10", icon: "✍️", name: "記録者", desc: "1行メモ10件", test: () => state.sessions.filter((s) => s.memo).length >= 10 },
  { id: "favorite-5", icon: "⭐", name: "お気に入りコレクター", desc: "お気に入り5冊", test: () => state.books.filter((b) => b.favorite).length >= 5 },
];
function checkBadges() {
  BADGES.forEach((b) => {
    if (!state.badges.includes(b.id) && b.test()) {
      state.badges.push(b.id);
      state.coins += 50;
      toast(`バッジ獲得！${b.icon}「${b.name}」🪙+50`);
    }
  });
}
function finishedBooks() { return state.books.filter((b) => b.status === "finished"); }
function totalPages() { return state.sessions.reduce((a, s) => a + s.pages, 0); }
function totalMinutes() { return state.sessions.reduce((a, s) => a + s.minutes, 0); }

// ---------- セッション記録 ----------
function recordSession({ minutes, pages, bookId, memo }) {
  const book = state.books.find((b) => b.id === bookId);
  state.sessions.push({
    id: Date.now(), date: todayKey(), minutes, pages,
    bookId: bookId || null, memo: (memo || "").trim(),
  });
  if (book && pages > 0) {
    book.currentPage = Math.min(book.totalPages || Infinity, (book.currentPage || 0) + pages);
    if (book.totalPages && book.currentPage >= book.totalPages && book.status !== "finished") {
      finishBook(book, false);
    }
  }
  const gainedXp = minutes * 2 + pages * 3 + (memo && memo.trim() ? 10 : 0);
  const before = levelInfo().level;
  state.xp += gainedXp;
  state.coins += Math.floor(minutes / 5) + Math.floor(pages / 10);
  const after = levelInfo().level;
  checkQuests(); checkBadges(); save(); render();
  toast(after > before ? `レベルアップ！Lv.${after} 🎉 XP+${gainedXp}` : `記録しました！XP+${gainedXp}`);
}
function finishBook(book, announce = true) {
  book.status = "finished";
  book.finishedAt = todayKey();
  if (book.totalPages) book.currentPage = book.totalPages;
  state.xp += 100;
  state.coins += 30;
  checkBadges(); save();
  if (announce) { render(); toast(`「${book.title}」読了！🎉 XP+100 🪙+30`); }
}

// ---------- ポモドーロ ----------
const timer = { mode: "focus", total: state.focusMinutes * 60, left: state.focusMinutes * 60, running: false, interval: null, startedAt: null };
function fmt(sec) { return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`; }
function renderTimer() {
  els.timerText.textContent = fmt(Math.max(0, timer.left));
  els.timerMode.textContent = timer.mode === "focus" ? "集中" : "休憩";
  const ratio = timer.total ? timer.left / timer.total : 0;
  els.ringFill.style.strokeDashoffset = String(553 * (1 - ratio));
  els.ringFill.style.stroke = timer.mode === "focus" ? "var(--accent)" : "var(--accent-2)";
  els.timerStart.textContent = timer.running ? "一時停止" : "開始";
  const book = state.books.find((b) => b.id === els.timerBookSelect.value);
  els.timerBook.textContent = book ? book.title : "本を選んで開始";
}
function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1174].forEach((freq, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = freq; osc.connect(gain); gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.25 + 0.4);
      osc.start(ctx.currentTime + i * 0.25); osc.stop(ctx.currentTime + i * 0.25 + 0.45);
    });
  } catch { /* 音が出なくても続行 */ }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function timerDone() {
  clearInterval(timer.interval); timer.running = false;
  beep();
  if (timer.mode === "focus") {
    const minutes = Math.round(timer.total / 60);
    els.sessionSummary.textContent = `${minutes}分の集中が終わりました。読んだページと今日の1行を記録しましょう。`;
    els.sessionBookSelect.value = els.timerBookSelect.value;
    els.sessionModal.classList.remove("hidden");
    timer.mode = "break";
    timer.total = timer.left = Math.max(60, Math.round(state.focusMinutes * 60 * 0.2));
  } else {
    toast("休憩終了。次の集中を始めましょう！");
    timer.mode = "focus";
    timer.total = timer.left = state.focusMinutes * 60;
  }
  renderTimer();
}
els.timerStart.addEventListener("click", () => {
  if (timer.running) {
    clearInterval(timer.interval); timer.running = false;
  } else {
    timer.running = true;
    timer.interval = setInterval(() => {
      timer.left -= 1;
      if (timer.left <= 0) timerDone(); else renderTimer();
    }, 1000);
  }
  renderTimer();
});
els.timerReset.addEventListener("click", () => {
  clearInterval(timer.interval); timer.running = false; timer.mode = "focus";
  timer.total = timer.left = state.focusMinutes * 60; renderTimer();
});
els.timerSkip.addEventListener("click", () => {
  if (timer.mode !== "focus") return;
  const elapsedMin = Math.max(1, Math.round((timer.total - timer.left) / 60));
  clearInterval(timer.interval); timer.running = false;
  els.sessionSummary.textContent = `${elapsedMin}分読みました。ページ数と今日の1行を記録しましょう。`;
  els.sessionSummary.dataset.minutes = String(elapsedMin);
  els.sessionBookSelect.value = els.timerBookSelect.value;
  els.sessionModal.classList.remove("hidden");
  timer.mode = "focus"; timer.total = timer.left = state.focusMinutes * 60;
  renderTimer();
});
els.presetBtns.forEach((btn) => btn.addEventListener("click", () => {
  state.focusMinutes = Number(btn.dataset.focus); save();
  els.presetBtns.forEach((b) => b.classList.toggle("active", b === btn));
  clearInterval(timer.interval); timer.running = false; timer.mode = "focus";
  timer.total = timer.left = state.focusMinutes * 60; renderTimer();
}));
els.sessionForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const minutes = Number(els.sessionSummary.dataset.minutes || state.focusMinutes);
  delete els.sessionSummary.dataset.minutes;
  recordSession({
    minutes, pages: Number(els.sessionPages.value || 0),
    bookId: els.sessionBookSelect.value, memo: els.sessionMemo.value,
  });
  els.sessionMemo.value = "";
  els.sessionModal.classList.add("hidden");
});
els.sessionSkip.addEventListener("click", () => els.sessionModal.classList.add("hidden"));

// ---------- 本棚 ----------
let shelfFilter = "all";
els.filterBtns.forEach((btn) => btn.addEventListener("click", () => {
  shelfFilter = btn.dataset.filter;
  els.filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
  renderBooks();
}));
els.bookForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const status = els.bookStatus.value;
  state.books.unshift({
    id: `b${Date.now()}`, title: els.bookTitle.value.trim(),
    author: els.bookAuthor.value.trim(),
    totalPages: Number(els.bookTotalPages.value || 0),
    currentPage: 0, status, favorite: false,
    finishedAt: status === "finished" ? todayKey() : null,
    createdAt: todayKey(),
  });
  els.bookForm.reset(); save(); render();
  toast("本棚に追加しました📚");
});
function bookCard(book) {
  const card = document.createElement("div");
  card.className = `book-card${book.favorite ? " favorite" : ""}`;
  const statusLabel = { reading: "読んでいる", want: "積読", finished: "読了" }[book.status];
  const pct = book.totalPages ? Math.min(100, Math.round(((book.currentPage || 0) / book.totalPages) * 100)) : 0;
  card.innerHTML = `
    <div class="book-head">
      <div><div class="book-title"></div><div class="book-author"></div></div>
      <button type="button" class="fav-btn${book.favorite ? " on" : ""}" title="お気に入り">${book.favorite ? "★" : "☆"}</button>
    </div>
    <span class="book-status">${statusLabel}${book.finishedAt ? `（${book.finishedAt}）` : ""}</span>
    ${book.totalPages ? `<div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
    <div class="book-progress">${book.currentPage || 0} / ${book.totalPages}ページ（${pct}%）</div>` : ""}
    <div class="page-edit">
      <input type="number" min="0" placeholder="現在ページ" value="${book.currentPage || 0}">
      <button type="button" data-act="page">更新</button>
    </div>
    <div class="book-actions">
      ${book.status !== "reading" ? '<button type="button" data-act="reading">読む</button>' : ""}
      ${book.status !== "finished" ? '<button type="button" data-act="finish">読了にする</button>' : ""}
      ${book.status !== "want" ? '<button type="button" data-act="want">積読へ</button>' : ""}
      <button type="button" data-act="delete">削除</button>
    </div>`;
  card.querySelector(".book-title").textContent = book.title;
  card.querySelector(".book-author").textContent = book.author || "";
  card.querySelector(".fav-btn").addEventListener("click", () => {
    book.favorite = !book.favorite; checkBadges(); save(); render();
    toast(book.favorite ? `「${book.title}」をお気に入りに登録★` : "お気に入りを解除しました");
  });
  card.querySelectorAll("[data-act]").forEach((btn) => btn.addEventListener("click", () => {
    const act = btn.dataset.act;
    if (act === "page") {
      book.currentPage = Math.max(0, Number(card.querySelector(".page-edit input").value || 0));
      if (book.totalPages && book.currentPage >= book.totalPages && book.status !== "finished") { finishBook(book); return; }
      save(); render();
    } else if (act === "finish") finishBook(book);
    else if (act === "delete") {
      if (confirm(`「${book.title}」を削除しますか？`)) {
        state.books = state.books.filter((b) => b.id !== book.id); save(); render();
      }
    } else { book.status = act; if (act !== "finished") book.finishedAt = null; save(); render(); }
  }));
  return card;
}
function renderBooks() {
  const books = state.books.filter((b) =>
    shelfFilter === "all" ? true
    : shelfFilter === "favorite" ? b.favorite
    : b.status === shelfFilter);
  els.bookList.innerHTML = "";
  if (!books.length) {
    els.bookList.innerHTML = `<div class="empty">${shelfFilter === "favorite" ? "お気に入りの本はまだありません。本の☆を押して登録しましょう。" : "本がありません。上のフォームから追加しましょう。"}</div>`;
    return;
  }
  books.forEach((b) => els.bookList.appendChild(bookCard(b)));
}
function fillBookSelects() {
  const reading = state.books.filter((b) => b.status === "reading");
  const options = (list) => list.length
    ? list.map((b) => `<option value="${b.id}"></option>`).join("")
    : '<option value="">（本がありません）</option>';
  [els.timerBookSelect, els.manualBookSelect, els.sessionBookSelect].forEach((sel) => {
    const prev = sel.value;
    sel.innerHTML = options(reading.length ? reading : state.books);
    [...sel.options].forEach((opt) => {
      const book = state.books.find((b) => b.id === opt.value);
      if (book) opt.textContent = book.title;
    });
    if (prev) sel.value = prev;
  });
}

// ---------- ショップ ----------
const SHOP = [
  { id: "freeze", icon: "🧊", name: "ストリークフリーズ", desc: "1日休んでも連続記録を守る", price: 100,
    owned: () => `所持 ${state.freeze}個`,
    buy: () => { state.freeze += 1; } },
  { id: "theme-forest", icon: "🌲", name: "テーマ：森の書斎", desc: "緑の落ち着いた配色", price: 150, theme: "forest" },
  { id: "theme-sakura", icon: "🌸", name: "テーマ：桜の読書会", desc: "桜色の配色", price: 150, theme: "sakura" },
  { id: "theme-library", icon: "🕯️", name: "テーマ：夜の図書館", desc: "琥珀色の配色", price: 200, theme: "library" },
];
function renderShop() {
  els.shopList.innerHTML = "";
  SHOP.forEach((item) => {
    const row = document.createElement("div");
    row.className = "shop-item";
    const ownedTheme = item.theme && state.themes.includes(item.theme);
    row.innerHTML = `<div>${item.icon} <strong></strong><small></small></div>`;
    row.querySelector("strong").textContent = item.name;
    row.querySelector("small").textContent = item.desc + (item.owned ? `（${item.owned()}）` : "");
    const btn = document.createElement("button");
    btn.type = "button";
    if (ownedTheme) {
      btn.textContent = state.theme === item.theme ? "使用中" : "使う";
      btn.disabled = state.theme === item.theme;
      btn.addEventListener("click", () => { state.theme = item.theme; save(); render(); });
    } else {
      btn.textContent = `🪙${item.price}`;
      btn.disabled = state.coins < item.price;
      btn.addEventListener("click", () => {
        if (state.coins < item.price) return;
        state.coins -= item.price;
        if (item.theme) { state.themes.push(item.theme); state.theme = item.theme; }
        if (item.buy) item.buy();
        save(); render(); toast(`${item.name}を購入しました！`);
      });
    }
    row.appendChild(btn);
    els.shopList.appendChild(row);
  });
  if (state.theme !== "default") {
    const row = document.createElement("div");
    row.className = "shop-item";
    row.innerHTML = "<div>🎨 <strong>テーマ：デフォルト</strong><small>元の配色に戻す</small></div>";
    const btn = document.createElement("button");
    btn.type = "button"; btn.textContent = "使う";
    btn.addEventListener("click", () => { state.theme = "default"; save(); render(); });
    row.appendChild(btn); els.shopList.appendChild(row);
  }
}

// ---------- 描画 ----------
function renderQuests(listEl, quests) {
  listEl.innerHTML = "";
  quests.forEach((q) => {
    const li = document.createElement("li");
    if (q.cur >= q.goal) li.className = "done";
    li.innerHTML = `<span>${q.cur >= q.goal ? "✅" : "⬜"} </span><span class="reward">🪙${q.coins}</span>`;
    li.firstChild.append(`${q.label}（${Math.min(q.cur, q.goal)}/${q.goal}）`);
    listEl.appendChild(li);
  });
}
function render() {
  document.body.dataset.theme = state.theme;
  const info = levelInfo();
  els.levelLabel.textContent = `Lv.${info.level} ${info.title}`;
  els.coinLabel.textContent = `🪙 ${state.coins}`;
  els.streakLabel.textContent = `🔥 ${streak()}日${state.freeze ? `（🧊×${state.freeze}）` : ""}`;
  els.xpFill.style.width = `${Math.round((info.rest / info.need) * 100)}%`;
  els.xpText.textContent = `XP ${info.rest} / ${info.need}（累計 ${state.xp}）`;

  const t = todayKey();
  els.todayMinutes.textContent = minutesOn(t);
  els.todayPages.textContent = pagesOn(t);
  els.goalMinutesLabel.textContent = state.goalMinutes;
  els.goalPagesLabel.textContent = state.goalPages;
  els.goalMinutesFill.style.width = `${Math.min(100, (minutesOn(t) / state.goalMinutes) * 100)}%`;
  els.goalPagesFill.style.width = `${Math.min(100, (pagesOn(t) / state.goalPages) * 100)}%`;
  els.goalMinutesInput.value = state.goalMinutes;
  els.goalPagesInput.value = state.goalPages;

  const { daily, weekly } = questDefs();
  renderQuests(els.dailyQuests, daily);
  renderQuests(els.weeklyQuests, weekly);

  // 読了（今月・今年・累計）とお気に入り
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const yearPrefix = `${now.getFullYear()}-`;
  const monthBooks = finishedBooks().filter((b) => (b.finishedAt || "").startsWith(monthPrefix));
  const yearBooks = finishedBooks().filter((b) => (b.finishedAt || "").startsWith(yearPrefix));
  els.finishedMonth.textContent = monthBooks.length;
  els.finishedYear.textContent = yearBooks.length;
  els.finishedTotal.textContent = finishedBooks().length;
  els.favoriteCount.textContent = state.books.filter((b) => b.favorite).length;
  const fillList = (el, books, empty) => {
    el.innerHTML = "";
    if (!books.length) { el.innerHTML = `<li>${empty}</li>`; return; }
    books.forEach((b) => {
      const li = document.createElement("li");
      li.textContent = `${b.favorite ? "★ " : ""}${b.title}${b.author ? `（${b.author}）` : ""} — ${b.finishedAt || ""}`;
      el.appendChild(li);
    });
  };
  fillList(els.finishedMonthList, monthBooks, "今月読了した本はまだありません");
  fillList(els.finishedYearList, yearBooks, "今年読了した本はまだありません");

  // ヒートマップ（直近12週間）
  els.heatmap.innerHTML = "";
  lastNDays(84).forEach((key) => {
    const m = minutesOn(key);
    const cell = document.createElement("div");
    cell.className = `heat${m === 0 ? "" : m < 10 ? " l1" : m < 25 ? " l2" : m < 50 ? " l3" : " l4"}`;
    cell.title = `${key}：${m}分`;
    els.heatmap.appendChild(cell);
  });

  // 読書の旅
  const pages = totalPages();
  const milestones = [100, 500, 1000, 3000, 5000, 10000, 30000];
  const next = milestones.find((m) => pages < m) || milestones[milestones.length - 1];
  const prev = [...milestones].reverse().find((m) => pages >= m) || 0;
  els.journeyText.textContent = `累計 ${pages}ページ ／ ${totalMinutes()}分（次の節目 ${next}ページまで あと${Math.max(0, next - pages)}）`;
  els.journeyFill.style.width = `${next === prev ? 100 : Math.min(100, ((pages - prev) / (next - prev)) * 100)}%`;

  els.badgeList.innerHTML = "";
  BADGES.forEach((b) => {
    const div = document.createElement("div");
    const unlocked = state.badges.includes(b.id);
    div.className = `badge${unlocked ? " unlocked" : ""}`;
    div.textContent = `${unlocked ? b.icon : "🔒"} ${b.name}`;
    div.title = b.desc;
    els.badgeList.appendChild(div);
  });

  fillBookSelects();
  renderBooks();
  renderShop();
  renderTimer();
}

// ---------- その他イベント ----------
els.goalSave.addEventListener("click", () => {
  state.goalMinutes = Math.max(1, Number(els.goalMinutesInput.value || 25));
  state.goalPages = Math.max(1, Number(els.goalPagesInput.value || 10));
  save(); render(); toast("今日の目標を保存しました");
});
els.manualForm.addEventListener("submit", (e) => {
  e.preventDefault();
  recordSession({
    minutes: Number(els.manualMinutes.value || 0),
    pages: Number(els.manualPages.value || 0),
    bookId: els.manualBookSelect.value, memo: els.manualMemo.value,
  });
  els.manualMemo.value = "";
});
function showPastMemo() {
  const memos = state.sessions.filter((s) => s.memo);
  if (!memos.length) return;
  const s = memos[Math.floor(Math.random() * memos.length)];
  const book = state.books.find((b) => b.id === s.bookId);
  els.pastMemo.textContent = `「${s.memo}」${book ? `—『${book.title}』` : ""}（${s.date}）`;
}
els.pastMemoBtn.addEventListener("click", showPastMemo);
els.timerBookSelect.addEventListener("change", renderTimer);
els.exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `reading-quest-${todayKey()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
els.importFile.addEventListener("change", async () => {
  const file = els.importFile.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    state = Object.assign(defaultState(), data);
    save(); render(); showPastMemo();
    toast("データをインポートしました");
  } catch { toast("インポートに失敗しました（JSON形式を確認してください）"); }
});

// ストリークフリーズ自動使用：昨日読んでおらず、一昨日まで連続していたら守る
(function applyFreeze() {
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const dayBefore = new Date(); dayBefore.setDate(dayBefore.getDate() - 2);
  if (state.freeze > 0 && minutesOn(dayKey(yesterday)) === 0
      && !state.freezeDates.includes(dayKey(yesterday))
      && minutesOn(dayKey(dayBefore)) > 0) {
    state.freeze -= 1;
    state.freezeDates.push(dayKey(yesterday));
    save();
    setTimeout(() => toast("🧊 ストリークフリーズが連続記録を守りました"), 600);
  }
})();

els.presetBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.focus) === state.focusMinutes));

// タブ切り替え（最初は「読む」だけ表示してシンプルに）
const tabBtns = [...document.querySelectorAll("[data-tab]")];
const panels = [...document.querySelectorAll("[data-panel]")];
tabBtns.forEach((btn) => btn.addEventListener("click", () => {
  tabBtns.forEach((b) => b.classList.toggle("active", b === btn));
  panels.forEach((panel) => { panel.hidden = panel.dataset.panel !== btn.dataset.tab; });
  window.scrollTo({ top: 0, behavior: "smooth" });
}));
render();
showPastMemo();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* オフライン対応は任意 */ });
}
