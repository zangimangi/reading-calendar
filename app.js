"use strict";
/* 読書カレンダー — 何日に何の本を何ページまで読んだかを記録するシンプルな読書アプリ */
const SAVE_KEY = "reading-quest-v1";
const $ = (id) => document.getElementById(id);
const els = {
  streakLabel: $("streakLabel"), todaySummary: $("todaySummary"),
  timerMode: $("timerMode"), timerText: $("timerText"), timerBook: $("timerBook"),
  ringFill: $("ringFill"), timerBookSelect: $("timerBookSelect"),
  timerStart: $("timerStart"), timerReset: $("timerReset"), timerSkip: $("timerSkip"),
  todayList: $("todayList"),
  manualForm: $("manualForm"), manualFinish: $("manualFinish"), favPopup: $("favPopup"), favPopupClose: $("favPopupClose"), favPopupStar: $("favPopupStar"), favPopupBook: $("favPopupBook"), manualDate: $("manualDate"), manualPages: $("manualPages"),
  manualBookSelect: $("manualBookSelect"),
  bookForm: $("bookForm"), bookTitle: $("bookTitle"), bookAuthor: $("bookAuthor"),
  bookTotalPages: $("bookTotalPages"), bookStatus: $("bookStatus"), bookFinishedUnknown: $("bookFinishedUnknown"), bookList: $("bookList"), filterCount: $("filterCount"),
  finishedMonth: $("finishedMonth"), finishedYear: $("finishedYear"),
  finishedTotal: $("finishedTotal"), favoriteCount: $("favoriteCount"),
  finishedMonthList: $("finishedMonthList"), finishedYearList: $("finishedYearList"),
  calPrev: $("calPrev"), calNext: $("calNext"), calTitle: $("calTitle"),
  monthlySummaryTitle: $("monthlySummaryTitle"), summaryPages: $("summaryPages"),
  summaryDays: $("summaryDays"), summaryFinished: $("summaryFinished"),
  summaryAvg: $("summaryAvg"), summaryTopBook: $("summaryTopBook"),
  calendar: $("calendar"), dayDetailTitle: $("dayDetailTitle"), dayDetail: $("dayDetail"),
  exportBtn: $("exportBtn"), importFile: $("importFile"),
  statsPrev: $("statsPrev"), statsNext: $("statsNext"), statsTitle: $("statsTitle"),
  yearChart: $("yearChart"), statsSummary: $("statsSummary"),
  soundToggle: $("soundToggle"),
  spineShelf: $("spineShelf"), spineToggle: $("spineToggle"), spineNote: $("spineNote"), draftStart: $("draftStart"), draftArea: $("draftArea"), wantList: $("wantList"), draftHistory: $("draftHistory"), nextBookPanel: $("nextBookPanel"), nextBookArea: $("nextBookArea"),
  annualGoalInput: $("annualGoalInput"), annualGoalText: $("annualGoalText"),
  goalRingFill: $("goalRingFill"), goalRingText: $("goalRingText"),
  themeBtns: [...document.querySelectorAll("[data-theme]")],
  sessionModal: $("sessionModal"), sessionSummary: $("sessionSummary"),
  sessionForm: $("sessionForm"), sessionPages: $("sessionPages"),
  sessionBookSelect: $("sessionBookSelect"), sessionSkip: $("sessionSkip"), sessionFinish: $("sessionFinish"),
  toast: $("toast"),
  focusCustom: $("focusCustom"), breakCustom: $("breakCustom"),
  filterBtns: [...document.querySelectorAll("[data-filter]")],
};

function defaultState() {
  return { books: [], sessions: [], focusMinutes: 25, breakMinutes: 5, theme: "dark", sound: true, annualGoal: 12, draftHistory: [] };
}
function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    const state = raw ? Object.assign(defaultState(), raw) : defaultState();
    return state;
  } catch { return defaultState(); }
}
let state = loadState();
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }

// ---------- 日付 ----------
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayKey = () => dayKey(new Date());
const sessionsOn = (key) => state.sessions.filter((s) => s.date === key);
const pagesOn = (key) => sessionsOn(key).reduce((a, s) => a + s.pages, 0);
function streak() {
  let count = 0;
  const d = new Date();
  if (pagesOn(dayKey(d)) === 0) d.setDate(d.getDate() - 1);
  while (pagesOn(dayKey(d)) > 0) { count += 1; d.setDate(d.getDate() - 1); }
  return count;
}
const finishedBooks = () => state.books.filter((b) => b.status === "finished");

let toastTimer = null;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 3000);
}

