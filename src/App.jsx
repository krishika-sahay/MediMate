import { useState, useEffect } from "react";
import "./App.css";

const GENDERS = ["Female", "Male", "Other"];
const RELATIONS = ["Family", "Caregiver", "Self"];
const TIMINGS = [
  { key: "Morning", time: "8:00 AM" },
  { key: "Afternoon", time: "2:00 PM" },
  { key: "Evening", time: "6:00 PM" },
  { key: "Night", time: "9:00 PM" },
];
const API = `http://${window.location.hostname}:3001`;

const load = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};

const todayStr = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().split("T")[0];
};

const fmtTime = (t) =>
  new Date(`2000-01-01T${t}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
const dayOf = (d) => new Date(`${d}T00:00`).getDate();
const monthOf = (d) => new Date(`${d}T00:00`).toLocaleDateString("en-IN", { month: "short" });

/* ---------- Small components ---------- */
function PillLogo({ big }) {
  return (
    <div className={`logo ${big ? "big" : ""}`}>
      <span className="ring" />
      <svg viewBox="0 0 64 64" className="pill">
        <g transform="rotate(-45 32 32)">
          <rect x="8" y="20" width="48" height="24" rx="12" fill="#FFE2D4" />
          <path d="M32 20h12a12 12 0 0 1 0 24H32z" fill="#D99A28" />
          <rect x="8" y="20" width="48" height="24" rx="12" fill="none" stroke="#211608" strokeWidth="3" />
          <line x1="32" y1="20" x2="32" y2="44" stroke="#211608" strokeWidth="3" />
        </g>
      </svg>
    </div>
  );
}

function BackButton({ onClick }) {
  return (
    <button type="button" className="back" onClick={onClick}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      Back
    </button>
  );
}

function Hero({ onBack, title, sub }) {
  return (
    <header className="hero">
      <BackButton onClick={onBack} />
      <PillLogo />
      <h1>{title}</h1>
      <p>{sub}</p>
    </header>
  );
}

const Icon = ({ children, size = 26 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const CalendarIcon = () => (
  <Icon>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Icon>
);
const MedicineIcon = () => (
  <Icon>
    <g transform="rotate(-45 12 12)">
      <rect x="2" y="7" width="20" height="10" rx="5" />
      <path d="M12 7v10" />
    </g>
  </Icon>
);
const ChevronIcon = () => (
  <Icon size={20}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);
const CloseIcon = () => (
  <Icon size={14}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
const UploadIcon = () => (
  <Icon>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Icon>
);
const EditIcon = () => (
  <Icon>
    <path d="M4 20h4L19 9l-4-4L4 16v4z" />
    <path d="M13.5 6.5l4 4" />
  </Icon>
);

function MedicineList({ medicines, onRemove }) {
  return (
    <div className="contact-list">
      {medicines.length === 0 ? (
        <p className="empty">No medicines added yet</p>
      ) : (
        medicines.map((m) => (
          <div className="contact" key={m.id}>
            <div className="avatar">{m.name[0].toUpperCase()}</div>
            <div className="contact-info">
              <strong>{m.name}</strong>
              <span>{m.dose || "1 dose"}</span>
              <div className="tag-row">
                {m.timings.map((t) => (
                  <span className="tag" key={t}>{t}</span>
                ))}
                {(m.customTimes || []).map((t) => (
                  <span className="tag" key={t}>{fmtTime(t)}</span>
                ))}
              </div>
            </div>
            <button type="button" className="remove" onClick={() => onRemove(m.id)} aria-label="Remove medicine">
              <CloseIcon />
            </button>
          </div>
        ))
      )}
    </div>
  );
}

/* ---------- App ---------- */
export default function App() {
  const [patient, setPatient] = useState(() => load("patient", null));
  const [contacts, setContacts] = useState(() => load("contacts", []));
  const [appointments, setAppointments] = useState(() => load("appointments", []));
  const [medicines, setMedicines] = useState(() => load("medicines", []));

  const [screen, setScreen] = useState(() => {
    if (!load("patient", null)) return "splash";
    return load("contacts", []).length ? "home" : "numbers";
  });

  const [form, setForm] = useState({ name: "", age: "", gender: "" });
  const [contactForm, setContactForm] = useState({ name: "", number: "", relation: "Family" });
  const [apptForm, setApptForm] = useState({ title: "", date: "", time: "" });
  const [medForm, setMedForm] = useState({ name: "", dose: "", timings: [], customTimes: [] });
  const [customTime, setCustomTime] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [medMode, setMedMode] = useState(null); // null | "upload" | "manual"
  const [report, setReport] = useState(null); // { name, url, isPdf, file }
  const [extracted, setExtracted] = useState([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  useEffect(() => {
  fetch(`${API}/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ patient, contacts, medicines, appointments }),
  }).catch(() => {});
}, [patient, contacts, medicines, appointments]);
  const go = (s) => {
    setError("");
    if (s === "medicines") setMedMode(null);
    setScreen(s);
  };

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const fail = (msg) => {
    setError(msg);
    triggerShake();
  };

  const saveList = (key, setter, list) => {
    setter(list);
    localStorage.setItem(key, JSON.stringify(list));
  };

  /* ----- profile form ----- */
  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name || !form.age || !form.gender) return triggerShake();
    localStorage.setItem("patient", JSON.stringify(form));
    setPatient(form);
    go("numbers");
  };

  /* ----- notification numbers ----- */
  const handleNumber = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
    setContactForm({ ...contactForm, number: digits });
    setError("");
  };

  const addContact = (e) => {
    e.preventDefault();
    const { name, number, relation } = contactForm;
    if (!/^[6-9]\d{9}$/.test(number)) return fail("Enter a valid 10-digit mobile number");
    if (contacts.some((c) => c.number === number)) return fail("This number is already added");

    saveList("contacts", setContacts, [...contacts, { name: name.trim() || "Contact", number, relation }]);
    setContactForm({ name: "", number: "", relation });
    setError("");
  };

  const removeContact = (number) =>
    saveList("contacts", setContacts, contacts.filter((c) => c.number !== number));

  const continueToHome = () => {
    if (contacts.length === 0) return fail("Add at least one number to continue");
    go("home");
  };

  /* ----- appointments ----- */
  const addAppointment = (e) => {
    e.preventDefault();
    const { title, date, time } = apptForm;
    if (!date || !time) return fail("Pick a date and a time");
    if (new Date(`${date}T${time}`) < new Date()) return fail("Choose a future date and time");

    const next = [
      ...appointments,
      { id: Date.now(), title: title.trim() || "Doctor appointment", date, time },
    ].sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));

    saveList("appointments", setAppointments, next);
    setApptForm({ title: "", date: "", time: "" });
    setError("");
  };

  const removeAppointment = (id) =>
    saveList("appointments", setAppointments, appointments.filter((a) => a.id !== id));

  /* ----- medicines ----- */
  const toggleTiming = (key) => {
    const has = medForm.timings.includes(key);
    setMedForm({
      ...medForm,
      timings: has ? medForm.timings.filter((t) => t !== key) : [...medForm.timings, key],
    });
    setError("");
  };

  const addCustomTime = () => {
    if (!customTime) return fail("Pick a time first");
    if (medForm.customTimes.includes(customTime)) return fail("That time is already added");
    setMedForm({ ...medForm, customTimes: [...medForm.customTimes, customTime].sort() });
    setCustomTime("");
    setError("");
  };

  const removeCustomTime = (t) =>
    setMedForm({ ...medForm, customTimes: medForm.customTimes.filter((x) => x !== t) });

  const addMedicine = (e) => {
    e.preventDefault();
    const { name, dose, timings, customTimes } = medForm;
    if (!name.trim()) return fail("Enter the medicine name");
    if (timings.length === 0 && customTimes.length === 0) return fail("Pick at least one timing");

    const ordered = TIMINGS.filter((t) => timings.includes(t.key)).map((t) => t.key);
    saveList("medicines", setMedicines, [
      ...medicines,
      { id: Date.now(), name: name.trim(), dose: dose.trim() || "1 dose", timings: ordered, customTimes },
    ]);
    setMedForm({ name: "", dose: "", timings: [], customTimes: [] });
    setCustomTime("");
    setShowCustom(false);
    setError("");
  };

  const removeMedicine = (id) =>
    saveList("medicines", setMedicines, medicines.filter((m) => m.id !== id));

  /* ----- report upload ----- */
  const handleReport = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;

    const isPdf = file.type === "application/pdf";
    if (!isPdf && !file.type.startsWith("image/")) return fail("Upload an image or a PDF");
    if (file.size > 10 * 1024 * 1024) return fail("File is too large (max 10 MB)");

    if (report) URL.revokeObjectURL(report.url);
    setReport({ name: file.name, url: URL.createObjectURL(file), isPdf, file });
    setExtracted([]);
    setError("");
  };

  const clearReport = () => {
    if (report) URL.revokeObjectURL(report.url);
    setReport(null);
    setExtracted([]);
  };

  const readReport = async () => {
  if (!report) return;
  setReading(true);
  setError("");
  try {
    const fd = new FormData();
    fd.append("report", report.file);
    const res = await fetch(`${API}/extract`, { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    if (data.medicines.length === 0) return fail("No medicines found in this report");
    setExtracted(data.medicines.map((m, i) => ({ ...m, id: i, customTimes: [] })));
  } catch (e) {
    fail(e.message === "Failed to fetch" ? "Server is not running" : e.message);
  } finally {
    setReading(false);
  }
};

  const saveExtracted = () => {
    const items = extracted.map((m, i) => ({
      id: Date.now() + i,
      name: m.name,
      dose: m.dose || "1 dose",
      timings: m.timings,
      customTimes: [],
    }));
    saveList("medicines", setMedicines, [...medicines, ...items]);
    clearReport();
    go("medicines");
  };

  /* ================= SCREENS ================= */

  /* ---------- Splash ---------- */
  if (screen === "splash") {
    return (
      <div className="phone splash">
        <div className="blob" />
        <div className="splash-inner">
          <PillLogo big />
          <h1 className="brand">MediMate</h1>
          <p className="tagline">Never miss a dose</p>
          <button className="btn-primary" onClick={() => go("form")}>
            Get started
          </button>
        </div>
      </div>
    );
  }

  /* ---------- Notification numbers ---------- */
  if (screen === "numbers") {
    return (
      <div className="phone">
        <Hero onBack={() => go("form")} title="Who should get reminders?" sub="Add the numbers for WhatsApp notifications" />

        <div className={`card glass ${shake ? "shake" : ""}`}>
          <form onSubmit={addContact} className="stack">
            <div className="field" style={{ "--i": 1 }}>
              <label>Name (optional)</label>
              <input
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                placeholder="e.g. Rohan"
              />
            </div>

            <div className="field" style={{ "--i": 2 }}>
              <label>Mobile number</label>
              <div className="number-row">
                <span className="prefix">+91</span>
                <input type="tel" inputMode="numeric" value={contactForm.number} onChange={handleNumber} placeholder="98765 43210" />
              </div>
            </div>

            <div className="field" style={{ "--i": 3 }}>
              <div className="chips">
                {RELATIONS.map((r) => (
                  <button
                    type="button"
                    key={r}
                    className={`chip ${contactForm.relation === r ? "active" : ""}`}
                    onClick={() => setContactForm({ ...contactForm, relation: r })}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="error">{error}</p>}

            <button type="submit" className="btn-add" style={{ "--i": 4 }}>
              + Add number
            </button>
          </form>

          <div className="contact-list">
            {contacts.length === 0 ? (
              <p className="empty">No numbers added yet</p>
            ) : (
              contacts.map((c) => (
                <div className="contact" key={c.number}>
                  <div className="avatar">{c.name[0].toUpperCase()}</div>
                  <div className="contact-info">
                    <strong>{c.name}</strong>
                    <span>+91 {c.number}</span>
                  </div>
                  <span className="tag">{c.relation}</span>
                  <button type="button" className="remove" onClick={() => removeContact(c.number)} aria-label="Remove number">
                    <CloseIcon />
                  </button>
                </div>
              ))
              
            )}
          </div>
      

        </div>
      </div>
    );
  }

  /* ---------- Appointments ---------- */
  if (screen === "appointments") {
    return (
      <div className="phone">
        <Hero onBack={() => go("home")} title="Appointments" sub="Everyone gets a message 1 hour before" />

        <div className={`card glass ${shake ? "shake" : ""}`}>
          <form onSubmit={addAppointment} className="stack">
            <div className="field" style={{ "--i": 1 }}>
              <label>Doctor or reason (optional)</label>
              <input
                value={apptForm.title}
                onChange={(e) => setApptForm({ ...apptForm, title: e.target.value })}
                placeholder="e.g. Dr. Sharma, check-up"
              />
            </div>

            <div className="field two-col" style={{ "--i": 2 }}>
              <div>
                <label>Date</label>
                <input
                  type="date"
                  value={apptForm.date}
                  min={todayStr()}
                  onChange={(e) => {
                    setApptForm({ ...apptForm, date: e.target.value });
                    setError("");
                  }}
                />
              </div>
              <div>
                <label>Time</label>
                <input
                  type="time"
                  value={apptForm.time}
                  onChange={(e) => {
                    setApptForm({ ...apptForm, time: e.target.value });
                    setError("");
                  }}
                />
              </div>
            </div>

            {error && <p className="error">{error}</p>}

            <button type="submit" className="btn-add" style={{ "--i": 3 }}>
              + Set appointment
            </button>
          </form>

          <div className="contact-list">
            {appointments.length === 0 ? (
              <p className="empty">No appointments yet</p>
            ) : (
              appointments.map((a) => (
                <div className="contact" key={a.id}>
                  <div className="date-badge">
                    <strong>{dayOf(a.date)}</strong>
                    <span>{monthOf(a.date)}</span>
                  </div>
                  <div className="contact-info">
                    <strong>{a.title}</strong>
                    <span>{fmtTime(a.time)}</span>
                  </div>
                  <button type="button" className="remove" onClick={() => removeAppointment(a.id)} aria-label="Remove appointment">
                    <CloseIcon />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Medicines ---------- */
  if (screen === "medicines") {
    /* Step 1: choose how to add */
    if (!medMode) {
      return (
        <div className="phone">
          <Hero onBack={() => go("home")} title="Medicines" sub="How would you like to add them?" />

          <div className="options">
            <button className="option glass" style={{ "--i": 1 }} onClick={() => setMedMode("upload")}>
              <span className="option-icon"><UploadIcon /></span>
              <span className="option-text">
                <strong>Upload medical report</strong>
                <small>Photo or PDF of the prescription</small>
              </span>
              <ChevronIcon />
            </button>

            <button className="option glass" style={{ "--i": 2 }} onClick={() => setMedMode("manual")}>
              <span className="option-icon"><EditIcon /></span>
              <span className="option-text">
                <strong>Do it manually</strong>
                <small>Type names, doses and timings</small>
              </span>
              <ChevronIcon />
            </button>
          </div>

          {medicines.length > 0 && (
            <div className="card glass notify-card">
              <p className="section-title">Added medicines</p>
              <MedicineList medicines={medicines} onRemove={removeMedicine} />
            </div>
          )}
        </div>
      );
    }

    /* Option 1: upload report */
    if (medMode === "upload") {
      return (
        <div className="phone">
          <Hero onBack={() => setMedMode(null)} title="Upload report" sub="Add a photo or PDF of the prescription" />

          <div className={`card glass ${shake ? "shake" : ""}`}>
            <div className="stack">
              {!report ? (
                <label className="dropzone">
                  <input type="file" accept="image/*,application/pdf" onChange={handleReport} hidden />
                  <span className="drop-icon"><UploadIcon /></span>
                  <strong>Tap to choose a file</strong>
                  <small>Image or PDF, up to 10 MB</small>
                </label>
              ) : (
                <div className="report-preview">
                  {report.isPdf ? (
                    <iframe src={report.url} title="Report preview" />
                  ) : (
                    <img src={report.url} alt="Uploaded report" />
                  )}
                  <p className="file-name">{report.name}</p>
                  <button type="button" className="btn-add" onClick={clearReport}>
                    Choose a different file
                  </button>
                </div>
              )}

              {error && <p className="error">{error}</p>}

              {extracted.length === 0 ? (
                <>
                  <button type="button" className="btn-primary" disabled={!report || reading} onClick={readReport}>
                    {reading ? "Reading report..." : "Read medicines from report"}
                  </button>
                  <button type="button" className="btn-add" onClick={() => setMedMode("manual")}>
                    Add manually instead
                  </button>
                </>
              ) : (
                <>
                  <p className="section-title">Check these before saving</p>
                  <MedicineList
                    medicines={extracted}
                    onRemove={(id) => setExtracted(extracted.filter((m) => m.id !== id))}
                  />
                  <button type="button" className="btn-primary" onClick={saveExtracted}>
                    Save medicines
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      );
    }

    /* Option 2: manual form */
    return (
      <div className="phone">
        <Hero onBack={() => setMedMode(null)} title="Add manually" sub="Add what the patient takes and when" />

        <div className={`card glass ${shake ? "shake" : ""}`}>
          {report && (
            <a className="report-ref" href={report.url} target="_blank" rel="noreferrer">
              {report.isPdf ? <span className="doc-badge">PDF</span> : <img src={report.url} alt="" />}
              <span className="contact-info">
                <strong>{report.name}</strong>
                <span>Tap to open the report</span>
              </span>
            </a>
          )}

          <form onSubmit={addMedicine} className="stack">
            <div className="field" style={{ "--i": 1 }}>
              <label>Medicine name</label>
              <input
                value={medForm.name}
                onChange={(e) => {
                  setMedForm({ ...medForm, name: e.target.value });
                  setError("");
                }}
                placeholder="e.g. Metformin"
              />
            </div>

            <div className="field" style={{ "--i": 2 }}>
              <label>Dose (optional)</label>
              <input
                value={medForm.dose}
                onChange={(e) => setMedForm({ ...medForm, dose: e.target.value })}
                placeholder="e.g. 1 tablet, 500 mg"
              />
            </div>

            <div className="field" style={{ "--i": 3 }}>
              <label>When to take</label>
              <div className="chips wrap">
                {TIMINGS.map((t) => (
                  <button
                    type="button"
                    key={t.key}
                    className={`chip ${medForm.timings.includes(t.key) ? "active" : ""}`}
                    onClick={() => toggleTiming(t.key)}
                  >
                    {t.key}
                    <small>{t.time}</small>
                  </button>
                ))}
                <button
                  type="button"
                  className={`chip ${showCustom || medForm.customTimes.length > 0 ? "active" : ""}`}
                  onClick={() => setShowCustom(!showCustom)}
                >
                  Custom
                  <small>Pick a time</small>
                </button>
              </div>

              {showCustom && (
                <div className="custom-row">
                  <input type="time" value={customTime} onChange={(e) => setCustomTime(e.target.value)} />
                  <button type="button" className="btn-add" onClick={addCustomTime}>+ Add time</button>
                </div>
              )}

              {medForm.customTimes.length > 0 && (
                <div className="tag-row">
                  {medForm.customTimes.map((t) => (
                    <button type="button" key={t} className="tag removable" onClick={() => removeCustomTime(t)}>
                      {fmtTime(t)} ✕
                    </button>
                  ))}
                </div>
              )}
            </div>

            {error && <p className="error">{error}</p>}

            <button type="submit" className="btn-add" style={{ "--i": 4 }}>
              + Add medicine
            </button>
          </form>

          <MedicineList medicines={medicines} onRemove={removeMedicine} />
        </div>
      </div>
    );
  }

  /* ---------- Home (menu) ---------- */
  if (screen === "home" && patient) {
    return (
      <div className="phone">
        <Hero onBack={() => go("numbers")} title={`Hello, ${patient.name}`} sub="What would you like to do?" />

        <div className="options">
          <button className="option glass" style={{ "--i": 1 }} onClick={() => go("appointments")}>
            <span className="option-icon"><CalendarIcon /></span>
            <span className="option-text">
              <strong>Set appointment date</strong>
              <small>
                {appointments.length
                  ? `${appointments.length} appointment${appointments.length > 1 ? "s" : ""} set`
                  : "Doctor visits and check-ups"}
              </small>
            </span>
            <ChevronIcon />
          </button>

          <button className="option glass" style={{ "--i": 2 }} onClick={() => go("medicines")}>
            <span className="option-icon"><MedicineIcon /></span>
            <span className="option-text">
              <strong>Medicine</strong>
              <small>
                {medicines.length
                  ? `${medicines.length} medicine${medicines.length > 1 ? "s" : ""} added`
                  : "Upload a report or add manually"}
              </small>
            </span>
            <ChevronIcon />
          </button>
        </div>

        <div className="card glass notify-card">
          <p className="section-title">Reminders go to</p>
          {contacts.map((c) => (
            <div className="row" key={c.number}>
              <span>
                {c.name} ({c.relation})
                <br />
                <small>+91 {c.number}</small>
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ---------- Profile form ---------- */
  return (
    <div className="phone">
      <Hero onBack={() => go("splash")} title="Patient profile" sub="Tell us a little about the patient" />

      <form onSubmit={handleSubmit} className={`card glass ${shake ? "shake" : ""}`}>
        <div className="field" style={{ "--i": 1 }}>
          <label>Patient name</label>
          <input name="name" value={form.name} onChange={handleChange} placeholder="e.g. Sunita Devi" />
        </div>

        <div className="field" style={{ "--i": 2 }}>
          <label>Age</label>
          <input name="age" type="number" min="0" max="120" value={form.age} onChange={handleChange} placeholder="e.g. 68" />
        </div>

        <div className="field" style={{ "--i": 3 }}>
          <label>Gender</label>
          <div className="chips">
            {GENDERS.map((g) => (
              <button
                type="button"
                key={g}
                className={`chip ${form.gender === g ? "active" : ""}`}
                onClick={() => setForm({ ...form, gender: g })}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <button type="submit" className="btn-primary" style={{ "--i": 4 }}>
          Continue
        </button>
      </form>
    </div>
  );
}