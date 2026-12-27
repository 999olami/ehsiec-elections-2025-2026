/**
 * EHSIEC 2025/2026 Official Nomination Form — Google Sheets Collector (Google Apps Script)
 *
 * SETUP (~2 minutes):
 * 1. Create a new Google Sheet (e.g., "EHSIEC 2025/2026 Nomination Forms") OR open your existing EHSIEC Sheet.
 * 2. Click Extensions -> Apps Script.
 * 3. Delete any starter code and paste this entire file.
 * 4. Click Save (Ctrl+S).
 * 5. Click Deploy -> New deployment -> Gear icon -> Web app:
 *      - Description: EHSIEC Nomination Forms
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Click Deploy -> Authorize access -> Allow.
 * 7. Copy the Web app URL (ends with /exec) and paste it into
 *    EHSIEC Admin Console -> Tab 4 -> Official Online Nomination Form -> Google Apps Script Web App URL,
 *    then click Publish Live to GitHub Now.
 */

const SHEET_NAME = "Nomination Forms";
const HEADERS = [
  "Form Serial No",
  "Submitted At (WAT)",
  "Full Name (Surname First)",
  "Matric Number",
  "Current Level",
  "Phone Number",
  "Institutional Email",
  "Hall / Residential Address",
  "Office Category",
  "Office / Constituency Sought",
  "Applicable Fee (₦)",
  "Last Session CGPA",
  "CGPA Scale",
  "Payment Proof / Sender Ref",
  "Proposer Name",
  "Proposer Matric",
  "Proposer Level",
  "Seconder Name",
  "Seconder Matric",
  "Seconder Level",
  "Documents & Oath Confirmed",
  "EHSIEC Verification Status"
];

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet
      .getRange(1, 1, 1, HEADERS.length)
      .setFontWeight("bold")
      .setBackground("#14532d")
      .setFontColor("#ffffff");
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, HEADERS.length);
  }
  return sheet;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function normalizeMatric_(val) {
  return String(val || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

function normalizeEmail_(val) {
  return String(val || "")
    .trim()
    .toLowerCase();
}

function doGet() {
  try {
    const sheet = getOrCreateSheet_();
    return jsonResponse_({
      ok: true,
      service: "EHSIEC Official Nomination Form Collector",
      sheetName: SHEET_NAME,
      totalSubmissions: Math.max(0, sheet.getLastRow() - 1)
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: "Could not read sheet: " + err.message
    });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: "Nomination server is busy. Please try submitting again in a few seconds."
    });
  }

  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || "{}");

    const fullName = String(payload.fullName || "").trim();
    const matricNumber = normalizeMatric_(payload.matricNumber);
    const level = String(payload.level || "").trim();
    const phone = String(payload.phone || "").trim();
    const email = normalizeEmail_(payload.email);
    const residence = String(payload.residence || "").trim();
    const category = String(payload.category || "").trim();
    const portfolio = String(payload.portfolio || "").trim();
    const feeLabel = String(payload.feeLabel || "").trim();
    const cgpa = String(payload.cgpa || "").trim();
    const cgpaScale = String(payload.cgpaScale || "").trim();
    const paymentRef = String(payload.paymentRef || "").trim();

    const proposerName = String(payload.proposerName || "").trim();
    const proposerMatric = normalizeMatric_(payload.proposerMatric);
    const proposerLevel = String(payload.proposerLevel || "").trim();

    const seconderName = String(payload.seconderName || "").trim();
    const seconderMatric = normalizeMatric_(payload.seconderMatric);
    const seconderLevel = String(payload.seconderLevel || "").trim();

    const docsConfirmed = Boolean(payload.docsConfirmed);
    const oathConfirmed = Boolean(payload.oathConfirmed);

    if (!fullName || fullName.length < 3) {
      return jsonResponse_({ ok: false, error: "Please enter your full name (Surname first)." });
    }
    if (!matricNumber || matricNumber.length < 5) {
      return jsonResponse_({ ok: false, error: "Please enter a valid UI Matriculation Number." });
    }
    if (!level || !phone || !email || email.indexOf("@") === -1 || !residence) {
      return jsonResponse_({ ok: false, error: "Please complete all fields in Section A." });
    }
    if (!category || !portfolio) {
      return jsonResponse_({ ok: false, error: "Please select your office category and specific portfolio/constituency." });
    }
    if (!cgpa || !cgpaScale) {
      return jsonResponse_({ ok: false, error: "Please enter your last session CGPA and scale (4.0 or 5.0)." });
    }
    if (!proposerName || !proposerMatric || !proposerLevel || !seconderName || !seconderMatric || !seconderLevel) {
      return jsonResponse_({ ok: false, error: "Please enter complete details for both your Proposer and Seconder." });
    }
    if (proposerMatric === matricNumber || seconderMatric === matricNumber || proposerMatric === seconderMatric) {
      return jsonResponse_({
        ok: false,
        error: "Candidate, Proposer, and Seconder must be three different EHSA-UI students with distinct Matric Numbers."
      });
    }
    if (!docsConfirmed || !oathConfirmed) {
      return jsonResponse_({
        ok: false,
        error: "Please confirm the mandatory screening documents checklist and the Candidate's Solemn Declaration."
      });
    }

    const sheet = getOrCreateSheet_();
    const lastRow = sheet.getLastRow();

    // Prevent duplicate candidate nomination under the same Matric Number
    if (lastRow > 1) {
      const existing = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
      for (let i = 0; i < existing.length; i++) {
        if (normalizeMatric_(existing[i][3]) === matricNumber) {
          return jsonResponse_({
            ok: false,
            duplicate: true,
            serialNo: existing[i][0],
            error:
              "A nomination form has already been submitted for Matric Number " +
              matricNumber +
              " (Serial No: " +
              existing[i][0] +
              "). Contact EHSIEC if you need a correction."
          });
        }
      }
    }

    const nextSeq = lastRow; // Row 1 is header, row 2 -> 0001
    const serialNo = "EHSIEC/2026/" + String(nextSeq).padStart(4, "0");
    const timestamp = Utilities.formatDate(new Date(), "Africa/Lagos", "yyyy-MM-dd HH:mm:ss");
    const dateIssued = Utilities.formatDate(new Date(), "Africa/Lagos", "dd / MM / yyyy");

    sheet.appendRow([
      serialNo,
      timestamp,
      fullName,
      matricNumber,
      level,
      "'" + phone,
      email,
      residence,
      category,
      portfolio,
      feeLabel,
      cgpa,
      cgpaScale,
      paymentRef || "—",
      proposerName,
      proposerMatric,
      proposerLevel,
      seconderName,
      seconderMatric,
      seconderLevel,
      "Yes (Docs + Oath)",
      "Pending Verification"
    ]);

    return jsonResponse_({
      ok: true,
      serialNo: serialNo,
      dateIssued: dateIssued,
      timestamp: timestamp,
      totalSubmissions: nextSeq,
      message: "Official nomination form recorded successfully."
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: "Submission failed: " + err.message
    });
  } finally {
    lock.releaseLock();
  }
}
