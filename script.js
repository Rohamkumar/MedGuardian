/* ═══════════════════════════════════════════════════════════════
   MedGuardian – Application Logic (Standalone / localStorage)
   ═══════════════════════════════════════════════════════════════ */

// ── Data Layer ─────────────────────────────────────────────────
const DB_KEY = 'mg_db';

function getDB() {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) return JSON.parse(raw);
  const db = {
    users: [
      { user_id: 1, role: 'patient',   name: 'Ramesh Kumar', phone: '9876543210', email: 'ramesh@example.com' },
      { user_id: 2, role: 'caretaker', name: 'Priya Kumar',  phone: '9876543211', email: 'priya@example.com'  },
      { user_id: 3, role: 'helper',    name: 'Suresh',       phone: '9876543212', email: 'suresh@example.com' },
    ],
    patients: [{ patient_id: 1, caretaker_id: 2, helper_id: 3 }],
    medications: [
      { medicine_id: 1, name: 'BP Tablet',       color: 'red',    dosage: '1 tablet', total_tablets: 30, tablets_remaining: 8,  expiry_date: '2026-12-31' },
      { medicine_id: 2, name: 'Vitamin D',       color: 'yellow', dosage: '1 tablet', total_tablets: 30, tablets_remaining: 22, expiry_date: '2027-06-30' },
      { medicine_id: 3, name: 'Diabetes Tablet', color: 'blue',   dosage: '1 tablet', total_tablets: 30, tablets_remaining: 15, expiry_date: '2026-03-20' },
    ],
    schedules: [
      { schedule_id: 1, patient_id: 1, medicine_id: 1, time: '08:00', food_relation: 'After food' },
      { schedule_id: 2, patient_id: 1, medicine_id: 2, time: '13:00', food_relation: 'After food' },
      { schedule_id: 3, patient_id: 1, medicine_id: 3, time: '21:00', food_relation: 'Before food' },
    ],
    logs: [],
    alerts: [],
  };
  saveDB(db);
  return db;
}
function saveDB(db) { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
function todayStr() { return new Date().toISOString().slice(0, 10); }

// ── State ──────────────────────────────────────────────────────
let currentRole = null, patientId = 1, medicines = [], reminderTimers = [], activeReminder = null;
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

const screens = {
  register:  $('#register-screen'),
  splash:    $('#splash-screen'),
  patient:   $('#patient-screen'),
  caretaker: $('#caretaker-screen'),
  helper:    $('#helper-screen'),
};
const reminderModal = $('#reminder-modal');
const toastEl = $('#toast');

// ═══════════════════════════════════════════════════════════════
//  NAVIGATION
// ═══════════════════════════════════════════════════════════════
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
}

// ── Auth ────────────────────────────────────────────────────────
const REG_KEY = 'mg_registered_user';
let selectedRegRole = null;
function getRegisteredUser() { const r = localStorage.getItem(REG_KEY); return r ? JSON.parse(r) : null; }

function initApp() {
  const user = getRegisteredUser();
  if (user) {
    const el = $('#splash-welcome');
    if (el) el.textContent = `Welcome back, ${user.name}`;
    showScreen('splash');
  } else {
    showScreen('register');
  }
}

// Registration step 1
$$('.reg-role-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.reg-role-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedRegRole = btn.dataset.role;
    const names = { patient: 'Patient', caretaker: 'Caretaker', helper: 'Helper' };
    $('#reg-selected-role').textContent = `Registering as ${names[selectedRegRole]}`;
    $('#reg-step-1').classList.remove('active');
    $('#reg-step-2').classList.add('active');
  });
});

$('#reg-back-btn').addEventListener('click', () => {
  $('#reg-step-2').classList.remove('active');
  $('#reg-step-1').classList.add('active');
});

$('#register-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#reg-name').value.trim(), phone = $('#reg-phone').value.trim(), email = $('#reg-email').value.trim();
  if (!name || !phone) { showToast('Please fill in name and phone'); return; }
  if (!selectedRegRole) { showToast('Please select a role'); return; }
  localStorage.setItem(REG_KEY, JSON.stringify({ name, phone, email, role: selectedRegRole, registeredAt: new Date().toISOString() }));
  const db = getDB();
  const uid = { patient: 1, caretaker: 2, helper: 3 }[selectedRegRole];
  const u = db.users.find(x => x.user_id === uid);
  if (u) { u.name = name; u.phone = phone; u.email = email; saveDB(db); }
  showToast(`Welcome, ${name}`);
  speak(`Welcome to MedGuardian, ${name}.`);
  const el = $('#splash-welcome');
  if (el) el.textContent = `Welcome, ${name}`;
  showScreen('splash');
});

