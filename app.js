"use strict";
/* 読書カレンダー — 何日に何の本を何ページまで読んだかを記録するシンプルな読書アプリ */
const SAVE_KEY = "reading-quest-v1";
const $ = (id) => document.getElementById(id);
const els = {
  timerMode: $("timerMode"), timerText: $("timerText"), timerBook: $("timerBook"),
  ringFill: $("ringFill"), timerBookSelect: $("timerBookSelect"),
  timerStart: $("timerStart"), timerReset: $("timerReset"), timerSkip: $("timerSkip"),
  todayList: $("todayList"),
  manualForm: $("manualForm"), manualFinish: $("manualFinish"), favPopup: $("favPopup"), favPopupClose: $("favPopupClose"), favPopupStar: $("favPopupStar"), favPopupBook: $("favPopupBook"), favPopupMemo: $("favPopupMemo"), manualDate: $("manualDate"), manualPages: $("manualPages"),
  manualBookSelect: $("manualBookSelect"),
  bookForm: $("bookForm"), bookTitle: $("bookTitle"), bookAuthor: $("bookAuthor"), bookIsbn: $("bookIsbn"), isbnLookup: $("isbnLookup"), isbnStatus: $("isbnStatus"),
  bookTotalPages: $("bookTotalPages"), bookStatus: $("bookStatus"), bookFinishedUnknown: $("bookFinishedUnknown"), bookFinishedUnknownLabel: $("bookFinishedUnknownLabel"), filterCount: $("filterCount"), spineSort: $("spineSort"),
  finishedTotal: $("finishedTotal"), favoriteCount: $("favoriteCount"), totalPages: $("totalPages"), totalMinutes: $("totalMinutes"),
  calPrev: $("calPrev"), calNext: $("calNext"), calTitle: $("calTitle"),
  calendar: $("calendar"), dayDetailTitle: $("dayDetailTitle"), dayDetail: $("dayDetail"),
  exportBtn: $("exportBtn"), importFile: $("importFile"),
  statsPrev: $("statsPrev"), statsNext: $("statsNext"), statsTitle: $("statsTitle"), statsHeading: $("statsHeading"), goalHeading: $("goalHeading"), statsModeBtns: document.querySelectorAll("[data-stats-mode]"), statsSubtabs: $("statsSubtabs"),
  yearChart: $("yearChart"), chartTooltip: $("chartTooltip"), statsSummary: $("statsSummary"), statToday: $("statToday"), statTodaySub: $("statTodaySub"), statMonth: $("statMonth"), statMonthSub: $("statMonthSub"), statGoalLeft: $("statGoalLeft"), statGoalSub: $("statGoalSub"), seriesBtns: [...document.querySelectorAll("[data-series]")],
  soundToggle: $("soundToggle"), autoBreakToggle: $("autoBreakToggle"),
  spineShelf: $("spineShelf"), spineNote: $("spineNote"), draftStart: $("draftStart"), draftArea: $("draftArea"), draftHistory: $("draftHistory"), bookEditPopup: $("bookEditPopup"), bookEditCard: document.querySelector(".book-edit-card"), bookEditClose: $("bookEditClose"), bookEditForm: $("bookEditForm"), bookEditDelete: $("bookEditDelete"), editTitle: $("editTitle"), editTitleDisplay: $("editTitleDisplay"), editTitlePencil: $("editTitlePencil"), editAuthor: $("editAuthor"), editStatus: $("editStatus"), editCurrentPage: $("editCurrentPage"), editTotalPages: $("editTotalPages"), editFinishedAt: $("editFinishedAt"), editFavorite: $("editFavorite"), editFinishedUnknown: $("editFinishedUnknown"), editMemo: $("editMemo"),
  annualGoalInput: $("annualGoalInput"), annualGoalYearLabel: $("annualGoalYearLabel"), annualGoalText: $("annualGoalText"),
  goalRingFill: $("goalRingFill"), goalRingText: $("goalRingText"),
  themeBtns: [...document.querySelectorAll("[data-theme]")],
  bookDesignBtns: $("bookDesignBtns"),
  sessionModal: $("sessionModal"), sessionSummary: $("sessionSummary"),
  sessionForm: $("sessionForm"), sessionPages: $("sessionPages"),
  sessionBookSelect: $("sessionBookSelect"), sessionSkip: $("sessionSkip"), sessionFinish: $("sessionFinish"),
  toast: $("toast"),
  focusCustom: $("focusCustom"), breakCustom: $("breakCustom"),
  filterBtns: [...document.querySelectorAll("[data-filter]")],
};

// 古いHTMLがキャッシュに残っていても全体が止まらないよう、欠けた要素はダミーで補う
Object.keys(els).forEach((k) => { if (els[k] == null) els[k] = document.createElement("div"); });

function defaultState() {
  return { books: [], sessions: [], focusMinutes: 25, breakMinutes: 5, theme: "dark", sound: true, autoBreak: true, annualGoal: 12, draftHistory: [], bookDesign: "colorful" };
}
function loadState() {
  const rawText = localStorage.getItem(SAVE_KEY);
  if (!rawText) return defaultState();
  try {
    return Object.assign(defaultState(), JSON.parse(rawText));
  } catch {
    // 読めないデータは上書きせず退避する（復旧用）
    try { localStorage.setItem(`${SAVE_KEY}-backup-${Date.now()}`, rawText); } catch { /* 退避できなくても続行 */ }
    return defaultState();
  }
}
let state = loadState();
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
let openTab = null; // 現在開いている画面（ポップアップ）。描画の絞り込みに使う

