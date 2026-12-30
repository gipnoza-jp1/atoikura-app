// アトイクラ Web版
// 「今日」は開いた端末の日付（new Date()）と連動する
// 記録は最初は空っぽ。記録すると日ごとの金額・内訳に反映される
const NOW = new Date();
const state = {
  profileName: "アトイクラユーザー",
  profileImage: null,
  setupDone: false,
  budget: 25000,
  startDay: 1,          // 月のはじまる日
  today: NOW.getDate(),
  thisYear: NOW.getFullYear(),
  thisMonth: NOW.getMonth(),
  byDate: {},           // "年-月-日" → その日の合計
  breakdownByMonth: {}, // "年-月" → {外食, コンビニ, 自炊, その他}
  records: [],
  nextRecordId: 1,
  recordAmount: "0",
  recordCat: "コンビニ",
  calc: {expr:"", value:0, lastOp:null, lastNum:null, fresh:true},
  viewYear: NOW.getFullYear(),       // カレンダーで表示中の月（初期位置は今月）
  viewMonth: NOW.getMonth(),
  selectedDay: NOW.getDate(),
  budgetReturn: "home", // 予算設定の決定後に戻る画面
};

const yen = n => n.toLocaleString("ja-JP");
const dateKey = (y,m,d) => `${y}-${m}-${d}`;
const monthKey = (y,m) => `${y}-${m}`;
function monthBreakdown(y, m){
  const k = monthKey(y,m);
  if (!state.breakdownByMonth[k]) state.breakdownByMonth[k] = {"外食":0, "コンビニ":0, "自炊":0, "その他":0};
  return state.breakdownByMonth[k];
}
// 今月使った額（今月の日付の記録だけを合計）
const used = () => Object.entries(state.byDate)
  .filter(([k]) => k.startsWith(monthKey(state.thisYear, state.thisMonth) + "-"))
  .reduce((a,[,v]) => a+v, 0);
const remain = () => state.budget - used();
const isThisMonth = () => state.viewYear===state.thisYear && state.viewMonth===state.thisMonth;

// 「あと何日」：はじまる日を基準にした期間の終わりまでの日数
function periodDaysLeft(){
  const today = new Date(state.thisYear, state.thisMonth, state.today);
  const sd = state.startDay;
  const end = (state.today >= sd)
    ? new Date(state.thisYear, state.thisMonth+1, sd-1)
    : new Date(state.thisYear, state.thisMonth, sd-1);
  return Math.round((end - today) / 86400000);
}

// ---------- 画面遷移 ----------
const tabOf = {home:"home", record:"record", done:"record", calendar:"calendar", graph:"calendar", calc:"calc", settings:"settings", budget:null, splash:null};
function go(name){
  document.querySelectorAll(".screen").forEach(s=>s.classList.remove("active"));
  document.getElementById("screen-"+name).classList.add("active");
  const tabbar = document.getElementById("tabbar");
  const hasTab = document.getElementById("screen-"+name).classList.contains("has-tab");
  tabbar.hidden = !hasTab;
  document.querySelectorAll(".tabbar button").forEach(b=>
    b.classList.toggle("active", b.dataset.tab === tabOf[name]));
  if (name === "record" && !state.editOpening) resetRecordForm();
  window.scrollTo(0,0);
}
document.querySelectorAll("[data-go]").forEach(b=>
  b.addEventListener("click", ()=>{
    if (b.dataset.go === "budget"){
      // 予算設定が済んでいたら、設定画面を飛ばして直接ホームへ
      if (state.setupDone){ go("home"); } else { openBudget("home"); }
      return;
    }
    go(b.dataset.go);
  }));