$('#splash-logout').addEventListener('click', () => {
  localStorage.removeItem(REG_KEY);
  localStorage.removeItem(DB_KEY);  // Reset database so new account gets fresh data
  $('#reg-name').value = ''; $('#reg-phone').value = ''; $('#reg-email').value = '';
  $$('.reg-role-btn').forEach(b => b.classList.remove('selected'));
  $('#reg-step-2').classList.remove('active'); $('#reg-step-1').classList.add('active');
  selectedRegRole = null;
  showScreen('register');
});

// Splash role cards
$$('#splash-screen .role-tile').forEach(btn => {
  btn.addEventListener('click', () => {
    currentRole = btn.dataset.role;
    showScreen(currentRole);
    if (currentRole === 'patient')   loadPatientDashboard();
    if (currentRole === 'caretaker') loadCaretakerDashboard();
    if (currentRole === 'helper')    loadHelperDashboard();
  });
});

$('#patient-back').addEventListener('click', () => { clearReminders(); showScreen('splash'); });
$('#caretaker-back').addEventListener('click', () => showScreen('splash'));
$('#helper-back').addEventListener('click', () => showScreen('splash'));

$$('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    $$('.ptab').forEach(t => t.classList.remove('active'));
    $(`#${btn.dataset.tab}`).classList.add('active');
  });
});

initApp();

// ═══════════════════════════════════════════════════════════════
//  UTILITIES
// ═══════════════════════════════════════════════════════════════
function showToast(msg, dur = 2800) {
  toastEl.textContent = msg; toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), dur);
}

function speak(text, rate = 0.9) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate; u.pitch = 1; u.lang = 'en-US';
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
}

function pillInitial(color, name) {
  if (!name) return { red: 'BP', yellow: 'VT', blue: 'DB', green: 'MG', white: 'RX' }[color] || 'RX';
  const words = name.split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}
