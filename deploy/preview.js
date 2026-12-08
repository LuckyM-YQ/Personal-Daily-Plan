const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const FREQ_MAP = { daily: '每天', weekday: '工作日', weekend: '周末', weekly: '每周', once: '单次' };
const DATE_KEY = 'preview_selected_date';

let selectedDate = '';

function init() {
  const saved = localStorage.getItem(DATE_KEY);
  if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) {
    selectedDate = saved;
  } else {
    selectedDate = formatDate(new Date());
  }

  renderDatePicker();
  renderHomePage();
  renderPlansPage();
  renderRecordsPage();
}

function switchTab(page) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');

  const tabMap = { home: 0, plans: 1, records: 2 };
  document.querySelectorAll('.tab-bar-item').forEach((t, i) => {
    t.classList.toggle('active', i === tabMap[page]);
  });

  if (page === 'home') { renderHomePage(); renderDatePicker(); }
  if (page === 'plans') renderPlansPage();
  if (page === 'records') renderRecordsPage();
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function renderDatePicker() {
  const d = parseDate(selectedDate);
  const today = new Date();
  const todayStr = formatDate(today);
  const isToday = selectedDate === todayStr;

  const headerGreeting = document.querySelector('#page-home .greeting');
  const headerDate = document.querySelector('#page-home .date-info .date');
  const headerWeek = document.querySelector('#page-home .date-info .week');

  const hour = today.getHours();
  let greeting = isToday ? '你好' : '查看日程';
  if (isToday) {
    if (hour < 6) greeting = '夜深了';
    else if (hour < 9) greeting = '早上好';
    else if (hour < 12) greeting = '上午好';
    else if (hour < 14) greeting = '中午好';
    else if (hour < 18) greeting = '下午好';
    else greeting = '晚上好';
  }

  if (headerGreeting) headerGreeting.textContent = greeting + '！';
  if (headerDate) headerDate.textContent = selectedDate;
  if (headerWeek) headerWeek.textContent = WEEKDAY_CN[d.getDay()];

  const picker = document.getElementById('datePicker');
  if (picker) {
    picker.innerHTML = `
      <button class="dp-btn" onclick="changeDate(-7)">‹‹</button>
      <button class="dp-btn" onclick="changeDate(-1)">‹</button>
      <button class="dp-date" onclick="pickDate()">
        ${selectedDate} ${WEEKDAY_CN[d.getDay()]}
        ${isToday ? '<span class="dp-today">今天</span>' : ''}
      </button>
      <button class="dp-btn" onclick="changeDate(1)">›</button>
      <button class="dp-btn" onclick="changeDate(7)">››</button>
    `;
  }
}

function changeDate(delta) {
  const d = parseDate(selectedDate);
  d.setDate(d.getDate() + delta);
  selectedDate = formatDate(d);
  localStorage.setItem(DATE_KEY, selectedDate);
  renderDatePicker();
  renderHomePage();
}

let pickerState = null;

function pickDate() {
  if (pickerState && document.getElementById('datePickerPanel')) {
    closePicker();
    return;
  }
  const d = parseDate(selectedDate);
  pickerState = { year: d.getFullYear(), month: d.getMonth() };
  renderPickerPanel();
}

function closePicker() {
  const panel = document.getElementById('datePickerPanel');
  if (panel) panel.remove();
  pickerState = null;
}

function pickPrevMonth() {
  if (!pickerState) return;
  pickerState.month--;
  if (pickerState.month < 0) { pickerState.month = 11; pickerState.year--; }
  renderPickerPanel();
}

function pickNextMonth() {
  if (!pickerState) return;
  pickerState.month++;
  if (pickerState.month > 11) { pickerState.month = 0; pickerState.year++; }
  renderPickerPanel();
}