// ---------- 記録 ----------
function recordSession({ date, minutes, reachedPage, bookId }) {
  const book = state.books.find((b) => b.id === bookId);
  const prevPage = book ? (book.currentPage || 0) : 0;
  // 「何ページ読んだか」ではなく「何ページまで読んだか」を記録し、読んだ量は差分で出す
  const pages = Math.max(0, reachedPage - prevPage);
  state.sessions.push({
    id: Date.now() + Math.random(), date: date || todayKey(),
    minutes: minutes || 0, pages, reachedPage, bookId: bookId || null,
    bookTitle: book ? book.title : "（本未選択）",
  });
  if (book) {
    book.currentPage = Math.min(book.totalPages || Infinity, Math.max(book.currentPage || 0, reachedPage));
    if (book.totalPages && book.currentPage >= book.totalPages && book.status !== "finished") {
      finishBook(book, date || todayKey(), false);
      toast(`「${book.title}」読了！`);
    }
  }
  save(); render();
  toast(`${date || todayKey()} に ${reachedPage}ページまで記録しました（+${pages}ページ）`);
}
function finishBook(book, date, announce = true) {
  book.status = "finished";
  book.finishedAt = date || todayKey();
  book.finishedUnknown = false;
  if (book.totalPages) book.currentPage = book.totalPages;
  save();
  if (announce) { render(); toast(`「${book.title}」読了！`); }
}