function timeLabel(t) { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; }
function periodLabel(t) { const h = parseInt(t); return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'; }

// ═══════════════════════════════════════════════════════════════
//  DATA HELPERS
// ═══════════════════════════════════════════════════════════════
function getPatientMedicines(pid) {
  const db = getDB(), today = todayStr();
  return db.schedules.filter(s => s.patient_id === pid).map(s => {
    const med = db.medications.find(m => m.medicine_id === s.medicine_id);
    const log = db.logs.find(l => l.schedule_id === s.schedule_id && l.timestamp && l.timestamp.startsWith(today));
    return { ...s, ...med, status: log ? log.status : 'pending', log_timestamp: log ? log.timestamp : null, low_stock: med.tablets_remaining <= 3 };
  }).sort((a, b) => a.time.localeCompare(b.time));
}

function confirmMedicineLocal(sid, status) {
  const db = getDB(), st = status || 'taken';
  db.logs.push({ log_id: Date.now(), schedule_id: sid, status: st, timestamp: new Date().toISOString() });
  if (st === 'taken') {
    const sched = db.schedules.find(s => s.schedule_id === sid);
    if (sched) {
      const med = db.medications.find(m => m.medicine_id === sched.medicine_id);
      if (med) {
        med.tablets_remaining = Math.max(0, med.tablets_remaining - 1);
        if (med.tablets_remaining <= 3) {
          db.alerts.push({ alert_id: Date.now(), patient_id: sched.patient_id, alert_type: 'refill', message: `${med.name} — only ${med.tablets_remaining} tablets remaining`, timestamp: new Date().toISOString() });
        }
      }
    }
  }
  saveDB(db);
}

// ═══════════════════════════════════════════════════════════════
//  PATIENT DASHBOARD
// ═══════════════════════════════════════════════════════════════
function loadPatientDashboard() {
  medicines = getPatientMedicines(patientId);
  const h = new Date().getHours();
  $('#patient-screen .top-title').textContent = h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
  renderPatientMeds(medicines);
  renderRefillAlerts(medicines);
  renderPatientHistory();
  startReminders(medicines);
}

function renderPatientMeds(meds) {
  $('#patient-med-list').innerHTML = meds.map(m => {
    const badgeCls = m.status === 'taken' ? 'badge-ok' : m.status === 'missed' ? 'badge-err' : 'badge-warn';
    return `<div class="med-card">
      <div class="pill-dot" data-c="${m.color}">${pillInitial(m.color, m.name)}</div>
      <div class="med-info">
        <div class="med-name">${m.name}</div>
        <div class="med-time">${periodLabel(m.time)} · ${timeLabel(m.time)} · ${m.food_relation}</div>
        <div class="med-stock ${m.low_stock ? 'low' : ''}">${m.tablets_remaining} tablets left${m.low_stock ? ' · Low' : ''}</div>
      </div>
      <span class="badge ${badgeCls}">${m.status}</span>
      ${m.status === 'pending' ? `<button class="confirm-dot" onclick="quickConfirm(${m.schedule_id})">✓</button>` : ''}
    </div>`;
  }).join('');
}

function renderRefillAlerts(meds) {
  const el = $('#patient-refill-alerts'), low = meds.filter(m => m.low_stock);
  if (!low.length) { el.innerHTML = ''; return; }
  el.innerHTML = low.map(m => `
    <div class="refill-banner">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="10"/></svg>
      <span>${m.name} — ${m.tablets_remaining} tablets remaining. Refill soon.</span>
    </div>
  `).join('');
}

window.quickConfirm = function(sid) {
  const med = medicines.find(m => m.schedule_id === sid);
  if (med) doConfirm(sid, med.name);
};

function doConfirm(sid, name) {
  confirmMedicineLocal(sid, 'taken');
  speak(`${name} recorded as taken.`);
  showToast(`${name} — taken`);
  medicines = getPatientMedicines(patientId);
  renderPatientMeds(medicines); renderRefillAlerts(medicines); renderPatientHistory();
}

// ═══════════════════════════════════════════════════════════════
//  HISTORY
// ═══════════════════════════════════════════════════════════════
function renderPatientHistory() {
  const db = getDB(), tbody = $('#patient-history-table tbody');
  const scheds = db.schedules.filter(s => s.patient_id === patientId);
  const logs = db.logs.filter(l => scheds.some(s => s.schedule_id === l.schedule_id)).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 30);
  if (!logs.length) { tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:var(--text-3)">No history yet</td></tr>'; return; }
  tbody.innerHTML = logs.map(l => {
    const sched = db.schedules.find(s => s.schedule_id === l.schedule_id);
    const med = db.medications.find(m => m.medicine_id === sched.medicine_id);
    const bc = l.status === 'taken' ? 'badge-ok' : l.status === 'missed' ? 'badge-err' : 'badge-warn';
    return `<tr><td>${new Date(l.timestamp).toLocaleDateString()}</td><td>${med.name}</td><td><span class="badge ${bc}">${l.status}</span></td></tr>`;
  }).join('');
}

// ═══════════════════════════════════════════════════════════════
//  REMINDERS
// ═══════════════════════════════════════════════════════════════
function clearReminders() { reminderTimers.forEach(t => clearTimeout(t)); reminderTimers = []; reminderModal.classList.remove('active'); }

function startReminders(meds) {
  clearReminders();
  const now = new Date();
  meds.forEach(m => {
    if (m.status !== 'pending') return;
    const [h, mi] = m.time.split(':').map(Number);
    const s = new Date(); s.setHours(h, mi, 0, 0);
    const diff = s - now;
    if (diff > -30 * 60 * 1000) {
      const d = Math.max(diff, 0);
      reminderTimers.push(setTimeout(() => triggerReminder(m, 1), d));
      reminderTimers.push(setTimeout(() => triggerReminder(m, 2), d + 10 * 60 * 1000));
      reminderTimers.push(setTimeout(() => triggerReminder(m, 3), d + 20 * 60 * 1000));
      reminderTimers.push(setTimeout(() => handleMissed(m), d + 30 * 60 * 1000));
      if (diff < 0 && diff > -30 * 60 * 1000) triggerReminder(m, 1);
    }
  });
  // Demo trigger
  const pending = meds.find(m => m.status === 'pending');
  if (pending) reminderTimers.push(setTimeout(() => triggerReminder(pending, 1), 3000));
}

function triggerReminder(med, stage) {
  const fresh = getPatientMedicines(patientId).find(m => m.schedule_id === med.schedule_id);
  if (fresh && fresh.status === 'taken') return;
  activeReminder = med;

  // Set pill icon style
  const pillEl = $('#reminder-pill-icon');
  pillEl.textContent = pillInitial(med.color);
  pillEl.className = 'modal-pill';
  pillEl.style.background = `var(--c-${med.color})`;
  pillEl.style.color = (med.color === 'yellow' || med.color === 'white') ? '#000' : '#fff';

  $('#reminder-med-name').textContent = med.name;
  $('#reminder-time').textContent = timeLabel(med.time);
  $('#reminder-instruction').textContent = med.food_relation;

  const titles = ['Time to take your medicine', 'Gentle reminder', 'Please take your medicine'];
  const msgs = [
    `It is ${timeLabel(med.time)}. Please take the ${med.color} ${med.name}.`,
    `Gentle reminder: Please take your ${med.name}.`,
    `Important. You have not taken your ${med.name}. Please take it now.`,
  ];
  $('#reminder-title').textContent = titles[stage - 1];
  reminderModal.classList.add('active');
  speak(msgs[stage - 1], stage === 3 ? 1.0 : 0.9);
}

function handleMissed(med) {
  const fresh = getPatientMedicines(patientId).find(m => m.schedule_id === med.schedule_id);
  if (fresh && fresh.status === 'taken') return;
  confirmMedicineLocal(med.schedule_id, 'missed');
  const db = getDB();
  db.alerts.push({ alert_id: Date.now(), patient_id: patientId, alert_type: 'missed', message: `Missed ${med.name} at ${timeLabel(med.time)}`, timestamp: new Date().toISOString() });
  saveDB(db);
  speak(`Alert: ${med.name} was missed. Caretaker notified.`);
  showToast('Missed dose — caretaker notified');
}

$('#btn-confirm-med').addEventListener('click', () => {
  if (!activeReminder) return;
  doConfirm(activeReminder.schedule_id, activeReminder.name);
  reminderModal.classList.remove('active'); activeReminder = null;
});
$('#btn-skip-med').addEventListener('click', () => { reminderModal.classList.remove('active'); activeReminder = null; });

// ═══════════════════════════════════════════════════════════════
//  SOS
// ═══════════════════════════════════════════════════════════════
$('#btn-sos').addEventListener('click', async () => {
  const el = $('#sos-status');
  el.innerHTML = '<span style="color:var(--warn)">Getting location…</span>';
  let lat = null, lng = null;
  if (navigator.geolocation) { try { const p = await new Promise((r, j) => navigator.geolocation.getCurrentPosition(r, j, { timeout: 5000 })); lat = p.coords.latitude; lng = p.coords.longitude; } catch (_) {} }
  const db = getDB();
  db.alerts.push({ alert_id: Date.now(), patient_id: patientId, alert_type: 'emergency', message: `SOS — Location: ${lat ?? 'N/A'}, ${lng ?? 'N/A'}`, timestamp: new Date().toISOString() });
  saveDB(db);
  el.innerHTML = '<span style="color:var(--ok)">Alert sent. Caretaker notified.</span>';
  speak('Emergency alert sent. Help is on the way.');
  setTimeout(() => { speak('Calling your caretaker now.'); el.innerHTML += '<br><span style="color:var(--primary)">Simulated call to caretaker…</span>'; }, 3000);
});

// ═══════════════════════════════════════════════════════════════
//  CARETAKER
// ═══════════════════════════════════════════════════════════════
let editingScheduleId = null;

function loadCaretakerDashboard() {
  const meds = getPatientMedicines(patientId), db = getDB();
  const patient = db.users.find(u => u.user_id === patientId);

  const missed = meds.filter(m => m.status === 'missed').length;
  const badge = $('#ct-status-badge');
  badge.textContent = missed > 0 ? 'Attention' : 'Good';
  badge.className = `badge ${missed > 0 ? 'badge-err' : 'badge-ok'}`;
  $('.ct-patient-name').textContent = patient.name;

  // Manage medicines list
  renderManageList(db);

  // Today progress
  $('#ct-today-list').innerHTML = meds.map(m => {
    const bc = m.status === 'taken' ? 'badge-ok' : m.status === 'missed' ? 'badge-err' : 'badge-warn';
    return `<div class="med-card">
      <div class="pill-dot" data-c="${m.color}">${pillInitial(m.color, m.name)}</div>
      <div class="med-info"><div class="med-name">${m.name}</div><div class="med-time">${periodLabel(m.time)} · ${timeLabel(m.time)}</div>
        <div class="med-stock ${m.low_stock ? 'low' : ''}">${m.tablets_remaining} tablets left</div></div>
      <span class="badge ${bc}">${m.status}</span></div>`;
  }).join('');

  const totalDoses = db.schedules.filter(s => s.patient_id === patientId).length * 30;
  const takenCount = db.logs.filter(l => l.status === 'taken').length;
  const score = totalDoses > 0 ? Math.min(Math.round((takenCount / totalDoses) * 100), 100) : 92;
  const circ = 2 * Math.PI * 52, off = circ - (score / 100) * circ;
  setTimeout(() => $('#adherence-ring-fg').style.strokeDashoffset = off, 100);
  $('#adherence-text').textContent = `${score}%`;

  const alerts = db.alerts.filter(a => a.patient_id === patientId).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 10);
  const refillHtml = meds.filter(m => m.low_stock).map(m => `<div class="alert-item refill"><span class="alert-icon">⚠</span><span class="alert-msg">${m.name} — ${m.tablets_remaining} tablets left</span></div>`).join('');
  const alertHtml = alerts.length ? alerts.map(a => `<div class="alert-item ${a.alert_type === 'refill' ? 'refill' : ''}"><span class="alert-icon">${a.alert_type === 'emergency' ? '!' : '•'}</span><span class="alert-msg">${a.message}</span><span class="alert-ts">${new Date(a.timestamp).toLocaleTimeString()}</span></div>`).join('') : '<div style="padding:8px 0;color:var(--text-3);font-size:.8rem">No alerts</div>';
  $('#ct-alerts').innerHTML = refillHtml + alertHtml;

  renderWeeklyCalendar(db);

  checkCaretakerAlerts(db);
}