// ---------- ホーム ----------
function messageFor(pct){
  if (pct >= 50) return "まだまだ余裕あるよ";
  if (pct >= 25) return "まだ余裕あるよ";
  if (pct > 0)   return "あと少し、様子を見ながらね";
  return "今月はここまで。おつかれさま";
}
function renderHome(){
  const u = used(), r = remain();
  const pct = state.budget > 0 ? Math.max(0, Math.round(r / state.budget * 100)) : 0;
  document.getElementById("remain-amount").textContent = yen(r);
  document.getElementById("used-amount").textContent = yen(u);
  document.getElementById("remain-pct").textContent = pct;
  document.getElementById("remain-bar").style.width = pct + "%";
  document.getElementById("remain-message").textContent = messageFor(pct);
  const daysLeft = periodDaysLeft();
  document.getElementById("days-left").textContent = daysLeft;
  document.getElementById("per-day").textContent =
    yen(Math.max(0, Math.floor(r / Math.max(1,daysLeft) / 10) * 10));
  document.getElementById("budget-view").textContent = yen(state.budget);
  document.querySelector(".budget-view2").textContent = yen(state.budget);
  document.querySelectorAll(".used-view").forEach(e=>e.textContent = yen(u));
  document.getElementById("home-month").textContent = `${state.thisMonth+1}月`;
  const list = document.getElementById("recent-list");
  list.innerHTML = state.records.slice(0,3).map(rec=>
    `<li><span class="cat">${rec.cat}</span><span class="desc">${rec.month+1}/${rec.day}　${rec.desc}</span><span class="amt">${yen(rec.amount)}円</span><button class="edit-btn" data-edit="${rec.id}">編集</button><button class="del-btn" data-del="${rec.id}">削除</button></li>`
  ).join("") || `<li><span class="desc">記録はまだないよ</span></li>`;
  bindDeleteButtons(list);
}

// ---------- 記録の削除 ----------
function deleteRecord(id){
  const i = state.records.findIndex(r=>r.id===id);
  if (i < 0) return;
  const rec = state.records[i];
  const dk = dateKey(rec.year, rec.month, rec.day);
  state.byDate[dk] = Math.max(0, (state.byDate[dk]||0) - rec.amount);
  if (state.byDate[dk] === 0) delete state.byDate[dk];
  const bd = monthBreakdown(rec.year, rec.month);
  bd[rec.cat] = Math.max(0, bd[rec.cat] - rec.amount);
  state.records.splice(i,1);
  renderAll();
}
let pendingDeleteId = null;
let deleteReturnFocus = null;
const deleteModal = document.getElementById("delete-modal");
function openDeleteModal(id, rec){
  pendingDeleteId = id;
  deleteReturnFocus = document.activeElement;
  document.getElementById("delete-desc").textContent =
    `${rec.month+1}月${rec.day}日　${rec.cat}　${yen(rec.amount)}円`;
  deleteModal.hidden = false;
  document.getElementById("delete-cancel").focus();
}
function closeDeleteModal(){
  deleteModal.hidden = true;
  const target = deleteReturnFocus;
  deleteReturnFocus = null;
  if (target && target.isConnected && !target.disabled){
    target.focus();
    if (document.activeElement === target) return;
  }
  const activeScreen = document.querySelector(".screen.active");
  const fallback = activeScreen && activeScreen.querySelector(".screen-title");
  if (fallback){
    fallback.setAttribute("tabindex", "-1");
    fallback.focus();
  }
}
function bindDeleteButtons(root){
  root.querySelectorAll("[data-edit]").forEach(b=>
    b.addEventListener("click", ()=>openEdit(parseInt(b.dataset.edit,10))));
  root.querySelectorAll("[data-del]").forEach(b=>
    b.addEventListener("click", ()=>{
      const id = parseInt(b.dataset.del,10);
      const rec = state.records.find(r=>r.id===id);
      if (!rec) return;
      openDeleteModal(id, rec);
    }));
}
document.getElementById("delete-cancel").addEventListener("click", ()=>{
  pendingDeleteId = null;
  closeDeleteModal();
});
document.getElementById("delete-ok").addEventListener("click", ()=>{
  if (pendingDeleteId !== null) deleteRecord(pendingDeleteId);
  pendingDeleteId = null;
  closeDeleteModal();
});
deleteModal.addEventListener("click", (e)=>{
  if (e.target.id === "delete-modal"){
    pendingDeleteId = null;
    closeDeleteModal();
  }
});
deleteModal.addEventListener("keydown", (e)=>{
  if (e.key === "Escape"){
    e.preventDefault();
    pendingDeleteId = null;
    closeDeleteModal();
    return;
  }
  if (e.key !== "Tab") return;
  const focusable = [...deleteModal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(el=>el.getClientRects().length > 0);
  if (!focusable.length){ e.preventDefault(); return; }
  const first = focusable[0], last = focusable[focusable.length-1];
  if (e.shiftKey && (document.activeElement === first || !deleteModal.contains(document.activeElement))){
    e.preventDefault(); last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !deleteModal.contains(document.activeElement))){
    e.preventDefault(); first.focus();
  }
});

