/**
 * EHSIEC 2025/2026 Voter Accreditation — Google Sheets Collector (Google Apps Script)
 *
 * SETUP (takes ~2 minutes):
 * 1. Create a new Google Sheet (e.g., "EHSIEC 2025/2026 Accredited Voters").
 * 2. Click Extensions -> Apps Script.
 * 3. Delete any starter code and paste this entire file.
 * 4. Click Save (Ctrl+S).
 * 5. Click Deploy -> New deployment -> Gear icon -> Web app:
 *      - Description: EHSIEC Voter Accreditation
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Click Deploy -> Authorize access -> Allow.
 * 7. Copy the Web app URL (ends with /exec) and paste it into
 *    EHSIEC Admin Console -> Tab 4 -> Voters Accreditation Portal -> Google Apps Script Web App URL,
 *    then click Publish Live to GitHub Now.
 */

const SHEET_NAME = "Accredited Voters";
const HEADERS = [
  "Reference ID",
  "Timestamp (WAT)",
  "Full Name",
  "Matric Number",
  "Email",
  "Level / Class",
  "Phone Number (WhatsApp/SMS)",
  "Eligibility Confirmed"
];

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange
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
    const totalAccredited = Math.max(0, sheet.getLastRow() - 1);
    return jsonResponse_({
      ok: true,
      service: "EHSIEC Voter Accreditation Collector",
      sheetName: SHEET_NAME,
      totalAccredited: totalAccredited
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
      error: "Accreditation server is busy. Please try submitting again in a few seconds."
    });
  }

  try {
    const raw = (e && e.postData && e.postData.contents) || "{}";
    const payload = JSON.parse(raw);

    const fullName = String(payload.fullName || "").trim();
    const matricNumber = normalizeMatric_(payload.matricNumber);
    const email = normalizeEmail_(payload.email);
    const level = String(payload.level || "").trim();
    const phone = String(payload.phone || "").trim();
    const confirmed = Boolean(payload.eligibilityConfirmed);

    if (!fullName || fullName.length < 3) {
      return jsonResponse_({ ok: false, error: "Please enter your full name." });
    }
    if (!matricNumber || matricNumber.length < 5) {
      return jsonResponse_({ ok: false, error: "Please enter a valid University of Ibadan Matric Number." });
    }
    if (!email || email.indexOf("@") === -1) {
      return jsonResponse_({ ok: false, error: "Please enter a valid email address." });
    }
    if (!level) {
      return jsonResponse_({ ok: false, error: "Please select your class / level." });
    }
    if (!phone || phone.replace(/\D/g, "").length < 10) {
      return jsonResponse_({ ok: false, error: "Please enter a valid WhatsApp / SMS phone number." });
    }
    if (!confirmed) {
      return jsonResponse_({ ok: false, error: "Please confirm your departmental membership declaration." });
    }

    const sheet = getOrCreateSheet_();
    const lastRow = sheet.getLastRow();

    // Duplicate Matric Number & Email check
    if (lastRow > 1) {
      const existingRows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
      for (let i = 0; i < existingRows.length; i++) {
        const existingRef = existingRows[i][0];
        const existingMatric = normalizeMatric_(existingRows[i][3]);
        const existingEmail = normalizeEmail_(existingRows[i][4]);

        if (existingMatric && existingMatric === matricNumber) {
          return jsonResponse_({
            ok: false,
            duplicate: true,
            refId: existingRef,
            error:
              "Matric Number " +
              matricNumber +
              " has already been accredited (Reference: " +
              existingRef +
              "). Contact EHSIEC if you need a correction."
          });
        }
        if (existingEmail && existingEmail === email) {
          return jsonResponse_({
            ok: false,
            duplicate: true,
            refId: existingRef,
            error:
              "This email address (" +
              email +
              ") has already been used for accreditation (Reference: " +
              existingRef +
              ")."
          });
        }
      }
    }

    const nextSeq = lastRow; // Row 1 is header, so row 2 -> 0001
    const refId = "EHSIEC-2026-" + String(nextSeq).padStart(4, "0");
    const timestamp = Utilities.formatDate(new Date(), "Africa/Lagos", "yyyy-MM-dd HH:mm:ss");

    sheet.appendRow([
      refId,
      timestamp,
      fullName,
      matricNumber,
      email,
      level,
      "'" + phone, // Leading apostrophe preserves leading zero (e.g. 0803...)
      "Yes"
    ]);

    return jsonResponse_({
      ok: true,
      refId: refId,
      timestamp: timestamp,
      totalAccredited: nextSeq,
      message: "Voter accreditation recorded successfully."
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