function checkCaretakerAlerts(db) {
  const meds = db.medications;
  const now = new Date();
  const alertItems = [];
  
  // Track which meds we're alerting about so we don't spam if multiple schedules exist
  const alertedMeds = new Set();
  
  // Find schedules for this patient
  const patientScheds = db.schedules.filter(s => s.patient_id === patientId);
  
  patientScheds.forEach(s => {
    if (alertedMeds.has(s.medicine_id)) return;
    const med = meds.find(m => m.medicine_id === s.medicine_id);
    if (!med) return;
    
    let needsAlert = false;
    let descHtml = '';
    let isWarning = true;
    
    // Check expiry
    if (med.expiry_date) {
      const expDate = new Date(med.expiry_date);
      const diffTime = expDate - now;
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays <= 7 && diffDays > 0) {
        needsAlert = true;
        descHtml += `<span style="color:var(--warn)">Expires in ${diffDays} days (${med.expiry_date})</span><br>`;
      } else if (diffDays <= 0) {
        needsAlert = true;
        isWarning = false;
        descHtml += `<span style="color:var(--err);font-weight:700;">EXPIRED on ${med.expiry_date}</span><br>`;
      }
    }
    
    // Check stock
    if (med.tablets_remaining <= 3) {
      needsAlert = true;
      if (med.tablets_remaining === 0) isWarning = false;
      descHtml += `<span style="color:var(--${med.tablets_remaining===0?'err':'warn'})">Only ${med.tablets_remaining} tablets remaining</span>`;
    }
    
    if (needsAlert) {
      alertItems.push({ med, descHtml, isWarning });
      alertedMeds.add(s.medicine_id);
    }
  });
  
  if (alertItems.length > 0) {
    const listEl = $('#expire-modal-list');
    listEl.innerHTML = alertItems.map(item => `
      <div class="expire-item ${item.isWarning ? 'warn' : ''}">
        <span class="expire-med-name">${item.med.name}</span>
        <span class="expire-med-desc">${item.descHtml}</span>
      </div>
    `).join('');
    
    $('#caretaker-expire-modal').classList.add('active');
  }
}