// ---------- ポモドーロ ----------
const timer = { mode: "focus", total: state.focusMinutes * 60, left: state.focusMinutes * 60, running: false, interval: null };
const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
function renderTimer() {
  els.timerText.textContent = fmt(Math.max(0, timer.left));
  els.timerMode.textContent = timer.mode === "focus" ? "読書" : "休憩";
  const ratio = timer.total ? timer.left / timer.total : 0;
  els.ringFill.style.strokeDashoffset = String(553 * (1 - ratio));
  els.ringFill.style.stroke = timer.mode === "focus" ? "var(--accent)" : "var(--accent-2)";
  els.timerStart.textContent = timer.running ? "一時停止" : "開始";
  const book = state.books.find((b) => b.id === els.timerBookSelect.value);
  els.timerBook.textContent = book ? book.title : "本を選んで開始";
}
function beep() {
  if (state.sound === false) return;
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
function openSessionModal(minutes) {
  els.sessionSummary.textContent = `${minutes}分読みました。何ページまで読みましたか？`;
  els.sessionSummary.dataset.minutes = String(minutes);
  els.sessionBookSelect.value = els.timerBookSelect.value;
  const book = state.books.find((b) => b.id === els.sessionBookSelect.value);
  els.sessionPages.value = book ? (book.currentPage || 0) : "";
  els.sessionModal.classList.remove("hidden");
}
function timerDone() {
  clearInterval(timer.interval); timer.running = false;
  beep();
  if (timer.mode === "focus") {
    openSessionModal(Math.round(timer.total / 60));
    timer.mode = "break";
    timer.total = timer.left = (state.breakMinutes || 5) * 60;
  } else {
    toast("休憩終了。次の読書を始めましょう！");
    timer.mode = "focus";
    timer.total = timer.left = state.focusMinutes * 60;
  }
  renderTimer();
}
els.timerStart.addEventListener("click", () => {
  if (timer.running) { clearInterval(timer.interval); timer.running = false; }
  else {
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
  openSessionModal(elapsedMin);
  timer.mode = "focus"; timer.total = timer.left = state.focusMinutes * 60;
  renderTimer();
});
function setFocusMinutes(minutes) {
  state.focusMinutes = Math.max(1, Math.min(300, minutes || 25)); save();
  els.focusCustom.value = state.focusMinutes;
els.breakCustom.value = state.breakMinutes || 5;
  if (timer.mode === "focus") {
    clearInterval(timer.interval); timer.running = false;
    timer.total = timer.left = state.focusMinutes * 60;
  }
  renderTimer();
}
function setBreakMinutes(minutes) {
  state.breakMinutes = Math.max(1, Math.min(120, minutes || 5)); save();
  els.breakCustom.value = state.breakMinutes;
  if (timer.mode === "break") {
    clearInterval(timer.interval); timer.running = false;
    timer.total = timer.left = state.breakMinutes * 60;
  }
  renderTimer();
}
els.focusCustom.addEventListener("change", () => setFocusMinutes(Number(els.focusCustom.value)));
els.breakCustom.addEventListener("change", () => setBreakMinutes(Number(els.breakCustom.value)));
els.sessionForm.addEventListener("submit", (e) => {
  e.preventDefault();
  recordSession({
    minutes: Number(els.sessionSummary.dataset.minutes || state.focusMinutes),
    reachedPage: Number(els.sessionPages.value || 0),
    bookId: els.sessionBookSelect.value,
  });
  els.sessionModal.classList.add("hidden");
});
els.sessionSkip.addEventListener("click", () => els.sessionModal.classList.add("hidden"));
els.timerBookSelect.addEventListener("change", renderTimer);
els.manualForm.addEventListener("submit", (e) => {
  e.preventDefault();
  recordSession({
    date: els.manualDate.value || todayKey(), minutes: 0,
    reachedPage: Number(els.manualPages.value || 0),
    bookId: els.manualBookSelect.value,
  });
});

// ---------- 読了ポップアップ（お気に入り登録） ----------
let favPopupBookId = null;
function showFavPopup(book) {
  if (!book || book.favorite) return;
  favPopupBookId = book.id;
  els.favPopupBook.textContent = `『${book.title}』`;
  els.favPopup.classList.remove("hidden");
}
function hideFavPopup() {
  favPopupBookId = null;
  els.favPopup.classList.add("hidden");
}
els.favPopupClose.addEventListener("click", hideFavPopup);
els.favPopup.addEventListener("click", (e) => { if (e.target === els.favPopup) hideFavPopup(); });
els.favPopupStar.addEventListener("click", () => {
  const book = state.books.find((b) => b.id === favPopupBookId);
  if (book) {
    book.favorite = true;
    save(); render();
    toast(`『${book.title}』をお気に入りに登録しました`);
  }
  hideFavPopup();
});
// 記録部分の読了ボタン
els.manualFinish.addEventListener("click", () => {
  const book = state.books.find((b) => b.id === els.manualBookSelect.value);
  if (!book) { toast("本を選んでください"); return; }
  if (book.status === "finished") { toast("この本はすでに読了です"); return; }
  finishBook(book, els.manualDate.value || todayKey());
  showFavPopup(book);
});

// タイマー終了ポップアップの読了ボタン（記録してから読了にする）
els.sessionFinish.addEventListener("click", () => {
  const book = state.books.find((b) => b.id === els.sessionBookSelect.value);
  if (!book) { toast("本を選んでください"); return; }
  const reached = Number(els.sessionPages.value || 0);
  if (reached > 0) {
    recordSession({
      minutes: Number(els.sessionSummary.dataset.minutes || state.focusMinutes),
      reachedPage: reached,
      bookId: book.id,
    });
  }
  els.sessionModal.classList.add("hidden");
  if (book.status !== "finished") finishBook(book, todayKey());
  showFavPopup(book);
});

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
    currentPage: status === "finished" ? Number(els.bookTotalPages.value || 0) : 0,
    status, favorite: false,
    finishedAt: status === "finished" && !els.bookFinishedUnknown.checked ? todayKey() : null,
    finishedUnknown: status === "finished" && els.bookFinishedUnknown.checked,
    createdAt: todayKey(),
  });
  els.bookForm.reset();
  els.bookStatus.value = "want"; save(); render();
  toast("本棚に追加しました📚");
});
function bookCard(book) {
  const card = document.createElement("div");
  card.className = `book-card${book.favorite ? " favorite" : ""}`;
  const statusLabel = { reading: "読んでいる", want: "積読", finished: "読了" }[book.status] || "読んでいる";
  const pct = book.totalPages ? Math.min(100, Math.round(((book.currentPage || 0) / book.totalPages) * 100)) : 0;
  card.innerHTML = `
    <div class="book-head">
      <div><div class="book-title"></div><div class="book-author"></div></div>
      <button type="button" class="fav-btn${book.favorite ? " on" : ""}" title="お気に入り">${book.favorite ? "★" : "☆"}</button>
    </div>
    <span class="book-status">${statusLabel}${book.finishedAt ? `（${book.finishedAt}）` : book.status === "finished" ? "（日付不明）" : ""}</span>
    ${book.totalPages ? `<div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
    <div class="book-progress">${book.currentPage || 0} / ${book.totalPages}ページ（${pct}%）</div>` : ""}
    <div class="page-edit">
      <input type="number" min="0" placeholder="現在ページ" value="${book.currentPage || 0}">
      <button type="button" data-act="page">更新</button>
    </div>
    <div class="book-actions">
      ${book.status === "want" ? '<button type="button" data-act="reading">読み始める</button>' : ""}
      ${book.status === "reading" ? '<button type="button" data-act="want">積読へ</button><button type="button" data-act="finish">読了にする</button>' : ""}
      ${book.status !== "finished" ? '<button type="button" data-act="finishUnknown">日付不明で読了</button>' : ""}
      ${book.status === "finished" ? '<button type="button" data-act="reading">読んでいるに戻す</button>' : ""}
      <button type="button" data-act="delete">削除</button>
    </div>`;
  card.querySelector(".book-title").textContent = book.title;
  card.querySelector(".book-author").textContent = book.author || "";
  card.querySelector(".fav-btn").addEventListener("click", () => {
    book.favorite = !book.favorite; save(); render();
    toast(book.favorite ? `「${book.title}」をお気に入りに登録★` : "お気に入りを解除しました");
  });
  card.querySelectorAll("[data-act]").forEach((btn) => btn.addEventListener("click", () => {
    const act = btn.dataset.act;
    if (act === "page") {
      book.currentPage = Math.max(0, Number(card.querySelector(".page-edit input").value || 0));
      if (book.totalPages && book.currentPage >= book.totalPages && book.status !== "finished") { finishBook(book); return; }
      save(); render();
    } else if (act === "finish") finishBook(book);
    else if (act === "reading" || act === "want") { book.status = act; book.finishedAt = null; book.finishedUnknown = false; save(); render(); }
    else if (act === "finishUnknown") { book.status = "finished"; book.finishedAt = null; book.finishedUnknown = true; save(); render(); toast(`『${book.title}』を日付不明で読了に記録しました`); }
    else if (act === "delete") {
      if (confirm(`「${book.title}」を削除しますか？（読書記録は残ります）`)) {
        state.books = state.books.filter((b) => b.id !== book.id); save(); render();
      }
    }
  }));
  return card;
}
function renderBooks() {
  const books = state.books.filter((b) =>
    shelfFilter === "all" ? true
    : shelfFilter === "favorite" ? b.favorite
    : b.status === shelfFilter);
  els.bookList.innerHTML = "";
  const filterLabels = { all: "すべて", reading: "読んでいる", want: "積読", finished: "読了", favorite: "★ お気に入り" };
  els.filterCount.textContent = `${filterLabels[shelfFilter] || shelfFilter}：${books.length}冊`;
  if (!books.length) {
    els.bookList.innerHTML = `<div class="empty">${shelfFilter === "favorite" ? "お気に入りの本はまだありません。本の☆を押して登録しましょう。" : "本がありません。上のフォームから追加しましょう。"}</div>`;
    return;
  }
  books.forEach((b) => els.bookList.appendChild(bookCard(b)));
}
function fillBookSelects() {
  const reading = state.books.filter((b) => b.status === "reading");
  const list = reading.length ? reading : state.books;
  [els.timerBookSelect, els.manualBookSelect, els.sessionBookSelect].forEach((sel) => {
    const prev = sel.value;
    sel.innerHTML = list.length
      ? list.map((b) => `<option value="${b.id}"></option>`).join("")
      : '<option value="">（本がありません）</option>';
    [...sel.options].forEach((opt) => {
      const book = state.books.find((b) => b.id === opt.value);
      if (book) opt.textContent = book.title;
    });
    if (prev) sel.value = prev;
  });
}