// ---------- 予算・はじまる日の設定 ----------
function openBudget(returnTo){
  state.budgetReturn = returnTo;
  document.getElementById("budget-input").value = state.budget;
  document.getElementById("startday-select").value = String(state.startDay);
  go("budget");
}
document.getElementById("settings-budget").addEventListener("click", ()=>openBudget("settings"));
document.getElementById("same-as-last").addEventListener("click", ()=>{
  document.getElementById("budget-input").value = state.budget;
});
document.getElementById("budget-decide").addEventListener("click", ()=>{
  const v = parseInt(document.getElementById("budget-input").value, 10);
  if (!isNaN(v) && v > 0) state.budget = v;
  state.startDay = parseInt(document.getElementById("startday-select").value, 10) || 1;
  state.setupDone = true;
  renderSettings(); renderAll();
  go(state.budgetReturn);
});
function renderSettings(){
  document.getElementById("setting-budget-view").textContent = yen(state.budget);
  document.getElementById("setting-startday-view").textContent = state.startDay;
}

// ---------- 記録 ----------
document.querySelectorAll("#category-grid .category").forEach(b=>
  b.addEventListener("click", ()=>{
    document.querySelectorAll("#category-grid .category").forEach(x=>x.classList.remove("selected"));
    b.classList.add("selected"); state.recordCat = b.dataset.cat;
  }));
document.querySelectorAll("#record-keypad button").forEach(b=>
  b.addEventListener("click", ()=>{
    if (b.dataset.key === "del") state.recordAmount = state.recordAmount.slice(0,-1) || "0";
    else if (state.recordAmount.replace(/^0+/,"").length < 7)
      state.recordAmount = (state.recordAmount === "0" ? b.textContent : state.recordAmount + b.textContent);
    document.getElementById("record-amount").textContent = yen(parseInt(state.recordAmount,10) || 0);
  }));
// 日付の初期値は今日。記録画面を開くたびに今日へ戻す
function todayISO(){
  const p = n => String(n).padStart(2,"0");
  return `${state.thisYear}-${p(state.thisMonth+1)}-${p(state.today)}`;
}
function resetRecordDate(){
  const input = document.getElementById("record-date-input");
  input.value = todayISO();
  updateRecordDateNote();
}
// 記録画面を「新規入力」の状態に戻す（編集モードも解除）
function resetRecordForm(){
  state.editingId = null;
  document.getElementById("record-submit").textContent = "記録する";
  state.recordAmount = "0";
  document.getElementById("record-amount").textContent = "0";
  document.getElementById("record-memo").value = "";
  resetRecordDate();
}
// 編集ボタン：記録画面にその記録の内容を入れて開く
function openEdit(id){
  const rec = state.records.find(r=>r.id===id);
  if (!rec) return;
  state.editOpening = true;
  state.editingId = id;
  go("record");
  state.editOpening = false;
  state.recordAmount = String(rec.amount);
  document.getElementById("record-amount").textContent = yen(rec.amount);
  state.recordCat = rec.cat;
  document.querySelectorAll("#category-grid .category").forEach(x=>
    x.classList.toggle("selected", x.dataset.cat === rec.cat));
  const p = n => String(n).padStart(2,"0");
  document.getElementById("record-date-input").value = `${rec.year}-${p(rec.month+1)}-${p(rec.day)}`;
  updateRecordDateNote();
  document.getElementById("record-memo").value = (rec.desc === "メモなし") ? "" : rec.desc;
  document.getElementById("record-submit").textContent = "変更を保存する";
}
function updateRecordDateNote(){
  const input = document.getElementById("record-date-input");
  const note = document.getElementById("record-date-note");
  if (!input.value) return;
  const [y,m,d] = input.value.split("-").map(Number);
  const isToday = (y===state.thisYear && m-1===state.thisMonth && d===state.today);
  note.textContent = isToday ? "今日が選ばれているよ" : `${m}月${d}日の記録になるよ`;
}
document.getElementById("record-date-input").addEventListener("change", updateRecordDateNote);
document.getElementById("record-submit").addEventListener("click", ()=>{
  const amount = parseInt(state.recordAmount,10) || 0;
  if (amount <= 0) return;
  const memo = document.getElementById("record-memo").value.trim() || "メモなし";
  const dv = document.getElementById("record-date-input").value || todayISO();
  const [ry, rm, rd] = dv.split("-").map(Number);
  const recMonth = rm - 1;
  if (state.editingId !== null && state.editingId !== undefined){
    // 編集中：古い分の集計を引いてから、新しい内容で入れ直す
    const rec = state.records.find(r=>r.id===state.editingId);
    if (rec){
      const oldKey = dateKey(rec.year, rec.month, rec.day);
      state.byDate[oldKey] = (state.byDate[oldKey] || 0) - rec.amount;
      if (state.byDate[oldKey] <= 0) delete state.byDate[oldKey];
      monthBreakdown(rec.year, rec.month)[rec.cat] -= rec.amount;
      rec.day = rd; rec.month = recMonth; rec.year = ry;
      rec.cat = state.recordCat; rec.desc = memo; rec.amount = amount;
    }
    state.editingId = null;
    document.getElementById("record-submit").textContent = "記録する";
  } else {
    state.records.unshift({id:state.nextRecordId++, day:rd, month:recMonth, year:ry, cat:state.recordCat, desc:memo, amount});
  }
  const dk = dateKey(ry, recMonth, rd);
  state.byDate[dk] = (state.byDate[dk] || 0) + amount;
  monthBreakdown(ry, recMonth)[state.recordCat] += amount;
  // カレンダーは記録した月・日を開く
  state.viewYear = ry; state.viewMonth = recMonth; state.selectedDay = rd;
  document.getElementById("done-detail").textContent = `${rm}月${rd}日　${state.recordCat}　${yen(amount)}円`;
  document.getElementById("done-remain").textContent = yen(remain());
  state.recordAmount = "0";
  document.getElementById("record-amount").textContent = "0";
  renderAll(); go("done");
});

