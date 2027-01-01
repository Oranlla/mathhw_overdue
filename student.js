// ============================================================================
// student.js - 學生作業缺交查詢頁共用邏輯
// 需搭配頁面中宣告的 CLASS_NAME 與 config.js 的 SCRIPT_URL、UNSUBMITTED_LIMIT
// ============================================================================

// 動態設定網頁分頁標題與畫面主標題
document.title = `${CLASS_NAME} 班 - 作業缺交查詢`;
document.getElementById('pageTitle').textContent = `${CLASS_NAME} 班作業缺交清單`;

// 暫存從後端抓回來的原始資料，方便在前端直接篩選座號而不用重複連線
let rawData = { assignments: [], pending: [] };

// 設定門檻值：「超過 9 份」即 > 9（10 份及以上）
const UNSUBMITTED_LIMIT = 9;

/**
 * 渲染「超過 9 份作業未繳」的警示區塊
 * 僅統計狀態為「未繳」的作業（不計入「請假」），並依試算表作業順序顯示項目
 */
function renderOverLimitSection(filterSeat) {
  const sectionEl = document.getElementById('overLimitSection');
  const allPending = rawData.pending || [];
  const hwOrder = rawData.assignments || [];

  // 1. 依座號彙整每位學生的「未繳」作業清單（過濾掉「請假」）
  const unsubmittedBySeat = {};
  allPending.forEach(item => {
    if (item.status === '未繳') {
      const seatKey = String(item.seat).trim();
      if (!unsubmittedBySeat[seatKey]) {
        unsubmittedBySeat[seatKey] = [];
      }
      unsubmittedBySeat[seatKey].push(item.assignment);
    }
  });

  // 2. 篩選出未繳份數 > 9 的座號，並支援上方的「篩選座號」輸入框
  const overSeats = Object.keys(unsubmittedBySeat)
    .filter(seat => unsubmittedBySeat[seat].length > UNSUBMITTED_LIMIT)
    .filter(seat => filterSeat === '' || seat === filterSeat)
    .sort((a, b) => Number(a) - Number(b));

  // 若沒有任何符合條件的座號，顯示正常的綠色提示卡片
  if (overSeats.length === 0) {
    sectionEl.innerHTML = `
      <div class="card" style="border-left: 4px solid #16a34a;">
        <span class="badge badge-ok">目前沒有座號累計超過 ${UNSUBMITTED_LIMIT} 份未繳作業</span>
        <span class="badge badge-ok">累計 10 份作業未交會記警告一支</span>
      </div>`;
    return;
  }

  // 3. 產生每位超過 9 份未繳座號的卡片列與未繳作業標籤
  const itemsHtml = overSeats.map(seat => {
    const hwList = unsubmittedBySeat[seat].slice().sort((a, b) => {
      const idxA = hwOrder.indexOf(a);
      const idxB = hwOrder.indexOf(b);
      return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
    });

    const tagsHtml = hwList.map(hw => `<span class="hw-tag">${hw}</span>`).join('');

    return `
      <div class="alert-item">
        <div class="alert-seat">
          <span>${seat} 號</span>
          <span>累計 ${hwList.length} 份未繳</span>
        </div>
        <div class="alert-hw-list">${tagsHtml}</div>
      </div>`;
  }).join('');

  sectionEl.innerHTML = `
    <div class="alert-card">
      <div class="alert-header">
        <span>🚨 累計超過 ${UNSUBMITTED_LIMIT} 份作業未繳名單</span>
        <span style="font-size:0.88rem;">共 ${overSeats.length} 人</span>
      </div>
      ${itemsHtml}
    </div>`;
}

/**
 * 向 Google Apps Script 發送 GET 請求，取得該班最新的未繳與請假快照資料
 */
