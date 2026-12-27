/**
 * EHSIEC Admin Console (`admin.html`)
 * Manages dates/timetable, nomination payment info, screening scores,
 * post-screening manifesto release toggle, candidate citations/manifestos
 * (including PDF/TXT/image uploads), draft preview, export, and GitHub publish.
 */

(function () {
  "use strict";

  const Store = window.EHSIECStore;
  const escapeHtml = Store.escapeHtml;
  const SESSION_AUTH_KEY = "ehsiec_admin_unlocked_v1";
  const GH_CONFIG_KEY = "ehsiec_github_publish_cfg_v1";
  const DEFAULT_PASSCODE_HASH =
    "325bf7b049df0696cfe41086970ea8633c12ee95ca5823cd1bf5a8ba317ac50c"; // EHSIEC2026

  let workingData = null;
  let dirty = false;
  let editingCandidateIndex = -1;
  // Pending binary uploads keyed by repo path (e.g. "assets/uploads/id-manifesto.pdf" -> base64 content)
  const pendingUploads = {};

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

  function slugify(text) {
    return (
      String(text || "aspirant")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 42) || "aspirant-" + Date.now()
    );
  }

  function updateStatusBadges() {
    const syncBadge = document.getElementById("admin-sync-badge");
    const manBadge = document.getElementById("admin-manifesto-state-badge");
    const discardBtn = document.getElementById("btn-discard-draft");
    const hasDraft = Boolean(Store.getDraft());

    if (syncBadge) {
      if (dirty) {
        syncBadge.textContent = "Unsaved Changes (Click Save Draft or Publish)";
        syncBadge.className = "badge badge--upcoming";
      } else if (hasDraft) {
        syncBadge.textContent = "Draft Saved Locally (Preview Active)";
        syncBadge.className = "badge badge--ongoing";
      } else {
        syncBadge.textContent = "Synced with Published Data";
        syncBadge.className = "badge badge--completed";
      }
    }

    if (discardBtn) {
      discardBtn.hidden = !hasDraft && !dirty;
    }

    if (manBadge && workingData) {
      const published = Boolean(workingData.screening && workingData.screening.resultsPublished);
      if (published) {
        manBadge.textContent = "Post-Screening: Manifestos Unlocked (51%+)";
        manBadge.className = "badge badge--cleared";
      } else {
        manBadge.textContent = "Pre-Screening: Manifestos Locked";
        manBadge.className = "badge badge--locked";
      }
    }
  }

  function markDirty() {
    dirty = true;
    updateStatusBadges();
  }

  function saveDraftNow() {
    if (!workingData) return;
    const ok = Store.saveDraft(workingData);
    if (ok) {
      dirty = false;
      updateStatusBadges();
      showToast("Draft saved! Open View Portal or Screening Sheet to preview changes.");
    } else {
      showToast("Draft too large for browser storage — use Publish Live to GitHub or Download JSON.");
    }
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function buildPortalJsonString() {
    return JSON.stringify(workingData, null, 2) + "\n";
  }

  function buildPortalJsString() {
    return (
      "/* Fallback snapshot of data/portal-data.json for offline/file:// viewing */\n" +
      "window.EHSIEC_DEFAULT_DATA = " +
      JSON.stringify(workingData, null, 2) +
      ";\n"
    );
  }

  /* ------------------------------------------------------------------------
     Tab Navigation
     ------------------------------------------------------------------------ */
  function initTabs() {
    const tabBtns = Array.from(document.querySelectorAll("[data-admin-tab]"));
    const panels = Array.from(document.querySelectorAll(".admin-tab-panel"));

    tabBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        const target = btn.getAttribute("data-admin-tab");
        tabBtns.forEach(function (b) {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        panels.forEach(function (p) {
          p.hidden = p.id !== "tab-panel-" + target;
        });
        if (target === "candidates") renderCandidatesList();
        if (target === "screening") renderBulkScoresTable();
      });
    });
  }

  /* ------------------------------------------------------------------------
     TAB 1: Screening & Bulk Scores
     ------------------------------------------------------------------------ */
  function renderScreeningTab() {
    const sc = workingData.screening || {};
    const toggle = document.getElementById("toggle-results-published");
    const pressToggle = document.getElementById("toggle-press-published");
    const dateInput = document.getElementById("sc-date-label");
    const pressDateInput = document.getElementById("sc-press-date-label");
    const threshInput = document.getElementById("sc-pass-threshold");
    const noticeInput = document.getElementById("sc-general-notice");

    if (toggle) toggle.checked = Boolean(sc.resultsPublished);
    if (pressToggle) pressToggle.checked = Boolean(sc.pressResultsPublished);
    if (dateInput) dateInput.value = sc.screeningDateLabel || "";
    if (pressDateInput) pressDateInput.value = sc.pressScreeningDateLabel || "TBA";
    if (threshInput) threshInput.value = Store.getPassThreshold(workingData);
    if (noticeInput) noticeInput.value = sc.generalNotice || "";

    renderBulkScoresTable();
  }

  function renderBulkScoresTable() {
    const tbody = document.getElementById("admin-bulk-scores-body");
    if (!tbody) return;

    const candidates = workingData.candidates || [];
    const threshold = Store.getPassThreshold(workingData);

    tbody.innerHTML = candidates
      .map(function (c, idx) {
        const isExec = Store.isExecutiveCandidate(c);
        const score = Store.normalizeScore(c.screening && c.screening.score);
        const pressScore = isExec
          ? Store.normalizeScore(c.pressScreening && c.pressScreening.score)
          : null;
        let badgeHtml = '<span class="badge badge--upcoming">Pending</span>';
        if (score !== null) {
          badgeHtml =
            score >= threshold
              ? '<span class="badge badge--cleared">Qualified (' + score + "%)</span>"
              : '<span class="badge badge--danger">Not Qualified (' + score + "%)</span>";
        }
        const remarks = (c.screening && c.screening.remarks) || "";
        const pressCell = isExec
          ? '<input type="number" class="form-input" min="0" max="100" step="0.5" placeholder="—" value="' +
            (pressScore !== null ? escapeHtml(String(pressScore)) : "") +
            '" data-bulk-press-score="' + idx + '" aria-label="Press screening score for ' + escapeHtml(c.name) + '" />'
          : '<span class="badge badge--completed">N/A (Exec Only)</span>';

        return (
          "<tr>" +
          "  <td><strong>" + escapeHtml(c.name) + '</strong><br /><small style="color: var(--ink-500);">' + escapeHtml(c.portfolio) + "</small></td>" +
          '  <td><span class="meta-pill" style="white-space: nowrap;">' +
          escapeHtml(isExec ? "Executive" : "EHSA-RC") +
          "</span></td>" +
          '  <td><input type="number" class="form-input" min="0" max="100" step="0.5" placeholder="—" value="' +
          (score !== null ? escapeHtml(String(score)) : "") +
          '" data-bulk-score="' + idx + '" aria-label="Screening score for ' + escapeHtml(c.name) + '" /></td>' +
          "  <td>" + pressCell + "</td>" +
          '  <td data-bulk-badge="' + idx + '">' + badgeHtml + "</td>" +
          '  <td><input type="text" class="form-input" value="' + escapeHtml(remarks) + '" data-bulk-remarks="' + idx + '" placeholder="Screening remarks..." aria-label="Remarks for ' + escapeHtml(c.name) + '" /></td>' +
          '  <td><button type="button" class="btn btn-secondary btn-sm" data-jump-edit-cand="' + idx + '">Full Rubric</button></td>' +
          "</tr>"
        );
      })
      .join("");
  }

  function bindScreeningEvents() {
    const toggle = document.getElementById("toggle-results-published");
    const pressToggle = document.getElementById("toggle-press-published");
    const dateInput = document.getElementById("sc-date-label");
    const pressDateInput = document.getElementById("sc-press-date-label");
    const threshInput = document.getElementById("sc-pass-threshold");
    const noticeInput = document.getElementById("sc-general-notice");
    const tbody = document.getElementById("admin-bulk-scores-body");

    if (toggle) {
      toggle.addEventListener("change", function () {
        workingData.screening.resultsPublished = toggle.checked;
        markDirty();
        showToast(
          toggle.checked
            ? "Screening results set to PUBLISHED — manifestos unlock for 51%+ candidates."
            : "Screening results set to PENDING — manifestos are locked."
        );
      });
    }

    if (pressToggle) {
      pressToggle.addEventListener("change", function () {
        workingData.screening.pressResultsPublished = pressToggle.checked;
        markDirty();
        showToast(
          pressToggle.checked
            ? "Executive Press Screening results set to PUBLISHED."
            : "Executive Press Screening results set to PENDING."
        );
      });
    }

    if (dateInput) {
      dateInput.addEventListener("input", function () {
        workingData.screening.screeningDateLabel = dateInput.value;
        markDirty();
      });
    }

    if (pressDateInput) {
      pressDateInput.addEventListener("input", function () {
        workingData.screening.pressScreeningDateLabel = pressDateInput.value;
        markDirty();
      });
    }

    if (threshInput) {
      threshInput.addEventListener("input", function () {
        const val = Number(threshInput.value);
        if (val >= 1 && val <= 100) {
          workingData.screening.passThreshold = val;
          markDirty();
          renderBulkScoresTable();
        }
      });
    }

    if (noticeInput) {
      noticeInput.addEventListener("input", function () {
        workingData.screening.generalNotice = noticeInput.value;
        markDirty();
      });
    }

    if (tbody) {
      tbody.addEventListener("input", function (e) {
        const scoreInput = e.target.closest("[data-bulk-score]");
        if (scoreInput) {
          const idx = Number(scoreInput.getAttribute("data-bulk-score"));
          const cand = workingData.candidates[idx];
          if (!cand) return;
          cand.screening = cand.screening || {};
          cand.screening.score =
            scoreInput.value === "" ? null : Store.normalizeScore(scoreInput.value);
          const badgeCell = tbody.querySelector('[data-bulk-badge="' + idx + '"]');
          const threshold = Store.getPassThreshold(workingData);
          if (badgeCell) {
            if (cand.screening.score === null) {
              badgeCell.innerHTML = '<span class="badge badge--upcoming">Pending</span>';
            } else if (cand.screening.score >= threshold) {
              badgeCell.innerHTML =
                '<span class="badge badge--cleared">Qualified (' + cand.screening.score + "%)</span>";
            } else {
              badgeCell.innerHTML =
                '<span class="badge badge--danger">Not Qualified (' + cand.screening.score + "%)</span>";
            }
          }
          markDirty();
          return;
        }

        const pressInput = e.target.closest("[data-bulk-press-score]");
        if (pressInput) {
          const idx = Number(pressInput.getAttribute("data-bulk-press-score"));
          const cand = workingData.candidates[idx];
          if (!cand || !Store.isExecutiveCandidate(cand)) return;
          cand.pressScreening = cand.pressScreening || { score: null, status: "pending", remarks: "" };
          cand.pressScreening.score =
            pressInput.value === "" ? null : Store.normalizeScore(pressInput.value);
          if (cand.pressScreening.score !== null) {
            cand.pressScreening.status = "cleared";
          }
          markDirty();
          return;
        }

        const remarksInput = e.target.closest("[data-bulk-remarks]");
        if (remarksInput) {
          const idx = Number(remarksInput.getAttribute("data-bulk-remarks"));
          const cand = workingData.candidates[idx];
          if (!cand) return;
          cand.screening = cand.screening || {};
          cand.screening.remarks = remarksInput.value;
          markDirty();
        }
      });

      tbody.addEventListener("click", function (e) {
        const btn = e.target.closest("[data-jump-edit-cand]");
        if (!btn) return;
        const idx = Number(btn.getAttribute("data-jump-edit-cand"));
        const tabBtn = document.querySelector('[data-admin-tab="candidates"]');
        if (tabBtn) tabBtn.click();
        openCandidateEditor(idx);
      });
    }
  }

  /* ------------------------------------------------------------------------
     TAB 2: Candidates, Manifestos & Citations
     ------------------------------------------------------------------------ */
  function renderCandidatesList() {
    const listEl = document.getElementById("admin-candidates-list");
    const countEl = document.getElementById("admin-cand-count");
    const candidates = workingData.candidates || [];

    if (countEl) countEl.textContent = String(candidates.length);
    if (!listEl) return;

    if (candidates.length === 0) {
      listEl.innerHTML =
        '<div class="empty-state"><h3>No aspirants added yet</h3><p>Click "+ Add New Aspirant" to create a candidate profile.</p></div>';
      return;
    }

    const threshold = Store.getPassThreshold(workingData);

    listEl.innerHTML = candidates
      .map(function (c, idx) {
        const score = Store.normalizeScore(c.screening && c.screening.score);
        const scoreBadge =
          score === null
            ? '<span class="badge badge--upcoming">Score: Pending</span>'
            : score >= threshold
            ? '<span class="badge badge--cleared">Score: ' + score + "% (Qualified)</span>"
            : '<span class="badge badge--danger">Score: ' + score + "% (Below Pass Mark)</span>";

        const hasCitation = Boolean((c.citation && (c.citation.text || c.citation.fileUrl)));
        const hasManifesto = Boolean(
          c.manifestoSummary ||
            c.visionStatement ||
            (c.manifestoPoints && c.manifestoPoints.length > 0) ||
            c.manifestoFileUrl
        );

        return (
          '<div class="admin-list-item">' +
          '  <div style="display: flex; align-items: center; gap: 0.85rem;">' +
          '    <div class="candidate-avatar table-avatar" aria-hidden="true">' +
          Store.renderAvatarMarkup(c) +
          "    </div>" +
          "    <div>" +
          "      <strong>" + escapeHtml(c.name) + "</strong> &mdash; " +
          '      <span style="color: var(--green-700); font-weight: 700;">' + escapeHtml(c.portfolio) + "</span>" +
          '      <div style="display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.3rem;">' +
          '        <span class="badge badge--category">' + escapeHtml(c.category) + "</span>" +
          scoreBadge +
          (hasCitation ? '<span class="badge badge--completed">Citation Ready</span>' : "") +
          (hasManifesto ? '<span class="badge badge--completed">Manifesto Ready</span>' : "") +
          (c.isSample ? '<span class="badge badge--sample">Sample</span>' : "") +
          "      </div>" +
          "    </div>" +
          "  </div>" +
          '  <div style="display: flex; flex-wrap: wrap; gap: 0.45rem;">' +
          '    <button type="button" class="btn btn-primary btn-sm" data-edit-cand="' + idx + '">Edit / Upload Docs</button>' +
          '    <a href="candidate.html?id=' + encodeURIComponent(c.id) + '" class="btn btn-secondary btn-sm">Score Page</a>' +
          '    <button type="button" class="btn btn-danger-outline btn-sm" data-delete-cand="' + idx + '">Delete</button>' +
          "  </div>" +
          "</div>"
        );
      })
      .join("");
  }

  let editorTempState = {
    photo: "",
    citationFileName: "",
    citationFileUrl: "",
    manifestoFileName: "",
    manifestoFileUrl: "",
    breakdown: [],
    manifestoPoints: []
  };

  function defaultBreakdown() {
    return [
      { label: "Constitutional & EHSA-UI Knowledge", score: null, max: 30 },
      { label: "Academic, Dues & Eligibility Verification", score: null, max: 25 },
      { label: "Manifesto Feasibility & Leadership Vision", score: null, max: 25 },
      { label: "Comportment, Integrity & Articulation", score: null, max: 20 }
    ];
  }

  function renderBreakdownEditorRows() {
    const wrap = document.getElementById("ce-breakdown-rows");
    if (!wrap) return;
    wrap.innerHTML = editorTempState.breakdown
      .map(function (row, idx) {
        return (
          '<div class="admin-list-item" style="padding: 0.65rem 0.85rem;">' +
          '  <input type="text" class="form-input" style="flex: 2; min-width: 190px;" value="' +
          escapeHtml(row.label) +
          '" data-bd-label="' + idx + '" />' +
          '  <div style="display: flex; align-items: center; gap: 0.4rem;">' +
          '    <input type="number" class="form-input" style="width: 82px;" min="0" max="100" step="0.5" placeholder="Score" value="' +
          (row.score !== null && row.score !== undefined ? escapeHtml(String(row.score)) : "") +
          '" data-bd-score="' + idx + '" />' +
          '    <span>/</span>' +
          '    <input type="number" class="form-input" style="width: 72px;" min="1" max="100" value="' +
          escapeHtml(String(row.max || 25)) +
          '" data-bd-max="' + idx + '" />' +
          "  </div>" +
          "</div>"
        );
      })
      .join("");
  }

  function renderManifestoPointsEditor() {
    const wrap = document.getElementById("ce-manifesto-points-list");
    if (!wrap) return;
    if (editorTempState.manifestoPoints.length === 0) {
      wrap.innerHTML =
        '<p class="field-help" style="margin: 0;">No structured agenda points yet. Click "+ Add Agenda Point" above or upload a manifesto document.</p>';
      return;
    }
    wrap.innerHTML = editorTempState.manifestoPoints
      .map(function (pt, idx) {
        return (
          '<div class="admin-list-item" style="display: grid; gap: 0.55rem;">' +
          '  <div style="display: flex; gap: 0.5rem; align-items: center;">' +
          '    <input type="text" class="form-input" placeholder="Agenda Pillar Title" value="' +
          escapeHtml(pt.title) +
          '" data-mp-title="' + idx + '" />' +
          '    <button type="button" class="btn btn-danger-outline btn-sm" data-mp-del="' + idx + '">Remove</button>' +
          "  </div>" +
          '  <textarea class="form-textarea" style="min-height: 62px;" placeholder="Detailed plan..." data-mp-detail="' +
          idx +
          '">' +
          escapeHtml(pt.detail) +
          "</textarea>" +
          "</div>"
        );
      })
      .join("");
  }

  function refreshUploadStatuses() {
    const photoStat = document.getElementById("ce-photo-status");
    const photoClear = document.getElementById("ce-photo-clear");
    if (photoStat && photoClear) {
      if (editorTempState.photo) {
        photoStat.textContent = "Portrait ready (" + (editorTempState.photo.startsWith("data:") ? "uploaded image" : editorTempState.photo) + ")";
        photoClear.hidden = false;
      } else {
        photoStat.textContent = "No photo uploaded (displays initials monogram).";
        photoClear.hidden = true;
      }
    }

    const citStat = document.getElementById("ce-citation-file-status");
    const citClear = document.getElementById("ce-citation-file-clear");
    if (citStat && citClear) {
      if (editorTempState.citationFileUrl) {
        citStat.textContent = "Attached: " + (editorTempState.citationFileName || "Citation file");
        citClear.hidden = false;
      } else {
        citStat.textContent = "No file attached. Uploading .txt/.md also fills the text box above.";
        citClear.hidden = true;
      }
    }

    const manStat = document.getElementById("ce-manifesto-file-status");
    const manClear = document.getElementById("ce-manifesto-file-clear");
    if (manStat && manClear) {
      if (editorTempState.manifestoFileUrl) {
        manStat.textContent = "Attached: " + (editorTempState.manifestoFileName || "Manifesto file");
        manClear.hidden = false;
      } else {
        manStat.textContent = "No manifesto file attached. Only shown to voters after screening clearance (51%+).";
        manClear.hidden = true;
      }
    }
  }

  function syncPressEditorVisibility(category) {
    const pressSection = document.getElementById("ce-press-section");
    const pressNaNote = document.getElementById("ce-press-na-note");
    const isExec = category === "Executive Council";
    if (pressSection) pressSection.hidden = !isExec;
    if (pressNaNote) pressNaNote.hidden = isExec;
  }

  function openCandidateEditor(index) {
    const panel = document.getElementById("candidate-editor-panel");
    const heading = document.getElementById("candidate-editor-heading");
    if (!panel) return;

    editingCandidateIndex = index;
    const isNew = index < 0;
    const c = isNew
      ? {
          id: "",
          name: "",
          portfolio: "",
          category: "Executive Council",
          level: "",
          serviceLevel: "",
          constituency: "Department-Wide",
          isSample: false,
          photo: "",
          tagline: "",
          bio: "",
          screening: { score: null, remarks: "", breakdown: defaultBreakdown() },
          citation: { text: "", fileName: "", fileUrl: "" },
          manifestoSummary: "",
          visionStatement: "",
          manifestoFileName: "",
          manifestoFileUrl: "",
          manifestoPoints: []
        }
      : Store.deepClone(workingData.candidates[index]);

    if (heading) {
      heading.textContent = isNew ? "Add New Aspirant" : "Edit Aspirant: " + c.name;
    }

    const setVal = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.value = val ?? "";
    };

    setVal("ce-id", c.id);
    setVal("ce-name", c.name);
    setVal("ce-portfolio", c.portfolio);
    setVal("ce-category", c.category || "Executive Council");
    setVal("ce-level", c.level);
    setVal("ce-service-level", c.serviceLevel);
    setVal("ce-constituency", c.constituency);
    setVal("ce-tagline", c.tagline);
    setVal("ce-bio", c.bio);
    const sampleCb = document.getElementById("ce-is-sample");
    if (sampleCb) sampleCb.checked = Boolean(c.isSample);

    setVal("ce-score", c.screening && c.screening.score !== null && c.screening.score !== undefined ? c.screening.score : "");
    setVal("ce-remarks", c.screening && c.screening.remarks ? c.screening.remarks : "");
    setVal(
      "ce-press-score",
      c.pressScreening && c.pressScreening.score !== null && c.pressScreening.score !== undefined
        ? c.pressScreening.score
        : ""
    );
    setVal("ce-press-status", (c.pressScreening && c.pressScreening.status) || "pending");
    setVal("ce-press-remarks", (c.pressScreening && c.pressScreening.remarks) || "");
    syncPressEditorVisibility(c.category || "Executive Council");
    setVal("ce-citation-text", c.citation && c.citation.text ? c.citation.text : "");
    setVal("ce-vision", c.visionStatement || "");
    setVal("ce-manifesto-summary", c.manifestoSummary || "");

    editorTempState = {
      photo: c.photo || "",
      citationFileName: (c.citation && c.citation.fileName) || "",
      citationFileUrl: (c.citation && c.citation.fileUrl) || "",
      manifestoFileName: c.manifestoFileName || "",
      manifestoFileUrl: c.manifestoFileUrl || "",
      breakdown:
        c.screening && Array.isArray(c.screening.breakdown) && c.screening.breakdown.length > 0
          ? c.screening.breakdown
          : defaultBreakdown(),
      manifestoPoints: Array.isArray(c.manifestoPoints) ? c.manifestoPoints : []
    };

    // Reset file inputs
    ["ce-photo-upload", "ce-citation-upload", "ce-manifesto-upload"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });

    renderBreakdownEditorRows();
    renderManifestoPointsEditor();
    refreshUploadStatuses();

    panel.hidden = false;
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resizeImageFileToDataUrl(file, maxSize) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        const img = new Image();
        img.onerror = reject;
        img.onload = function () {
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        resolve(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function readFileAsText(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        resolve(reader.result);
      };
      reader.readAsText(file);
    });
  }

  function bindCandidateEvents() {
    const listEl = document.getElementById("admin-candidates-list");
    const addBtn = document.getElementById("btn-add-candidate");
    const editorPanel = document.getElementById("candidate-editor-panel");
    const editorForm = document.getElementById("candidate-editor-form");
    const closeBtn = document.getElementById("btn-close-candidate-editor");
    const cancelBtn = document.getElementById("btn-cancel-candidate-editor");

    if (addBtn) {
      addBtn.addEventListener("click", function () {
        openCandidateEditor(-1);
      });
    }

    const closeEditor = function () {
      if (editorPanel) editorPanel.hidden = true;
      editingCandidateIndex = -1;
    };
    if (closeBtn) closeBtn.addEventListener("click", closeEditor);
    if (cancelBtn) cancelBtn.addEventListener("click", closeEditor);

    if (listEl) {
      listEl.addEventListener("click", function (e) {
        const editBtn = e.target.closest("[data-edit-cand]");
        if (editBtn) {
          openCandidateEditor(Number(editBtn.getAttribute("data-edit-cand")));
          return;
        }
        const delBtn = e.target.closest("[data-delete-cand]");
        if (delBtn) {
          const idx = Number(delBtn.getAttribute("data-delete-cand"));
          const cand = workingData.candidates[idx];
          if (!cand) return;
          if (!window.confirm("Remove aspirant \"" + cand.name + "\" from the portal?")) return;
          workingData.candidates.splice(idx, 1);
          markDirty();
          renderCandidatesList();
          renderBulkScoresTable();
          closeEditor();
          showToast("Aspirant removed.");
        }
      });
    }

    // Breakdown input delegation
    const bdWrap = document.getElementById("ce-breakdown-rows");
    if (bdWrap) {
      bdWrap.addEventListener("input", function (e) {
        const lbl = e.target.closest("[data-bd-label]");
        if (lbl) {
          editorTempState.breakdown[Number(lbl.getAttribute("data-bd-label"))].label = lbl.value;
        }
        const sc = e.target.closest("[data-bd-score]");
        if (sc) {
          editorTempState.breakdown[Number(sc.getAttribute("data-bd-score"))].score =
            sc.value === "" ? null : Number(sc.value);
        }
        const mx = e.target.closest("[data-bd-max]");
        if (mx) {
          editorTempState.breakdown[Number(mx.getAttribute("data-bd-max"))].max =
            Number(mx.value) || 25;
        }
      });
    }

    const autoSumBtn = document.getElementById("ce-auto-sum-btn");
    if (autoSumBtn) {
      autoSumBtn.addEventListener("click", function () {
        const sum = editorTempState.breakdown.reduce(function (acc, row) {
          return acc + (row.score !== null && !Number.isNaN(Number(row.score)) ? Number(row.score) : 0);
        }, 0);
        const scoreInput = document.getElementById("ce-score");
        if (scoreInput) scoreInput.value = String(Math.min(100, Math.round(sum * 10) / 10));
        showToast("Total score updated from breakdown: " + sum + "%");
      });
    }

    // Manifesto points delegation
    const addPointBtn = document.getElementById("ce-add-point-btn");
    const mpWrap = document.getElementById("ce-manifesto-points-list");
    if (addPointBtn) {
      addPointBtn.addEventListener("click", function () {
        editorTempState.manifestoPoints.push({ title: "", detail: "" });
        renderManifestoPointsEditor();
      });
    }
    if (mpWrap) {
      mpWrap.addEventListener("input", function (e) {
        const t = e.target.closest("[data-mp-title]");
        if (t) {
          editorTempState.manifestoPoints[Number(t.getAttribute("data-mp-title"))].title = t.value;
        }
        const d = e.target.closest("[data-mp-detail]");
        if (d) {
          editorTempState.manifestoPoints[Number(d.getAttribute("data-mp-detail"))].detail = d.value;
        }
      });
      mpWrap.addEventListener("click", function (e) {
        const del = e.target.closest("[data-mp-del]");
        if (!del) return;
        editorTempState.manifestoPoints.splice(Number(del.getAttribute("data-mp-del")), 1);
        renderManifestoPointsEditor();
      });
    }

    // Photo Upload
    const photoUpload = document.getElementById("ce-photo-upload");
    const photoClear = document.getElementById("ce-photo-clear");
    if (photoUpload) {
      photoUpload.addEventListener("change", async function () {
        const file = photoUpload.files && photoUpload.files[0];
        if (!file) return;
        try {
          const dataUrl = await resizeImageFileToDataUrl(file, 320);
          editorTempState.photo = dataUrl;
          refreshUploadStatuses();
          showToast("Portrait optimized and attached.");
        } catch (err) {
          showToast("Could not read image file.");
        }
      });
    }
    if (photoClear) {
      photoClear.addEventListener("click", function () {
        editorTempState.photo = "";
        if (photoUpload) photoUpload.value = "";
        refreshUploadStatuses();
      });
    }

    // Citation File Upload (.pdf, .txt, .md)
    const citUpload = document.getElementById("ce-citation-upload");
    const citClear = document.getElementById("ce-citation-file-clear");
    if (citUpload) {
      citUpload.addEventListener("change", async function () {
        const file = citUpload.files && citUpload.files[0];
        if (!file) return;
        if (file.size > 4 * 1024 * 1024) {
          showToast("File is over 4 MB. Please compress the PDF before uploading.");
          citUpload.value = "";
          return;
        }
        try {
          if (/\.txt$|\.md$/i.test(file.name) || file.type === "text/plain") {
            const txt = await readFileAsText(file);
            const ta = document.getElementById("ce-citation-text");
            if (ta) ta.value = txt;
            showToast("Citation text loaded from " + file.name);
          }
          const dataUrl = await readFileAsDataUrl(file);
          editorTempState.citationFileName = file.name;
          editorTempState.citationFileUrl = dataUrl;
          refreshUploadStatuses();
          showToast("Citation file attached: " + file.name);
        } catch (err) {
          showToast("Failed to read citation file.");
        }
      });
    }
    if (citClear) {
      citClear.addEventListener("click", function () {
        editorTempState.citationFileName = "";
        editorTempState.citationFileUrl = "";
        if (citUpload) citUpload.value = "";
        refreshUploadStatuses();
      });
    }

    // Manifesto File Upload (.pdf, .txt, .md)
    const manUpload = document.getElementById("ce-manifesto-upload");
    const manClear = document.getElementById("ce-manifesto-file-clear");
    if (manUpload) {
      manUpload.addEventListener("change", async function () {
        const file = manUpload.files && manUpload.files[0];
        if (!file) return;
        if (file.size > 4 * 1024 * 1024) {
          showToast("File is over 4 MB. Please compress the PDF before uploading.");
          manUpload.value = "";
          return;
        }
        try {
          if (/\.txt$|\.md$/i.test(file.name) || file.type === "text/plain") {
            const txt = await readFileAsText(file);
            const sumEl = document.getElementById("ce-manifesto-summary");
            if (sumEl && !sumEl.value.trim()) {
              sumEl.value = txt.slice(0, 400);
            }
            if (editorTempState.manifestoPoints.length === 0) {
              editorTempState.manifestoPoints.push({
                title: "Full Uploaded Manifesto Text",
                detail: txt
              });
              renderManifestoPointsEditor();
            }
          }
          const dataUrl = await readFileAsDataUrl(file);
          editorTempState.manifestoFileName = file.name;
          editorTempState.manifestoFileUrl = dataUrl;
          refreshUploadStatuses();
          showToast("Manifesto document attached: " + file.name);
        } catch (err) {
          showToast("Failed to read manifesto file.");
        }
      });
    }
    if (manClear) {
      manClear.addEventListener("click", function () {
        editorTempState.manifestoFileName = "";
        editorTempState.manifestoFileUrl = "";
        if (manUpload) manUpload.value = "";
        refreshUploadStatuses();
      });
    }

    const catSelect = document.getElementById("ce-category");
    if (catSelect) {
      catSelect.addEventListener("change", function () {
        syncPressEditorVisibility(catSelect.value);
      });
    }

    // Save Candidate Form
    if (editorForm) {
      editorForm.addEventListener("submit", function (e) {
        e.preventDefault();
        const getVal = function (id) {
          const el = document.getElementById(id);
          return el ? el.value.trim() : "";
        };

        const name = getVal("ce-name");
        const portfolio = getVal("ce-portfolio");
        if (!name || !portfolio) {
          showToast("Full Name and Portfolio are required.");
          return;
        }

        const existingId = getVal("ce-id");
        const id = existingId || slugify(name + "-" + portfolio);
        const category = getVal("ce-category") || "Executive Council";
        const rawScore = getVal("ce-score");
        const scoreVal = rawScore === "" ? null : Store.normalizeScore(rawScore);
        const rawPressScore = getVal("ce-press-score");
        const pressScoreVal = rawPressScore === "" ? null : Store.normalizeScore(rawPressScore);
        const isSample = Boolean(document.getElementById("ce-is-sample").checked);

        const updatedCandidate = {
          id: id,
          name: name,
          portfolio: portfolio,
          category: category,
          level: getVal("ce-level"),
          serviceLevel: getVal("ce-service-level"),
          constituency: getVal("ce-constituency"),
          isSample: isSample,
          status: isSample ? "Sample Entry — Update After Screening" : "Registered Aspirant",
          photo: editorTempState.photo,
          tagline: getVal("ce-tagline"),
          bio: getVal("ce-bio"),
          screening: {
            score: scoreVal,
            remarks: getVal("ce-remarks"),
            breakdown: Store.deepClone(editorTempState.breakdown)
          },
          pressScreening:
            category === "Executive Council"
              ? {
                  score: pressScoreVal,
                  status: pressScoreVal !== null ? "cleared" : getVal("ce-press-status") || "pending",
                  remarks: getVal("ce-press-remarks")
                }
              : null,
          citation: {
            text: getVal("ce-citation-text"),
            fileName: editorTempState.citationFileName,
            fileUrl: editorTempState.citationFileUrl
          },
          visionStatement: getVal("ce-vision"),
          manifestoSummary: getVal("ce-manifesto-summary"),
          manifestoFileName: editorTempState.manifestoFileName,
          manifestoFileUrl: editorTempState.manifestoFileUrl,
          manifestoPoints: editorTempState.manifestoPoints
            .filter(function (pt) {
              return (pt.title && pt.title.trim()) || (pt.detail && pt.detail.trim());
            })
            .map(function (pt) {
              return { title: pt.title.trim(), detail: pt.detail.trim() };
            })
        };

        if (editingCandidateIndex >= 0) {
          workingData.candidates[editingCandidateIndex] = updatedCandidate;
        } else {
          workingData.candidates.push(updatedCandidate);
        }

        markDirty();
        renderCandidatesList();
        renderBulkScoresTable();
        closeEditor();
        showToast("Saved aspirant: " + name);
      });
    }
  }

  /* ------------------------------------------------------------------------
     TAB 3: Dates & Timetable
     ------------------------------------------------------------------------ */
  function renderTimetableTab() {
    const noticeInput = document.getElementById("tt-notice-input");
    const listEl = document.getElementById("admin-timetable-list");

    if (noticeInput) noticeInput.value = workingData.timetableNotice || "";
    if (!listEl) return;

    const items = workingData.timetable || [];
    listEl.innerHTML = items
      .map(function (item, idx) {
        return (
          '<div class="admin-list-item" style="display: grid; gap: 0.75rem;">' +
          '  <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem;">' +
          '    <strong>Milestone #' + (idx + 1) + "</strong>" +
          '    <div style="display: flex; gap: 0.4rem;">' +
          '      <button type="button" class="btn btn-secondary btn-sm" data-tt-move-up="' + idx + '"' + (idx === 0 ? " disabled" : "") + ">&uarr;</button>" +
          '      <button type="button" class="btn btn-secondary btn-sm" data-tt-move-down="' + idx + '"' + (idx === items.length - 1 ? " disabled" : "") + ">&darr;</button>" +
          '      <button type="button" class="btn btn-danger-outline btn-sm" data-tt-del="' + idx + '">Delete</button>' +
          "    </div>" +
          "  </div>" +
          '  <div class="admin-grid-2">' +
          '    <div class="field-group" style="margin-bottom: 0;">' +
          '      <label class="field-label">Event Title</label>' +
          '      <input type="text" class="form-input" value="' + escapeHtml(item.title) + '" data-tt-field="title" data-tt-idx="' + idx + '" />' +
          "    </div>" +
          '    <div class="field-group" style="margin-bottom: 0;">' +
          '      <label class="field-label">Displayed Date Text</label>' +
          '      <input type="text" class="form-input" value="' + escapeHtml(item.dateLabel) + '" placeholder="e.g., December 28, 2026 or TBA" data-tt-field="dateLabel" data-tt-idx="' + idx + '" />' +
          "    </div>" +
          '    <div class="field-group" style="margin-bottom: 0;">' +
          '      <label class="field-label">Start Date (for live badge)</label>' +
          '      <input type="date" class="form-input" value="' + escapeHtml(item.startDate || "") + '" data-tt-field="startDate" data-tt-idx="' + idx + '" />' +
          "    </div>" +
          '    <div class="field-group" style="margin-bottom: 0;">' +
          '      <label class="field-label">End Date (for live badge)</label>' +
          '      <input type="date" class="form-input" value="' + escapeHtml(item.endDate || "") + '" data-tt-field="endDate" data-tt-idx="' + idx + '" />' +
          "    </div>" +
          "  </div>" +
          '  <div style="display: flex; flex-wrap: wrap; gap: 1.25rem;">' +
          '    <label class="switch-control" style="font-size: 0.84rem;"><input type="checkbox" ' + (item.isTba ? "checked" : "") + ' data-tt-field="isTba" data-tt-idx="' + idx + '" /> Mark as TBA (To Be Announced)</label>' +
          '    <label class="switch-control" style="font-size: 0.84rem;"><input type="checkbox" ' + (item.highlight ? "checked" : "") + ' data-tt-field="highlight" data-tt-idx="' + idx + '" /> Highlight (Election Day)</label>' +
          "  </div>" +
          '  <div class="field-group" style="margin-bottom: 0;">' +
          '    <label class="field-label">Description</label>' +
          '    <textarea class="form-textarea" style="min-height: 60px;" data-tt-field="description" data-tt-idx="' + idx + '">' + escapeHtml(item.description || "") + "</textarea>" +
          "  </div>" +
          "</div>"
        );
      })
      .join("");
  }

  function bindTimetableEvents() {
    const noticeInput = document.getElementById("tt-notice-input");
    const listEl = document.getElementById("admin-timetable-list");
    const addBtn = document.getElementById("btn-add-milestone");

    if (noticeInput) {
      noticeInput.addEventListener("input", function () {
        workingData.timetableNotice = noticeInput.value;
        markDirty();
      });
    }

    if (addBtn) {
      addBtn.addEventListener("click", function () {
        workingData.timetable.push({
          id: "milestone-" + Date.now(),
          title: "New Electoral Event",
          dateLabel: "TBA",
          startDate: "",
          endDate: "",
          isTba: true,
          highlight: false,
          description: ""
        });
        markDirty();
        renderTimetableTab();
      });
    }

    if (listEl) {
      listEl.addEventListener("input", function (e) {
        const el = e.target.closest("[data-tt-field]");
        if (!el) return;
        const idx = Number(el.getAttribute("data-tt-idx"));
        const field = el.getAttribute("data-tt-field");
        if (!workingData.timetable[idx]) return;
        workingData.timetable[idx][field] = el.type === "checkbox" ? el.checked : el.value;
        markDirty();
      });

      listEl.addEventListener("change", function (e) {
        const el = e.target.closest('[type="checkbox"][data-tt-field]');
        if (!el) return;
        const idx = Number(el.getAttribute("data-tt-idx"));
        const field = el.getAttribute("data-tt-field");
        if (!workingData.timetable[idx]) return;
        workingData.timetable[idx][field] = el.checked;
        markDirty();
      });

      listEl.addEventListener("click", function (e) {
        const up = e.target.closest("[data-tt-move-up]");
        if (up) {
          const i = Number(up.getAttribute("data-tt-move-up"));
          if (i > 0) {
            const tmp = workingData.timetable[i - 1];
            workingData.timetable[i - 1] = workingData.timetable[i];
            workingData.timetable[i] = tmp;
            markDirty();
            renderTimetableTab();
          }
          return;
        }
        const down = e.target.closest("[data-tt-move-down]");
        if (down) {
          const i = Number(down.getAttribute("data-tt-move-down"));
          if (i < workingData.timetable.length - 1) {
            const tmp = workingData.timetable[i + 1];
            workingData.timetable[i + 1] = workingData.timetable[i];
            workingData.timetable[i] = tmp;
            markDirty();
            renderTimetableTab();
          }
          return;
        }
        const del = e.target.closest("[data-tt-del]");
        if (del) {
          const i = Number(del.getAttribute("data-tt-del"));
          workingData.timetable.splice(i, 1);
          markDirty();
          renderTimetableTab();
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     TAB 4: Nomination, Payment & Portal Info
     ------------------------------------------------------------------------ */
  function renderFeesEditor() {
    const wrap = document.getElementById("admin-fees-list");
    if (!wrap) return;
    workingData.nomination = workingData.nomination || {};
    const fees = Array.isArray(workingData.nomination.fees) ? workingData.nomination.fees : [];
    wrap.innerHTML = fees
      .map(function (fee, idx) {
        return (
          '<div class="admin-list-item">' +
          '  <input type="text" class="form-input" style="flex: 1.5; min-width: 170px;" placeholder="Office / Position (e.g., President)" value="' + escapeHtml(fee.office || "") + '" data-fee-field="office" data-fee-idx="' + idx + '" />' +
          '  <input type="text" class="form-input" style="flex: 1; min-width: 140px;" placeholder="Council (e.g., Executive Council)" value="' + escapeHtml(fee.category || "") + '" data-fee-field="category" data-fee-idx="' + idx + '" />' +
          '  <input type="text" class="form-input" style="width: 120px; min-width: 105px;" placeholder="₦4,000" value="' + escapeHtml(fee.amount || "") + '" data-fee-field="amount" data-fee-idx="' + idx + '" />' +
          '  <button type="button" class="btn btn-danger-outline btn-sm" data-fee-del="' + idx + '">Remove</button>' +
          "</div>"
        );
      })
      .join("");
  }

  function renderSignoffEditor() {
    const wrap = document.getElementById("admin-signoff-list");
    if (!wrap) return;
    const list = workingData.signoff || [];
    wrap.innerHTML = list
      .map(function (p, idx) {
        return (
          '<div class="admin-list-item">' +
          '  <input type="text" class="form-input" style="flex: 1; min-width: 180px;" placeholder="Commissioner Name" value="' + escapeHtml(p.name) + '" data-so-field="name" data-so-idx="' + idx + '" />' +
          '  <input type="text" class="form-input" style="flex: 1; min-width: 180px;" placeholder="Role / Title" value="' + escapeHtml(p.role) + '" data-so-field="role" data-so-idx="' + idx + '" />' +
          '  <button type="button" class="btn btn-danger-outline btn-sm" data-so-del="' + idx + '">Remove</button>' +
          "</div>"
        );
      })
      .join("");
  }

  function renderSettingsTab() {
    const nom = workingData.nomination || {};
    const portal = workingData.portal || {};
    const accred = workingData.accreditation || {};
    const nf = workingData.nominationForm || {};
    const setVal = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.value = val || "";
    };

    setVal("set-nom-headline", nom.headline);
    setVal("set-nom-window", nom.windowLabel);
    setVal("set-nom-start", nom.startDate);
    setVal("set-nom-end", nom.endDate);
    setVal("set-nom-bank", nom.bank);
    setVal("set-nom-account-num", nom.accountNumber);
    setVal("set-nom-account-name", nom.accountName);
    setVal("set-nom-sms", nom.smsPhone);
    setVal("set-nom-whatsapp", nom.whatsappPhone);
    setVal("set-nom-steps", Array.isArray(nom.steps) ? nom.steps.join("\n") : "");

    const accredOpenEl = document.getElementById("set-accred-open");
    if (accredOpenEl) accredOpenEl.checked = accred.isOpen !== false;
    setVal("set-accred-window", accred.windowLabel);
    setVal("set-accred-headline", accred.headline);
    setVal("set-accred-endpoint", accred.endpointUrl);
    setVal("set-accred-notice", accred.notice);
    setVal("set-accred-closed-msg", accred.closedMessage);

    const nfOpenEl = document.getElementById("set-nf-open");
    if (nfOpenEl) nfOpenEl.checked = nf.isOpen !== false;
    setVal("set-nf-window", nf.windowLabel);
    setVal("set-nf-headline", nf.headline);
    setVal("set-nf-endpoint", nf.endpointUrl);
    setVal("set-nf-notice", nf.notice);
    setVal("set-nf-closed-msg", nf.closedMessage);

    setVal("set-portal-title", portal.title);
    setVal("set-portal-eyebrow", portal.eyebrow);
    setVal("set-portal-assoc", portal.association);
    setVal("set-footer-motto", portal.footerMotto);
    setVal("set-portal-desc", portal.description);

    renderFeesEditor();
    renderSignoffEditor();
  }

  function bindSettingsEvents() {
    const map = [
      ["set-nom-headline", "nomination", "headline"],
      ["set-nom-window", "nomination", "windowLabel"],
      ["set-nom-start", "nomination", "startDate"],
      ["set-nom-end", "nomination", "endDate"],
      ["set-nom-bank", "nomination", "bank"],
      ["set-nom-account-num", "nomination", "accountNumber"],
      ["set-nom-account-name", "nomination", "accountName"],
      ["set-nom-sms", "nomination", "smsPhone"],
      ["set-nom-whatsapp", "nomination", "whatsappPhone"],
      ["set-accred-window", "accreditation", "windowLabel"],
      ["set-accred-headline", "accreditation", "headline"],
      ["set-accred-endpoint", "accreditation", "endpointUrl"],
      ["set-accred-notice", "accreditation", "notice"],
      ["set-accred-closed-msg", "accreditation", "closedMessage"],
      ["set-nf-window", "nominationForm", "windowLabel"],
      ["set-nf-headline", "nominationForm", "headline"],
      ["set-nf-endpoint", "nominationForm", "endpointUrl"],
      ["set-nf-notice", "nominationForm", "notice"],
      ["set-nf-closed-msg", "nominationForm", "closedMessage"],
      ["set-portal-title", "portal", "title"],
      ["set-portal-eyebrow", "portal", "eyebrow"],
      ["set-portal-assoc", "portal", "association"],
      ["set-footer-motto", "portal", "footerMotto"],
      ["set-portal-desc", "portal", "description"]
    ];

    map.forEach(function (entry) {
      const el = document.getElementById(entry[0]);
      if (!el) return;
      el.addEventListener("input", function () {
        workingData[entry[1]] = workingData[entry[1]] || {};
        workingData[entry[1]][entry[2]] = el.value;
        markDirty();
      });
    });

    const accredOpenEl = document.getElementById("set-accred-open");
    if (accredOpenEl) {
      accredOpenEl.addEventListener("change", function () {
        workingData.accreditation = workingData.accreditation || {};
        workingData.accreditation.isOpen = accredOpenEl.checked;
        markDirty();
        showToast(
          accredOpenEl.checked
            ? "Voter Accreditation set to OPEN."
            : "Voter Accreditation set to CLOSED."
        );
      });
    }

    const testSheetBtn = document.getElementById("btn-test-accred-sheet");
    const accredLog = document.getElementById("accred-test-log");
    if (testSheetBtn) {
      testSheetBtn.addEventListener("click", async function () {
        const url = (document.getElementById("set-accred-endpoint").value || "").trim();
        if (!url) {
          showToast("Paste your Google Apps Script Web App URL first.");
          return;
        }
        if (accredLog) {
          accredLog.hidden = false;
          accredLog.textContent = "Testing Google Sheet Web App connection...";
        }
        try {
          const res = await fetch(url, { method: "GET", redirect: "follow" });
          const text = await res.text();
          let json;
          try {
            json = JSON.parse(text);
          } catch (err) {
            throw new Error(
              "Response was not JSON. Make sure you deployed as Web app with 'Who has access: Anyone' and pasted the /exec URL."
            );
          }
          if (!json.ok) {
            throw new Error(json.error || "Web App returned an error.");
          }
          if (accredLog) {
            accredLog.textContent =
              "CONNECTED! Sheet tab: " +
              (json.sheetName || "Accredited Voters") +
              " | Accredited voters so far: " +
              String(json.totalAccredited || 0);
          }
          showToast("Google Sheet connected! (" + String(json.totalAccredited || 0) + " accredited)");
        } catch (err) {
          if (accredLog) {
            accredLog.textContent = "Connection failed: " + err.message;
          }
          showToast("Could not connect to Google Sheet Web App.");
        }
      });
    }

    const copyGsBtn = document.getElementById("btn-copy-apps-script");
    if (copyGsBtn) {
      copyGsBtn.addEventListener("click", async function () {
        try {
          const res = await fetch("google-apps-script/accreditation-sheet.gs", { cache: "no-store" });
          if (!res.ok) throw new Error("HTTP " + res.status);
          const code = await res.text();
          await navigator.clipboard.writeText(code);
          showToast("Google Apps Script copied! Paste it in Extensions -> Apps Script.");
        } catch (err) {
          showToast("Open google-apps-script/accreditation-sheet.gs in your repo to copy the script.");
        }
      });
    }

    const nfOpenEl = document.getElementById("set-nf-open");
    if (nfOpenEl) {
      nfOpenEl.addEventListener("change", function () {
        workingData.nominationForm = workingData.nominationForm || {};
        workingData.nominationForm.isOpen = nfOpenEl.checked;
        markDirty();
        showToast(
          nfOpenEl.checked
            ? "Online Nomination Form set to OPEN."
            : "Online Nomination Form set to CLOSED."
        );
      });
    }

    const testNfBtn = document.getElementById("btn-test-nf-sheet");
    const nfLog = document.getElementById("nf-test-log");
    if (testNfBtn) {
      testNfBtn.addEventListener("click", async function () {
        const url = (document.getElementById("set-nf-endpoint").value || "").trim();
        if (!url) {
          showToast("Paste your Nomination Google Apps Script Web App URL first.");
          return;
        }
        if (nfLog) {
          nfLog.hidden = false;
          nfLog.textContent = "Testing Nomination Google Sheet Web App connection...";
        }
        try {
          const res = await fetch(url, { method: "GET", redirect: "follow" });
          const text = await res.text();
          let json;
          try {
            json = JSON.parse(text);
          } catch (err) {
            throw new Error(
              "Response was not JSON. Make sure you deployed as Web app with 'Who has access: Anyone' and pasted the /exec URL."
            );
          }
          if (!json.ok) {
            throw new Error(json.error || "Web App returned an error.");
          }
          if (nfLog) {
            nfLog.textContent =
              "CONNECTED! Sheet tab: " +
              (json.sheetName || "Nomination Forms") +
              " | Nominations submitted so far: " +
              String(json.totalSubmissions || 0);
          }
          showToast("Nomination Sheet connected! (" + String(json.totalSubmissions || 0) + " submitted)");
        } catch (err) {
          if (nfLog) {
            nfLog.textContent = "Connection failed: " + err.message;
          }
          showToast("Could not connect to Nomination Google Sheet Web App.");
        }
      });
    }

    const copyNfBtn = document.getElementById("btn-copy-nf-script");
    if (copyNfBtn) {
      copyNfBtn.addEventListener("click", async function () {
        try {
          const res = await fetch("google-apps-script/nomination-sheet.gs", { cache: "no-store" });
          if (!res.ok) throw new Error("HTTP " + res.status);
          const code = await res.text();
          await navigator.clipboard.writeText(code);
          showToast("Nomination Apps Script copied! Paste it in Extensions -> Apps Script.");
        } catch (err) {
          showToast("Open google-apps-script/nomination-sheet.gs in your repo to copy the script.");
        }
      });
    }

    const stepsEl = document.getElementById("set-nom-steps");
    if (stepsEl) {
      stepsEl.addEventListener("input", function () {
        workingData.nomination.steps = stepsEl.value
          .split("\n")
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean);
        markDirty();
      });
    }

    const addFeeBtn = document.getElementById("btn-add-fee");
    const feesWrap = document.getElementById("admin-fees-list");
    if (addFeeBtn) {
      addFeeBtn.addEventListener("click", function () {
        workingData.nomination = workingData.nomination || {};
        if (!Array.isArray(workingData.nomination.fees)) {
          workingData.nomination.fees = [];
        }
        workingData.nomination.fees.push({ office: "", category: "Executive Council", amount: "₦" });
        markDirty();
        renderFeesEditor();
      });
    }
    if (feesWrap) {
      feesWrap.addEventListener("input", function (e) {
        const el = e.target.closest("[data-fee-field]");
        if (!el) return;
        const idx = Number(el.getAttribute("data-fee-idx"));
        if (!workingData.nomination.fees || !workingData.nomination.fees[idx]) return;
        workingData.nomination.fees[idx][el.getAttribute("data-fee-field")] = el.value;
        markDirty();
      });
      feesWrap.addEventListener("click", function (e) {
        const del = e.target.closest("[data-fee-del]");
        if (!del) return;
        const idx = Number(del.getAttribute("data-fee-del"));
        if (!workingData.nomination.fees) return;
        workingData.nomination.fees.splice(idx, 1);
        markDirty();
        renderFeesEditor();
      });
    }

    const addSoBtn = document.getElementById("btn-add-signoff");
    const soWrap = document.getElementById("admin-signoff-list");
    if (addSoBtn) {
      addSoBtn.addEventListener("click", function () {
        workingData.signoff.push({ name: "", role: "" });
        markDirty();
        renderSignoffEditor();
      });
    }
    if (soWrap) {
      soWrap.addEventListener("input", function (e) {
        const el = e.target.closest("[data-so-field]");
        if (!el) return;
        const idx = Number(el.getAttribute("data-so-idx"));
        workingData.signoff[idx][el.getAttribute("data-so-field")] = el.value;
        markDirty();
      });
      soWrap.addEventListener("click", function (e) {
        const del = e.target.closest("[data-so-del]");
        if (!del) return;
        workingData.signoff.splice(Number(del.getAttribute("data-so-del")), 1);
        markDirty();
        renderSignoffEditor();
      });
    }

    const passBtn = document.getElementById("btn-update-passcode");
    const passInput = document.getElementById("set-new-passcode");
    if (passBtn && passInput) {
      passBtn.addEventListener("click", async function () {
        const val = passInput.value.trim();
        if (val.length < 6) {
          showToast("Passcode must be at least 6 characters.");
          return;
        }
        workingData.portal.adminPasscodeHash = await Store.sha256Hex(val);
        passInput.value = "";
        markDirty();
        showToast("Admin passcode updated. Save/Publish to apply.");
      });
    }
  }

  /* ------------------------------------------------------------------------
     TAB 5: GitHub Live Publish (REST Contents API)
     ------------------------------------------------------------------------ */
  function loadGitHubConfig() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(GH_CONFIG_KEY) || "{}");
      if (saved.owner) document.getElementById("gh-owner").value = saved.owner;
      if (saved.repo) document.getElementById("gh-repo").value = saved.repo;
      if (saved.branch) document.getElementById("gh-branch").value = saved.branch;
      if (saved.token) document.getElementById("gh-token").value = saved.token;
    } catch (err) {
      // Ignore
    }
  }

  function getGitHubConfig() {
    return {
      owner: (document.getElementById("gh-owner").value || "").trim(),
      repo: (document.getElementById("gh-repo").value || "").trim(),
      branch: (document.getElementById("gh-branch").value || "main").trim(),
      token: (document.getElementById("gh-token").value || "").trim()
    };
  }

  function saveGitHubConfig() {
    const cfg = getGitHubConfig();
    try {
      window.localStorage.setItem(GH_CONFIG_KEY, JSON.stringify(cfg));
      showToast("GitHub settings saved in this browser.");
    } catch (err) {
      showToast("Could not save settings to localStorage.");
    }
  }

  function appendLog(line) {
    const logEl = document.getElementById("gh-publish-log");
    if (!logEl) return;
    logEl.hidden = false;
    logEl.textContent += (logEl.textContent ? "\n" : "") + line;
    logEl.scrollTop = logEl.scrollHeight;
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    bytes.forEach(function (b) {
      binary += String.fromCharCode(b);
    });
    return window.btoa(binary);
  }

  async function githubPutFile(cfg, repoPath, base64Content, commitMsg) {
    const apiBase =
      "https://api.github.com/repos/" +
      encodeURIComponent(cfg.owner) +
      "/" +
      encodeURIComponent(cfg.repo) +
      "/contents/" +
      repoPath;

    const headers = {
      Authorization: "Bearer " + cfg.token,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json"
    };

    // Fetch existing SHA if file already exists
    let sha = null;
    const getRes = await fetch(apiBase + "?ref=" + encodeURIComponent(cfg.branch), {
      headers: headers
    });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const body = {
      message: commitMsg,
      content: base64Content,
      branch: cfg.branch
    };
    if (sha) body.sha = sha;

    const putRes = await fetch(apiBase, {
      method: "PUT",
      headers: headers,
      body: JSON.stringify(body)
    });

    if (!putRes.ok) {
      const errBody = await putRes.text();
      throw new Error("GitHub PUT " + repoPath + " failed (" + putRes.status + "): " + errBody);
    }
    return putRes.json();
  }

  async function publishToGitHub() {
    const cfg = getGitHubConfig();
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      const tabBtn = document.querySelector('[data-admin-tab="publish"]');
      if (tabBtn) tabBtn.click();
      showToast("Enter your GitHub token in Tab 5 first.");
      return;
    }

    saveGitHubConfig();
    const logEl = document.getElementById("gh-publish-log");
    if (logEl) {
      logEl.hidden = false;
      logEl.textContent = "Starting live publish to " + cfg.owner + "/" + cfg.repo + " (" + cfg.branch + ")...";
    }

    try {
      // Extract any data: URLs (uploaded PDFs/images) into real repo files under assets/uploads/
      const dataToPublish = Store.deepClone(workingData);

      for (let i = 0; i < dataToPublish.candidates.length; i++) {
        const c = dataToPublish.candidates[i];
        const safeId = slugify(c.id || c.name);

        if (c.photo && c.photo.startsWith("data:")) {
          const base64 = c.photo.split(",")[1];
          const path = "assets/uploads/" + safeId + "-photo.jpg";
          appendLog("Uploading portrait: " + path + "...");
          await githubPutFile(cfg, path, base64, "Upload candidate photo: " + c.name);
          c.photo = path;
        }

        if (c.citation && c.citation.fileUrl && c.citation.fileUrl.startsWith("data:")) {
          const base64 = c.citation.fileUrl.split(",")[1];
          const ext = (c.citation.fileName || "citation.pdf").split(".").pop().toLowerCase() || "pdf";
          const path = "assets/uploads/" + safeId + "-citation." + ext;
          appendLog("Uploading citation file: " + path + "...");
          await githubPutFile(cfg, path, base64, "Upload candidate citation: " + c.name);
          c.citation.fileUrl = path;
        }

        if (c.manifestoFileUrl && c.manifestoFileUrl.startsWith("data:")) {
          const base64 = c.manifestoFileUrl.split(",")[1];
          const ext = (c.manifestoFileName || "manifesto.pdf").split(".").pop().toLowerCase() || "pdf";
          const path = "assets/uploads/" + safeId + "-manifesto." + ext;
          appendLog("Uploading manifesto file: " + path + "...");
          await githubPutFile(cfg, path, base64, "Upload candidate manifesto: " + c.name);
          c.manifestoFileUrl = path;
        }
      }

      workingData = dataToPublish;

      appendLog("Committing data/portal-data.json...");
      await githubPutFile(
        cfg,
        "data/portal-data.json",
        utf8ToBase64(buildPortalJsonString()),
        "Update EHSIEC portal data via Admin Console"
      );

      appendLog("Committing data/portal-data.js...");
      await githubPutFile(
        cfg,
        "data/portal-data.js",
        utf8ToBase64(buildPortalJsString()),
        "Sync EHSIEC fallback portal-data.js"
      );

      Store.clearDraft();
      dirty = false;
      updateStatusBadges();
      renderCandidatesList();
      appendLog("SUCCESS! Published live to GitHub. Netlify will deploy automatically in ~15 seconds.");
      showToast("Published live to GitHub! Netlify is deploying.");
    } catch (err) {
      appendLog("ERROR: " + err.message);
      showToast("Publish failed — check the publish log in Tab 5.");
    }
  }

  function bindPublishAndToolbarEvents() {
    const saveDraftBtn = document.getElementById("btn-save-draft");
    const downloadJsonBtn = document.getElementById("btn-download-json");
    const publishTopBtn = document.getElementById("btn-publish-github-top");
    const discardBtn = document.getElementById("btn-discard-draft");

    if (saveDraftBtn) saveDraftBtn.addEventListener("click", saveDraftNow);
    if (downloadJsonBtn) {
      downloadJsonBtn.addEventListener("click", function () {
        triggerDownload("portal-data.json", buildPortalJsonString(), "application/json");
        showToast("Downloaded portal-data.json");
      });
    }
    if (publishTopBtn) {
      publishTopBtn.addEventListener("click", function () {
        const cfg = getGitHubConfig();
        if (!cfg.token) {
          const tabBtn = document.querySelector('[data-admin-tab="publish"]');
          if (tabBtn) tabBtn.click();
          showToast("Configure your GitHub token below to publish live.");
        } else {
          publishToGitHub();
        }
      });
    }
    if (discardBtn) {
      discardBtn.addEventListener("click", async function () {
        if (!window.confirm("Discard all local draft changes and reload published data?")) return;
        Store.clearDraft();
        workingData = await Store.fetchPublishedData();
        dirty = false;
        renderAllTabs();
        showToast("Draft discarded. Reloaded published data.");
      });
    }

    const ghSaveBtn = document.getElementById("btn-gh-save-settings");
    const ghTestBtn = document.getElementById("btn-gh-test");
    const ghPubBtn = document.getElementById("btn-gh-publish-now");
    const expJson2 = document.getElementById("btn-export-json-2");
    const expJs2 = document.getElementById("btn-export-js-2");

    if (ghSaveBtn) ghSaveBtn.addEventListener("click", saveGitHubConfig);
    if (ghPubBtn) ghPubBtn.addEventListener("click", publishToGitHub);
    if (expJson2) {
      expJson2.addEventListener("click", function () {
        triggerDownload("portal-data.json", buildPortalJsonString(), "application/json");
        showToast("Downloaded portal-data.json");
      });
    }
    if (expJs2) {
      expJs2.addEventListener("click", function () {
        triggerDownload("portal-data.js", buildPortalJsString(), "application/javascript");
        showToast("Downloaded portal-data.js");
      });
    }

    if (ghTestBtn) {
      ghTestBtn.addEventListener("click", async function () {
        const cfg = getGitHubConfig();
        if (!cfg.owner || !cfg.repo || !cfg.token) {
          showToast("Enter owner, repository name, and token first.");
          return;
        }
        const logEl = document.getElementById("gh-publish-log");
        if (logEl) {
          logEl.hidden = false;
          logEl.textContent = "Testing access to " + cfg.owner + "/" + cfg.repo + "...";
        }
        try {
          const res = await fetch(
            "https://api.github.com/repos/" +
              encodeURIComponent(cfg.owner) +
              "/" +
              encodeURIComponent(cfg.repo),
            {
              headers: {
                Authorization: "Bearer " + cfg.token,
                Accept: "application/vnd.github+json"
              }
            }
          );
          if (!res.ok) throw new Error("HTTP " + res.status);
          const repo = await res.json();
          const canPush = repo.permissions && repo.permissions.push;
          appendLog(
            "Connected to " +
              repo.full_name +
              " (Default branch: " +
              repo.default_branch +
              ", Write access: " +
              (canPush ? "YES" : "Check token Contents permission") +
              ")"
          );
          showToast("GitHub repository connection verified!");
        } catch (err) {
          appendLog("Connection failed: " + err.message);
          showToast("GitHub connection failed. Check token & repo name.");
        }
      });
    }
  }

  function renderAllTabs() {
    renderScreeningTab();
    renderCandidatesList();
    renderTimetableTab();
    renderSettingsTab();
    updateStatusBadges();
  }

  /* ------------------------------------------------------------------------
     Passcode Gate & Bootstrap
     ------------------------------------------------------------------------ */
  function unlockWorkspace() {
    document.getElementById("admin-gate").hidden = true;
    document.getElementById("admin-workspace").hidden = false;
    document.getElementById("admin-logout-btn").hidden = false;
    loadGitHubConfig();
    renderAllTabs();
  }

  document.addEventListener("DOMContentLoaded", async function () {
    const loaded = await Store.loadPortalData({ showDraftBanner: false });
    workingData = Store.deepClone(loaded.data);

    initTabs();
    bindScreeningEvents();
    bindCandidateEvents();
    bindTimetableEvents();
    bindSettingsEvents();
    bindPublishAndToolbarEvents();

    const logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        window.sessionStorage.removeItem(SESSION_AUTH_KEY);
        window.location.reload();
      });
    }

    if (window.sessionStorage.getItem(SESSION_AUTH_KEY) === "true") {
      unlockWorkspace();
      return;
    }

    const loginForm = document.getElementById("admin-login-form");
    const passInput = document.getElementById("admin-passcode-input");
    const errEl = document.getElementById("admin-login-error");

    if (loginForm && passInput) {
      loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        const enteredHash = await Store.sha256Hex(passInput.value.trim());
        const expectedHash =
          (workingData.portal && workingData.portal.adminPasscodeHash) || DEFAULT_PASSCODE_HASH;

        if (enteredHash === expectedHash) {
          window.sessionStorage.setItem(SESSION_AUTH_KEY, "true");
          if (errEl) errEl.hidden = true;
          unlockWorkspace();
        } else {
          if (errEl) errEl.hidden = false;
          passInput.select();
        }
      });
    }
  });
})();
