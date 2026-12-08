const ADMIN_PASSWORD = 'admin123';
let envId = localStorage.getItem('plan_env_id') || '';
let excelData = null;
let isLoggedIn = false;

function excelSerialToDate(serial) {
  if (typeof serial !== 'number' || !isFinite(serial) || serial < 1 || serial > 80000) return null;
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  const d = new Date(ms);
  if (isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeDateCell(val) {
  if (val == null || val === '') return null;
  if (typeof val === 'number') {
    const fromSerial = excelSerialToDate(val);
    if (fromSerial) return fromSerial;
  }
  const str = String(val).trim();
  const m = str.match(/^(\d{4})[-/\.](\d{1,2})[-/\.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  return null;
}

function isWeekDayCell(val) {
  if (val == null || val === '') return false;
  const str = String(val).trim();
  return /星期|周[一二三四五六日天]/.test(str);
}

document.addEventListener('DOMContentLoaded', () => {
  if (envId) {
    document.getElementById('envId').value = envId;
  }
});

function saveEnvId() {
  const val = document.getElementById('envId').value.trim();
  if (!val) {
    showToast('请输入环境ID');
    return;
  }
  localStorage.setItem('plan_env_id', val);
  envId = val;
  showToast('✅ 环境ID已保存');
}

function adminLogin() {
  const pwd = document.getElementById('adminPwd').value;
  if (pwd === ADMIN_PASSWORD) {
    isLoggedIn = true;
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('adminPanel').style.display = 'block';
    loadPlans();
  } else {
    showToast('❌ 密码错误');
  }
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  
  event.target.classList.add('active');
  document.getElementById(tabName + 'Tab').classList.add('active');
  
  if (tabName === 'stats') {
    loadStats();
    loadRecords();
  }
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2000);
}

function handleFileSelect(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array', cellDates: true });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, dateNF: 'yyyy-mm-dd' });

      const normalized = normalizeAllRows(jsonData);

      excelData = normalized;
      const format = detectFormat(normalized);

      let count = 0;
      let formatName = '';
      if (format === 'matrix') {
        const plans = parseMatrixSchedule(normalized);
        count = plans.length;
        formatName = '矩阵式日程表';
      } else {
        count = normalized.length > 1 ? normalized.length - 1 : 0;
        formatName = '列表式模板';
      }
      
      document.getElementById('fileInfo').innerHTML = 
        `<p>📄 <strong>${file.name}</strong> 已识别</p>
         <p style="color:#4A90D9;font-size:13px;">📐 格式：${formatName}，待导入 <strong>${count}</strong> 个计划</p>`;
      document.getElementById('uploadBtn').disabled = false;
    } catch (err) {
      showToast('❌ Excel解析失败: ' + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
}

function normalizeAllRows(jsonData) {
  return jsonData.map(row => {
    if (!row) return row;
    return row.map(cell => {
      if (cell == null) return '';
      if (typeof cell === 'number' && isFinite(cell)) {
        const fromSerial = excelSerialToDate(cell);
        if (fromSerial) return fromSerial;
        return String(cell);
      }
      return String(cell).trim();
    });
  });
}

function detectFormat(jsonData) {
  if (!jsonData || jsonData.length < 2) return 'list';

  for (let c = 0; c < Math.min(3, jsonData.length); c++) {
    const firstRowVal = jsonData[c] ? (jsonData[c][0] ?? '') : '';
    if (normalizeDateCell(firstRowVal)) return 'matrix';
  }

  for (let r = 0; r < Math.min(2, jsonData.length); r++) {
    const row = jsonData[r];
    if (!row) continue;
    for (let c = 0; c < Math.min(3, row.length); c++) {
      if (isWeekDayCell(row[c])) return 'matrix';
    }
  }

  return 'list';
}

function parseMatrixSchedule(jsonData) {
  const plans = [];
  const headerRow = jsonData[0];

  let startColIdx = -1;
  for (let i = 0; i < headerRow.length; i++) {
    const val = String(headerRow[i] || '').trim();
    if (!val) continue;
    if (/^\d{1,2}[:：]\d{2}/.test(val)) { startColIdx = i; break; }
    if (/^\d/.test(val) && (val.includes(':') || val.includes('：') || val.includes('～') || val.includes('-')) && /\d{1,2}/.test(val)) {
      startColIdx = i; break;
    }
    if (/上午|下午|晚上|中午|晨读|早晨|夜间|早自习|晚自习/.test(val)) { startColIdx = i; break; }
  }
  if (startColIdx === -1) {
    for (let i = 0; i < headerRow.length; i++) {
      const val = String(headerRow[i] || '').trim();
      if (!normalizeDateCell(val) && !isWeekDayCell(val) && val && i > 1) {
        startColIdx = i; break;
      }
    }
  }
  if (startColIdx === -1) startColIdx = 4;

  const timeHeaders = [];
  for (let i = startColIdx; i < headerRow.length; i++) {
    const val = String(headerRow[i] || '').trim();
    if (val) timeHeaders.push({ col: i, label: val });
  }

  for (let rowIdx = 1; rowIdx < jsonData.length; rowIdx++) {
    const row = jsonData[rowIdx];
    if (!row || row.length === 0) continue;

    let dateStr = '';
    let weekDay = '';
    let stage = '';
    let status = '';

    for (let i = 0; i < startColIdx; i++) {
      const rawVal = row[i];
      const strVal = rawVal != null ? String(rawVal).trim() : '';

      if (!dateStr) {
        const d = normalizeDateCell(rawVal);
        if (d) { dateStr = d; continue; }
      }
      if (!weekDay && isWeekDayCell(strVal)) { weekDay = strVal; continue; }

      if (strVal) {
        if (!stage) stage = strVal;
        else if (!status) status = strVal;
      }
    }

    if (!dateStr) continue;
    if (/休息|放假|休息日|休$/.test(status + stage)) continue;

    for (const th of timeHeaders) {
      const cellVal = String(row[th.col] || '').trim();
      if (!cellVal || cellVal === '—' || cellVal === '-' || cellVal === '/' || cellVal === '无') continue;

      const subTasks = cellVal.split(/[\n\r]+/).map(s => s.trim()).filter(Boolean);

      for (let tIdx = 0; tIdx < subTasks.length; tIdx++) {
        const taskContent = subTasks[tIdx];
        if (!taskContent || taskContent === '—' || taskContent === '-' || taskContent === '无') continue;

        const timeMatch = th.label.match(/(\d{1,2}[:：]\d{2})/);
        const timeStr = timeMatch ? timeMatch[1].replace(/：/g, ':') : '';

        plans.push({
          name: taskContent.length > 50 ? taskContent.substring(0, 50) + '...' : taskContent,
          fullContent: taskContent,
          time: timeStr,
          timeSlot: th.label,
          icon: getIconForTask(taskContent),
          category: stage || '学习',
          stageStatus: status || '',
          description: taskContent,
          frequency: 'once',
          targetDate: dateStr,
          isMatrix: true
        });
      }
    }
  }

  return plans;
}

function getIconForTask(task) {
  const t = String(task);
  if (/晨读|阅读|读书/.test(t)) return '📖';
  if (/图推|图形推理/.test(t)) return '🧩';
  if (/速算|数量|资料分析/.test(t)) return '🔢';
  if (/判断推理|推理/.test(t)) return '🧠';
  if (/言语|理解|片段/.test(t)) return '💬';
  if (/申论|写作|文章/.test(t)) return '✍️';
  if (/政治|理论|习近平/.test(t)) return '📚';
  if (/真题|套题|模拟/.test(t)) return '📝';
  if (/复盘|整理|总结/.test(t)) return '🔍';
  if (/刷题|练习|训练/.test(t)) return '🎯';
  if (/记忆|背诵|积累/.test(t)) return '🧠';
  if (/复习|巩固/.test(t)) return '🔄';
  if (/分析|拆解/.test(t)) return '📊';
  return '📌';
}

function uploadExcel() {
  if (!excelData || excelData.length < 2) {
    showToast('❌ 没有有效的Excel数据');
    return;
  }

  const format = detectFormat(excelData);
  const plans = format === 'matrix' ? parseMatrixSchedule(excelData) : parseListFromExcel(excelData);

  if (plans.length === 0) {
    showToast('❌ 没有有效的计划数据');
    return;
  }

  const freqMap = { daily: '每天', weekday: '工作日', weekend: '周末', weekly: '每周', once: '单次' };
  const previewHtml = plans.slice(0, 10).map((p, i) => {
    const dateInfo = p.matrixDate || p.targetDate ? `📅${p.matrixDate || p.targetDate}` : '';
    return `${i+1}. ${p.icon || '📌'} ${p.name} ${p.time ? '(' + p.time + ')' : ''} ${dateInfo} [${freqMap[p.frequency] || p.frequency || '每天'}]`;
  }).join('\n') + (plans.length > 10 ? `\n...还有 ${plans.length - 10} 个` : '');

  if (confirm(`📐 格式：${format === 'matrix' ? '矩阵式日程表' : '列表式模板'}\n确认导入 ${plans.length} 个计划？\n（将覆盖已有计划）\n\n${previewHtml}`)) {
    savePlansToStorage(plans, 'overwrite');
    showToast(`✅ 已保存 ${plans.length} 个计划`);
    document.getElementById('uploadBtn').disabled = true;
    document.getElementById('fileInfo').innerHTML = '';
    excelData = null;
    loadPlans();
  }
}

function parseListFromExcel(jsonData) {
  const plans = [];
  for (let i = 1; i < jsonData.length; i++) {
    const row = jsonData[i];
    if (!row[0]) continue;
    plans.push({
      name: String(row[0] || '').trim(),
      time: row[1] ? String(row[1]).trim() : '',
      icon: row[2] ? String(row[2]).trim() : '📌',
      category: row[3] ? String(row[3]).trim() : '',
      description: row[4] ? String(row[4]).trim() : '',
      frequency: row[5] ? String(row[5]).trim() : 'daily',
      startDate: normalizeDateCell(row[6]) || (row[6] ? String(row[6]).trim() : ''),
      endDate: normalizeDateCell(row[7]) || (row[7] ? String(row[7]).trim() : ''),
      targetDays: row[8] ? parseInt(row[8]) || 0 : 0,
      reminder: row[9] ? (String(row[9]).toLowerCase() === 'yes' || String(row[9]) === '1') : false
    });
  }
  return plans;
}

function savePlansToStorage(newPlans, mode = 'append') {
  let allPlans = mode === 'overwrite' ? [] : JSON.parse(localStorage.getItem('plans') || '[]');

  const dedupKeys = new Set();
  allPlans.forEach(p => {
    const k = (p.targetDate || '') + '|' + (p.name || '') + '|' + (p.time || '');
    dedupKeys.add(k);
  });

  newPlans.forEach(p => {
    const k = (p.targetDate || '') + '|' + (p.name || '') + '|' + (p.time || '');
    if (dedupKeys.has(k)) return;
    dedupKeys.add(k);
    allPlans.push({
      id: Date.now() + Math.random(),
      frequency: 'daily',
      startDate: '',
      endDate: '',
      targetDays: 0,
      reminder: false,
      isMatrix: false,
      ...p,
      active: true,
      createdAt: new Date().toISOString()
    });
  });
  
  localStorage.setItem('plans', JSON.stringify(allPlans));
}

function loadPlans() {
  const plans = JSON.parse(localStorage.getItem('plans') || '[]');
  const tbody = document.getElementById('plansBody');
  
  if (plans.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty">暂无计划，请先上传或添加</td></tr>';
    return;
  }

  const freqMap = { daily: '每天', weekday: '工作日', weekend: '周末', weekly: '每周', once: '单次' };

  tbody.innerHTML = plans.map(p => {
    const dateInfo = p.isMatrix ? (p.matrixDate || p.targetDate || '-') : (p.startDate || '-');
    const endDate = p.isMatrix ? (p.matrixTimeSlot || '-') : (p.endDate || '-');
    return `
    <tr style="${p.isMatrix ? 'background:#FFF8E1;' : ''}">
      <td style="font-size:20px;">${p.icon || '📌'}</td>
      <td>
        <strong title="${p.fullContent || p.description || ''}">${p.name}</strong>
        ${p.isMatrix ? '<span style="background:#FF9800;color:#fff;padding:1px 5px;border-radius:3px;font-size:10px;margin-left:4px;">日程</span>' : ''}
      </td>
      <td>${p.time || '-'}</td>
      <td><span style="background:#E8F4FD;color:#4A90D9;padding:2px 8px;border-radius:4px;font-size:12px;">${freqMap[p.frequency] || p.frequency || '每天'}</span></td>
      <td>${p.category || '-'}</td>
      <td>${dateInfo}</td>
      <td>${endDate}</td>
      <td>${p.reminder ? '🔔' : '—'}</td>
      <td><span class="status-badge ${p.active ? 'status-active' : 'status-inactive'}">${p.active ? '进行中' : '已暂停'}</span></td>
      <td>
        <button class="action-btn action-toggle" onclick="togglePlan('${p.id}')">${p.active ? '暂停' : '启用'}</button>
        <button class="action-btn action-delete" onclick="deletePlan('${p.id}')">删除</button>
      </td>
    </tr>
  `}).join('');
}

function togglePlan(id) {
  let plans = JSON.parse(localStorage.getItem('plans') || '[]');
  const plan = plans.find(p => String(p.id) === String(id));
  if (plan) {
    plan.active = !plan.active;
    localStorage.setItem('plans', JSON.stringify(plans));
    loadPlans();
    showToast('✅ 状态已更新');
  }
}

function deletePlan(id) {
  if (!confirm('确定删除这个计划？')) return;
  
  let plans = JSON.parse(localStorage.getItem('plans') || '[]');
  plans = plans.filter(p => String(p.id) !== String(id));
  localStorage.setItem('plans', JSON.stringify(plans));
  loadPlans();
  showToast('✅ 已删除');
}

function clearAllPlans() {
  if (!confirm('⚠️ 确定要清空所有计划吗？此操作不可恢复！')) return;
  if (!confirm('⚠️ 再次确认：这将删除所有计划！')) return;
  
  localStorage.setItem('plans', '[]');
  loadPlans();
  showToast('✅ 已清空所有计划');
}

function addPlan() {
  const name = document.getElementById('planName').value.trim();
  if (!name) {
    showToast('❌ 请输入计划名称');
    return;
  }

  const plan = {
    id: Date.now(),
    name: name,
    time: document.getElementById('planTime').value.trim(),
    icon: document.getElementById('planIcon').value.trim() || '📌',
    category: document.getElementById('planCategory').value.trim(),
    description: document.getElementById('planDesc').value.trim(),
    frequency: document.getElementById('planFrequency').value || 'daily',
    targetDays: parseInt(document.getElementById('planTargetDays').value) || 0,
    reminder: document.getElementById('planReminder').checked,
    startDate: '',
    endDate: '',
    active: true,
    createdAt: new Date().toISOString()
  };

  savePlansToStorage([plan]);
  
  ['planName', 'planTime', 'planCategory', 'planDesc', 'planTargetDays'].forEach(id => {
    document.getElementById(id).value = id === 'planTargetDays' ? '0' : '';
  });
  document.getElementById('planIcon').value = '📌';
  document.getElementById('planFrequency').value = 'daily';
  document.getElementById('planReminder').checked = false;
  
  showToast('✅ 计划已添加');
}

function loadStats() {
  const plans = JSON.parse(localStorage.getItem('plans') || '[]');
  const checkins = JSON.parse(localStorage.getItem('checkins') || '[]');
  
  document.getElementById('statPlans').textContent = plans.length;
  document.getElementById('statActivePlans').textContent = plans.filter(p => p.active).length;
}

function loadRecords() {
  const checkins = JSON.parse(localStorage.getItem('checkins') || '[]');
  const tbody = document.getElementById('recordsBody');
  
  if (checkins.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty">暂无打卡记录</td></tr>';
    return;
  }

  const sorted = checkins.sort((a, b) => 
    new Date(b.timestamp || b.checkinDate) - new Date(a.timestamp || a.checkinDate)
  ).slice(0, 100);

  tbody.innerHTML = sorted.map((c, idx) => {
    const safeName = String(c.planName || '').replace(/'/g, "\\'");
    const safeDate = String(c.date || '').replace(/'/g, "\\'");
    const safeTime = String(c.checkinTime || '').replace(/'/g, "\\'");
    const rowId = c.checkinId || '';
    const matchAttr = rowId
      ? `data-cid="${rowId}"`
      : `data-legacy-name="${safeName}" data-legacy-date="${safeDate}" data-legacy-time="${safeTime}"`;
    return `
    <tr ${matchAttr}>
      <td>${c.date}</td>
      <td>${c.planName}</td>
      <td>${c.checkinTime}</td>
      <td style="font-size:12px;color:#999;">${c._openid ? c._openid.substring(0, 10) + '...' : '-'}</td>
      <td><button class="btn-danger btn-sm" onclick="deleteCheckin(this)">删除</button></td>
    </tr>`;
  }).join('');
}

function deleteCheckin(btn) {
  if (!confirm('确定删除这条打卡记录？')) return;

  const row = btn.closest('tr');
  let checkins = JSON.parse(localStorage.getItem('checkins') || '[]');

  const cid = row.getAttribute('data-cid');
  const lName = row.getAttribute('data-legacy-name');
  const lDate = row.getAttribute('data-legacy-date');
  const lTime = row.getAttribute('data-legacy-time');

  if (cid) {
    checkins = checkins.filter(c => c.checkinId !== cid);
  } else {
    const idx = checkins.findIndex(c =>
      String(c.planName || '') === lName &&
      String(c.date || '') === lDate &&
      String(c.checkinTime || '') === lTime
    );
    if (idx >= 0) checkins.splice(idx, 1);
    else if (checkins.length > 0) checkins.shift();
  }

  localStorage.setItem('checkins', JSON.stringify(checkins));
  loadRecords();
  showToast('✅ 已删除 1 条打卡记录');
}

function clearAllCheckins() {
  if (!confirm('⚠️ 确定要清空所有打卡记录吗？此操作不可恢复！')) return;
  if (!confirm('⚠️ 再次确认：所有用户的打卡数据都将被删除！')) return;

  localStorage.setItem('checkins', '[]');
  loadRecords();
  showToast('✅ 已清空所有打卡记录');
}

function downloadTemplate() {
  const template = [
    ['计划名称', '时间', '图标', '分类', '描述', '频率', '开始日期', '结束日期', '目标天数', '提醒'],
    ['早起锻炼', '07:00', '🏃', '健康', '晨跑30分钟', 'daily', '2026-01-01', '2026-12-31', '365', 'yes'],
    ['喝8杯水', '09:00', '💧', '健康', '保持水分充足', 'daily', '2026-01-01', '2026-12-31', '365', 'yes'],
    ['阅读30分钟', '21:00', '📚', '学习', '读一本好书', 'daily', '2026-01-01', '2026-12-31', '365', 'no'],
    ['学习英语', '20:00', '📖', '学习', '背单词和听力', 'weekday', '2026-01-01', '2026-12-31', '250', 'yes'],
    ['力量训练', '18:00', '💪', '健康', '健身房锻炼', 'weekly', '2026-01-01', '2026-12-31', '52', 'yes'],
    ['整理房间', '周末', '🧹', '生活', '打扫卫生', 'weekend', '2026-01-01', '2026-12-31', '104', 'no']
  ];
  
  const ws = XLSX.utils.aoa_to_sheet(template);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '计划表');
  
  ws['!cols'] = [{wch: 16}, {wch: 10}, {wch: 8}, {wch: 10}, {wch: 18}, {wch: 12}, {wch: 12}, {wch: 12}, {wch: 10}, {wch: 6}];
  
  XLSX.writeFile(wb, '计划表模板.xlsx');
  showToast('✅ 模板已下载');
}
