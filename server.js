import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import cron from "node-cron";
import twilio from "twilio";
import Anthropic from "@anthropic-ai/sdk";

const app = express();
app.use(cors());
app.use(express.json());

/* ---------- Saved data (kept in data.json so a restart doesn't lose it) ---------- */
const DATA_FILE = "data.json";
let data = { patient: null, contacts: [], medicines: [], appointments: [] };
try {
  data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
} catch {
  /* first run, no file yet */
}

/* ---------- WhatsApp sending (Twilio) ---------- */
const SLOT_TIMES = { Morning: "08:00", Afternoon: "14:00", Evening: "18:00", Night: "21:00" };
const FROM = process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+14155238886";
const twilioClient =
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
    ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
    : null;

async function notify(body) {
  if (!twilioClient) return console.log("Twilio is not set up. Message would be:", body);
  for (const c of data.contacts) {
    try {
      await twilioClient.messages.create({ from: FROM, to: `whatsapp:+91${c.number}`, body });
      console.log("Sent to", c.number);
    } catch (e) {
      console.error("Failed for", c.number, e.message);
    }
  }
}

/* "YYYY-MM-DD HH:MM" in Indian time */
const istStamp = (d = new Date()) =>
  d.toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).slice(0, 16);

/* ---------- Scheduler: runs every minute ---------- */
const sent = new Set();

cron.schedule("* * * * *", () => {
  const stamp = istStamp();
  const time = stamp.split(" ")[1];
  const who = data.patient?.name || "the patient";

  for (const m of data.medicines) {
    const times = [
      ...(m.timings || []).map((t) => SLOT_TIMES[t]),
      ...(m.customTimes || []),
    ];
    if (!times.includes(time)) continue;
    const key = `m${m.id}-${stamp}`;
    if (sent.has(key)) continue;
    sent.add(key);
    notify(`💊 Medicine reminder for ${who}: take ${m.name} (${m.dose}) now.`);
  }

  for (const a of data.appointments) {
    const apptTime = new Date(`${a.date}T${a.time}:00+05:30`).getTime();
    const remindAt = istStamp(new Date(apptTime - 60 * 60 * 1000));
    if (remindAt !== stamp) continue;
    const key = `a${a.id}-${stamp}`;
    if (sent.has(key)) continue;
    sent.add(key);
    notify(`📅 Appointment in 1 hour for ${who}: ${a.title} at ${a.time}.`);
  }
});

/* ---------- Routes ---------- */
app.post("/sync", (req, res) => {
  const { patient, contacts, medicines, appointments } = req.body || {};
  data = {
    patient: patient || null,
    contacts: contacts || [],
    medicines: medicines || [],
    appointments: appointments || [],
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(data));
  res.json({ ok: true });
});

app.post("/test", async (req, res) => {
  await notify("✅ MediMate test: reminders are working.");
  res.json({ ok: true, contacts: data.contacts.length });
});

/* ---------- Read medicines from a report ---------- */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

const PROMPT = `This is a medical prescription or report. Extract every medicine listed.
Return ONLY valid JSON, no other text, in this exact shape:
{"medicines":[{"name":"Metformin","dose":"500 mg, 1 tablet","timings":["Morning","Night"]}]}

Rules:
- "timings" may only contain these values: Morning, Afternoon, Evening, Night.
- Convert patterns like 1-0-1 (morning-afternoon-night) or "twice a day" into these values.
- If the timing is not clearly written, use an empty array. Do not guess.
- If the dose is not written, use an empty string.
- If there are no medicines in the document, return {"medicines":[]}.`;

app.post("/extract", upload.single("report"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const isPdf = req.file.mimetype === "application/pdf";
    const b64 = req.file.buffer.toString("base64");

    const fileBlock = isPdf
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
      : { type: "image", source: { type: "base64", media_type: req.file.mimetype, data: b64 } };

    const response = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 1500,
      messages: [{ role: "user", content: [fileBlock, { type: "text", text: PROMPT }] }],
    });

    const text = response.content.find((b) => b.type === "text")?.text || "";
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    const parsed = JSON.parse(json);

    const allowed = ["Morning", "Afternoon", "Evening", "Night"];
    const medicines = (parsed.medicines || [])
      .filter((m) => m && m.name)
      .map((m) => ({
        name: String(m.name).trim(),
        dose: String(m.dose || "").trim(),
        timings: (m.timings || []).filter((t) => allowed.includes(t)),
      }));

    res.json({ medicines });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(3001, () => console.log("Server running on http://localhost:3001"));