function renderPickerPanel() {
  const plans = getPlans();
  const datesWithPlans = new Set();
  const datesWithCheckins = new Set();
  for (const p of plans) {
    if (p.isMatrix && p.targetDate) datesWithPlans.add(p.targetDate);
  }
  const checkins = getCheckins();
  for (const c of checkins) datesWithCheckins.add(c.date);

  const y = pickerState.year;
  const m = pickerState.month;
  const firstDay = new Date(y, m, 1);
  const lastDay = new Date(y, m + 1, 0);
  const startWeekday = firstDay.getDay();
  const daysInMonth = lastDay.getDate();

  const todayStr = formatDate(new Date());
  const selected = selectedDate;

  const weeks = [];
  let week = [];
  for (let i = 0; i < startWeekday; i++) week.push('');
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    week.push({ day, ds });
    if (week.length === 7) { weeks.push(week); week = []; }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push('');
    weeks.push(week);
  }

  const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  const weekHeader = ['日', '一', '二', '三', '四', '五', '六'];

  const weeksHtml = weeks.map(w => `
    <div class="cal-week">
      ${w.map(cell => {
        if (cell === '') return '<div class="cal-day empty"></div>';
        const isSelected = cell.ds === selected;
        const isToday = cell.ds === todayStr;
        const hasPlan = datesWithPlans.has(cell.ds);
        const hasCheckin = datesWithCheckins.has(cell.ds);
        return `
          <div class="cal-day ${isSelected ? 'sel' : ''} ${isToday ? 'today' : ''}" 
               onclick="selectPickerDay('${cell.ds}')">
            <span class="cal-day-num">${cell.day}</span>
            ${hasPlan ? '<span class="cal-dot plan"></span>' : ''}
            ${hasCheckin ? '<span class="cal-dot checkin"></span>' : ''}
          </div>`;
      }).join('')}
    </div>
  `).join('');

  const panel = document.createElement('div');
  panel.id = 'datePickerPanel';
  panel.innerHTML = `
    <div class="cal-header">
      <button class="cal-nav" onclick="pickPrevMonth()">‹</button>
      <span class="cal-title">${y} 年 ${monthNames[m]}</span>
      <button class="cal-nav" onclick="pickNextMonth()">›</button>
    </div>
    <div class="cal-weekday-row">
      ${weekHeader.map(w => `<div class="cal-weekday">${w}</div>`).join('')}
    </div>
    ${weeksHtml}
    <div class="cal-footer">
      <button class="cal-today-btn" onclick="jumpPickerToday()">回到今天</button>
      <div class="cal-legend">
        <span class="lg-dot plan"></span>有计划
        <span class="lg-dot checkin"></span>已打卡
      </div>
    </div>
  `;

  const existing = document.getElementById('datePickerPanel');
  if (existing) existing.remove();
  document.body.appendChild(panel);
}

function selectPickerDay(ds) {
  selectedDate = ds;
  localStorage.setItem(DATE_KEY, ds);
  closePicker();
  renderDatePicker();
  renderHomePage();
}

function jumpPickerToday() {
  pickerState = { year: new Date().getFullYear(), month: new Date().getMonth() };
  renderPickerPanel();
}

function getPlans() {
  const raw = localStorage.getItem('plans');
  if (raw) {
    const arr = JSON.parse(raw);
    if (arr.length > 0) return arr;
  }
  return DEMO_PLANS;
}