// 背表紙の見た目：長いタイトルは幅を広げて複数列で全部見えるようにする
function styleSpine(el, book) {
  const len = book.title.length;
  const cols = Math.max(1, Math.ceil(len / 14));
  el.style.width = `${Math.min(118, 30 + (cols - 1) * 24)}px`;
  el.style.height = `${118 + (len % 3) * 6}px`;
  el.style.fontSize = `${len > 28 ? 9.5 : len > 16 ? 10.5 : 12}px`;
  el.style.background = bookColor(book.title);
}

// ---------- 読了の本棚（背表紙） ----------
function bookColor(title) {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.codePointAt(0)) % 360;
  return `hsl(${hash} 55% 38%)`;
}
let spineExpanded = false;
function renderSpines() {
  const finished = finishedBooks()
    .slice()
    .sort((a, b) => (a.finishedAt || "").localeCompare(b.finishedAt || ""));
  const favorites = finished.filter((b) => b.favorite).slice(-30);
  const shown = spineExpanded ? finished : favorites;
  els.spineToggle.textContent = spineExpanded ? "お気に入りだけ表示" : `すべて見る（読了${finished.length}冊）`;
  els.spineToggle.disabled = finished.length === 0;
  els.spineNote.textContent = spineExpanded
    ? `読了した本すべて（${finished.length}冊）を表示しています。`
    : `お気に入りの読了本を最大30冊まで表示しています（現在${favorites.length}冊）。`;
  els.spineShelf.classList.toggle("spine-expanded", spineExpanded);
  els.spineShelf.innerHTML = "";
  if (!shown.length) {
    els.spineShelf.innerHTML = `<div class="spine-empty">${finished.length ? "お気に入りの読了本はまだありません。「すべて見る」で読了した本を表示できます。" : "読了した本が、ここに背表紙として並んでいきます。"}</div>`;
    return;
  }
  const makeSpine = (book) => {
    const spine = document.createElement("div");
    spine.className = `spine${book.favorite ? " favorite" : ""}`;
    styleSpine(spine, book);
    spine.textContent = `${book.favorite ? "★" : ""}${book.title}`;
    spine.title = `『${book.title}』${book.author ? `（${book.author}）` : ""} 読了 ${book.finishedAt || "日付不明"}`;
    return spine;
  };
  shown.forEach((book) => els.spineShelf.appendChild(makeSpine(book)));
}
els.spineToggle.addEventListener("click", () => { spineExpanded = !spineExpanded; renderSpines(); });