async function loadData() {
  const updateEl = document.getElementById('updateTime');
  updateEl.textContent = '資料讀取中...';

  try {
    // 組合查詢網址，指定 action=student（學生模式，不會回傳姓名）
    const url = `${SCRIPT_URL}?action=student&className=${encodeURIComponent(CLASS_NAME)}`;
    const res = await fetch(url);
    const json = await res.json();

    // 若後端回傳 ok: false，拋出錯誤訊息
    if (!json.ok) throw new Error(json.error || '讀取失敗');

    rawData = json; // 存入全域變數

    // 顯示資料快照產生時間（每天 12:00 與 17:00 更新）
    updateEl.textContent = `資料基準時間：${json.snapshotTime || '最新'}（每日 12:00、17:00 定時更新）`;

    // 呼叫畫面渲染函式
    render();
  } catch (err) {
    updateEl.textContent = '讀取失敗';
    document.getElementById('overLimitSection').innerHTML = '';
    document.getElementById('content').innerHTML =
      `<div class="card empty-msg">⚠️ 無法取得資料：${err.message}</div>`;
  }
}

/**
 * 根據 rawData 與目前的「座號篩選框」內容，將結果畫到網頁上
 */
  function render() {
  const filterSeat = document.getElementById('seatFilter').value.trim();
  const container = document.getElementById('content');

  if (filterSeat === '') {
      renderOverLimitSection('');
    } else {
      document.getElementById('overLimitSection').innerHTML = '';
    }

  // 複製一份待補清單進行過濾
  let items = rawData.pending || [];
  
  // 如果學生有在篩選框輸入座號，只保留該座號的紀錄
  if (filterSeat !== '') {
    items = items.filter(item => String(item.seat) === filterSeat);
  }

  // 若篩選後沒有任何未繳或請假紀錄，顯示綠色的「全部完成」提示卡片
  if (items.length === 0) {
    const msg = filterSeat
      ? `${filterSeat} 號目前沒有未繳或請假待補的作業！`
      : '全班目前皆已準時繳交或完成補交！';
    container.innerHTML = `<div class="card"><span class="badge badge-ok">${msg}</span></div>`;
    return;
  }
  let html = '';

  // 當有輸入座號時，在最上方顯示該座號的缺交總份數統計卡片
  if (filterSeat !== '') {
    const unsubmittedCount = items.filter(x => x.status !== '請假').length;
    const leaveCount = items.filter(x => x.status === '請假').length;
    const leaveText = leaveCount > 0 ? `（另有請假 ${leaveCount} 份）` : '';

    html += `
      <div class="card" style="background:#eff6ff; border:1px solid #bfdbfe; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <strong style="color:#1e40af; font-size:1.05rem;"> ${filterSeat} 號查詢統計</strong>
        <span style="color:#b91c1c; font-weight:700; font-size:1.05rem;">
          未繳共 ${unsubmittedCount} 份${leaveText}
        </span>
      </div>`;
  }
  // 依照試算表上的作業順序「反轉」建立分組物件（最新作業在最上方）
  const grouped = {};
  (rawData.assignments || []).slice().reverse().forEach(hw => { grouped[hw] = []; });

  // 將每筆缺交/請假紀錄歸類到對應的作業名稱底下
  items.forEach(item => {
    if (!grouped[item.assignment]) grouped[item.assignment] = [];
    grouped[item.assignment].push(item);
  });

  // 逐一產生每項作業的 HTML 卡片
  for (const [hw, list] of Object.entries(grouped)) {
    // 如果這項作業目前沒有人缺交或請假，就跳過不顯示卡片，保持版面乾淨
    if (list.length === 0) continue;

    // 依照座號由小到大排序（1號、2號、3號...）
    list.sort((a, b) => Number(a.seat) - Number(b.seat));

    // 根據狀態產生不同顏色的標籤（紅色＝未繳、紫色＝請假）
    const badges = list.map(x => {
      if (x.status === '請假') {
        return `<span class="badge badge-leave">${x.seat} 號（請假）</span>`;
      }
      return `<span class="badge badge-unsubmitted">${x.seat} 號（未繳）</span>`;
    }).join('');

    html += `
      <div class="card">
        <div class="hw-title">
          <span>${hw}</span>
          <span style="color:#6b7280;font-size:0.9rem;">共 ${list.length} 人</span>
        </div>
        <div class="seat-list">${badges}</div>
      </div>`;
  }

  container.innerHTML = html;
}

// 監聽座號輸入框：每當學生輸入或刪除數字時，立刻重新篩選畫面
document.getElementById('seatFilter').addEventListener('input', render);

// 網頁一載入完成，自動向後端抓取一次最新資料
loadData();
