/**
 * EHSIEC Official Online Nomination Form (`nomination.html`)
 * Collects candidate personal details, office sought, academic standing,
 * two sponsors, and solemn declaration; posts to Google Sheets Apps Script;
 * and renders a printable Official Nomination Form (Sections A–F).
 */

(function () {
  "use strict";

  const Store = window.EHSIECStore;
  const escapeHtml = Store.escapeHtml;

  let passportDataUrl = "";
  let toastTimer = null;

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.classList.remove("is-visible");
    }, 3000);
  }

  function showError(msg) {
    const box = document.getElementById("nom-error-box");
    if (!box) return;
    if (!msg) {
      box.hidden = true;
      box.textContent = "";
      return;
    }
    box.textContent = msg;
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function normalizeMatric(val) {
    return String(val || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");
  }

  function getSelectedCategory() {
    const checked = document.querySelector('input[name="nf-category"]:checked');
    return checked ? checked.value : "Executive Council Office";
  }

  function computeFeeForSelection(category, portfolio) {
    if (category.indexOf("Legislative") !== -1) {
      return "₦2,000";
    }
    if (!portfolio) return "";
    if (portfolio === "President") return "₦4,000";
    if (portfolio === "Vice President" || portfolio === "General Secretary") return "₦3,500";
    return "₦3,000";
  }

  function syncOfficeUI() {
    const category = getSelectedCategory();
    const isLeg = category.indexOf("Legislative") !== -1;
    const execWrap = document.getElementById("nf-exec-wrap");
    const legWrap = document.getElementById("nf-leg-wrap");
    const execSelect = document.getElementById("nf-exec-office");
    const legSelect = document.getElementById("nf-leg-constituency");
    const feePill = document.getElementById("nf-fee-pill");

    if (execWrap) execWrap.hidden = isLeg;
    if (legWrap) legWrap.hidden = !isLeg;

    const portfolio = isLeg
      ? (legSelect && legSelect.value) || ""
      : (execSelect && execSelect.value) || "";
    const fee = computeFeeForSelection(category, portfolio);

    if (feePill) {
      feePill.textContent = fee ? "Nomination Fee: " + fee : "Select office to see fee";
    }
  }

  function resizePassportImage(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function (ev) {
        const img = new Image();
        img.onerror = reject;
        img.onload = function () {
          const maxDim = 320;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function validatePayload(p) {
    if (!p.fullName || p.fullName.length < 3) {
      return "Please enter your full name (Surname first).";
    }
    if (!p.matricNumber || p.matricNumber.length < 5) {
      return "Please enter a valid University of Ibadan Matriculation Number.";
    }
    if (!p.level) {
      return "Please select your current level.";
    }
    const phoneDigits = p.phone.replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      return "Please enter a valid WhatsApp / SMS phone number (e.g., 08031234567).";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) {
      return "Please enter a valid email address.";
    }
    if (!p.residence || p.residence.length < 3) {
      return "Please enter your Hall of Residence or Residential Address.";
    }
    if (!p.portfolio) {
      return p.category.indexOf("Legislative") !== -1
        ? "Please select your Legislative Constituency."
        : "Please select the specific Executive Office you are contesting.";
    }
    const cgpaNum = Number(p.cgpa);
    const scaleNum = Number(p.cgpaScale);
    if (!p.cgpa || Number.isNaN(cgpaNum) || cgpaNum <= 0 || cgpaNum > scaleNum) {
      return "Please enter a valid Last Session CGPA between 0.01 and " + p.cgpaScale + ".";
    }
    if (!p.proposerName || !p.proposerMatric || !p.proposerLevel) {
      return "Please fill in all details for your Proposer (Nominator) in Section D.";
    }
    if (!p.seconderName || !p.seconderMatric || !p.seconderLevel) {
      return "Please fill in all details for your Seconder in Section D.";
    }
    if (p.proposerMatric === p.matricNumber || p.seconderMatric === p.matricNumber) {
      return "You cannot nominate or second yourself. Your Proposer and Seconder must have different Matric Numbers from yours.";
    }
    if (p.proposerMatric === p.seconderMatric) {
      return "Your Proposer and Seconder must be two different students with distinct Matric Numbers.";
    }
    if (!p.docsConfirmed) {
      return "Please confirm the Mandatory Screening Documents checklist in Section C.";
    }
    if (!p.oathConfirmed) {
      return "Please tick the checkbox in Section E to affirm the Candidate's Solemn Declaration & Integrity Oath.";
    }
    return null;
  }

  function renderOfficialSlip(payload, res) {
    const formEl = document.getElementById("official-nomination-form");
    const slipEl = document.getElementById("nom-success-slip");
    if (formEl) formEl.hidden = true;
    if (slipEl) slipEl.hidden = false;

    const setText = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.textContent = val || "—";
    };

    const serialNo = (res && res.serialNo) || "EHSIEC/2026/RECORDED";
    const dateIssued =
      (res && res.dateIssued) ||
      new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, " / ");

    setText("ns-serial", serialNo);
    setText("ns-date", dateIssued);
    setText("ns-sig-date", dateIssued);
    setText("ns-fullname", payload.fullName);
    setText("ns-matric", payload.matricNumber);
    setText("ns-level", payload.level);
    setText("ns-phone", payload.phone);
    setText("ns-email", payload.email);
    setText("ns-residence", payload.residence);
    setText("ns-category", payload.category);
    setText("ns-portfolio", payload.portfolio);
    setText("ns-fee", payload.feeLabel);
    setText("ns-cgpa", payload.cgpa + " / " + payload.cgpaScale + " Scale");
    setText("ns-payref", payload.paymentRef || "Present PalmPay Receipt at Screening");
    setText("ns-prop-name", payload.proposerName);
    setText("ns-prop-matric", payload.proposerMatric);
    setText("ns-prop-level", payload.proposerLevel);
    setText("ns-sec-name", payload.seconderName);
    setText("ns-sec-matric", payload.seconderMatric);
    setText("ns-sec-level", payload.seconderLevel);
    setText("ns-oath-name", payload.fullName);

    const passportFrame = document.getElementById("slip-passport-frame");
    if (passportFrame && passportDataUrl) {
      passportFrame.innerHTML =
        '<img src="' +
        escapeHtml(passportDataUrl) +
        '" alt="Candidate Passport Photograph" style="width: 100%; height: 100%; object-fit: cover; display: block;" />';
    }

    const printBtn = document.getElementById("btn-nom-print");
    if (printBtn) {
      printBtn.onclick = function () {
        window.print();
      };
    }

    const copyBtn = document.getElementById("btn-nom-copy-serial");
    if (copyBtn) {
      copyBtn.onclick = async function () {
        try {
          await navigator.clipboard.writeText(serialNo);
          showToast("Form Serial No. copied: " + serialNo);
        } catch (err) {
          showToast("Form Serial No.: " + serialNo);
        }
      };
    }

    if (slipEl) {
      slipEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    Store.initSharedHeaderNav();

    const loaded = await Store.loadPortalData({ showDraftBanner: true });
    const data = loaded.data || {};
    const nom = data.nomination || {};
    const nf = data.nominationForm || {};

    Store.renderFooterSignoff(data);

    const setText = function (id, val) {
      const el = document.getElementById(id);
      if (el && val) el.textContent = val;
    };

    setText("nom-page-headline", nf.headline);
    setText("nom-page-notice", nf.notice);
    setText("nom-window-label", nf.windowLabel || nom.windowLabel);
    setText("nom-pay-bank", nom.bank);
    setText("nom-pay-acct", nom.accountNumber);
    setText("nom-pay-name", nom.accountName);
    setText("nom-closed-message", nf.closedMessage);

    const badgeEl = document.getElementById("nom-form-status-badge");
    const closedCard = document.getElementById("nom-closed-card");
    const setupCard = document.getElementById("nom-setup-card");
    const formEl = document.getElementById("official-nomination-form");

    const isOpen = nf.isOpen !== false;
    const endpointUrl = String(nf.endpointUrl || "").trim();

    if (!isOpen) {
      if (badgeEl) {
        badgeEl.textContent = "Submissions Closed";
        badgeEl.className = "badge badge--completed";
      }
      if (formEl) formEl.hidden = true;
      if (setupCard) setupCard.hidden = true;
      if (closedCard) closedCard.hidden = false;
      return;
    }

    if (!endpointUrl) {
      if (badgeEl) {
        badgeEl.textContent = "Setup Pending";
        badgeEl.className = "badge badge--upcoming";
      }
      if (formEl) formEl.hidden = true;
      if (closedCard) closedCard.hidden = true;
      if (setupCard) setupCard.hidden = false;
      return;
    }

    if (badgeEl) {
      badgeEl.textContent = "Form Open";
      badgeEl.className = "badge badge--ongoing";
    }
    if (formEl) formEl.hidden = false;
    if (closedCard) closedCard.hidden = true;
    if (setupCard) setupCard.hidden = true;

    // Live UI bindings
    document.querySelectorAll('input[name="nf-category"]').forEach(function (radio) {
      radio.addEventListener("change", syncOfficeUI);
    });
    const execSel = document.getElementById("nf-exec-office");
    const legSel = document.getElementById("nf-leg-constituency");
    if (execSel) execSel.addEventListener("change", syncOfficeUI);
    if (legSel) legSel.addEventListener("change", syncOfficeUI);
    syncOfficeUI();

    const nameInput = document.getElementById("nf-fullname");
    const oathPreview = document.getElementById("nf-oath-name-preview");
    if (nameInput && oathPreview) {
      nameInput.addEventListener("input", function () {
        oathPreview.textContent = nameInput.value.trim() || "____________________________";
      });
    }

    const passportInput = document.getElementById("nf-passport");
    const passportStatus = document.getElementById("nf-passport-status");
    if (passportInput) {
      passportInput.addEventListener("change", async function () {
        const file = passportInput.files && passportInput.files[0];
        if (!file) {
          passportDataUrl = "";
          if (passportStatus) passportStatus.textContent = "No photo selected.";
          return;
        }
        try {
          passportDataUrl = await resizePassportImage(file);
          if (passportStatus) passportStatus.textContent = "Passport attached: " + file.name;
          showToast("Passport photo attached for your printed slip.");
        } catch (err) {
          passportDataUrl = "";
          showToast("Could not read image file.");
        }
      });
    }

    const submitBtn = document.getElementById("nom-submit-btn");
    if (formEl) {
      formEl.addEventListener("submit", async function (e) {
        e.preventDefault();
        showError("");

        const category = getSelectedCategory();
        const isLeg = category.indexOf("Legislative") !== -1;
        const portfolio = isLeg
          ? (document.getElementById("nf-leg-constituency").value || "").trim()
          : (document.getElementById("nf-exec-office").value || "").trim();

        const payload = {
          fullName: (document.getElementById("nf-fullname").value || "").trim(),
          matricNumber: normalizeMatric(document.getElementById("nf-matric").value),
          level: (document.getElementById("nf-level").value || "").trim(),
          phone: (document.getElementById("nf-phone").value || "").trim(),
          email: (document.getElementById("nf-email").value || "").trim().toLowerCase(),
          residence: (document.getElementById("nf-residence").value || "").trim(),
          category: category,
          portfolio: portfolio,
          feeLabel: computeFeeForSelection(category, portfolio),
          cgpa: (document.getElementById("nf-cgpa").value || "").trim(),
          cgpaScale: (document.getElementById("nf-scale").value || "4.0").trim(),
          paymentRef: (document.getElementById("nf-pay-ref").value || "").trim(),
          proposerName: (document.getElementById("nf-prop-name").value || "").trim(),
          proposerMatric: normalizeMatric(document.getElementById("nf-prop-matric").value),
          proposerLevel: (document.getElementById("nf-prop-level").value || "").trim(),
          seconderName: (document.getElementById("nf-sec-name").value || "").trim(),
          seconderMatric: normalizeMatric(document.getElementById("nf-sec-matric").value),
          seconderLevel: (document.getElementById("nf-sec-level").value || "").trim(),
          docsConfirmed: Boolean(document.getElementById("nf-docs-confirm").checked),
          oathConfirmed: Boolean(document.getElementById("nf-oath-confirm").checked)
        };

        const err = validatePayload(payload);
        if (err) {
          showError(err);
          return;
        }

        const originalText = submitBtn ? submitBtn.textContent : "Submit Official Nomination Form";
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Submitting to EHSIEC Register...";
        }

        try {
          const res = await fetch(endpointUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload),
            redirect: "follow"
          });
          const text = await res.text();
          let result;
          try {
            result = JSON.parse(text);
          } catch (parseErr) {
            throw new Error(
              "Unexpected response from Nomination Google Sheet Web App. Verify it is deployed with access set to 'Anyone'."
            );
          }
          if (!res.ok || !result.ok) {
            showError(result.error || "Could not submit nomination form. Please review your entries.");
            return;
          }

          showToast("Official Nomination Form submitted!");
          renderOfficialSlip(payload, result);
        } catch (netErr) {
          showError(
            netErr && netErr.message
              ? netErr.message
              : "Network error while submitting nomination form. Please try again."
          );
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
          }
        }
      });
    }
  });
})();