// ---------- 積読ドラフト（トーナメント方式） ----------
// 1回戦で全ての本を順々に対決させ、勝った本が次の回戦へ進む。
// 対戦表（ブラケット）で残っている本が視覚的にわかる。
let draft = null;
function startDraft() {
  const want = state.books.filter((b) => b.status === "want");
  if (want.length < 2) {
    toast("積読が2冊以上あるとドラフトできます");
    return;
  }
  const shuffled = [...want].sort(() => Math.random() - 0.5);
  draft = { rounds: [shuffled], winners: [], index: 0, total: want.length };
  renderDraft();
}
function bracketHtml() {
  const roundNames = (i, total) =>
    i === total - 1 && draft.rounds[i].length === 1 ? "優勝" :
    draft.rounds[i].length === 2 ? "決勝" :
    draft.rounds[i].length <= 4 ? "準決勝" : `${i + 1}回戦`;
  const cols = draft.rounds.map((books, ri) => {
    const isCurrent = ri === draft.rounds.length - 1;
    const items = books.map((book, bi) => {
      const decided = !isCurrent || bi < draft.index;
      const won = decided && (draft.rounds[ri + 1] || draft.winners).includes(book);
      const inMatch = isCurrent && (bi === draft.index || bi === draft.index + 1) && draft.index < books.length - 1;
      const cls = ["bracket-book", won ? "won" : decided ? "lost" : "", inMatch ? "in-match" : ""].join(" ");
      return `<div class="${cls}"></div>`;
    });
    return { name: roundNames(ri, draft.rounds.length), books, items };
  });
  return cols;
}
function renderBracket(container) {
  const wrap = document.createElement("div");
  wrap.className = "bracket";
  bracketHtml().forEach((col) => {
    const colEl = document.createElement("div");
    colEl.className = "bracket-col";
    const head = document.createElement("div");
    head.className = "bracket-head";
    head.textContent = col.name;
    colEl.appendChild(head);
    col.books.forEach((book, bi) => {
      const tmp = document.createElement("div");
      tmp.innerHTML = col.items[bi];
      const el = tmp.firstChild;
      el.textContent = book.title;
      el.title = book.title;
      colEl.appendChild(el);
    });
    wrap.appendChild(colEl);
  });
  container.appendChild(wrap);
}
function renderDraft() {
  els.draftArea.classList.remove("hidden");
  const round = draft.rounds[draft.rounds.length - 1];
  // 優勝決定
  if (round.length === 1 && draft.index === 0) {
    const champion = round[0];
    state.draftHistory = state.draftHistory || [];
    state.draftHistory.unshift({
      date: todayKey(), bookId: champion.id, title: champion.title,
      author: champion.author || "", participants: draft.total,
    });
    save();
    els.draftArea.innerHTML = `<h3>その回で一番読みたい本</h3><p class="journey"></p>
      <button type="button" class="primary" id="draftChampion">この本を読み始める</button>
      <button type="button" id="draftClose">閉じる</button>`;
    renderBracket(els.draftArea);
    els.draftArea.querySelector(".journey").textContent = `『${champion.title}』（${draft.total}冊の中から選出）`;
    els.draftArea.querySelector("#draftChampion").addEventListener("click", () => {
      champion.status = "reading";
      draft = null;
      els.draftArea.classList.add("hidden");
      save(); render();
      toast(`『${champion.title}』を読み始めます`);
    });
    els.draftArea.querySelector("#draftClose").addEventListener("click", () => {
      draft = null; els.draftArea.classList.add("hidden"); render();
    });
    renderDraftHistory();
    return;
  }
  // 回戦終了 → 次の回戦へ
  if (draft.index >= round.length) {
    draft.rounds.push(draft.winners);
    draft.winners = [];
    draft.index = 0;
    renderDraft();
    return;
  }
  // 奇数なら最後の1冊は不戦勝で次へ
  if (draft.index === round.length - 1) {
    draft.winners.push(round[draft.index]);
    draft.index += 1;
    renderDraft();
    return;
  }
  const a = round[draft.index];
  const b = round[draft.index + 1];
  const roundNo = draft.rounds.length;
  const matchNo = draft.index / 2 + 1;
  const totalMatches = Math.floor(round.length / 2);
  els.draftArea.innerHTML = `
    <div>${round.length === 2 ? "決勝" : `${roundNo}回戦`}　${matchNo} / ${totalMatches}試合（この回戦に残り${round.length}冊）</div>
    <div class="note">読みたい方を選んでください。勝った本が次の回戦へ進みます。</div>
    <div class="draft-vs">
      <button type="button" class="draft-choice" id="draftA"></button>
      <strong>VS</strong>
      <button type="button" class="draft-choice" id="draftB"></button>
    </div>`;
  renderBracket(els.draftArea);
  const fill = (el, book) => {
    el.textContent = book.title;
    const small = document.createElement("small");
    small.textContent = `${book.author || ""}${book.totalPages ? ` ／ ${book.totalPages}ページ` : ""}${book.favorite ? " ★" : ""}`;
    el.appendChild(small);
    el.addEventListener("click", () => {
      state.draftWins = state.draftWins || {};
      state.draftWins[book.id] = (state.draftWins[book.id] || 0) + 1;
      save();
      draft.winners.push(book);
      draft.index += 2;
      renderDraft();
    });
  };
  fill(els.draftArea.querySelector("#draftA"), a);
  fill(els.draftArea.querySelector("#draftB"), b);
}
function renderDraftHistory() {
  els.draftHistory.innerHTML = "";
  const history = (state.draftHistory || []).slice(0, 3);
  if (!history.length) {
    els.draftHistory.innerHTML = "<li>まだドラフト結果がありません</li>";
    return;
  }
  history.forEach((h) => {
    const li = document.createElement("li");
    li.textContent = `${h.date}：『${h.title}』${h.author ? `（${h.author}）` : ""}（${h.participants}冊の中から選出）`;
    els.draftHistory.appendChild(li);
  });
}
els.draftStart.addEventListener("click", startDraft);

