/**
 * EHSIEC Voter Accreditation Portal (`accreditation.html`)
 * Collects voter information and posts directly to the configured
 * Google Apps Script Web App connected to an official EHSIEC Google Sheet.
 */

(function () {
  "use strict";

  const Store = window.EHSIECStore;
  const escapeHtml = Store.escapeHtml;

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
    const box = document.getElementById("accred-error-box");
    if (!box) return;
    if (!msg) {
      box.hidden = true;
      box.textContent = "";
      return;
    }
    box.textContent = msg;
    box.hidden = false;
  }

  function renderSignoff(data) {
    const grid = document.getElementById("signoff-grid");
    const motto = document.getElementById("footer-motto");
    if (motto && data.portal && data.portal.footerMotto) {
      motto.textContent = data.portal.footerMotto;
    }
    if (grid && Array.isArray(data.signoff) && data.signoff.length > 0) {
      grid.innerHTML = data.signoff
        .map(function (p) {
          return (
            '<div class="signoff-card">' +
            '  <div class="signoff-name">' + escapeHtml(p.name) + "</div>" +
            '  <div class="signoff-role">' + escapeHtml(p.role) + "</div>" +
            "</div>"
          );
        })
        .join("");
    }
  }

  function populateLevels(levels) {
    const select = document.getElementById("acc-level");
    if (!select) return;
    const list =
      Array.isArray(levels) && levels.length > 0
        ? levels
        : [
            "100 Level",
            "200 Level",
            "300 Level",
            "400 Level",
            "500 Level",
            "Postgraduate (MPH / MSc / PhD)"
          ];
    select.innerHTML =
      '<option value="">Select your class / level...</option>' +
      list
        .map(function (lvl) {
          return '<option value="' + escapeHtml(lvl) + '">' + escapeHtml(lvl) + "</option>";
        })
        .join("");
  }

  function validateForm(payload) {
    if (!payload.fullName || payload.fullName.length < 3) {
      return "Please enter your full name (at least 3 characters).";
    }
    if (!payload.matricNumber || payload.matricNumber.length < 5) {
      return "Please enter a valid University of Ibadan Matric Number.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
      return "Please enter a valid email address.";
    }
    if (!payload.level) {
      return "Please select your class / level (100L–500L or Postgraduate).";
    }
    const digits = payload.phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      return "Please enter a valid WhatsApp / SMS phone number (e.g., 08031234567).";
    }
    if (!payload.eligibilityConfirmed) {
      return "Please tick the declaration box confirming you are a bona fide student of the Department of Environmental Health Sciences.";
    }
    return null;
  }

  function showConfirmationSlip(payload, res) {
    const formCard = document.getElementById("accred-form-card");
    const slipCard = document.getElementById("accred-success-card");
    if (formCard) formCard.hidden = true;
    if (slipCard) slipCard.hidden = false;

    const setText = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.textContent = val || "—";
    };

    const refId = (res && res.refId) || "EHSIEC-2026-RECORDED";
    const ts = (res && res.timestamp) || new Date().toLocaleString();

    setText("slip-ref-id", refId);
    setText("slip-fullname", payload.fullName);
    setText("slip-matric", payload.matricNumber);
    setText("slip-level", payload.level);
    setText("slip-email", payload.email);
    setText("slip-phone", payload.phone);
    setText("slip-timestamp", ts);

    const copyBtn = document.getElementById("btn-copy-ref");
    if (copyBtn) {
      copyBtn.onclick = async function () {
        try {
          await navigator.clipboard.writeText(refId);
          showToast("Reference ID copied: " + refId);
        } catch (err) {
          showToast("Reference ID: " + refId);
        }
      };
    }

    const printBtn = document.getElementById("btn-print-slip");
    if (printBtn) {
      printBtn.onclick = function () {
        window.print();
      };
    }

    if (slipCard) {
      slipCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    Store.initSharedHeaderNav();

    const loaded = await Store.loadPortalData({ showDraftBanner: true });
    const data = loaded.data || {};
    const accred = data.accreditation || {};

    renderSignoff(data);
    populateLevels(accred.levels);

    const headlineEl = document.getElementById("accred-headline");
    const noticeEl = document.getElementById("accred-notice");
    const windowEl = document.getElementById("accred-window-label");
    const badgeEl = document.getElementById("accred-status-badge");
    const closedCard = document.getElementById("accred-closed-card");
    const closedMsgEl = document.getElementById("accred-closed-message");
    const setupCard = document.getElementById("accred-setup-card");
    const formCard = document.getElementById("accred-form-card");

    if (headlineEl && accred.headline) headlineEl.textContent = accred.headline;
    if (noticeEl && accred.notice) noticeEl.textContent = accred.notice;
    if (windowEl && accred.windowLabel) windowEl.textContent = accred.windowLabel;
    if (closedMsgEl && accred.closedMessage) closedMsgEl.textContent = accred.closedMessage;

    const isOpen = accred.isOpen !== false;
    const endpointUrl = String(accred.endpointUrl || "").trim();

    if (!isOpen) {
      if (badgeEl) {
        badgeEl.textContent = "Accreditation Closed";
        badgeEl.className = "badge badge--completed";
      }
      if (formCard) formCard.hidden = true;
      if (setupCard) setupCard.hidden = true;
      if (closedCard) closedCard.hidden = false;
      return;
    }

    if (!endpointUrl) {
      if (badgeEl) {
        badgeEl.textContent = "Setup Pending";
        badgeEl.className = "badge badge--upcoming";
      }
      if (formCard) formCard.hidden = true;
      if (closedCard) closedCard.hidden = true;
      if (setupCard) setupCard.hidden = false;
      return;
    }

    if (badgeEl) {
      badgeEl.textContent = "Accreditation Open";
      badgeEl.className = "badge badge--ongoing";
    }
    if (formCard) formCard.hidden = false;
    if (closedCard) closedCard.hidden = true;
    if (setupCard) setupCard.hidden = true;

    const form = document.getElementById("accreditation-form");
    const submitBtn = document.getElementById("accred-submit-btn");

    if (form) {
      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        showError("");

        const payload = {
          fullName: (document.getElementById("acc-fullname").value || "").trim(),
          matricNumber: (document.getElementById("acc-matric").value || "")
            .trim()
            .toUpperCase()
            .replace(/\s+/g, ""),
          email: (document.getElementById("acc-email").value || "").trim().toLowerCase(),
          level: (document.getElementById("acc-level").value || "").trim(),
          phone: (document.getElementById("acc-phone").value || "").trim(),
          eligibilityConfirmed: Boolean(document.getElementById("acc-confirm").checked)
        };

        const validationErr = validateForm(payload);
        if (validationErr) {
          showError(validationErr);
          return;
        }

        const originalBtnText = submitBtn ? submitBtn.textContent : "Submit Voter Accreditation";
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Submitting to EHSIEC Register...";
        }

        try {
          // Use text/plain so Google Apps Script accepts POST without CORS preflight failure
          const res = await fetch(endpointUrl, {
            method: "POST",
            headers: {
              "Content-Type": "text/plain;charset=utf-8"
            },
            body: JSON.stringify(payload),
            redirect: "follow"
          });

          const text = await res.text();
          let result;
          try {
            result = JSON.parse(text);
          } catch (parseErr) {
            throw new Error(
              "Unexpected response from Google Sheet Web App. Ask EHSIEC Admin to verify the Web App is deployed with access set to 'Anyone'."
            );
          }

          if (!res.ok || !result.ok) {
            showError(result.error || "Could not complete accreditation. Please verify your details and try again.");
            return;
          }

          showToast("Voter accreditation successful!");
          showConfirmationSlip(payload, result);
        } catch (err) {
          showError(
            err && err.message
              ? err.message
              : "Network error while submitting accreditation. Please check your internet connection and try again."
          );
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalBtnText;
          }
        }
      });
    }
  });
})();