const DEMO_PLANS = [
  {
    id: 'demo-1', name: '晨读：申论规范词积累', time: '07:30', icon: '📖',
    category: '第一阶段·基础', description: '读记申论规范表达30条',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '07:30-08:00',
    active: true, createdAt: ''
  },
  {
    id: 'demo-2', name: '图形推理10道', time: '08:10', icon: '🧩',
    category: '第一阶段·基础', description: '行测图推模块',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '08:00-08:40',
    active: true, createdAt: ''
  },
  {
    id: 'demo-3', name: '资料分析速算2套', time: '08:50', icon: '🔢',
    category: '第一阶段·基础', description: '速算训练',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '08:50-09:20',
    active: true, createdAt: ''
  },
  {
    id: 'demo-4', name: '判断推理专项练习', time: '14:00', icon: '🧠',
    category: '第一阶段·基础', description: '逻辑判断+类比推理',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '14:00-15:00',
    active: true, createdAt: ''
  },
  {
    id: 'demo-5', name: '言语理解片段阅读', time: '15:10', icon: '💬',
    category: '第一阶段·基础', description: '中心理解+细节判断',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '15:10-15:50',
    active: true, createdAt: ''
  },
  {
    id: 'demo-6', name: '申论小题练习', time: '19:00', icon: '✍️',
    category: '第一阶段·基础', description: '概括归纳+综合分析',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '19:00-20:00',
    active: true, createdAt: ''
  },
  {
    id: 'demo-7', name: '政治理论学习', time: '20:10', icon: '📚',
    category: '第一阶段·基础', description: '习近平新时代中国特色社会主义思想',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '20:10-20:40',
    active: true, createdAt: ''
  },
  {
    id: 'demo-8', name: '复盘整理今日错题', time: '21:00', icon: '🔍',
    category: '第一阶段·基础', description: '整理今日所有错题并分析',
    frequency: 'once', targetDate: '2026-12-08', isMatrix: true, timeSlot: '21:00-21:40',
    active: true, createdAt: ''
  },
  {
    id: 'demo-9', name: '早起锻炼', time: '07:00', icon: '🏃',
    category: '健康', description: '晨跑30分钟',
    frequency: 'daily', active: true, createdAt: ''
  },
  {
    id: 'demo-10', name: '喝8杯水', icon: '💧',
    category: '健康', description: '保持水分充足',
    frequency: 'daily', active: true, createdAt: ''
  },
  {
    id: 'demo-11', name: '学习英语', time: '20:00', icon: '📖',
    category: '学习', description: '背单词和听力',
    frequency: 'weekday', active: true, createdAt: ''
  },
  {
    id: 'demo-12', name: '力量训练', time: '18:00', icon: '💪',
    category: '健康', description: '健身房锻炼',
    frequency: 'weekly', active: true, createdAt: ''
  },
  {
    id: 'demo-13', name: '整理房间', icon: '🧹',
    category: '生活', description: '打扫卫生',
    frequency: 'weekend', active: true, createdAt: ''
  }
];

function getCheckins() {
  return JSON.parse(localStorage.getItem('checkins') || '[]');
}

function setCheckins(arr) {
  localStorage.setItem('checkins', JSON.stringify(arr));
}

function isDateInRange(plan, dateStr) {
  if (plan.startDate && dateStr < plan.startDate) return false;
  if (plan.endDate && dateStr > plan.endDate) return false;
  return true;
}

function matchesFrequency(plan, dateStr) {
  if (!isDateInRange(plan, dateStr)) return false;

  const planDate = parseDate(dateStr);
  const dow = planDate.getDay();
  const isWeekend = dow === 0 || dow === 6;
  const freq = plan.frequency || 'daily';

  if (freq === 'once') return false;
  if (freq === 'daily') return true;
  if (freq === 'weekday') return !isWeekend;
  if (freq === 'weekend') return isWeekend;
  if (freq === 'weekly') return true;
  return true;
}

function getTimePeriod(timeStr) {
  if (!timeStr) return { key: 'other', label: '其他', icon: '📌', order: 99 };
  const m = String(timeStr).match(/^(\d{1,2})[:：]/);
  if (!m) return { key: 'other', label: '其他', icon: '📌', order: 99 };
  const h = parseInt(m[1], 10);
  if (h < 12) return { key: 'morning', label: '上午', icon: '☀️', order: 0 };
  if (h < 14) return { key: 'noon', label: '中午', icon: '🍱', order: 1 };
  if (h < 18) return { key: 'afternoon', label: '下午', icon: '🌤️', order: 2 };
  return { key: 'evening', label: '晚上', icon: '🌙', order: 3 };
}

function getPlansForDate(dateStr) {
  const all = getPlans().filter(p => p.active !== false);
  const list = [];
  const matrix = [];

  for (const plan of all) {
    if (plan.isMatrix || plan.targetDate) {
      if (plan.targetDate === dateStr) matrix.push(plan);
    } else {
      if (matchesFrequency(plan, dateStr)) list.push(plan);
    }
  }

  const sorted = [...list, ...matrix].sort((a, b) => {
    const pa = getTimePeriod(a.time);
    const pb = getTimePeriod(b.time);
    if (pa.order !== pb.order) return pa.order - pb.order;
    const ta = (a.time || '').replace(/[^0-9:]/g, '');
    const tb = (b.time || '').replace(/[^0-9:]/g, '');
    if (ta && tb) return ta.localeCompare(tb);
    if (ta) return -1;
    if (tb) return 1;
    return 0;
  });

  return sorted;
}

function getCheckinMap(dateStr) {
  const arr = getCheckins().filter(c => c.date === dateStr);
  const map = {};
  arr.forEach(c => { map[c.planId] = c.checkinTime; });
  return map;
}