$('#btn-expire-dismiss').addEventListener('click', () => {
  $('#caretaker-expire-modal').classList.remove('active');
});

// ── Manage medicines list ──────────────────────────────────────
function renderManageList(db) {
  const scheds = db.schedules.filter(s => s.patient_id === patientId);
  $('#ct-manage-list').innerHTML = scheds.map(s => {
    const med = db.medications.find(m => m.medicine_id === s.medicine_id);
    return `<div class="med-card">
      <div class="pill-dot" data-c="${med.color}">${pillInitial(med.color, med.name)}</div>
      <div class="med-info">
        <div class="med-name">${med.name}</div>
        <div class="med-time">${timeLabel(s.time)} · ${s.food_relation}</div>
        <div class="med-stock">${med.tablets_remaining} / ${med.total_tablets} tablets</div>
      </div>
      <div class="card-actions">
        <button class="act-btn" onclick="openEditMed(${s.schedule_id})" title="Edit">✎</button>
        <button class="act-btn del" onclick="deleteMed(${s.schedule_id})" title="Delete">✕</button>
      </div>
    </div>`;
  }).join('') || '<div style="padding:8px 0;color:var(--text-3);font-size:.8rem">No medicines yet</div>';
}

// ── Add medicine ───────────────────────────────────────────────
$('#ct-add-med-btn').addEventListener('click', () => {
  $('#add-med-select').value = '';
  $('#add-med-time').value = '08:00';
  $('#add-med-food').value = 'After food';
  $('#add-med-qty').value = '30';
  $('#add-med-expiry').value = '';
  $('#add-med-modal').classList.add('active');
});
$('#add-med-cancel').addEventListener('click', () => $('#add-med-modal').classList.remove('active'));