// ---------- 日付 ----------
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayKey = () => dayKey(new Date());
const sessionsOn = (key) => state.sessions.filter((s) => s.date === key);
const pagesOn = (key) => sessionsOn(key).reduce((a, s) => a + s.pages, 0);
// 連続して読んだ日数（その日で終わる連続）。月をまたいでも数える
function streakEndingOn(key, readDays) {
  if (!readDays.has(key)) return 0;
  let count = 0;
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  while (readDays.has(dayKey(date))) { count += 1; date.setDate(date.getDate() - 1); }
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
    if (state.autoBreak === false) {
      // 自動切替オフ：休憩に入らず読書タイマーの待機状態へ戻る
      timer.mode = "focus";
      timer.total = timer.left = state.focusMinutes * 60;
    } else {
      timer.mode = "break";
      timer.total = timer.left = (state.breakMinutes || 5) * 60;
    }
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
document.querySelectorAll(".page-stepper button").forEach((btn) => btn.addEventListener("click", () => {
  const cur = Number(els.sessionPages.value || 0);
  els.sessionPages.value = String(Math.max(0, cur + Number(btn.dataset.step || 0)));
}));
let userPickedBook = false;
els.timerBookSelect.addEventListener("change", () => { userPickedBook = true; renderTimer(); });
els.manualBookSelect.addEventListener("change", () => { userPickedBook = true; });
// 続きから開始：直近に記録した読んでいる本と到達ページを最初から入れておく
function applyResume() {
  if (userPickedBook) return;
  const last = [...state.sessions].reverse().find((s) => {
    const book = state.books.find((b) => b.id === s.bookId);
    return book && book.status === "reading";
  });
  if (!last) return;
  const book = state.books.find((b) => b.id === last.bookId);
  els.timerBookSelect.value = book.id;
  els.manualBookSelect.value = book.id;
  els.manualPages.value = book.currentPage || last.reachedPage || "";
  renderTimer();
}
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
  if (!book) return;
  favPopupBookId = book.id;
  els.favPopupBook.textContent = `『${book.title}』`;
  els.favPopupMemo.value = book.memo || "";
  els.favPopupStar.classList.toggle("is-favorite", !!book.favorite);
  els.favPopup.classList.remove("hidden");
}
function saveFavPopupMemo() {
  const book = state.books.find((b) => b.id === favPopupBookId);
  if (!book) return;
  const memo = els.favPopupMemo.value.trim();
  if ((book.memo || "") !== memo) { book.memo = memo; save(); render(); }
}
function hideFavPopup() {
  saveFavPopupMemo();
  favPopupBookId = null;
  els.favPopup.classList.add("hidden");
}
els.favPopupClose.addEventListener("click", hideFavPopup);
els.favPopup.addEventListener("click", (e) => { if (e.target === els.favPopup) hideFavPopup(); });
els.favPopupStar.addEventListener("click", () => {
  const book = state.books.find((b) => b.id === favPopupBookId);
  if (book) {
    const wasFavorite = !!book.favorite;
    book.favorite = true;
    book.memo = els.favPopupMemo.value.trim();
    save(); render();
    if (!wasFavorite) toast(`『${book.title}』をお気に入りに登録しました`);
  }
  favPopupBookId = null;
  els.favPopup.classList.add("hidden");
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
// ---------- ISBN自動入力（openBD） ----------
function normalizeIsbn(raw) {
  const s = String(raw || "").replace(/[\s-]/g, "").toUpperCase();
  if (/^97[89]\d{10}$/.test(s)) {
    const sum = [...s.slice(0, 12)].reduce((a, ch, i) => a + Number(ch) * (i % 2 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === Number(s[12]) ? s : null;
  }
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((a, ch, i) => a + (ch === "X" ? 10 : Number(ch)) * (10 - i), 0);
    if (sum % 11 !== 0) return null;
    const core = `978${s.slice(0, 9)}`;
    const check = (10 - ([...core].reduce((a, ch, i) => a + Number(ch) * (i % 2 ? 3 : 1), 0) % 10)) % 10;
    return core + check; // ISBN-10は13桁に変換して問い合わせる
  }
  return null;
}
// openBDの著者名は「夏目, 漱石, 1867-1916」「新海,誠,1973-」等の生形式で来るため整形する
function cleanAuthorName(raw) {
  let s = String(raw || "").split(/[／/]/)[0].trim(); // 「著者名／著」形式の役割部分を除去
  s = s.replace(/[（(]\s*\d{4}\s*[-–—~〜]\s*\d{0,4}\s*[）)]/g, "").trim();
  const parts = s.split(/[,、]/).map((p) => p.trim()).filter(Boolean)
    .filter((p) => !/^\d{4}\s*[-–—~〜]?\s*\d{0,4}$/.test(p)); // 生没年の断片を除去
  if (!parts.length) return "";
  let name;
  if (parts.length >= 2 && /[぀-ヿ一-鿿]/.test(parts.join(""))) {
    name = parts.join(""); // 日本語名は「姓, 名」→「姓名」
  } else if (parts.length >= 2) {
    name = [parts[1], parts[0], ...parts.slice(2)].join(" "); // 欧文名は「Smith, John」→「John Smith」
  } else {
    name = parts[0];
  }
  name = name.replace(/\s*\d{4}\s*[-–—~〜]\s*\d{0,4}\s*$/, "").trim(); // 末尾に残った生没年
  // 日本語名の中の空白（全角含む）は詰める。「小倉　義光」→「小倉義光」
  if (/[぀-ヿ一-鿿]/.test(name)) name = name.replace(/[\s　]+/g, "");
  return name;
}
function openBdAuthor(item) {
  const contributors = item?.onix?.DescriptiveDetail?.Contributor || [];
  const list = Array.isArray(contributors) ? contributors : [contributors];
  const nameOf = (c) => {
    const n = c?.PersonName;
    return cleanAuthorName(typeof n === "string" ? n : n?.content || "");
  };
  const roles = (c) => (Array.isArray(c?.ContributorRole) ? c.ContributorRole : [c?.ContributorRole]);
  const primary = list.find((c) => roles(c).includes("A01") && nameOf(c)) || list.find((c) => nameOf(c));
  if (primary) return nameOf(primary);
  return cleanAuthorName(item?.summary?.author || "");
}
function openBdPages(item) {
  const detail = item?.onix?.DescriptiveDetail || {};
  const extents = detail.Extent || [];
  const list = (Array.isArray(extents) ? extents : [extents]).filter(Boolean);
  const valueOf = (e) => {
    const m = String(e?.ExtentValue ?? "").match(/\d+/);
    const n = m ? Number(m[0]) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  // JPRO-onixではページ数はExtentType「11」・ExtentUnit「03」（ページ）で入ることが多い
  const ranked = [
    list.find((e) => e.ExtentType === "11" && e.ExtentUnit === "03"),
    list.find((e) => e.ExtentType === "00"),
    list.find((e) => e.ExtentType === "11"),
    list.find((e) => e.ExtentUnit === "03"),
    list[0],
  ];
  for (const e of ranked) {
    const pages = e && valueOf(e);
    if (pages) return pages;
  }
  // Extentがないレコード向けの予備: Collation文字列（例「320p ; 19cm」）や数値フィールド
  const collation = String(detail.Collation || item?.onix?.Collation || "");
  const cm = collation.match(/(\d+)\s*(?:p\b|ページ)/i);
  if (cm) return Number(cm[1]);
  for (const v of [item?.summary?.pages, item?.summary?.pageCount, item?.hanmoto?.pages]) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null; // openBD側にページ数がないレコードもある。その場合は手入力
}
async function lookupIsbn() {
  const isbn = normalizeIsbn(els.bookIsbn.value);
  if (!isbn) { els.isbnStatus.textContent = "ISBNを確認してください"; return; }
  els.isbnStatus.textContent = "取得中…";
  els.isbnLookup.disabled = true;
  try {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://api.openbd.jp/v1/get?isbn=${isbn}`, { signal: controller.signal });
    clearTimeout(timerId);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const item = Array.isArray(data) ? data[0] : null;
    if (!item?.summary?.title) {
      els.isbnStatus.textContent = "見つかりませんでした。手入力してください";
      return;
    }
    const volume = String(item.summary.volume || "").trim();
    els.bookTitle.value = volume && !item.summary.title.endsWith(volume)
      ? `${item.summary.title} ${volume}` : item.summary.title;
    const author = openBdAuthor(item);
    if (author) els.bookAuthor.value = author;
    const pages = openBdPages(item);
    els.bookTotalPages.value = pages || "";
    els.isbnStatus.textContent = pages ? "入力しました" : "入力しました（総ページ数は手入力してください）";
  } catch {
    els.isbnStatus.textContent = "取得できませんでした。手入力してください";
  } finally {
    els.isbnLookup.disabled = false;
  }
}
els.isbnLookup.addEventListener("click", lookupIsbn);
els.bookIsbn.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); lookupIsbn(); }
});
function syncFinishedUnknownVisibility() {
  const show = els.bookStatus.value === "finished";
  els.bookFinishedUnknownLabel.hidden = !show;
  if (!show) els.bookFinishedUnknown.checked = false;
}
els.bookStatus.addEventListener("change", syncFinishedUnknownVisibility);
els.bookForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const status = els.bookStatus.value;
  state.books.unshift({
    id: `b${Date.now()}`, title: els.bookTitle.value.trim(),
    author: els.bookAuthor.value.trim(),
    totalPages: Number(els.bookTotalPages.value || 0),
    currentPage: status === "finished" ? Number(els.bookTotalPages.value || 0) : 0,
    status, favorite: false, memo: "",
    finishedAt: status === "finished" && !els.bookFinishedUnknown.checked ? todayKey() : null,
    finishedUnknown: status === "finished" && els.bookFinishedUnknown.checked,
    createdAt: todayKey(),
  });
  els.bookForm.reset();
  els.isbnStatus.textContent = "";
  els.bookStatus.value = "want";
  syncFinishedUnknownVisibility();
  save(); render();
  toast("本棚に追加しました📚");
});
// 本の並び替え（本棚ビジュアル・積読リスト共通）
const SORT_MODES = ["added-desc", "added-asc", "title", "author", "status", "favorite", "finished-desc", "finished-asc"];
function currentSortMode() {
  // 削除した並び替えが保存されていたらデフォルトに戻す
  return SORT_MODES.includes(state.spineSort) ? state.spineSort : "added-desc";
}
function sortBooks(books, mode) {
  const statusOrder = { reading: 0, want: 1, finished: 2 };
  const byTitle = (a, b) => String(a.title).localeCompare(String(b.title), "ja");
  const sorted = books.slice();
  switch (mode) {
    case "added-asc": sorted.reverse(); break;
    case "title": sorted.sort(byTitle); break;
    case "author": sorted.sort((a, b) => String(a.author || "").localeCompare(String(b.author || ""), "ja") || byTitle(a, b)); break;
    case "status": sorted.sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) || byTitle(a, b)); break;
    case "favorite": sorted.sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || byTitle(a, b)); break;
    case "finished-desc": sorted.sort((a, b) => String(b.finishedAt || "").localeCompare(String(a.finishedAt || "")) || byTitle(a, b)); break;
    case "finished-asc": sorted.sort((a, b) => String(a.finishedAt || "9999").localeCompare(String(b.finishedAt || "9999")) || byTitle(a, b)); break;
    default: break; // added-desc: 配列順（新しい順）のまま
  }
  return sorted;
}
function filteredBooks() {
  if (shelfFilter === "draft") return state.books.filter((b) => b.status === "want");
  return state.books.filter((b) =>
    shelfFilter === "all" ? true
    : shelfFilter === "favorite" ? b.favorite
    : b.status === shelfFilter);
}
function draftOrder(books) {
  const wins = state.draftWins || {};
  const championId = (state.draftHistory || [])[0]?.bookId;
  return books.slice().sort((a, b) =>
    (b.id === championId) - (a.id === championId) ||
    (wins[b.id] || 0) - (wins[a.id] || 0) ||
    String(a.createdAt || "").localeCompare(String(b.createdAt || "")) ||
    String(a.title).localeCompare(String(b.title), "ja"));
}
function renderBooks() {
  const books = filteredBooks();
  const filterLabels = { all: "すべて", reading: "読んでいる", want: "積読", finished: "読了", draft: "ドラフト順（積読）", favorite: "★ お気に入り" };
  els.filterCount.textContent = `${filterLabels[shelfFilter] || shelfFilter}：${books.length}冊`;
  renderSpines();
}
els.spineSort.addEventListener("change", () => { state.spineSort = els.spineSort.value; save(); renderSpines(); });