function renderHomePage() {
  const plans = getPlansForDate(selectedDate);
  const checkinMap = getCheckinMap(selectedDate);
  const totalCheckins = getCheckins().length;
  const todayCheckins = Object.keys(checkinMap).length;

  const statValues = document.querySelectorAll('#page-home .stats-card .stat-value');
  if (statValues.length >= 3) {
    statValues[0].textContent = todayCheckins;
    statValues[1].textContent = plans.length;
    statValues[2].textContent = totalCheckins;
  }

  const container = document.getElementById('planListContainer');
  if (!container) return;

  const stageCard = document.getElementById('stageInfoCard');
  if (stageCard) {
    const stageGroups = [];
    const seen = new Set();
    for (const p of plans) {
      if (!p.isMatrix) continue;
      const key = (p.category || '') + '|' + (p.stageStatus || '');
      if (seen.has(key)) continue;
      seen.add(key);
      if (p.category || p.stageStatus) {
        stageGroups.push({ stage: p.category || '', status: p.stageStatus || '' });
      }
    }
    if (stageGroups.length > 0) {
      stageCard.style.display = '';
      stageCard.innerHTML = stageGroups.map(g => `
        <div class="stage-item">
          ${g.stage ? `<div class="stage-badge">🎯 ${g.stage}</div>` : ''}
          ${g.status ? `<div class="stage-status">📝 ${g.status}</div>` : ''}
        </div>
      `).join('');
    } else {
      stageCard.style.display = 'none';
    }
  }

  if (plans.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="icon">📭</div>
        <div class="text">${selectedDate} 暂无任务</div>
        <div class="text-muted mt-20">请在管理后台导入Excel计划表</div>
      </div>`;
    return;
  }

  const groups = [];
  let lastPeriod = null;
  for (const plan of plans) {
    const period = getTimePeriod(plan.time);
    if (!lastPeriod || period.key !== lastPeriod.key) {
      groups.push({ period, items: [] });
      lastPeriod = period;
    }
    groups[groups.length - 1].items.push(plan);
  }

  container.innerHTML = groups.map(g => {
    const itemsHtml = g.items.map(plan => {
      const checkedIn = !!checkinMap[plan.id];
      const checkinTime = checkinMap[plan.id] || '';
      const timeSlot = plan.timeSlot && !plan.time ? `<span class="plan-time-slot">${plan.timeSlot}</span>` : '';
      return `
      <div class="plan-card ${checkedIn ? 'checked' : ''}">
        <div class="plan-icon">${plan.icon || '📌'}</div>
        <div class="plan-content">
          <div class="plan-name">${plan.name}</div>
          <div class="plan-time-row">
            ${plan.time ? `<span class="plan-time">⏰ ${plan.time}</span>` : ''}
            ${timeSlot}
          </div>
          ${checkedIn ? `<div class="checkin-time text-success">✓ 已于 ${checkinTime} 打卡</div>` : ''}
        </div>
        <div class="checkin-btn ${checkedIn ? 'checked' : ''}" onclick="doCheckin(this, '${plan.id}')">
          <text>${checkedIn ? '已完成' : '打卡'}</text>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="time-period-header period-${g.period.key}">
        <span class="period-icon">${g.period.icon}</span>
        <span class="period-label">${g.period.label}</span>
        <span class="period-count">${g.items.length}项</span>
      </div>
      ${itemsHtml}`;
  }).join('');
}

function doCheckin(btn, planId) {
  const plan = getPlans().find(p => String(p.id) === String(planId));
  if (!plan) return;

  const checkins = getCheckins();
  const existingIdx = checkins.findIndex(c => c.planId === planId && c.date === selectedDate);

  if (btn.classList.contains('checked')) {
    if (existingIdx >= 0) {
      checkins.splice(existingIdx, 1);
      setCheckins(checkins);
    }
  } else {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const checkinTime = `${h}:${m}`;

    if (existingIdx >= 0) {
      checkins[existingIdx].checkinTime = checkinTime;
    } else {
      checkins.push({
        checkinId: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        planId: planId,
        planName: plan.name,
        date: selectedDate,
        checkinTime: checkinTime,
        timestamp: now.toISOString()
      });
    }
    setCheckins(checkins);
  }

  renderHomePage();
}

function renderPlansPage() {
  const all = getPlans();
  const container = document.getElementById('plansListContainer');
  if (!container) return;

  if (all.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="icon">📋</div>
        <div class="text">暂无计划</div>
        <div class="text-muted mt-20">请在管理后台导入</div>
      </div>`;
    return;
  }

  const list = all.filter(p => !p.isMatrix);
  const matrix = all.filter(p => p.isMatrix);

  let html = '';
  if (list.length > 0) {
    html += `<div class="section-sub-title">🎯 周期计划（${list.length}）</div>`;
    html += list.map(p => `
      <div class="plan-item ${p.active === false ? 'inactive' : ''}">
        <div class="plan-icon">${p.icon || '📌'}</div>
        <div class="plan-center">
          <div class="plan-name">${p.name}</div>
          <div class="plan-meta">
            ${p.category ? `<span class="plan-category">${p.category}</span>` : ''}
            ${p.time ? `<span class="plan-time">⏰ ${p.time}</span>` : ''}
            <span class="plan-freq">${FREQ_MAP[p.frequency] || '每天'}</span>
          </div>
          ${p.startDate || p.endDate ? `<div class="plan-range text-muted">${p.startDate || ''} ~ ${p.endDate || ''}</div>` : ''}
        </div>
        <div class="status-badge ${p.active === false ? 'inactive' : 'active'}">${p.active === false ? '已暂停' : '进行中'}</div>
      </div>
    `).join('');
  }

  if (matrix.length > 0) {
    const dates = [...new Set(matrix.map(p => p.targetDate).filter(Boolean))].sort();
    html += `<div class="section-sub-title" style="margin-top:20px;">📅 日程安排（${matrix.length}项）</div>`;
    html += `<div class="matrix-summary">共 ${dates.length} 天有安排</div>`;
    html += dates.slice(0, 10).map(d => {
      const dayPlans = matrix.filter(p => p.targetDate === d);
      return `
        <details class="matrix-day">
          <summary>
            <span class="md-date">${d}</span>
            <span class="md-week">${WEEKDAY_CN[parseDate(d).getDay()]}</span>
            <span class="md-count">${dayPlans.length}项</span>
          </summary>
          <div class="md-plans">
            ${dayPlans.map(p => `
              <div class="md-plan">
                <span class="md-icon">${p.icon || '📌'}</span>
                <span class="md-time">${p.time || ''}</span>
                <span class="md-name">${p.name}</span>
              </div>
            `).join('')}
          </div>
        </details>
      `;
    }).join('');
    if (dates.length > 10) {
      html += `<div class="text-muted" style="text-align:center;margin-top:10px;">...还有 ${dates.length - 10} 天</div>`;
    }
  }

  container.innerHTML = html;
}

