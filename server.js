const express = require('express');
const cors    = require('cors');
const path    = require('path');
const db      = require('./database');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ═══════════════════════════════════════════════════════════════
//  UTILITY
// ═══════════════════════════════════════════════════════════════
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// ═══════════════════════════════════════════════════════════════
//  POST /api/add-medicine
// ═══════════════════════════════════════════════════════════════
app.post('/api/add-medicine', (req, res) => {
  try {
    const { name, color, image_url, dosage, total_tablets, patient_id, time, food_relation, expiry_date } = req.body;
    const result = db.prepare(
      'INSERT INTO Medications (name, color, image_url, dosage, total_tablets, tablets_remaining, expiry_date) VALUES (?,?,?,?,?,?,?)'
    ).run(name, color || '', image_url || '', dosage, total_tablets, total_tablets, expiry_date || '');

    if (patient_id && time) {
      db.prepare(
        'INSERT INTO MedicationSchedule (patient_id, medicine_id, time, food_relation) VALUES (?,?,?,?)'
      ).run(patient_id, result.lastInsertRowid, time, food_relation || 'after food');
    }
    res.json({ success: true, medicine_id: result.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  POST /api/update-pill-count
// ═══════════════════════════════════════════════════════════════
app.post('/api/update-pill-count', (req, res) => {
  try {
    const { medicine_id, tablets_remaining } = req.body;
    db.prepare('UPDATE Medications SET tablets_remaining = ? WHERE medicine_id = ?').run(tablets_remaining, medicine_id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  GET /api/patient-dashboard?patient_id=1
// ═══════════════════════════════════════════════════════════════
app.get('/api/patient-dashboard', (req, res) => {
  try {
    const pid = req.query.patient_id || 1;
    const schedules = db.prepare(`
      SELECT ms.schedule_id, ms.time, ms.food_relation,
             m.medicine_id, m.name, m.color, m.image_url, m.dosage,
             m.total_tablets, m.tablets_remaining
      FROM MedicationSchedule ms
      JOIN Medications m ON ms.medicine_id = m.medicine_id
      WHERE ms.patient_id = ?
      ORDER BY ms.time
    `).all(pid);

    // Get today's logs
    const today = todayStr();
    const logs = db.prepare(`
      SELECT ml.schedule_id, ml.status, ml.timestamp
      FROM MedicationLogs ml
      WHERE ml.schedule_id IN (${schedules.map(s => s.schedule_id).join(',') || '0'})
        AND date(ml.timestamp) = ?
      ORDER BY ml.timestamp DESC
    `).all(today);

    const logMap = {};
    logs.forEach(l => { if (!logMap[l.schedule_id]) logMap[l.schedule_id] = l; });

    const result = schedules.map(s => ({
      ...s,
      status: logMap[s.schedule_id] ? logMap[s.schedule_id].status : 'pending',
      log_timestamp: logMap[s.schedule_id] ? logMap[s.schedule_id].timestamp : null,
      low_stock: s.tablets_remaining <= 3
    }));

    const patient = db.prepare('SELECT * FROM Users WHERE user_id = ?').get(pid);
    res.json({ patient, medicines: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  POST /api/confirm-medicine
// ═══════════════════════════════════════════════════════════════
app.post('/api/confirm-medicine', (req, res) => {
  try {
    const { schedule_id, status } = req.body;
    const st = status || 'taken';

    // Insert log
    db.prepare('INSERT INTO MedicationLogs (schedule_id, status) VALUES (?, ?)').run(schedule_id, st);

    // Decrement pill count if taken
    if (st === 'taken') {
      const sched = db.prepare('SELECT medicine_id FROM MedicationSchedule WHERE schedule_id = ?').get(schedule_id);
      if (sched) {
        db.prepare('UPDATE Medications SET tablets_remaining = MAX(0, tablets_remaining - 1) WHERE medicine_id = ?').run(sched.medicine_id);
        const med = db.prepare('SELECT * FROM Medications WHERE medicine_id = ?').get(sched.medicine_id);
        if (med && med.tablets_remaining <= 3) {
          // Get patient id
          const schedFull = db.prepare('SELECT patient_id FROM MedicationSchedule WHERE schedule_id = ?').get(schedule_id);
          db.prepare('INSERT INTO Alerts (patient_id, alert_type, message) VALUES (?, ?, ?)').run(
            schedFull.patient_id,
            'refill',
            `Only ${med.tablets_remaining} tablets left for ${med.name}. Please refill.`
          );
        }
      }
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  GET /api/medication-report?patient_id=1&date=2026-03-13
// ═══════════════════════════════════════════════════════════════
app.get('/api/medication-report', (req, res) => {
  try {
    const pid  = req.query.patient_id || 1;
    const date = req.query.date || todayStr();
    const rows = db.prepare(`
      SELECT ms.schedule_id, ms.time, ms.food_relation,
             m.name, m.color,
             ml.status, ml.timestamp
      FROM MedicationSchedule ms
      JOIN Medications m ON ms.medicine_id = m.medicine_id
      LEFT JOIN MedicationLogs ml ON ml.schedule_id = ms.schedule_id AND date(ml.timestamp) = ?
      WHERE ms.patient_id = ?
      ORDER BY ms.time
    `).all(date, pid);
    res.json({ date, report: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  POST /api/emergency-alert
// ═══════════════════════════════════════════════════════════════
app.post('/api/emergency-alert', (req, res) => {
  try {
    const { patient_id, latitude, longitude } = req.body;
    db.prepare('INSERT INTO Alerts (patient_id, alert_type, message) VALUES (?, ?, ?)').run(
      patient_id,
      'emergency',
      `SOS alert! Location: ${latitude || 'N/A'}, ${longitude || 'N/A'}`
    );
    res.json({ success: true, message: 'Emergency alert sent to caretaker.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  GET /api/weekly-adherence?patient_id=1
// ═══════════════════════════════════════════════════════════════
app.get('/api/weekly-adherence', (req, res) => {
  try {
    const pid = req.query.patient_id || 1;
    const rows = db.prepare(`
      SELECT date(ml.timestamp) as day, ml.status, COUNT(*) as cnt
      FROM MedicationLogs ml
      JOIN MedicationSchedule ms ON ml.schedule_id = ms.schedule_id
      WHERE ms.patient_id = ? AND ml.timestamp >= date('now', '-7 days')
      GROUP BY day, ml.status
    `).all(pid);

    // Also compute adherence score (last 30 days)
    const total = db.prepare(`
      SELECT COUNT(*) as c FROM MedicationSchedule WHERE patient_id = ?
    `).get(pid).c * 30;
    const taken = db.prepare(`
      SELECT COUNT(*) as c FROM MedicationLogs ml
      JOIN MedicationSchedule ms ON ml.schedule_id = ms.schedule_id
      WHERE ms.patient_id = ? AND ml.status = 'taken' AND ml.timestamp >= date('now', '-30 days')
    `).get(pid).c;

    const adherence = total > 0 ? Math.round((taken / total) * 100) : 0;
    res.json({ weekly: rows, adherence_score: Math.min(adherence, 100) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  GET /api/alerts?patient_id=1
// ═══════════════════════════════════════════════════════════════
app.get('/api/alerts', (req, res) => {
  try {
    const pid = req.query.patient_id || 1;
    const alerts = db.prepare('SELECT * FROM Alerts WHERE patient_id = ? ORDER BY timestamp DESC LIMIT 20').all(pid);
    res.json({ alerts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  POST /api/sync-offline
// ═══════════════════════════════════════════════════════════════
app.post('/api/sync-offline', (req, res) => {
  try {
    const { logs } = req.body; // Array of { schedule_id, status, timestamp }
    const insert = db.prepare('INSERT INTO MedicationLogs (schedule_id, status, timestamp) VALUES (?, ?, ?)');
    const tx = db.transaction((entries) => {
      for (const e of entries) {
        insert.run(e.schedule_id, e.status, e.timestamp);
        if (e.status === 'taken') {
          const sched = db.prepare('SELECT medicine_id FROM MedicationSchedule WHERE schedule_id = ?').get(e.schedule_id);
          if (sched) {
            db.prepare('UPDATE Medications SET tablets_remaining = MAX(0, tablets_remaining - 1) WHERE medicine_id = ?').run(sched.medicine_id);
          }
        }
      }
    });
    tx(logs || []);
    res.json({ success: true, synced: (logs || []).length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
//  Fallback → serve index.html
// ═══════════════════════════════════════════════════════════════
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🩺 MedGuardian server running at http://localhost:${PORT}`);
});