// ---------- カレンダー（月移動つき） ----------
document.getElementById("cal-prev").addEventListener("click", ()=>{
  state.viewMonth--; if (state.viewMonth < 0){ state.viewMonth = 11; state.viewYear--; }
  state.selectedDay = 1; renderCalendar();
});
document.getElementById("cal-next").addEventListener("click", ()=>{
  state.viewMonth++; if (state.viewMonth > 11){ state.viewMonth = 0; state.viewYear++; }
  state.selectedDay = 1; renderCalendar();
});
function renderCalendar(){
  const y = state.viewYear, m = state.viewMonth;
  const daysInMonth = new Date(y, m+1, 0).getDate();
  const firstWeekday = new Date(y, m, 1).getDay(); // 日曜=0
  const daily = {};
  Object.entries(state.byDate).forEach(([k,v])=>{
    const [ky,km,kd] = k.split("-").map(Number);
    if (ky===y && km===m) daily[kd] = v;
  });
  document.getElementById("cal-title").textContent = `${y}年 ${m+1}月`;
  const monthUsed = Object.values(daily).reduce((a,b)=>a+b,0);
  document.getElementById("cal-summary").textContent = isThisMonth()
    ? `あと${periodDaysLeft()}日 ／ 今月使った額 ${yen(monthUsed)}円`
    : `${m+1}月使った額 ${yen(monthUsed)}円`;
  const grid = document.getElementById("cal-grid");
  grid.innerHTML = "";
  for (let i=0; i<firstWeekday; i++){
    const d=document.createElement("div"); d.className="cal-cell empty"; grid.appendChild(d);
  }
  for (let day=1; day<=daysInMonth; day++){
    const d=document.createElement("button");
    d.type = "button";
    d.className = "cal-cell" + (isThisMonth() && day===state.today ? " today" : "") + (day===state.selectedDay ? " selected" : "");
    d.setAttribute("aria-pressed", day===state.selectedDay ? "true" : "false");
    if (isThisMonth() && day===state.today) d.setAttribute("aria-current", "date");
    d.innerHTML = `<div class="day">${day}</div>` +
      (daily[day] ? `<div class="amt">${yen(daily[day])}</div>` : "");
    d.addEventListener("click", ()=>{ state.selectedDay = day; renderCalendar(); });
    grid.appendChild(d);
  }
  if (state.selectedDay > daysInMonth) state.selectedDay = 1;
  renderCalDetail();
}
function renderCalDetail(){
  const day = state.selectedDay, m = state.viewMonth, y = state.viewYear;
  document.getElementById("cal-detail-title").textContent = `${m+1}月${day}日の記録`;
  const list = document.getElementById("cal-detail-list");
  const recs = state.records.filter(r=>r.day===day && r.month===m && r.year===y);
  if (recs.length===0){
    list.innerHTML = `<li><span class="desc">記録はまだないよ</span></li>`;
    return;
  }
  list.innerHTML = recs.map(r=>
    `<li><span class="cat">${r.cat}</span><span class="desc">${r.desc}</span><span class="amt">${yen(r.amount)}円</span><button class="edit-btn" data-edit="${r.id}">編集</button><button class="del-btn" data-del="${r.id}">削除</button></li>`).join("");
  bindDeleteButtons(list);
}