function renderRecordsPage() {
  const checkins = getCheckins();
  const container = document.getElementById('recordsContainer');
  if (!container) return;

  if (checkins.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="icon">📊</div>
        <div class="text">暂无打卡记录</div>
        <div class="text-muted mt-20">在首页点击打卡按钮试试</div>
      </div>`;
    return;
  }

  const grouped = {};
  checkins.forEach(c => {
    if (!grouped[c.date]) grouped[c.date] = [];
    grouped[c.date].push(c);
  });

  const dates = Object.keys(grouped).sort().reverse();
  const totalDays = dates.length;

  const summaryValues = document.querySelectorAll('#page-records .summary-value');
  if (summaryValues.length >= 2) {
    summaryValues[0].textContent = totalDays;
    summaryValues[1].textContent = checkins.length;
  }

  let html = '';
  dates.forEach(d => {
    const dCheckins = grouped[d].sort((a, b) => a.checkinTime.localeCompare(b.checkinTime));
    const dt = parseDate(d);
    html += `
      <div class="record-group">
        <div class="record-date-header">
          <span class="date">${d}</span>
          <span class="week">${WEEKDAY_CN[dt.getDay()]}</span>
          <span class="count">${dCheckins.length}项完成</span>
        </div>
        ${dCheckins.map(c => `
          <div class="record-item">
            <div class="record-icon">✓</div>
            <div class="record-info">
              <div class="record-name">${c.planName}</div>
              <div class="record-time text-muted">${c.checkinTime}</div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  });

  container.innerHTML = html;
}

init();