// 次に読む本：積読の背表紙棚（最大20冊）。勝ち残り回数が多い順、次に追加が古い順
function renderNextBook() {
  const wins = state.draftWins || {};
  const championId = (state.draftHistory || [])[0]?.bookId;
  const want = state.books
    .filter((b) => b.status === "want")
    .slice()
    .sort((a, b) =>
      (b.id === championId) - (a.id === championId) ||
      (wins[b.id] || 0) - (wins[a.id] || 0) ||
      String(a.createdAt || "").localeCompare(String(b.createdAt || "")) ||
      String(a.id).localeCompare(String(b.id)))
    .slice(0, 20);
  els.nextBookPanel.hidden = false;
  els.nextBookArea.innerHTML = "";
  const latest = (state.draftHistory || [])[0];
  if (latest) {
    const line = document.createElement("p");
    line.className = "note";
    line.textContent = `直近のドラフト（${latest.date}）で一番読みたい本：『${latest.title}』`;
    els.nextBookArea.appendChild(line);
  }
  if (!want.length) {
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = "積読の本はまだありません。本棚タブで追加すると、ここに背表紙として並びます。";
    els.nextBookArea.appendChild(p);
    return;
  }
  const shelf = document.createElement("div");
  shelf.className = "spine-shelf next-shelf";
  want.forEach((book) => {
    const spine = document.createElement("button");
    spine.type = "button";
    spine.className = `spine spine-btn${book.favorite ? " favorite" : ""}`;
    styleSpine(spine, book);
    spine.textContent = `${book.favorite ? "★" : ""}${book.title}`;
    spine.title = `『${book.title}』${book.author ? `（${book.author}）` : ""} 勝ち残り${wins[book.id] || 0}回 — クリックで読み始める`;
    spine.addEventListener("click", () => {
      book.status = "reading";
      save(); render();
      toast(`『${book.title}』を読み始めます`);
    });
    shelf.appendChild(spine);
  });
  els.nextBookArea.appendChild(shelf);
  const hint = document.createElement("p");
  hint.className = "note";
  hint.textContent = "一番左が直近のドラフトで一番読みたい本、その後は勝ち残った回数が多い順です。背表紙をクリックすると「読んでいる」に移行します。";
  els.nextBookArea.appendChild(hint);
}