// ---------- グラフ ----------
state.graphOffset = 0; // グラフの表示窓を何か月ずらしているか（0=今月まで）
function renderGraph(){
  // 表示中の7か月分。全部、実際の記録（byDate）から月ごとに合計する
  const months = [];
  for (let i=6; i>=0; i--){
    const dt = new Date(state.thisYear, state.thisMonth - state.graphOffset - i, 1);
    const prefix = monthKey(dt.getFullYear(), dt.getMonth()) + "-";
    const total = Object.entries(state.byDate)
      .filter(([k]) => k.startsWith(prefix))
      .reduce((a,[,v]) => a+v, 0);
    months.push([`${dt.getMonth()+1}月`, total]);
  }
  const max = Math.max(1, ...months.map(m=>m[1]));
  document.getElementById("month-chart").innerHTML = months.map(([lab,v])=>
    `<div class="col"><span class="val">${yen(v)}</span><div class="bar" style="height:${v===0 ? 0 : Math.max(4, Math.round(v/max*130))}px"></div><span class="lab">${lab}</span></div>`).join("");
  const firstDt = new Date(state.thisYear, state.thisMonth - state.graphOffset - 6, 1);
  const lastDt = new Date(state.thisYear, state.thisMonth - state.graphOffset, 1);
  document.getElementById("graph-range").textContent =
    `${firstDt.getFullYear()}年${firstDt.getMonth()+1}月 〜 ${lastDt.getFullYear()}年${lastDt.getMonth()+1}月`;
  document.getElementById("graph-next").disabled = (state.graphOffset === 0);
  const breakdown = monthBreakdown(lastDt.getFullYear(), lastDt.getMonth());
  const total = Math.max(1, Object.values(breakdown).reduce((sum, value)=>sum+value,0));
  document.getElementById("breakdown-title").textContent =
    `${lastDt.getFullYear()}年${lastDt.getMonth()+1}月の種類別の内訳`;
  document.getElementById("breakdown").innerHTML =
    Object.entries(breakdown).map(([cat,v])=>
      `<li><span class="cat">${cat}</span><span class="track"><span class="fill" style="display:block;width:${Math.round(v/total*100)}%"></span></span><span class="amt">${yen(v)}円</span></li>`).join("");
}

// グラフの窓ずらし（ボタンとスライド）
document.getElementById("graph-prev").addEventListener("click", ()=>{
  if (state.graphOffset < 24){ state.graphOffset++; renderGraph(); }
});
document.getElementById("graph-next").addEventListener("click", ()=>{
  if (state.graphOffset > 0){ state.graphOffset--; renderGraph(); }
});
{
  const card = document.getElementById("chart-card");
  let startX = null;
  card.addEventListener("touchstart", (e)=>{ startX = e.changedTouches[0].clientX; }, {passive:true});
  card.addEventListener("touchend", (e)=>{
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (dx > 40 && state.graphOffset < 24){ state.graphOffset++; renderGraph(); }       // 右へスライド → 前の月へ
    else if (dx < -40 && state.graphOffset > 0){ state.graphOffset--; renderGraph(); } // 左へスライド → 新しい月へ
    startX = null;
  }, {passive:true});
}

// ---------- 計算機 ----------
function calcShow(expr, value){
  document.getElementById("calc-expr").textContent = expr;
  document.getElementById("calc-result").textContent = yen(value);
}
function applyOp(a, op, b){
  if (op==="＋") return a+b; if (op==="−") return a-b;
  if (op==="×") return a*b; if (op==="÷") return b===0 ? a : Math.round(a/b);
  return b;
}
document.querySelectorAll("#calc-keys button").forEach(b=>
  b.addEventListener("click", ()=>{
    const c = state.calc;
    const op = b.dataset.op;
    if (!op){
      const digit = b.textContent;
      if (c.fresh){ c.value = parseInt(digit,10); c.fresh=false; }
      else c.value = c.value*10 + parseInt(digit,10);
      calcShow(c.expr, c.value);
      return;
    }
    if (op==="C"){ state.calc = {expr:"", value:0, lastOp:null, lastNum:null, fresh:true}; calcShow("クリア", 0); return; }
    if (op==="="){
      if (c.lastOp !== null){
        const result = applyOp(c.lastNum, c.lastOp, c.value);
        calcShow(`${yen(c.lastNum)} ${c.lastOp} ${yen(c.value)}`, result);
        state.calc = {expr:"", value:result, lastOp:null, lastNum:null, fresh:true};
      }
      return;
    }
    if (c.lastOp !== null && !c.fresh){
      c.value = applyOp(c.lastNum, c.lastOp, c.value);
    }
    c.lastNum = c.value; c.lastOp = op; c.fresh = true;
    c.expr = `${yen(c.lastNum)} ${op}`;
    calcShow(c.expr, c.value);
  }));