// 背表紙クリックで開く編集ポップアップ（更新・修正・削除）
let editingBookId = null;
function openBookEdit(book) {
  editingBookId = book.id;
  els.editTitle.value = book.title || "";
  els.editTitleDisplay.textContent = book.title || "";
  els.editTitle.hidden = true;
  els.editTitleDisplay.hidden = false;
  els.editAuthor.value = book.author || "";
  els.editStatus.value = book.status || "want";
  els.editCurrentPage.value = book.currentPage || 0;
  els.editTotalPages.value = book.totalPages || 0;
  els.editFinishedAt.value = book.finishedAt || "";
  els.editFavorite.checked = !!book.favorite;
  els.editFinishedUnknown.checked = !!book.finishedUnknown;
  els.editMemo.value = book.memo || "";
  // ポップアップを棚から取り出した1冊の本にする（背表紙と同じ色・模様を引き継ぐ）
  const look = spineLook(book);
  els.bookEditCard.className = `fav-popup-card book-edit-card spine-theme-${look.theme} pattern-${look.pattern}`;
  applySpineVars(els.bookEditCard, look.color);
  els.bookEditCard.style.backgroundColor = look.color.bg;
  els.bookEditCard.style.color = look.color.fg;
  els.bookEditPopup.classList.remove("hidden");
}
function closeBookEdit() {
  editingBookId = null;
  els.bookEditPopup.classList.add("hidden");
}
els.bookEditClose.addEventListener("click", closeBookEdit);
els.editTitlePencil.addEventListener("click", () => {
  els.editTitle.hidden = false;
  els.editTitleDisplay.hidden = true;
  els.editTitle.focus();
  els.editTitle.select();
});
els.editTitle.addEventListener("input", () => { els.editTitleDisplay.textContent = els.editTitle.value; });
els.editTitle.addEventListener("blur", () => {
  if (els.editTitle.value.trim()) {
    els.editTitle.hidden = true;
    els.editTitleDisplay.hidden = false;
  }
});
els.bookEditPopup.addEventListener("click", (e) => { if (e.target === els.bookEditPopup) closeBookEdit(); });
els.bookEditForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const book = state.books.find((b) => b.id === editingBookId);
  if (!book) { closeBookEdit(); return; }
  book.title = els.editTitle.value.trim() || book.title;
  book.author = els.editAuthor.value.trim();
  book.totalPages = Math.max(0, Number(els.editTotalPages.value || 0));
  book.currentPage = Math.max(0, Number(els.editCurrentPage.value || 0));
  if (book.totalPages) book.currentPage = Math.min(book.currentPage, book.totalPages);
  book.favorite = els.editFavorite.checked;
  book.memo = els.editMemo.value.trim();
  book.status = els.editStatus.value;
  if (book.status === "finished") {
    book.finishedUnknown = els.editFinishedUnknown.checked;
    book.finishedAt = book.finishedUnknown ? null : (els.editFinishedAt.value || todayKey());
    if (book.totalPages) book.currentPage = book.totalPages;
  } else {
    book.finishedAt = null;
    book.finishedUnknown = false;
    if (book.totalPages && book.currentPage >= book.totalPages) {
      book.status = "finished";
      book.finishedAt = todayKey();
    }
  }
  save(); closeBookEdit(); render();
  toast(`『${book.title}』を更新しました`);
});
els.bookEditDelete.addEventListener("click", () => {
  const book = state.books.find((b) => b.id === editingBookId);
  if (!book) { closeBookEdit(); return; }
  if (confirm(`「${book.title}」を削除しますか？（読書記録は残ります）`)) {
    state.books = state.books.filter((b) => b.id !== book.id);
    save(); closeBookEdit(); render();
    toast(`『${book.title}』を削除しました`);
  }
});
function fillBookSelects() {
  // 候補は読んでいる本のみ（積読・読了済みは入れない）
  const list = state.books.filter((b) => b.status === "reading");
  [els.timerBookSelect, els.manualBookSelect, els.sessionBookSelect].forEach((sel) => {
    const prev = sel.value;
    sel.innerHTML = list.length
      ? list.map((b) => `<option value="${b.id}"></option>`).join("")
      : '<option value="">（読んでいる本がありません）</option>';
    [...sel.options].forEach((opt) => {
      const book = state.books.find((b) => b.id === opt.value);
      if (book) opt.textContent = book.title;
    });
    // 前の選択が候補に残っているときだけ復元する（読了直後は先頭候補に戻す）
    if (prev && list.some((b) => String(b.id) === prev)) sel.value = prev;
  });
}