// ---------- カレンダー ----------
const now = new Date();
let calYear = now.getFullYear(), calMonth = now.getMonth();
let selectedDay = todayKey();
function renderCalendar() {
  els.calTitle.textContent = `${calYear}年${calMonth + 1}月`;
  els.calendar.innerHTML = "";
  const first = new Date(calYear, calMonth, 1);
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  for (let i = 0; i < first.getDay(); i += 1) {
    const blank = document.createElement("div");
    blank.className = "cal-day blank";
    els.calendar.appendChild(blank);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = dayKey(new Date(calYear, calMonth, day));
    const pages = pagesOn(key);
    const finished = finishedBooks().filter((b) => b.finishedAt === key);
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = `cal-day${key === todayKey() ? " today" : ""}${key === selectedDay ? " selected" : ""}${pages ? " has" : ""}`;
    // 本ごとにページ数を集計して「何の本を何ページ」が分かるように表示
    const byBook = {};
    sessionsOn(key).forEach((s) => {
      const title = s.bookTitle || (state.books.find((b) => b.id === s.bookId) || {}).title || "（本未選択）";
      if (!byBook[title]) byBook[title] = { pages: 0, reached: 0 };
      byBook[title].pages += s.pages;
      byBook[title].reached = Math.max(byBook[title].reached, s.reachedPage || 0);
    });
    cell.innerHTML = `<span class="cal-num">${day}</span>`;
    Object.entries(byBook).forEach(([title, info]) => {
      const line = document.createElement("span");
      line.className = "cal-book";
      // Macカレンダーの予定バーのように、本ごとに色分けした帯で名前を残す
      let hash = 0;
      for (const ch of title) hash = (hash * 31 + ch.codePointAt(0)) % 360;
      line.style.background = `hsl(${hash} 65% 42%)`;
      line.textContent = info.reached ? `${title} 〜${info.reached}p` : `${title} ${info.pages}p`;
      line.title = info.reached
        ? `『${title}』 ${info.reached}ページまで（+${info.pages}ページ）`
        : `『${title}』 ${info.pages}ページ`;
      cell.appendChild(line);
    });
    finished.forEach((b) => {
      const line = document.createElement("span");
      line.className = "cal-finished";
      line.textContent = `${b.title} 読了`;
      line.title = `『${b.title}』をこの日に読了`;
      cell.appendChild(line);
    });
    cell.addEventListener("click", () => { selectedDay = key; renderCalendar(); renderDayDetail(); });
    els.calendar.appendChild(cell);
  }
}
function renderDayDetail() {
  els.dayDetailTitle.textContent = `${selectedDay} の記録`;
  els.dayDetail.innerHTML = "";
  const sessions = sessionsOn(selectedDay);
  const finished = finishedBooks().filter((b) => b.finishedAt === selectedDay);
  if (!sessions.length && !finished.length) {
    els.dayDetail.innerHTML = "<li>この日の記録はありません</li>";
    return;
  }
  // 本ごとにページ数を合計
  const byBook = {};
  sessions.forEach((s) => {
    const title = s.bookTitle || (state.books.find((b) => b.id === s.bookId) || {}).title || "（本未選択）";
    if (!byBook[title]) byBook[title] = { pages: 0, reached: 0 };
    byBook[title].pages += s.pages;
    byBook[title].reached = Math.max(byBook[title].reached, s.reachedPage || 0);
  });
  Object.entries(byBook).forEach(([title, info]) => {
    const li = document.createElement("li");
    li.textContent = info.reached
      ? `『${title}』 ${info.reached}ページまで（+${info.pages}ページ）`
      : `『${title}』 ${info.pages}ページ`;
    els.dayDetail.appendChild(li);
  });
  finished.forEach((b) => {
    const li = document.createElement("li");
    li.textContent = `『${b.title}』を読了${b.favorite ? " ★" : ""}`;
    els.dayDetail.appendChild(li);
  });
}
els.calPrev.addEventListener("click", () => {
  calMonth -= 1; if (calMonth < 0) { calMonth = 11; calYear -= 1; }
  renderCalendar(); renderMonthlySummary();
});
els.calNext.addEventListener("click", () => {
  calMonth += 1; if (calMonth > 11) { calMonth = 0; calYear += 1; }
  renderCalendar(); renderMonthlySummary();
});
function renderMonthlySummary() {
  const prefix = `${calYear}-${String(calMonth + 1).padStart(2, "0")}`;
  const monthSessions = state.sessions.filter((s) => s.date.startsWith(prefix));
  const pages = monthSessions.reduce((a, s) => a + s.pages, 0);
  const days = new Set(monthSessions.filter((s) => s.pages > 0).map((s) => s.date)).size;
  const finished = finishedBooks().filter((b) => (b.finishedAt || "").startsWith(prefix));
  const byBook = {};
  monthSessions.forEach((s) => {
    const title = s.bookTitle || "（本未選択）";
    byBook[title] = (byBook[title] || 0) + s.pages;
  });
  const top = Object.entries(byBook).sort((a, b) => b[1] - a[1])[0];
  els.monthlySummaryTitle.textContent = `${calYear}年${calMonth + 1}月のサマリー`;
  els.summaryPages.textContent = pages;
  els.summaryDays.textContent = days;
  els.summaryFinished.textContent = finished.length;
  els.summaryAvg.textContent = days ? Math.round(pages / days) : 0;
  els.summaryTopBook.textContent = top
    ? `一番読んだ本：『${top[0]}』（${top[1]}ページ）${finished.length ? ` ／ 読了：${finished.map((b) => `『${b.title}』`).join("、")}` : ""}`
    : "この月の記録はまだありません。";
}

// ---------- 統計 ----------
let statsYear = new Date().getFullYear();
function renderStats() {
  els.statsTitle.textContent = `${statsYear}年`;
  const months = Array.from({ length: 12 }, (_, i) => {
    const prefix = `${statsYear}-${String(i + 1).padStart(2, "0")}`;
    const pages = state.sessions.filter((s) => s.date.startsWith(prefix)).reduce((a, s) => a + s.pages, 0);
    const finished = finishedBooks().filter((b) => (b.finishedAt || "").startsWith(prefix)).length;
    return { month: i + 1, pages, finished };
  });
  const maxPages = Math.max(1, ...months.map((m) => m.pages));
  const maxFinished = Math.max(1, ...months.map((m) => m.finished));
  els.yearChart.innerHTML = "";
  months.forEach((m) => {
    const col = document.createElement("div");
    col.className = "chart-month";
    col.innerHTML = `
      <div class="chart-value">${m.pages ? `${m.pages}p` : ""}${m.finished ? `<br>${m.finished}冊` : ""}</div>
      <div class="chart-bars">
        <div class="chart-bar pages" style="height:${Math.max(2, (m.pages / maxPages) * 170)}px" title="${m.month}月：${m.pages}ページ"></div>
        <div class="chart-bar finished" style="height:${Math.max(2, (m.finished / maxFinished) * 170)}px" title="${m.month}月：読了${m.finished}冊"></div>
      </div>
      <div class="chart-label">${m.month}月</div>`;
    els.yearChart.appendChild(col);
  });
  // 年間目標（表示中の年）
  const goal = state.annualGoal || 12;
  const goalFinished = finishedBooks().filter((b) => (b.finishedAt || "").startsWith(`${statsYear}-`)).length;
  const pct = Math.min(100, Math.round((goalFinished / goal) * 100));
  els.annualGoalInput.value = goal;
  els.goalRingText.textContent = `${pct}%`;
  els.goalRingFill.style.strokeDashoffset = String(327 * (1 - pct / 100));
  els.annualGoalText.textContent = `${statsYear}年は ${goalFinished} / ${goal}冊読了${goalFinished >= goal ? "。目標達成！" : `（あと${goal - goalFinished}冊）`}`;
  const totalPages = months.reduce((a, m) => a + m.pages, 0);
  const totalFinished = months.reduce((a, m) => a + m.finished, 0);
  els.statsSummary.textContent = `${statsYear}年は合計 ${totalPages}ページ、${totalFinished}冊読了しました。`;
}
els.statsPrev.addEventListener("click", () => { statsYear -= 1; renderStats(); });
els.annualGoalInput.addEventListener("change", () => {
  state.annualGoal = Math.max(1, Math.min(1000, Number(els.annualGoalInput.value || 12)));
  save(); renderStats();
});
els.statsNext.addEventListener("click", () => { statsYear += 1; renderStats(); });