document.getElementById("calc-clear").addEventListener("click", ()=>{
  state.calc = {expr:"", value:0, lastOp:null, lastNum:null, fresh:true}; calcShow("クリア", 0);
});
document.getElementById("calc-to-record").addEventListener("click", ()=>{
  const v = state.calc.value;
  // 先に記録画面へ移ってから金額を入れる（画面を開くときの初期化で消えないように）
  go("record");
  if (v > 0){
    state.recordAmount = String(v);
    document.getElementById("record-amount").textContent = yen(v);
  }
});

// ---------- データの保存（localStorage） ----------
// 記録や設定をブラウザの中に保存する。更新・再起動・アプリの更新でも消えない
const SAVE_KEY = "atoikura-save-v1";
function saveData(){
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      setupDone: state.setupDone,
      profileName: state.profileName,
      profileImage: state.profileImage,
      budget: state.budget,
      startDay: state.startDay,
      records: state.records,
      byDate: state.byDate,
      breakdownByMonth: state.breakdownByMonth,
      nextRecordId: state.nextRecordId
    }));
  } catch(e) {}
}
function loadData(){
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    // 保存データがある＝初回設定は済んでいるものとして扱う（古い保存データにも対応）
    state.setupDone = true;
    if (d.profileName) state.profileName = d.profileName;
    if (d.profileImage) state.profileImage = d.profileImage;
    if (d.budget > 0) state.budget = d.budget;
    if (d.startDay) state.startDay = d.startDay;
    if (Array.isArray(d.records)) state.records = d.records;
    if (d.byDate) state.byDate = d.byDate;
    if (d.breakdownByMonth) state.breakdownByMonth = d.breakdownByMonth;
    if (d.nextRecordId) state.nextRecordId = d.nextRecordId;
  } catch(e) {}
}

// ---------- プロフィールの名前 ----------
function renderProfile(){
  document.getElementById("profile-name").textContent = state.profileName;
  const av = document.getElementById("profile-avatar");
  if (state.profileImage){
    av.innerHTML = `<img src="${state.profileImage}" alt="プロフィールアイコン">`;
  } else {
    av.textContent = state.profileName.charAt(0) || "ア";
  }
}
document.getElementById("profile-image-btn").addEventListener("click", ()=>{
  document.getElementById("profile-file").click();
});
document.getElementById("profile-image-reset").addEventListener("click", ()=>{
  state.profileImage = null;
  renderProfile();
  saveData();
});
document.getElementById("profile-file").addEventListener("change", (e)=>{
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const img = new Image();
  img.onload = ()=>{
    // 大きい画像は256pxまで縮めてから保存する（保存容量の節約）
    const scale = Math.min(1, 256 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    state.profileImage = c.toDataURL("image/jpeg", 0.85);
    URL.revokeObjectURL(img.src);
    renderProfile();
    saveData();
  };
  img.src = URL.createObjectURL(file);
});
document.getElementById("profile-view").addEventListener("click", ()=>{
  document.getElementById("profile-input").value = state.profileName;
  document.getElementById("profile-view").hidden = true;
  document.getElementById("profile-edit").hidden = false;
  document.getElementById("profile-input").focus();
});
document.getElementById("profile-cancel").addEventListener("click", ()=>{
  document.getElementById("profile-view").hidden = false;
  document.getElementById("profile-edit").hidden = true;
});
document.getElementById("profile-save").addEventListener("click", ()=>{
  const name = document.getElementById("profile-input").value.trim();
  if (name) state.profileName = name;
  renderProfile();
  saveData();
  document.getElementById("profile-view").hidden = false;
  document.getElementById("profile-edit").hidden = true;
});

// ---------- まとめ描画 ----------
function renderAll(){ renderHome(); renderCalendar(); renderGraph(); saveData(); }
loadData();
renderProfile();
resetRecordDate();
renderSettings();
renderAll();
calcShow("", 0);

// ---------- PWA：Service Worker の登録 ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