// 背表紙の見た目：本ごとに色と模様が決定的に決まる（同じ本は常に同じ装丁）
// デザインテーマは設定で切り替え可能。テーマごとにパレットと模様の割り当て（patternMap）が変わる
const SPINE_THEMES = {
  // デフォルト（カラフル）：彩度を強めたパステルカラー中心。文字は濃色
  colorful: {
    label: "デフォルト",
    palette: [
      { bg: "#f9a1b3", fg: "#5a2e3a", accent: "#c54366", dark: "#e57891", light: "#fbc6d0" }, // 淡ピンク
      { bg: "#9be8bd", fg: "#274a38", accent: "#3f9061", dark: "#71cd98", light: "#c4f5d6" }, // ミント
      { bg: "#bba3f3", fg: "#40325e", accent: "#6c52bc", dark: "#9477df", light: "#d8c8fb" }, // ラベンダー
      { bg: "#93cef8", fg: "#2c465e", accent: "#447fb8", dark: "#66afe7", light: "#c6e6fb" }, // 空色
      { bg: "#f8bd93", fg: "#5e3a24", accent: "#d3702d", dark: "#f49958", light: "#fbd9be" }, // 桃色
      { bg: "#f8de93", fg: "#57451e", accent: "#b48619", dark: "#ecc058", light: "#faebb8" }, // クリーム
      { bg: "#bcd897", fg: "#3d4a2c", accent: "#6e8b44", dark: "#98be6b", light: "#dbeebd" }, // セージ
      { bg: "#f7e187", fg: "#5a4a16", accent: "#bd9a11", dark: "#f3d049", light: "#faecb0" }, // 淡い黄色
      { bg: "#fab1c6", fg: "#63303f", accent: "#ce5275", dark: "#f488a4", light: "#fcd2dc" }, // 桜色
      { bg: "#93e6e0", fg: "#274a4a", accent: "#3f908a", dark: "#68cfc7", light: "#c4f5f1" }, // 水色ミント
      { bg: "#a0b1f1", fg: "#323e63", accent: "#5269bc", dark: "#758fdf", light: "#c9d5fb" }, // 藤色
      { bg: "#f8ca91", fg: "#63431f", accent: "#d18829", dark: "#f5af5e", light: "#fbe1bb" }, // アプリコット
      { bg: "#f890a6", fg: "#5e2f3a", accent: "#c24363", dark: "#e76a86", light: "#fbc3cf" }, // ローズ
      { bg: "#c4f285", fg: "#3f5226", accent: "#77a23a", dark: "#a0d75c", light: "#e0fab6" }, // 若草
      { bg: "#8fa5f8", fg: "#303c66", accent: "#475fc2", dark: "#6681e7", light: "#c5cffb" }, // ペリウィンクル
      { bg: "#dba2ed", fg: "#4e3060", accent: "#9652ba", dark: "#bc79d9", light: "#eccbf8" }, // ライラック
      { bg: "#f5c098", fg: "#5c4030", accent: "#b37247", dark: "#e09f70", light: "#fbddc2" }, // ベージュピンク
      { bg: "#f8a58a", fg: "#63382c", accent: "#cc5f42", dark: "#f07c59", light: "#fbcebe" }, // サーモン
    ],
    patternMap: [0, 1, 2, 3, 4, 5, 6, 7], // 布織り／革粒／マーブル／ストライプ／ダイヤ格子／箔ドット／金箔帯／題箋
  },
  // 洋館の書斎：深い革装丁に金箔。文字は金箔風の明るい色
  mansion: {
    label: "洋館の書斎",
    palette: [
      { bg: "#23483c", fg: "#e8d9ae", accent: "#c9a961", dark: "#16302a", light: "#356655" }, // 深緑
      { bg: "#5a2a33", fg: "#ecd9b0", accent: "#c9a961", dark: "#3d1c23", light: "#77404c" }, // バーガンディ
      { bg: "#26354f", fg: "#e3d5ae", accent: "#c0a15e", dark: "#182338", light: "#3a4f73" }, // 紺
      { bg: "#54382a", fg: "#ecd9ae", accent: "#cda863", dark: "#38241a", light: "#73503a" }, // 茶
      { bg: "#33261e", fg: "#e6d3a8", accent: "#bfa05f", dark: "#201712", light: "#4c3a2e" }, // 黒褐色
      { bg: "#6b2230", fg: "#f0dcb2", accent: "#d0aa5e", dark: "#471620", light: "#8a3547" }, // 深紅
      { bg: "#454a2c", fg: "#e9dcb2", accent: "#c6a75e", dark: "#2e321d", light: "#5f6540" }, // オリーブ
      { bg: "#3c2f4f", fg: "#e6d6ae", accent: "#c6a45e", dark: "#271e36", light: "#54426d" }, // 紫紺
      { bg: "#6b4429", fg: "#f0dfb4", accent: "#d3ae64", dark: "#472c1a", light: "#8a5c39" }, // 濃茶
      { bg: "#1f4442", fg: "#e5d8ae", accent: "#c3a35e", dark: "#132c2b", light: "#30605d" }, // 青緑
    ],
    patternMap: [1, 6, 0, 1, 7, 6, 1, 0], // 隆起バンド／金箔帯／箔押し罫／題箋
  },
  // 和装古書：和紙と天然染料の渋い色、題箋中心。文字は墨色（濃い地では生成り）
  waso: {
    label: "和装古書",
    palette: [
      { bg: "#e8dcc0", fg: "#3d3226", accent: "#8a6d4a", dark: "#cdbb94", light: "#f5eedd" }, // 生成り
      { bg: "#33506e", fg: "#ece0c4", accent: "#a8b8c4", dark: "#22364c", light: "#4a6b8c" }, // 藍
      { bg: "#9a5a38", fg: "#f3e6cc", accent: "#d8b184", dark: "#71401f", light: "#ba7a52" }, // 柿渋
      { bg: "#7d8f5a", fg: "#f2ecd4", accent: "#c9d1a4", dark: "#5a6a3e", light: "#9cad7c" }, // 抹茶
      { bg: "#8d9299", fg: "#2f3338", accent: "#5d646c", dark: "#6a7076", light: "#aeb4ba" }, // 鼠
      { bg: "#b0503c", fg: "#f6e8d2", accent: "#e0aa8a", dark: "#843a2a", light: "#c6715c" }, // 朱
      { bg: "#8a7fa8", fg: "#f0eaf2", accent: "#c4bcd6", dark: "#655c82", light: "#a89cc0" }, // 藤
      { bg: "#c2a24d", fg: "#463a1e", accent: "#8a6d2c", dark: "#9a7f36", light: "#d8be78" }, // 辛子
      { bg: "#6f9a9e", fg: "#eef2e4", accent: "#bcd2cc", dark: "#4e7478", light: "#92b8ba" }, // 浅葱
      { bg: "#3c3a38", fg: "#e8e0cc", accent: "#9a9284", dark: "#272625", light: "#575450" }, // 墨
    ],
    patternMap: [7, 7, 0, 7, 3, 7, 6, 7], // 題箋中心
  },
  // モダンミニマル：単色フラット＋細い罫。余白の多い現代的な背表紙
  minimal: {
    label: "モダンミニマル",
    palette: [
      { bg: "#f2efe9", fg: "#3a3a38", accent: "#b9b4a8", dark: "#ddd8cc", light: "#faf8f3" }, // 白
      { bg: "#2b2b2e", fg: "#e8e6e0", accent: "#6a6a70", dark: "#1c1c1f", light: "#44444a" }, // 黒
      { bg: "#9aa0a3", fg: "#2e3234", accent: "#6e7478", dark: "#7a8085", light: "#bcc0c2" }, // グレー
      { bg: "#d8c9ae", fg: "#4a3f2e", accent: "#a8946e", dark: "#bfae8e", light: "#e9dfca" }, // ベージュ
      { bg: "#c06b4d", fg: "#f6ece2", accent: "#e0a184", dark: "#9a5238", light: "#d38c6e" }, // テラコッタ
      { bg: "#9db29a", fg: "#33402f", accent: "#71856c", dark: "#7e947c", light: "#bfcdbb" }, // セージ
      { bg: "#6d8299", fg: "#eef2f4", accent: "#a4b6c4", dark: "#52687e", light: "#8fa5b8" }, // スレートブルー
      { bg: "#d3a94e", fg: "#4a3a16", accent: "#a8842f", dark: "#b18c36", light: "#e5c47c" }, // マスタード
    ],
    patternMap: [0, 3, 6, 0, 3, 6, 0, 3], // 細い罫の位置違いのみ
  },
  // 魔法書：濃い地に金細工と宝石風の装飾。文字は金色系
  magic: {
    label: "魔法書",
    palette: [
      { bg: "#3a2456", fg: "#e9d8a8", accent: "#c9a961", dark: "#26173a", light: "#543a78" }, // 濃紫
      { bg: "#1e1c26", fg: "#e6d6a4", accent: "#bfa05f", dark: "#12101a", light: "#343040" }, // 黒
      { bg: "#5e1830", fg: "#f0dcb0", accent: "#d0aa5e", dark: "#3f0f20", light: "#7e2a46" }, // 深紅
      { bg: "#1d2f5e", fg: "#e8dcb2", accent: "#c6a75e", dark: "#121f40", light: "#30487e" }, // 深青
      { bg: "#14453c", fg: "#e8dcb0", accent: "#c9a961", dark: "#0c2e28", light: "#226357" }, // エメラルド
      { bg: "#55204e", fg: "#eedcb4", accent: "#d3ae64", dark: "#381436", light: "#74356a" }, // 紫紅
      { bg: "#1e3a2a", fg: "#e6d8aa", accent: "#bfa05f", dark: "#12261a", light: "#2f5440" }, // 闇緑
      { bg: "#6e2434", fg: "#f2e0b4", accent: "#d8b46a", dark: "#4a1622", light: "#8f3a4c" }, // 臙脂
    ],
    patternMap: [5, 4, 2, 5, 1, 4, 5, 7], // 箔ドット／ダイヤ格子／マーブル／隆起バンド／題箋
  },
};
function currentBookDesign() {
  return SPINE_THEMES[state.bookDesign] ? state.bookDesign : "colorful";
}
function spineHash(title) {
  let hash = 0;
  for (const ch of title || "") hash = (hash * 31 + ch.codePointAt(0)) % 9973;
  return hash;
}
// 色と模様は別のハッシュ成分から取る（組み合わせの偏りを避ける）
function spineLook(book, themeKey) {
  const theme = SPINE_THEMES[themeKey] ? themeKey : currentBookDesign();
  const def = SPINE_THEMES[theme];
  const hash = spineHash(book.title);
  const hash2 = spineHash([...(book.title || "")].reverse().join("") + (book.author || ""));
  const hash3 = spineHash((book.author || "") + (book.title || "") + "px");
  return {
    hash,
    theme,
    color: def.palette[hash % def.palette.length],
    pattern: def.patternMap[hash2 % def.patternMap.length],
    // ピクセルの個性：下部の装飾モチーフ・帯の位置・天の小口の厚み・わずかな傾き（決定的）
    orn: hash3 % 6,
    bandY: 9 + (hash2 % 4) * 3,
    cap: 5 + (hash3 % 3) * 2,
    lean: book.status === "reading" ? 0 : (hash3 % 9 === 0 ? -2 : hash3 % 9 === 4 ? 1.6 : 0),
  };
}
function applySpineVars(el, color) {
  el.style.setProperty("--sb", color.bg);
  el.style.setProperty("--sf", color.fg);
  el.style.setProperty("--sa", color.accent);
  el.style.setProperty("--sd", color.dark);
  el.style.setProperty("--sl", color.light);
}
// 背表紙の寸法は1か所で決める（行詰め計算と実描画でずらさない）。
// 縦書きタイトルが2列以上になっても全列が背表紙の内側に収まるよう、
// 実際の高さ（読んでいる本はしおり分の上余白、題箋はラベル余白を引く）から
// 1列に入る文字数を求め、列数に応じて幅を広げ、必要なら文字を小さくする。
function spineLayout(book) {
  const look = spineLook(book);
  const len = (book.title || "").length + (book.favorite ? 1 : 0);
  let height = 118 + (look.hash % 6) * 7; // 118〜153pxで高さに個性
  if (len > 36) height = Math.max(height, 146); // 長いタイトルは背を高くして列を減らす
  const topPad = book.status === "reading" ? 46 : 16;
  const availH = height - topPad - 26 - (look.pattern === 7 ? 22 : 0); // 下部26pxは装飾モチーフ用
  const labelExtra = look.pattern === 7 ? 8 : 0;
  for (const fontSize of [12, 11, 10, 9]) {
    const perCol = Math.max(1, Math.floor(availH / (fontSize * 1.42)));
    const cols = Math.max(1, Math.ceil(len / perCol));
    const needed = cols * Math.ceil(fontSize * 1.3) + 10 + labelExtra;
    if (needed <= 112) {
      const base = 27 + (look.hash % 5) * 3; // 27〜39pxで太さに個性
      return { width: Math.max(base, needed), height, fontSize, cols };
    }
  }
  return { width: 112, height, fontSize: 9, cols: Math.ceil(len / Math.max(1, Math.floor(availH / 12.8))) };
}
function spineOrnEl() {
  const orn = document.createElement("span");
  orn.className = "spine-orn";
  orn.setAttribute("aria-hidden", "true");
  return orn;
}
function spineWidth(book) {
  return spineLayout(book).width;
}
function styleSpine(el, book, themeKey) {
  const look = spineLook(book, themeKey);
  const layout = spineLayout(book);
  el.style.width = `${layout.width}px`;
  el.style.height = `${layout.height}px`;
  el.style.fontSize = `${layout.fontSize}px`;
  applySpineVars(el, look.color);
  el.style.backgroundColor = look.color.bg;
  el.style.color = look.color.fg;
  el.style.setProperty("--band-y", `${look.bandY}px`);
  el.style.setProperty("--cap", `${look.cap}px`);
  el.style.setProperty("--lean", `${look.lean}deg`);
  el.classList.add(`spine-theme-${look.theme}`, `pattern-${look.pattern}`, `orn-${look.orn}`);
  return look;
}

