const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'medguardian.db'));

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ── Create Tables ───────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS Users (
    user_id    INTEGER PRIMARY KEY AUTOINCREMENT,
    role       TEXT NOT NULL CHECK(role IN ('patient','caretaker','helper')),
    name       TEXT NOT NULL,
    phone      TEXT,
    email      TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Patients (
    patient_id   INTEGER PRIMARY KEY,
    caretaker_id INTEGER,
    helper_id    INTEGER,
    FOREIGN KEY (patient_id)   REFERENCES Users(user_id),
    FOREIGN KEY (caretaker_id) REFERENCES Users(user_id),
    FOREIGN KEY (helper_id)    REFERENCES Users(user_id)
  );

  CREATE TABLE IF NOT EXISTS Medications (
    medicine_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    name              TEXT NOT NULL,
    color             TEXT,
    image_url         TEXT,
    dosage            TEXT,
    total_tablets     INTEGER DEFAULT 0,
    tablets_remaining INTEGER DEFAULT 0,
    expiry_date       TEXT
  );

  CREATE TABLE IF NOT EXISTS MedicationSchedule (
    schedule_id   INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id    INTEGER NOT NULL,
    medicine_id   INTEGER NOT NULL,
    time          TEXT NOT NULL,
    food_relation TEXT DEFAULT 'after food',
    FOREIGN KEY (patient_id)  REFERENCES Users(user_id),
    FOREIGN KEY (medicine_id) REFERENCES Medications(medicine_id)
  );

  CREATE TABLE IF NOT EXISTS MedicationLogs (
    log_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    schedule_id INTEGER NOT NULL,
    status      TEXT NOT NULL CHECK(status IN ('taken','missed','pending')),
    timestamp   TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (schedule_id) REFERENCES MedicationSchedule(schedule_id)
  );

  CREATE TABLE IF NOT EXISTS Alerts (
    alert_id   INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL,
    alert_type TEXT NOT NULL,
    message    TEXT,
    timestamp  TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (patient_id) REFERENCES Users(user_id)
  );
`);

// ── Seed demo data if tables are empty ──────────────────────────
const userCount = db.prepare('SELECT COUNT(*) as c FROM Users').get().c;
if (userCount === 0) {
  const insertUser = db.prepare('INSERT INTO Users (role, name, phone, email) VALUES (?, ?, ?, ?)');
  insertUser.run('patient',   'Ramesh Kumar', '9876543210', 'ramesh@example.com');   // id 1
  insertUser.run('caretaker', 'Priya Kumar',  '9876543211', 'priya@example.com');    // id 2
  insertUser.run('helper',    'Suresh',       '9876543212', 'suresh@example.com');   // id 3

  db.prepare('INSERT INTO Patients (patient_id, caretaker_id, helper_id) VALUES (?, ?, ?)').run(1, 2, 3);

  const insertMed = db.prepare('INSERT INTO Medications (name, color, image_url, dosage, total_tablets, tablets_remaining, expiry_date) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insertMed.run('BP Tablet',       'red',    '', '1 tablet', 30, 8,  '2026-12-31');
  insertMed.run('Vitamin D',       'yellow', '', '1 tablet', 30, 22, '2027-06-30');
  insertMed.run('Diabetes Tablet', 'blue',   '', '1 tablet', 30, 15, '2026-03-20');

  const insertSched = db.prepare('INSERT INTO MedicationSchedule (patient_id, medicine_id, time, food_relation) VALUES (?, ?, ?, ?)');
  insertSched.run(1, 1, '08:00', 'after food');
  insertSched.run(1, 2, '13:00', 'after food');
  insertSched.run(1, 3, '21:00', 'before food');
}

module.exports = db;