$('#add-med-save').addEventListener('click', () => {
  const sel = $('#add-med-select').value;
  if (!sel) { showToast('Select a medicine'); return; }
  const [name, color] = sel.split('|');
  const time = $('#add-med-time').value;
  const food = $('#add-med-food').value;
  const qty = parseInt($('#add-med-qty').value) || 30;
  const expiry = $('#add-med-expiry').value;

  const db = getDB();
  // Check if already added
  const exists = db.schedules.some(s => {
    const m = db.medications.find(x => x.medicine_id === s.medicine_id);
    return s.patient_id === patientId && m && m.name === name;
  });
  if (exists) { showToast(`${name} is already added`); return; }

  const newMedId = Math.max(...db.medications.map(m => m.medicine_id), 0) + 1;
  const newSchedId = Math.max(...db.schedules.map(s => s.schedule_id), 0) + 1;

  db.medications.push({ medicine_id: newMedId, name, color, dosage: '1 tablet', total_tablets: qty, tablets_remaining: qty, expiry_date: expiry });
  db.schedules.push({ schedule_id: newSchedId, patient_id: patientId, medicine_id: newMedId, time, food_relation: food });
  saveDB(db);

  $('#add-med-modal').classList.remove('active');
  showToast(`${name} added`);
  loadCaretakerDashboard();
});

// ── Edit medicine ──────────────────────────────────────────────
window.openEditMed = function(schedId) {
  const db = getDB();
  const sched = db.schedules.find(s => s.schedule_id === schedId);
  if (!sched) return;
  const med = db.medications.find(m => m.medicine_id === sched.medicine_id);
  if (!med) return;

  editingScheduleId = schedId;
  $('#edit-med-name-display').textContent = med.name;
  $('#edit-med-time').value = sched.time;
  $('#edit-med-food').value = sched.food_relation;
  $('#edit-med-qty').value = med.tablets_remaining;
  $('#edit-med-expiry').value = med.expiry_date || '';
  $('#edit-med-modal').classList.add('active');
};

$('#edit-med-cancel').addEventListener('click', () => { $('#edit-med-modal').classList.remove('active'); editingScheduleId = null; });

$('#edit-med-save').addEventListener('click', () => {
  if (!editingScheduleId) return;
  const db = getDB();
  const sched = db.schedules.find(s => s.schedule_id === editingScheduleId);
  if (!sched) return;
  const med = db.medications.find(m => m.medicine_id === sched.medicine_id);

  sched.time = $('#edit-med-time').value;
  sched.food_relation = $('#edit-med-food').value;
  if (med) {
    med.tablets_remaining = parseInt($('#edit-med-qty').value) || 0;
    med.expiry_date = $('#edit-med-expiry').value;
  }
  saveDB(db);

  $('#edit-med-modal').classList.remove('active');
  editingScheduleId = null;
  showToast('Medicine updated');
  loadCaretakerDashboard();
});