// ---------- 設定 ----------
els.themeBtns.forEach((btn) => btn.addEventListener("click", () => {
  state.theme = btn.dataset.theme; save(); render();
}));
els.soundToggle.addEventListener("change", () => {
  state.sound = els.soundToggle.checked; save();
});

// ---------- 描画 ----------
function render() {
  document.body.dataset.theme = state.theme === "light" ? "light" : "dark";
  els.streakLabel.lastChild.textContent = ` ${streak()}日連続`;
  els.todaySummary.textContent = `今日 ${pagesOn(todayKey())}ページ`;

  els.todayList.innerHTML = "";
  const todaySessions = sessionsOn(todayKey());
  if (!todaySessions.length) {
    els.todayList.innerHTML = "<li>まだ記録がありません</li>";
  } else {
    const byBook = {};
    todaySessions.forEach((s) => {
      const title = s.bookTitle || "（本未選択）";
      if (!byBook[title]) byBook[title] = { pages: 0, reached: 0 };
      byBook[title].pages += s.pages;
      byBook[title].reached = Math.max(byBook[title].reached, s.reachedPage || 0);
    });
    Object.entries(byBook).forEach(([title, info]) => {
      const li = document.createElement("li");
      li.textContent = info.reached
        ? `『${title}』 ${info.reached}ページまで（+${info.pages}ページ）`
        : `『${title}』 ${info.pages}ページ`;
      els.todayList.appendChild(li);
    });
  }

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
      li.textContent = `${b.favorite ? "★ " : ""}${b.title}${b.author ? `（${b.author}）` : ""} — ${b.finishedAt || "日付不明"}`;
      el.appendChild(li);
    });
  };
  fillList(els.finishedMonthList, monthBooks, "今月読了した本はまだありません");
  fillList(els.finishedYearList, yearBooks, "今年読了した本はまだありません");

  els.themeBtns.forEach((b) => b.classList.toggle("active", b.dataset.theme === (state.theme === "light" ? "light" : "dark")));
  els.soundToggle.checked = state.sound !== false;
  // 積読リスト（ドラフトタブ）
  els.wantList.innerHTML = "";
  const wantBooks = state.books.filter((b) => b.status === "want");
  if (!wantBooks.length) {
    els.wantList.innerHTML = "<li>積読の本はまだありません。本棚タブでステータス「積読」で追加してください。</li>";
  } else {
    wantBooks.forEach((b) => {
      const li = document.createElement("li");
      li.textContent = `${b.favorite ? "★ " : ""}『${b.title}』${b.author ? `（${b.author}）` : ""}${b.totalPages ? ` ${b.totalPages}ページ` : ""}`;
      els.wantList.appendChild(li);
    });
  }
  renderDraftHistory();
  renderNextBook();
  els.draftStart.disabled = wantBooks.length < 2;
  els.draftStart.textContent = wantBooks.length < 2 ? "ドラフト開始（積読2冊以上で可能）" : "ドラフト開始";
  fillBookSelects();
  renderBooks();
  renderSpines();
  renderStats();
  renderCalendar();
  renderMonthlySummary();
  renderDayDetail();
  renderTimer();
}

// ---------- データ ----------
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
    state = Object.assign(defaultState(), JSON.parse(await file.text()));
    save(); render();
    toast("データをインポートしました");
  } catch { toast("インポートに失敗しました（JSON形式を確認してください）"); }
});

// タブ切り替え（最初は「読む」だけ表示）
const tabBtns = [...document.querySelectorAll("[data-tab]")];
const panels = [...document.querySelectorAll("[data-panel]")];
tabBtns.forEach((btn) => btn.addEventListener("click", () => {
  tabBtns.forEach((b) => b.classList.toggle("active", b === btn));
  panels.forEach((panel) => { panel.hidden = panel.dataset.panel !== btn.dataset.tab; });
  window.scrollTo({ top: 0, behavior: "smooth" });
}));

els.manualDate.value = todayKey();
els.focusCustom.value = state.focusMinutes;
els.breakCustom.value = state.breakMinutes || 5;
render();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* オフライン対応は任意 */ });
}
