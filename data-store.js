/**
 * EHSIEC Shared Data Store
 * Loads live portal data from data/portal-data.json (or Admin draft preview
 * in localStorage), falling back cleanly to window.EHSIEC_DEFAULT_DATA.
 */

(function (global) {
  "use strict";

  const DRAFT_STORAGE_KEY = "ehsiec_admin_draft_v1";

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getInitials(name) {
    const cleaned = String(name || "")
      .replace(/\(.*?\)/g, "")
      .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "EH";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatParagraphs(text) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    return raw
      .split(/\n{2,}/)
      .map(function (para) {
        return "<p>" + escapeHtml(para).replace(/\n/g, "<br />") + "</p>";
      })
      .join("");
  }

  function normalizeScore(rawScore) {
    if (rawScore === null || rawScore === undefined || rawScore === "") {
      return null;
    }
    const num = Number(rawScore);
    if (Number.isNaN(num)) return null;
    return Math.max(0, Math.min(100, Math.round(num * 10) / 10));
  }

  function getPassThreshold(data) {
    const val = data && data.screening && Number(data.screening.passThreshold);
    return Number.isFinite(val) && val > 0 ? val : 51;
  }

  /**
   * Determines screening verdict for a candidate.
   * Official rule: score above 50% (51% and above) qualifies.
   */
  function getCandidateScreeningOutcome(candidate, data) {
    const threshold = getPassThreshold(data);
    const resultsPublished = Boolean(data && data.screening && data.screening.resultsPublished);
    const score = normalizeScore(candidate && candidate.screening && candidate.screening.score);

    if (!resultsPublished) {
      return {
        state: "pending",
        score: score,
        publishedScore: null,
        passed: false,
        badgeClass: "badge--upcoming",
        label: "Screening Pending"
      };
    }

    if (score === null) {
      return {
        state: "pending",
        score: null,
        publishedScore: null,
        passed: false,
        badgeClass: "badge--upcoming",
        label: "Awaiting Score"
      };
    }

    if (score >= threshold) {
      return {
        state: "qualified",
        score: score,
        publishedScore: score,
        passed: true,
        badgeClass: "badge--cleared",
        label: "Qualified (" + score + "%)"
      };
    }

    return {
      state: "disqualified",
      score: score,
      publishedScore: score,
      passed: false,
      badgeClass: "badge--danger",
      label: "Not Qualified (" + score + "%)"
    };
  }

  /**
   * Candidate manifestos are strictly available ONLY after EHSIEC Screening
   * results are published AND the candidate meets the 51%+ pass threshold.
   */
  function isManifestoUnlocked(candidate, data) {
    const outcome = getCandidateScreeningOutcome(candidate, data);
    return outcome.state === "qualified";
  }

  function isExecutiveCandidate(candidate) {
    return Boolean(candidate && candidate.category === "Executive Council");
  }

  /**
   * Press Screening applies exclusively to Executive Council candidates.
   */
  function getPressScreeningOutcome(candidate, data) {
    if (!isExecutiveCandidate(candidate)) {
      return {
        applicable: false,
        state: "na",
        score: null,
        publishedScore: null,
        badgeClass: "badge--completed",
        label: "N/A (Exec Only)",
        remarks: "Press Screening applies to Executive Council aspirants only."
      };
    }

    const pressPublished = Boolean(data && data.screening && data.screening.pressResultsPublished);
    const ps = (candidate && candidate.pressScreening) || {};
    const score = normalizeScore(ps.score);
    const remarks =
      ps.remarks || "Awaiting official EHSIEC Press Screening (Executive Council candidates only).";

    if (!pressPublished) {
      return {
        applicable: true,
        state: "pending",
        score: score,
        publishedScore: null,
        badgeClass: "badge--tba",
        label: "Pending (Exec Only)",
        remarks: remarks
      };
    }

    if (score !== null) {
      return {
        applicable: true,
        state: "completed",
        score: score,
        publishedScore: score,
        badgeClass: "badge--cleared",
        label: "Press: " + score + "%",
        remarks: remarks
      };
    }

    if (ps.status === "cleared" || ps.status === "completed") {
      return {
        applicable: true,
        state: "completed",
        score: null,
        publishedScore: null,
        badgeClass: "badge--cleared",
        label: "Press Screened",
        remarks: remarks
      };
    }

    return {
      applicable: true,
      state: "pending",
      score: null,
      publishedScore: null,
      badgeClass: "badge--upcoming",
      label: "Awaiting Press Score",
      remarks: remarks
    };
  }

  function parseLocalDate(iso) {
    if (!iso || typeof iso !== "string") return null;
    const parts = iso.split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function getTimetableStatus(item) {
    if (item.isTba) {
      return { key: "tba", label: "To Be Announced", badgeClass: "badge--tba" };
    }
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = parseLocalDate(item.startDate);
    const end = parseLocalDate(item.endDate || item.startDate);
    if (!start || !end) {
      return { key: "scheduled", label: "Scheduled", badgeClass: "badge--upcoming" };
    }
    if (today < start) {
      return { key: "upcoming", label: "Upcoming", badgeClass: "badge--upcoming" };
    }
    if (today > end) {
      return { key: "completed", label: "Completed", badgeClass: "badge--completed" };
    }
    return { key: "ongoing", label: "Ongoing", badgeClass: "badge--ongoing" };
  }

  function getNominationWindowStatus(nomination) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = parseLocalDate(nomination && nomination.startDate);
    const end = parseLocalDate(nomination && nomination.endDate);
    if (!start || !end) {
      return { label: "Forms Available", badgeClass: "badge--ongoing" };
    }
    if (today < start) {
      return { label: "Opens Soon", badgeClass: "badge--upcoming" };
    }
    if (today > end) {
      return { label: "Sales Closed", badgeClass: "badge--completed" };
    }
    return { label: "Sales Ongoing", badgeClass: "badge--ongoing" };
  }

  function getDraft() {
    try {
      const raw = global.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (err) {
      return null;
    }
  }

  function saveDraft(data) {
    try {
      global.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearDraft() {
    try {
      global.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch (err) {
      // Ignore storage errors
    }
  }

  async function fetchPublishedData() {
    try {
      const res = await fetch("data/portal-data.json?t=" + Date.now(), {
        cache: "no-store"
      });
      if (res.ok) {
        const json = await res.json();
        if (json && typeof json === "object") {
          return json;
        }
      }
    } catch (err) {
      // Fall back to embedded default snapshot (e.g. file:// protocol)
    }

    if (global.EHSIEC_DEFAULT_DATA) {
      return deepClone(global.EHSIEC_DEFAULT_DATA);
    }

    return {
      portal: {},
      screening: { resultsPublished: false, passThreshold: 51 },
      nomination: {},
      timetable: [],
      signoff: [],
      candidates: []
    };
  }

  function renderDraftPreviewBanner() {
    if (document.getElementById("draft-preview-banner")) return;
    const bar = document.createElement("div");
    bar.id = "draft-preview-banner";
    bar.className = "draft-banner";
    bar.innerHTML =
      '<div class="container draft-banner-inner">' +
      '  <span><strong>Admin Draft Preview Active:</strong> You are viewing unsaved local admin changes in this browser.</span>' +
      '  <div class="draft-banner-actions">' +
      '    <a href="admin.html" class="draft-banner-link">Open Admin Console</a>' +
      '    <button type="button" id="exit-draft-preview-btn" class="draft-banner-btn">Exit Preview</button>' +
      "  </div>" +
      "</div>";
    document.body.insertBefore(bar, document.body.firstChild);
    const exitBtn = document.getElementById("exit-draft-preview-btn");
    if (exitBtn) {
      exitBtn.addEventListener("click", function () {
        clearDraft();
        global.location.reload();
      });
    }
  }

  async function loadPortalData(options) {
    const opts = options || {};
    const useDraft = opts.allowDraft !== false;

    if (useDraft) {
      const draft = getDraft();
      if (draft) {
        if (opts.showDraftBanner !== false) {
          renderDraftPreviewBanner();
        }
        return { data: draft, isDraft: true };
      }
    }

    const published = await fetchPublishedData();
    return { data: published, isDraft: false };
  }

  async function sha256Hex(text) {
    if (global.crypto && global.crypto.subtle) {
      const bytes = new TextEncoder().encode(String(text));
      const hashBuffer = await global.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(hashBuffer))
        .map(function (b) {
          return b.toString(16).padStart(2, "0");
        })
        .join("");
    }
    return String(text);
  }

  function renderAvatarMarkup(candidate) {
    if (candidate && candidate.photo) {
      return (
        '<img src="' +
        escapeHtml(candidate.photo) +
        '" alt="' +
        escapeHtml(candidate.name || "Candidate") +
        '" loading="lazy" />'
      );
    }
    return escapeHtml(getInitials(candidate && candidate.name));
  }

  function initSharedHeaderNav() {
    const toggle = document.getElementById("menu-toggle");
    const mobileNav = document.getElementById("mobile-nav");
    if (toggle && mobileNav) {
      toggle.addEventListener("click", function () {
        const isOpen = mobileNav.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(isOpen));
      });
      mobileNav.querySelectorAll("a").forEach(function (link) {
        link.addEventListener("click", function () {
          mobileNav.classList.remove("is-open");
          toggle.setAttribute("aria-expanded", "false");
        });
      });
    }
  }

  function renderFooterSignoff(data) {
    const grid = document.getElementById("signoff-grid");
    const motto = document.getElementById("footer-motto");
    if (grid && Array.isArray(data.signoff)) {
      grid.innerHTML = data.signoff
        .map(function (person) {
          return (
            '<div class="signoff-card">' +
            '  <p class="signoff-name">' + escapeHtml(person.name) + "</p>" +
            '  <p class="signoff-role">' + escapeHtml(person.role) + "</p>" +
            "</div>"
          );
        })
        .join("");
    }
    if (motto && data.portal && data.portal.footerMotto) {
      motto.textContent = data.portal.footerMotto;
    }
  }

  global.EHSIECStore = {
    DRAFT_STORAGE_KEY: DRAFT_STORAGE_KEY,
    deepClone: deepClone,
    escapeHtml: escapeHtml,
    getInitials: getInitials,
    formatParagraphs: formatParagraphs,
    normalizeScore: normalizeScore,
    getPassThreshold: getPassThreshold,
    getCandidateScreeningOutcome: getCandidateScreeningOutcome,
    isManifestoUnlocked: isManifestoUnlocked,
    isExecutiveCandidate: isExecutiveCandidate,
    getPressScreeningOutcome: getPressScreeningOutcome,
    getTimetableStatus: getTimetableStatus,
    getNominationWindowStatus: getNominationWindowStatus,
    getDraft: getDraft,
    saveDraft: saveDraft,
    clearDraft: clearDraft,
    fetchPublishedData: fetchPublishedData,
    loadPortalData: loadPortalData,
    sha256Hex: sha256Hex,
    renderAvatarMarkup: renderAvatarMarkup,
    initSharedHeaderNav: initSharedHeaderNav,
    renderFooterSignoff: renderFooterSignoff
  };
})(window);