// ── Delete medicine ────────────────────────────────────────────
window.deleteMed = function(schedId) {
  const db = getDB();
  const sched = db.schedules.find(s => s.schedule_id === schedId);
  if (!sched) return;
  const med = db.medications.find(m => m.medicine_id === sched.medicine_id);
  const name = med ? med.name : 'Medicine';

  if (!confirm(`Remove ${name} from the schedule?`)) return;

  db.schedules = db.schedules.filter(s => s.schedule_id !== schedId);
  // Also remove medication if no other schedule references it
  const stillUsed = db.schedules.some(s => s.medicine_id === sched.medicine_id);
  if (!stillUsed) db.medications = db.medications.filter(m => m.medicine_id !== sched.medicine_id);
  saveDB(db);

  showToast(`${name} removed`);
  loadCaretakerDashboard();
};

function renderWeeklyCalendar(db) {
  const cal = $('#weekly-calendar'), days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], today = new Date();
  let html = '';
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const ds = d.toISOString().slice(0, 10), isToday = i === 0;
    const dl = db.logs.filter(l => l.timestamp && l.timestamp.startsWith(ds));
    const hasTaken = dl.some(l => l.status === 'taken'), hasMissed = dl.some(l => l.status === 'missed');
    let dot = ''; if (hasTaken && !hasMissed) dot = 'full'; else if (hasTaken && hasMissed) dot = 'partial'; else if (hasMissed) dot = 'none';
    html += `<div class="week-cell ${isToday ? 'today' : ''}"><span class="week-lbl">${days[d.getDay()]}</span><span class="week-num">${d.getDate()}</span><span class="week-dot ${dot}"></span></div>`;
  }
  cal.innerHTML = html;
}

// ═══════════════════════════════════════════════════════════════
//  HELPER
// ═══════════════════════════════════════════════════════════════
function loadHelperDashboard() {
  const meds = getPatientMedicines(patientId), db = getDB();
  $('#helper-med-list').innerHTML = meds.map(m => {
    const bc = m.status === 'taken' ? 'badge-ok' : m.status === 'missed' ? 'badge-err' : 'badge-warn';
    return `<div class="med-card">
      <div class="pill-dot" data-c="${m.color}">${pillInitial(m.color, m.name)}</div>
      <div class="med-info"><div class="med-name">${m.name}</div><div class="med-time">${periodLabel(m.time)} · ${timeLabel(m.time)} · ${m.food_relation}</div></div>
      <span class="badge ${bc}">${m.status}</span>
      ${m.status === 'pending' ? `<button class="confirm-dot" onclick="helperConfirm(${m.schedule_id},'${m.name}')">✓</button>` : ''}</div>`;
  }).join('');
  const alerts = db.alerts.filter(a => a.patient_id === patientId).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 5);
  $('#helper-alerts').innerHTML = alerts.length ? alerts.map(a => `<div class="alert-item"><span class="alert-icon">•</span><span class="alert-msg">${a.message}</span></div>`).join('') : '<div style="padding:8px 0;color:var(--text-3);font-size:.8rem">No alerts</div>';
}

window.helperConfirm = function(sid, name) { doConfirm(sid, name); loadHelperDashboard(); };

// ═══════════════════════════════════════════════════════════════
//  AI / ONLINE
// ═══════════════════════════════════════════════════════════════
function checkAdherencePrediction() {
  const db = getDB();
  db.schedules.filter(s => s.patient_id === patientId).forEach(sched => {
    const logs = db.logs.filter(l => l.schedule_id === sched.schedule_id && l.status === 'taken');
    if (logs.length < 3) return;
    const avg = logs.map(l => { const [h, m] = sched.time.split(':').map(Number); const t = new Date(l.timestamp); t.setHours(h, m, 0, 0); return (new Date(l.timestamp) - t) / 60000; }).reduce((a, b) => a + b, 0) / logs.length;
    if (avg > 5) { const med = db.medications.find(m => m.medicine_id === sched.medicine_id); console.log(`[AI] ${med?.name}: avg ${Math.round(avg)}min late`); }
  });
}
setTimeout(checkAdherencePrediction, 5000);

function updateOnlineStatus() {
  const ind = $('#online-indicator');
  if (ind) { ind.classList.toggle('offline', !navigator.onLine); ind.title = navigator.onLine ? 'Online' : 'Offline'; }
}
window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);
updateOnlineStatus();