// ---------- 本棚ビジュアル（背表紙・全冊表示） ----------
const statusLabelOf = (book) => ({ reading: "読んでいる", want: "積読", finished: "読了" }[book.status] || "");
let spineSignature = null;
function renderSpines() {
  const shown = shelfFilter === "draft" ? draftOrder(filteredBooks()) : sortBooks(filteredBooks(), currentSortMode());
  // 背表紙の再構築は重いので、表示内容が変わっていないときは作り直さない
  const availNow = Math.max(200, (els.spineShelf.clientWidth || 720) - 28);
  const signature = [shelfFilter, currentSortMode(), currentBookDesign(), availNow,
    shown.map((b) => [b.id, b.title, b.author, b.status, b.favorite ? 1 : 0, b.finishedAt, b.memo].join("")).join("")].join("");
  if (signature === spineSignature && els.spineShelf.childElementCount) return;
  spineSignature = signature;
  els.spineShelf.innerHTML = "";
  if (!shown.length) {
    els.spineShelf.innerHTML = `<div class="spine-empty">${state.books.length ? "このフィルターに合う本はありません。" : "本を追加すると、ここに背表紙として並んでいきます。"}</div>`;
    return;
  }
  // 段ごとに棚板が付くよう、コンテナ幅に合わせて行に詰める
  const avail = Math.max(200, (els.spineShelf.clientWidth || 720) - 28);
  const rows = [];
  let row = [], rowW = 0;
  shown.forEach((book) => {
    const w = spineWidth(book) + 3;
    if (row.length && rowW + w > avail) { rows.push(row); row = []; rowW = 0; }
    row.push(book); rowW += w;
  });
  if (row.length) rows.push(row);
  rows.forEach((booksInRow) => {
    const rowEl = document.createElement("div");
    rowEl.className = "spine-row";
    els.spineShelf.appendChild(rowEl);
    booksInRow.forEach((book) => {
    const spine = document.createElement("button");
    spine.type = "button";
    spine.className = `spine spine-btn status-${book.status}${book.favorite ? " favorite" : ""}`;
    styleSpine(spine, book);
    const titleEl = document.createElement("span");
    titleEl.className = "spine-title";
    titleEl.textContent = `${book.favorite ? "★" : ""}${book.title}`;
    spine.append(titleEl, spineOrnEl());
    spine.title = `『${book.title}』${book.author ? `（${book.author}）` : ""} ${statusLabelOf(book)}${book.status === "finished" ? ` ${book.finishedAt || "日付不明"}` : ""}${book.memo ? ` — ${book.memo}` : ""} — クリックで編集`;
    spine.addEventListener("click", () => openBookEdit(book));
    rowEl.appendChild(spine);
    });
  });
}
let spineResizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(spineResizeTimer);
  spineResizeTimer = setTimeout(() => {
    // 本棚が閉じている間は作り直さず、次に開くときに幅に合わせて描画する
    if (openTab === "shelf") renderSpines();
    else spineSignature = null;
  }, 200);
});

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
    render();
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
  const history = (state.draftHistory || []).slice(0, 10);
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

// ---------- カレンダー ----------
const now = new Date();
let calYear = now.getFullYear(), calMonth = now.getMonth();
let selectedDay = todayKey();
function renderCalendar() {
  els.calTitle.textContent = `${calYear}年${calMonth + 1}月`;
  els.calendar.innerHTML = "";
  const readDays = new Set(state.sessions.filter((s) => s.pages > 0).map((s) => s.date));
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
      line.title = `『${b.title}』をこの日に読了${b.memo ? ` — ${b.memo}` : ""}`;
      cell.appendChild(line);
    });
    // 連続の最終日にペンで書き込む（2日以上、月またぎも数える。
    // 今日で終わる連続は今日に、過去の連続は翌日に記録がない日＝最終日に出す）
    const run = streakEndingOn(key, readDays);
    if (run >= 2) {
      const [y, m, d] = key.split("-").map(Number);
      const next = new Date(y, m - 1, d + 1);
      const nextKey = dayKey(next);
      if (key === todayKey() || (nextKey < todayKey() && !readDays.has(nextKey))) {
        const note = document.createElement("span");
        note.className = "cal-streak";
        note.textContent = `連続${run}日`;
        cell.appendChild(note);
      }
    }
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
    li.textContent = `『${b.title}』を読了${b.favorite ? " ★" : ""}${b.memo ? ` — ${b.memo}` : ""}`;
    els.dayDetail.appendChild(li);
  });
}
els.calPrev.addEventListener("click", () => {
  calMonth -= 1; if (calMonth < 0) { calMonth = 11; calYear -= 1; }
  renderCalendar();
});
els.calNext.addEventListener("click", () => {
  calMonth += 1; if (calMonth > 11) { calMonth = 0; calYear += 1; }
  renderCalendar();
});
// ---------- 統計 ----------
let statsYear = new Date().getFullYear();
let statsMode = "year";
let statsCursor = new Date(); statsCursor.setDate(1);
const seriesVisible = { pages: true, minutes: true, finished: true };
function monthStats(year) {
  return Array.from({ length: 12 }, (_, i) => {
    const prefix = `${year}-${String(i + 1).padStart(2, "0")}`;
    const sessions = state.sessions.filter((s) => s.date.startsWith(prefix));
    return {
      month: i + 1,
      pages: sessions.reduce((a, s) => a + s.pages, 0),
      minutes: sessions.reduce((a, s) => a + (s.minutes || 0), 0),
      finished: finishedBooks().filter((b) => (b.finishedAt || "").startsWith(prefix)).length,
    };
  });
}
function dayStats(year, month) {
  const days = new Date(year, month, 0).getDate();
  return Array.from({ length: days }, (_, i) => {
    const date = `${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
    const sessions = state.sessions.filter((s) => s.date === date);
    return {
      day: i + 1,
      pages: sessions.reduce((a, s) => a + s.pages, 0),
      minutes: sessions.reduce((a, s) => a + (s.minutes || 0), 0),
      finished: finishedBooks().filter((b) => b.finishedAt === date).length,
    };
  });
}
// 軸の目盛りが 0,1,3,4,5 のように飛ばないよう、
// 3系列で共通の分割数（4〜6）と「きりのいい刻み」を選ぶ。
const niceStep = (v) => {
  if (v <= 1) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  if (n <= 1) return pow;
  if (n <= 2) return 2 * pow;
  if (n <= 2.5 && pow >= 10) return 2.5 * pow; // 25, 250…（整数の目盛りになる場合のみ）
  if (n <= 5) return 5 * pow;
  return 10 * pow;
};
function chartScale(rawPages, rawMinutes, rawFinished) {
  let best = null;
  for (let divisions = 4; divisions <= 6; divisions += 1) {
    const stepPages = niceStep(rawPages / divisions);
    const stepMinutes = niceStep(rawMinutes / divisions);
    const stepFinished = niceStep(rawFinished / divisions);
    const maxPages = stepPages * divisions;
    const maxMinutes = stepMinutes * divisions;
    const maxFinished = stepFinished * divisions;
    // 上限が実データから離れるほど悪い（棒が小さく潰れる場合も含む）。
    const pad = (max, raw) => (raw > 0 ? Math.log(max / raw) : 0);
    const score = pad(maxPages, rawPages) + pad(maxMinutes, rawMinutes)
      + pad(maxFinished, rawFinished) + 0.02 * (divisions - 4);
    if (!best || score < best.score) {
      best = { divisions, stepPages, stepMinutes, maxPages, maxMinutes, maxFinished, score };
    }
  }
  return best;
}
function renderStats() {
  const isYear = statsMode === "year";
  const mYear = statsCursor.getFullYear(), mMonth = statsCursor.getMonth() + 1;
  const periodLabel = isYear ? `${statsYear}年` : `${mYear}年${mMonth}月`;
  els.statsHeading.textContent = isYear ? "年間の推移" : "月間の推移";
  els.statsTitle.textContent = periodLabel;
  els.statsPrev.textContent = isYear ? "← 前年" : "← 前月";
  els.statsNext.textContent = isYear ? "翌年 →" : "翌月 →";
  els.goalHeading.textContent = isYear ? "年間目標" : "月間目標";
  els.statsModeBtns.forEach((b) => b.classList.toggle("active", b.dataset.statsMode === statsMode));
  if (els.statsSubtabs) els.statsSubtabs.classList.toggle("mode-month", statsMode === "month");
  const months = isYear
    ? monthStats(statsYear).map((m) => ({ ...m, label: `${m.month}月`, title: `${statsYear}年${m.month}月` }))
    : dayStats(mYear, mMonth).map((d) => ({ ...d, label: (d.day === 1 || d.day % 5 === 0) ? `${d.day}日` : "", title: `${mYear}年${mMonth}月${d.day}日` }));
  let goal;
  if (isYear) {
    state.annualGoals = state.annualGoals || {};
    if (state.annualGoals[statsYear] == null) {
      state.annualGoals[statsYear] = statsYear === new Date().getFullYear() ? (state.annualGoal || 12) : 12;
    }
    goal = state.annualGoals[statsYear];
  } else {
    state.monthlyGoals = state.monthlyGoals || {};
    const key = `${mYear}-${String(mMonth).padStart(2, "0")}`;
    if (state.monthlyGoals[key] == null) state.monthlyGoals[key] = 2;
    goal = state.monthlyGoals[key];
  }
  els.seriesBtns.forEach((b) => b.classList.toggle("active", !!seriesVisible[b.dataset.series]));
  // 複合グラフ：ページ=折れ線（左軸）、分数=折れ線（右軸）、読了=月ごとの棒
  const W = 720, H = 280, padL = 46, padR = 46, padT = 30, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const scale = chartScale(
    Math.max(0, ...months.map((m) => m.pages)),
    Math.max(0, ...months.map((m) => m.minutes)),
    Math.max(0, ...months.map((m) => m.finished)),
  );
  const { divisions, stepPages, stepMinutes, maxPages, maxMinutes, maxFinished } = scale;
  const slot = plotW / months.length, barW = Math.min(34, slot * 0.56);
  const cx = (i) => padL + slot * i + slot / 2;
  const yPages = (v) => padT + plotH - (v / maxPages) * plotH;
  const yMinutes = (v) => padT + plotH - (v / maxMinutes) * plotH;
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${periodLabel}のページ数・分数・読了冊数">`;
  for (let i = 0; i <= divisions; i += 1) {
    const y = padT + plotH - (plotH / divisions) * i;
    svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="chart-grid"/>`;
    if (seriesVisible.pages) svg += `<text x="${padL - 6}" y="${y + 4}" class="chart-axis axis-pages" text-anchor="end">${stepPages * i}</text>`;
    if (seriesVisible.minutes) svg += `<text x="${W - padR + 6}" y="${y + 4}" class="chart-axis axis-minutes">${stepMinutes * i}</text>`;
  }
  const yFinished = (v) => padT + plotH - (v / maxFinished) * plotH;
  if (seriesVisible.finished) {
    months.forEach((m, i) => {
      const y = yFinished(m.finished);
      svg += `<rect x="${cx(i) - barW / 2}" y="${y}" width="${barW}" height="${Math.max(padT + plotH - y, m.finished ? 2 : 0)}" class="bar-finished"/>`;
    });
  }
  // 折れ線は通常の滑らかな曲線（Catmull-Rom→ベジェ）。制御点は描画範囲内に収める
  const smoothPath = (yOf) => {
    const pts = months.map((m, i) => [cx(i), yOf(m)]);
    if (pts.length < 3) return pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join("");
    const clampY = (y) => Math.max(padT, Math.min(padT + plotH, y));
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = clampY(p1[1] + (p2[1] - p0[1]) / 6);
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = clampY(p2[1] - (p3[1] - p1[1]) / 6);
      d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0]},${p2[1]}`;
    }
    return d;
  };
  if (seriesVisible.pages) {
    svg += `<path d="${smoothPath((m) => yPages(m.pages))}" class="line-pages"/>`;
    months.forEach((m, i) => {
      svg += `<circle cx="${cx(i)}" cy="${yPages(m.pages)}" r="4" class="dot-pages"/>`;
    });
  }
  if (seriesVisible.minutes) {
    svg += `<path d="${smoothPath((m) => yMinutes(m.minutes))}" class="line-minutes"/>`;
    months.forEach((m, i) => {
      svg += `<circle cx="${cx(i)}" cy="${yMinutes(m.minutes)}" r="4" class="dot-minutes"/>`;
    });
  }
  months.forEach((m, i) => {
    svg += `<text x="${cx(i)}" y="${H - 8}" class="chart-axis" text-anchor="middle">${m.label}</text>`;
    svg += `<rect x="${padL + slot * i}" y="${padT}" width="${slot}" height="${plotH}" class="chart-hover" data-month="${i}"/>`;
  });
  svg += `<line id="chartGuide" y1="${padT}" y2="${padT + plotH}" class="chart-guide hidden"/>`;
  svg += "</svg>";
  els.yearChart.innerHTML = svg;
  // ホバーで月ごとの数値をツールチップ表示
  const guide = els.yearChart.querySelector("#chartGuide");
  els.yearChart.querySelectorAll(".chart-hover").forEach((rect) => {
    const show = (e) => {
      const m = months[Number(rect.dataset.month)];
      els.chartTooltip.innerHTML = `<strong>${m.title}</strong><br><span class="tt-pages">● ページ：${m.pages}ページ</span><br><span class="tt-minutes">● 分数：${m.minutes}分</span><br><span class="tt-finished">● 読了：${m.finished}冊</span>`;
      els.chartTooltip.classList.remove("hidden");
      guide.setAttribute("x1", cx(Number(rect.dataset.month)));
      guide.setAttribute("x2", cx(Number(rect.dataset.month)));
      guide.classList.remove("hidden");
      const wrap = els.yearChart.parentElement.getBoundingClientRect();
      const x = (e.touches ? e.touches[0].clientX : e.clientX) - wrap.left;
      const y = (e.touches ? e.touches[0].clientY : e.clientY) - wrap.top;
      els.chartTooltip.style.left = `${Math.min(x + 14, wrap.width - 150)}px`;
      els.chartTooltip.style.top = `${Math.max(0, y - 10)}px`;
    };
    const hide = () => { els.chartTooltip.classList.add("hidden"); guide.classList.add("hidden"); };
    rect.addEventListener("mousemove", show);
    rect.addEventListener("mouseleave", hide);
    rect.addEventListener("touchstart", show, { passive: true });
    rect.addEventListener("touchend", hide);
  });
  const totals = months.reduce((a, m) => ({ pages: a.pages + m.pages, minutes: a.minutes + m.minutes, finished: a.finished + m.finished }), { pages: 0, minutes: 0, finished: 0 });
  // 年間目標（表示中の年ごとに別の値を保持）
  const goalFinished = totals.finished;
  const pct = Math.min(100, Math.round((goalFinished / goal) * 100));
  els.annualGoalInput.value = goal;
  els.goalRingText.textContent = `${pct}%`;
  els.goalRingFill.style.strokeDashoffset = String(327 * (1 - pct / 100));
  els.annualGoalYearLabel.textContent = periodLabel;
  els.annualGoalText.textContent = `${periodLabel}は ${goalFinished} / ${goal}冊読了${goalFinished >= goal ? "。目標達成！" : `（あと${goal - goalFinished}冊）`}`;
  els.statsSummary.textContent = `${periodLabel}は合計 ${totals.pages}ページ、${totals.minutes}分、${totals.finished}冊読了しました。`;
  // 優先表示：今日／今月／年間目標まで（表示期間によらず現在の実績）
  const nowD = new Date();
  const sumSessions = (list) => list.reduce((a, s) => ({ pages: a.pages + (s.pages || 0), minutes: a.minutes + (s.minutes || 0) }), { pages: 0, minutes: 0 });
  const todaySum = sumSessions(sessionsOn(todayKey()));
  const monthPrefix = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}-`;
  const monthSum = sumSessions(state.sessions.filter((s) => String(s.date).startsWith(monthPrefix)));
  const yearGoal = (state.annualGoals && state.annualGoals[nowD.getFullYear()]) || state.annualGoal || 12;
  const yearFinished = finishedBooks().filter((b) => b.finishedAt && String(b.finishedAt).startsWith(`${nowD.getFullYear()}-`)).length;
  els.statToday.textContent = `${todaySum.pages}ページ`;
  els.statTodaySub.textContent = `${todaySum.minutes}分`;
  els.statMonth.textContent = `${monthSum.pages}ページ`;
  els.statMonthSub.textContent = `${monthSum.minutes}分`;
  els.statGoalLeft.textContent = yearFinished >= yearGoal ? "達成" : `あと${yearGoal - yearFinished}冊`;
  els.statGoalSub.textContent = `${yearFinished} / ${yearGoal}冊`;
}
els.seriesBtns.forEach((btn) => btn.addEventListener("click", () => {
  seriesVisible[btn.dataset.series] = !seriesVisible[btn.dataset.series];
  renderStats();
}));
els.statsModeBtns.forEach((btn) => btn.addEventListener("click", () => { statsMode = btn.dataset.statsMode; renderStats(); }));
els.statsPrev.addEventListener("click", () => {
  if (statsMode === "year") statsYear -= 1; else statsCursor.setMonth(statsCursor.getMonth() - 1);
  renderStats();
});
els.annualGoalInput.addEventListener("change", () => {
  const v = Math.max(1, Math.min(1000, Number(els.annualGoalInput.value || 1)));
  if (statsMode === "year") {
    state.annualGoals = state.annualGoals || {};
    state.annualGoals[statsYear] = v;
    if (statsYear === new Date().getFullYear()) state.annualGoal = v;
  } else {
    state.monthlyGoals = state.monthlyGoals || {};
    state.monthlyGoals[`${statsCursor.getFullYear()}-${String(statsCursor.getMonth() + 1).padStart(2, "0")}`] = v;
  }
  save(); renderStats();
});
els.statsNext.addEventListener("click", () => {
  if (statsMode === "year") statsYear += 1; else statsCursor.setMonth(statsCursor.getMonth() + 1);
  renderStats();
});

// ---------- 設定 ----------
els.themeBtns.forEach((btn) => btn.addEventListener("click", () => {
  state.theme = btn.dataset.theme; save(); render();
}));
// 本のデザイン選択（背表紙数冊のミニプレビュー付き）
const DESIGN_PREVIEW_BOOKS = [
  { title: "こころ", author: "夏目漱石" },
  { title: "雪国", author: "川端康成" },
  { title: "羅生門", author: "芥川龍之介" },
  { title: "草枕", author: "夏目漱石" },
  { title: "破戒", author: "島崎藤村" },
];
function renderBookDesignOptions() {
  const current = currentBookDesign();
  els.bookDesignBtns.innerHTML = "";
  Object.entries(SPINE_THEMES).forEach(([key, def]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `design-option${key === current ? " active" : ""}`;
    btn.dataset.bookDesign = key;
    btn.setAttribute("aria-pressed", key === current ? "true" : "false");
    const preview = document.createElement("span");
    preview.className = "design-preview";
    preview.setAttribute("aria-hidden", "true");
    DESIGN_PREVIEW_BOOKS.forEach((sample) => {
      const mini = document.createElement("span");
      mini.className = "spine";
      const look = styleSpine(mini, sample, key);
      mini.style.width = "21px";
      mini.style.height = `${60 + (look.hash % 3) * 5}px`;
      mini.style.fontSize = "9px";
      const titleEl = document.createElement("span");
      titleEl.className = "spine-title";
      titleEl.textContent = sample.title;
      mini.append(titleEl, spineOrnEl());
      preview.appendChild(mini);
    });
    const name = document.createElement("span");
    name.className = "design-name";
    name.textContent = def.label;
    btn.append(preview, name);
    els.bookDesignBtns.appendChild(btn);
  });
}
els.bookDesignBtns.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-book-design]");
  if (!btn || !SPINE_THEMES[btn.dataset.bookDesign]) return;
  state.bookDesign = btn.dataset.bookDesign;
  save(); render();
});
els.soundToggle.addEventListener("change", () => {
  state.sound = els.soundToggle.checked; save();
});
els.autoBreakToggle.addEventListener("change", () => {
  state.autoBreak = els.autoBreakToggle.checked; save();
});

// ---------- 描画 ----------
// 閉じている画面の再描画は開くときまで遅らせる（記録のたびに全画面を
// 作り直すと重いため）。初回だけは全画面を描画しておき、
// 起動直後のウォームアップで描画状態を保持させる。
const panelsDirty = new Set();
let firstRender = true;
function renderPanelNow(tab) {
  if (tab === "shelf") renderBooks();
  else if (tab === "stats") renderStats();
  else if (tab === "calendar") { renderCalendar(); renderDayDetail(); }
  else if (tab === "settings") renderBookDesignOptions();
  panelsDirty.delete(tab);
}
function render() {
  document.body.dataset.theme = state.theme === "light" ? "light" : "dark";
  renderRoomCalendar();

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

  els.finishedTotal.textContent = finishedBooks().length;
  els.favoriteCount.textContent = state.books.filter((b) => b.favorite).length;
  els.totalPages.textContent = state.sessions.reduce((a, s) => a + s.pages, 0);
  els.totalMinutes.textContent = state.sessions.reduce((a, s) => a + (s.minutes || 0), 0);

  els.themeBtns.forEach((b) => b.classList.toggle("active", b.dataset.theme === (state.theme === "light" ? "light" : "dark")));
  els.soundToggle.checked = state.sound !== false;
  els.autoBreakToggle.checked = state.autoBreak !== false;
  const wantBooks = state.books.filter((b) => b.status === "want");
  renderDraftHistory();
  els.draftStart.disabled = wantBooks.length < 2;
  els.draftStart.textContent = wantBooks.length < 2 ? "ドラフト開始（積読2冊以上で可能）" : "ドラフト開始";
  // 初回導線：本が0冊のときだけ本棚を光らせ、ラベルで登録先を示す
  const shelfObj = document.querySelector(".room-shelf");
  if (shelfObj) {
    const empty = state.books.length === 0;
    shelfObj.classList.toggle("guide-glow", empty);
    const plate = shelfObj.querySelector(".plate");
    if (plate) plate.textContent = empty ? "本を登録" : "本棚";
  }
  fillBookSelects();
  for (const tab of ["shelf", "stats", "calendar", "settings"]) {
    if (firstRender || openTab === tab) renderPanelNow(tab);
    else panelsDirty.add(tab);
  }
  renderTimer();
  firstRender = false;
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


// ---------- 部屋型ナビ（本棚の背表紙・壁掛けカレンダーの生成） ----------
function buildRoomShelf() {
  const frame = $("navShelfFrame");
  if (!frame || frame.childElementCount) return;
  const colors = ["#f2b8c6","#a8d8c8","#c3b2e0","#9ec8e8","#f6c9a0","#f4e3b2","#b5cfae","#f2dc8e","#f6cdd5","#a5dcd8","#cdb4e4","#f8cfae","#e8a7b8","#bfe0a8","#aebfe8","#d9b8e6","#ecd2c0","#f4b49a"];
  let seed = 42;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let r = 0; r < 4; r++) {
    const row = document.createElement("span");
    row.className = "nav-shelf-row";
    let w = 0;
    const frameW = frame.clientWidth || 292;
    const scale = frameW < 160 ? 0.42 : 1;
    while (w < frameW - 40) {
      const bw = (11 + rnd() * 13) * scale;
      const spine = document.createElement("span");
      spine.className = "nav-spine";
      spine.style.width = `${bw}px`;
      spine.style.height = `${62 + rnd() * 30}%`;
      const c = colors[Math.floor(rnd() * colors.length)];
      spine.style.background = `linear-gradient(90deg,rgba(0,0,0,.18),rgba(255,255,255,.14) 30%,rgba(0,0,0,.12)),${c}`;
      if (rnd() < 0.14) spine.style.transform = "rotate(-4deg)";
      row.appendChild(spine);
      w += bw + 2;
    }
    frame.appendChild(row);
  }
}
let roomCalSignature = null;
function renderRoomCalendar() {
  const grid = $("navCalGrid");
  if (!grid) return;
  const now = new Date();
  const signature = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}|${state.sessions.filter((x) => x.pages > 0).map((x) => x.date).join(",")}`;
  if (signature === roomCalSignature && grid.childElementCount) return;
  roomCalSignature = signature;
  const monthEl = $("navCalMonth");
  const monthEnEl = $("navCalMonthEn");
  if (monthEl) monthEl.textContent = String(now.getMonth() + 1);
  if (monthEnEl) monthEnEl.textContent = ["JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"][now.getMonth()];
  const readDays = new Set(state.sessions.filter((x) => x.pages > 0).map((x) => x.date));
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  grid.innerHTML = "";
  for (let d = 1; d <= lastDay; d++) {
    const cell = document.createElement("i");
    cell.textContent = String(d);
    const key = dayKey(new Date(now.getFullYear(), now.getMonth(), d));
    if (d === now.getDate()) cell.className = "today";
    else if (readDays.has(key)) cell.className = "read";
    grid.appendChild(cell);
  }
}

// 画面ポップアップ：初期表示は部屋のみ。オブジェクトを押すと部屋の上に被さって開く
// 非表示パネルは display:none で捨てず panel-off（content-visibility:hidden）で
// 描画状態を保持し、開くたびの再レイアウト・再描画を避ける
const tabBtns = [...document.querySelectorAll("[data-tab]")];
const panels = [...document.querySelectorAll("[data-panel]")];
panels.forEach((panel) => { panel.classList.add("panel-off"); panel.removeAttribute("hidden"); });
let closeTimer = null;
let warmupCancelled = false;
function openScreen(tab) {
  clearTimeout(closeTimer);
  warmupCancelled = true;
  const center = document.querySelector(".scene-center");
  if (center) center.classList.remove("warming");
  if (panelsDirty.has(tab)) renderPanelNow(tab);
  openTab = tab;
  document.body.dataset.openTab = tab;
  tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  panels.forEach((panel) => { panel.classList.toggle("panel-off", panel.dataset.panel !== tab); });
  document.body.classList.add("popup-open");
  if (tab === "shelf") renderSpines();
  if (tab === "today") applyResume();
  if (center) center.scrollTop = 0;
}
function closeScreen() {
  openTab = null;
  delete document.body.dataset.openTab;
  tabBtns.forEach((b) => b.classList.remove("active"));
  document.body.classList.remove("popup-open");
  // フェードアウトが終わってから中身を隠す（かくつき防止）
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => { if (!openTab) panels.forEach((panel) => { panel.classList.add("panel-off"); }); }, 260);
}
// 起動直後の空き時間に各画面を一度だけ見えないまま描画しておき、
// 初めて開くときの描画コストを先に払っておく
function warmupPanels() {
  const center = document.querySelector(".scene-center");
  if (!center) return;
  const queue = panels.map((p) => p.dataset.panel);
  const idle = window.requestIdleCallback
    ? (fn) => window.requestIdleCallback(fn, { timeout: 1200 })
    : (fn) => setTimeout(fn, 60);
  const step = () => {
    if (warmupCancelled || openTab) { center.classList.remove("warming"); return; }
    const tab = queue.shift();
    if (!tab) {
      panels.forEach((panel) => panel.classList.add("panel-off"));
      center.classList.remove("warming");
      return;
    }
    center.classList.add("warming");
    panels.forEach((panel) => panel.classList.toggle("panel-off", panel.dataset.panel !== tab));
    // 2フレーム待って描画を確定させてから次へ
    requestAnimationFrame(() => requestAnimationFrame(() => idle(step)));
  };
  idle(step);
}
tabBtns.forEach((btn) => btn.addEventListener("click", () => {
  if (openTab === btn.dataset.tab) closeScreen();
  else openScreen(btn.dataset.tab);
}));
const screenBackdrop = $("screenBackdrop");
if (screenBackdrop) screenBackdrop.addEventListener("click", closeScreen);
const screenClose = $("screenClose");
if (screenClose) screenClose.addEventListener("click", closeScreen);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !openTab) return;
  // 記録・お気に入り・編集などの既存モーダルが開いている間はそちらを優先
  const topModalOpen = [...document.querySelectorAll(".modal,.fav-popup")].some((m) => !m.classList.contains("hidden"));
  if (!topModalOpen) closeScreen();
});

els.spineSort.value = currentSortMode();
els.manualDate.value = todayKey();
els.focusCustom.value = state.focusMinutes;
els.breakCustom.value = state.breakMinutes || 5;
syncFinishedUnknownVisibility();
buildRoomShelf();
render();
applyResume();
warmupPanels();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* オフライン対応は任意 */ });
}
