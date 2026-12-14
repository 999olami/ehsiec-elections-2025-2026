/**
 * EHSIEC — EHSA-UI 2025/2026 General Elections Portal
 * Main Portal Script powered by EHSIECStore (data/portal-data.json)
 */

(function () {
  "use strict";

  const Store = window.EHSIECStore;
  const escapeHtml = Store.escapeHtml;

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2800);
  }

  /* ------------------------------------------------------------------------
     Sticky Header & Active Section Highlighting
     ------------------------------------------------------------------------ */
  function initNavigation() {
    Store.initSharedHeaderNav();

    const sections = ["nomination-form", "candidates", "timetable", "guidelines"]
      .map(function (id) {
        return document.getElementById(id);
      })
      .filter(Boolean);

    const navLinks = document.querySelectorAll("[data-nav-target]");
    if ("IntersectionObserver" in window && sections.length > 0) {
      const observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            const activeId = entry.target.id;
            navLinks.forEach(function (link) {
              link.classList.toggle(
                "is-active",
                link.getAttribute("data-nav-target") === activeId
              );
            });
          });
        },
        { rootMargin: "-25% 0px -60% 0px", threshold: 0 }
      );

      sections.forEach(function (section) {
        observer.observe(section);
      });
    }
  }

  /* ------------------------------------------------------------------------
     Render Hero, Nomination Details, Timetable & Footer from Portal Data
     ------------------------------------------------------------------------ */
  function renderPortalOverview(data) {
    const portal = data.portal || {};
    const setText = function (id, val) {
      const el = document.getElementById(id);
      if (el && val) el.textContent = val;
    };

    setText("hero-eyebrow", portal.eyebrow);
    setText("hero-assoc", portal.association);
    setText("portal-heading", portal.title);
    setText("hero-desc", portal.description);

    // At-a-Glance Hero Facts synced from Timetable & Screening settings
    const factsEl = document.getElementById("hero-fact-list");
    if (factsEl) {
      const timetable = Array.isArray(data.timetable) ? data.timetable : [];
      const findDate = function (id, fallback) {
        const hit = timetable.find(function (t) {
          return t.id === id;
        });
        return hit ? hit.dateLabel : fallback;
      };
      const threshold = Store.getPassThreshold(data);
      const nomWindow =
        (data.nomination && data.nomination.windowLabel) ||
        findDate("form-sales", "Dec 9 – 23, 2026");

      factsEl.innerHTML =
        '<div class="hero-fact"><dt>Nomination Forms &amp; Accreditation</dt><dd>' +
        escapeHtml(nomWindow) +
        "</dd></div>" +
        '<div class="hero-fact"><dt>Screening of Aspirants</dt><dd>' +
        escapeHtml(findDate("screening", (data.screening && data.screening.screeningDateLabel) || "December 28, 2026")) +
        "</dd></div>" +
        '<div class="hero-fact"><dt>Manifesto Presentation Day</dt><dd>' +
        escapeHtml(findDate("manifesto-day", "December 29, 2026")) +
        "</dd></div>" +
        '<div class="hero-fact"><dt>Election Day &amp; Counting</dt><dd>' +
        escapeHtml(findDate("election-day", "December 30, 2026")) +
        "</dd></div>" +
        '<div class="hero-fact"><dt>Screening Pass Threshold</dt><dd>Above ' +
        escapeHtml(String(threshold - 1)) +
        "% (" +
        escapeHtml(String(threshold)) +
        "%+)</dd></div>";
    }
  }

  function renderNominationSection(data) {
    const nom = data.nomination || {};
    const setText = function (id, val) {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.textContent = val;
    };

    if (nom.headline) setText("nomination-headline", nom.headline);
    if (nom.windowLabel) {
      setText(
        "nomination-window-sub",
        "Sales Window: " + nom.windowLabel + " · Verify eligibility before payment"
      );
    }
    if (nom.bank) setText("payment-bank-text", nom.bank);
    if (nom.accountNumber) {
      setText("account-number-text", nom.accountNumber);
      const copyBtn = document.getElementById("copy-account-btn");
      if (copyBtn) {
        copyBtn.setAttribute("data-copy", nom.accountNumber);
        copyBtn.setAttribute(
          "aria-label",
          "Copy " + (nom.bank || "official") + " account number " + nom.accountNumber
        );
      }
    }
    if (nom.accountName) setText("payment-name-text", nom.accountName);

    const status = Store.getNominationWindowStatus(nom);
    const badge = document.getElementById("nomination-status-badge");
    if (badge) {
      badge.textContent = status.label;
      badge.className = "badge " + status.badgeClass;
    }

    const stepsList = document.getElementById("nomination-steps-list");
    if (stepsList && Array.isArray(nom.steps) && nom.steps.length > 0) {
      stepsList.innerHTML = nom.steps
        .map(function (step, idx) {
          return (
            '<li class="howto-step">' +
            '  <span class="step-num" aria-hidden="true">' + (idx + 1) + "</span>" +
            '  <span class="step-text">' + escapeHtml(step) + "</span>" +
            "</li>"
          );
        })
        .join("");
    }

    const waLink = document.getElementById("whatsapp-proof-link");
    if (waLink && nom.whatsappPhone) {
      waLink.href =
        "https://wa.me/" +
        encodeURIComponent(nom.whatsappPhone) +
        "?text=Hello%20EHSIEC%2C%20I%20am%20sending%20my%20proof%20of%20payment%20for%20the%20EHSA-UI%202025%2F2026%20Nomination%20Form.";
    }

    const smsLink = document.getElementById("sms-proof-link");
    if (smsLink && nom.smsPhone) {
      smsLink.href = "sms:" + nom.smsPhone;
      smsLink.textContent = "Send SMS (" + nom.smsPhone + ")";
    }

    const feesSection = document.getElementById("nomination-fees-section");
    const feesGrid = document.getElementById("nomination-fees-grid");
    if (feesSection && feesGrid) {
      const fees = Array.isArray(nom.fees) ? nom.fees : [];
      if (fees.length === 0) {
        feesSection.hidden = true;
      } else {
        feesSection.hidden = false;
        feesGrid.innerHTML = fees
          .map(function (fee) {
            return (
              '<div class="fee-item">' +
              '  <div class="fee-item-info">' +
              '    <span class="fee-office">' + escapeHtml(fee.office || "Office") + "</span>" +
              (fee.category
                ? '    <span class="fee-category">' + escapeHtml(fee.category) + "</span>"
                : "") +
              "  </div>" +
              '  <span class="fee-price">' + escapeHtml(fee.amount || "") + "</span>" +
              "</div>"
            );
          })
          .join("");
      }
    }
  }

  function renderTimetable(data) {
    const noticeEl = document.getElementById("timetable-notice-text");
    if (noticeEl && data.timetableNotice) {
      noticeEl.innerHTML =
        "<strong>Official Schedule Notice:</strong> " + escapeHtml(data.timetableNotice);
    }

    const listEl = document.getElementById("timetable-list");
    if (!listEl || !Array.isArray(data.timetable)) return;

    listEl.innerHTML = data.timetable
      .map(function (item, idx) {
        const status = Store.getTimetableStatus(item);
        const classes = ["timeline-item"];
        if (status.key === "ongoing") classes.push("is-ongoing");
        if (status.key === "completed") classes.push("is-completed");
        if (item.highlight) classes.push("is-highlight");

        return (
          '<li class="' + classes.join(" ") + '">' +
          '  <span class="timeline-node" aria-hidden="true">' + (idx + 1) + "</span>" +
          '  <div class="timeline-card">' +
          '    <div class="timeline-card-top">' +
          '      <span class="timeline-date">' + escapeHtml(item.dateLabel) + "</span>" +
          '      <span class="badge ' + status.badgeClass + '">' + escapeHtml(status.label) + "</span>" +
          "    </div>" +
          '    <h3 class="timeline-title">' + escapeHtml(item.title) + "</h3>" +
          '    <p class="timeline-desc">' + escapeHtml(item.description) + "</p>" +
          "  </div>" +
          "</li>"
        );
      })
      .join("");
  }

  /* ------------------------------------------------------------------------
     One-Tap Copy Account Number
     ------------------------------------------------------------------------ */
  function initCopyAccount() {
    const btn = document.getElementById("copy-account-btn");
    const label = document.getElementById("copy-btn-label");
    if (!btn || !label) return;

    let resetTimer = null;

    function markCopied(acct) {
      btn.classList.add("is-copied");
      label.textContent = "Copied!";
      showToast("Account number " + acct + " copied to clipboard");
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(function () {
        btn.classList.remove("is-copied");
        label.textContent = "Copy Account Number";
      }, 2400);
    }

    function fallbackCopy(text) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        markCopied(text);
      } catch (err) {
        showToast("Please copy manually: " + text);
      }
      document.body.removeChild(textarea);
    }

    btn.addEventListener("click", function () {
      const accountNumber = btn.getAttribute("data-copy") || "8033229158";
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard
          .writeText(accountNumber)
          .then(function () {
            markCopied(accountNumber);
          })
          .catch(function () {
            fallbackCopy(accountNumber);
          });
      } else {
        fallbackCopy(accountNumber);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Candidates & Manifestos Directory + Post-Screening Gating + Modal
     ------------------------------------------------------------------------ */
  function initCandidatesDirectory(data) {
    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const resultsPublished = Boolean(data.screening && data.screening.resultsPublished);
    const screeningDate =
      (data.screening && data.screening.screeningDateLabel) || "December 28, 2026";
    const threshold = Store.getPassThreshold(data);

    const grid = document.getElementById("candidates-grid");
    const emptyState = document.getElementById("candidates-empty");
    const resultsCount = document.getElementById("candidate-results-count");
    const searchInput = document.getElementById("candidate-search");
    const clearSearchBtn = document.getElementById("clear-candidate-search");
    const portfolioSelect = document.getElementById("portfolio-filter");
    const resetBtn = document.getElementById("reset-candidate-filters");
    const emptyResetBtn = document.getElementById("empty-reset-candidates");
    const gateNotice = document.getElementById("screening-gate-notice");
    const gateNoticeText = document.getElementById("screening-gate-notice-text");
    const tabButtons = Array.from(document.querySelectorAll(".category-tabs .tab-btn"));

    if (!grid) return;

    // Update Screening Gate Notice Banner
    if (gateNotice && gateNoticeText) {
      if (resultsPublished) {
        gateNotice.classList.add("notice-banner--green");
        gateNoticeText.innerHTML =
          "<strong>Screening Results Published:</strong> Candidate manifestos are now unlocked for aspirants who obtained <strong>" +
          escapeHtml(String(threshold)) +
          "% and above</strong> during EHSIEC Screening. " +
          '<a href="screening.html" style="text-decoration: underline; font-weight: 700;">View Full General Screening Scores Sheet</a>.';
      } else {
        gateNotice.classList.remove("notice-banner--green");
        gateNoticeText.innerHTML =
          "<strong>Manifestos Available After Screening:</strong> Official candidate manifestos remain locked until EHSIEC publishes screening results (" +
          escapeHtml(screeningDate) +
          ") for aspirants scoring <strong>" +
          escapeHtml(String(threshold)) +
          "% and above</strong>. Citations and individual screening score pages can be viewed under each candidate.";
      }
    }

    const state = {
      category: "All",
      portfolioOrLevel: "All",
      query: ""
    };

    const countAll = document.getElementById("count-all");
    const countExec = document.getElementById("count-executive");
    const countLeg = document.getElementById("count-legislative");

    if (countAll) countAll.textContent = String(candidates.length);
    if (countExec) {
      countExec.textContent = String(
        candidates.filter(function (c) {
          return c.category === "Executive Council";
        }).length
      );
    }
    if (countLeg) {
      countLeg.textContent = String(
        candidates.filter(function (c) {
          return c.category === "Legislative Council (EHSA-RC)";
        }).length
      );
    }

    function populatePortfolioFilter() {
      if (!portfolioSelect) return;

      const scoped =
        state.category === "All"
          ? candidates
          : candidates.filter(function (c) {
              return c.category === state.category;
            });

      const portfolios = Array.from(
        new Set(
          scoped
            .map(function (c) {
              return c.portfolio;
            })
            .filter(Boolean)
        )
      );

      const levels = Array.from(
        new Set(
          scoped
            .map(function (c) {
              return c.level;
            })
            .filter(Boolean)
        )
      ).sort();

      const previous = state.portfolioOrLevel;
      let html = '<option value="All">All Portfolios &amp; Levels</option>';

      if (portfolios.length > 0) {
        html += '<optgroup label="Filter by Portfolio">';
        portfolios.forEach(function (p) {
          html +=
            '<option value="portfolio:' +
            escapeHtml(p) +
            '">' +
            escapeHtml(p) +
            "</option>";
        });
        html += "</optgroup>";
      }

      if (levels.length > 0) {
        html += '<optgroup label="Filter by Academic Level">';
        levels.forEach(function (lvl) {
          html +=
            '<option value="level:' +
            escapeHtml(lvl) +
            '">' +
            escapeHtml(lvl) +
            "</option>";
        });
        html += "</optgroup>";
      }

      portfolioSelect.innerHTML = html;

      const optionExists = Array.from(portfolioSelect.options).some(function (opt) {
        return opt.value === previous;
      });
      if (optionExists) {
        portfolioSelect.value = previous;
      } else {
        state.portfolioOrLevel = "All";
        portfolioSelect.value = "All";
      }
    }

    function filterCandidates() {
      const q = state.query.trim().toLowerCase();

      return candidates.filter(function (c) {
        if (state.category !== "All" && c.category !== state.category) {
          return false;
        }

        if (state.portfolioOrLevel !== "All") {
          if (state.portfolioOrLevel.startsWith("portfolio:")) {
            const targetP = state.portfolioOrLevel.slice("portfolio:".length);
            if (c.portfolio !== targetP) return false;
          } else if (state.portfolioOrLevel.startsWith("level:")) {
            const targetL = state.portfolioOrLevel.slice("level:".length);
            if (c.level !== targetL) return false;
          }
        }

        if (q) {
          const unlocked = Store.isManifestoUnlocked(c, data);
          const manifestoText = unlocked
            ? (c.manifestoPoints || [])
                .map(function (pt) {
                  return (pt.title || "") + " " + (pt.detail || "");
                })
                .join(" ") +
              " " +
              (c.manifestoSummary || "") +
              " " +
              (c.visionStatement || "")
            : "";

          const haystack = [
            c.name,
            c.portfolio,
            c.category,
            c.level,
            c.serviceLevel,
            c.constituency,
            c.tagline,
            c.bio,
            c.citation && c.citation.text,
            manifestoText
          ]
            .join(" ")
            .toLowerCase();

          if (!haystack.includes(q)) return false;
        }

        return true;
      });
    }

    function renderCandidates() {
      const filtered = filterCandidates();
      const hasActiveFilters =
        state.category !== "All" ||
        state.portfolioOrLevel !== "All" ||
        state.query.trim() !== "";

      if (resetBtn) resetBtn.hidden = !hasActiveFilters;
      if (clearSearchBtn) clearSearchBtn.hidden = state.query.length === 0;

      if (resultsCount) {
        const noun = candidates.length === 1 ? "candidate" : "candidates";
        resultsCount.textContent =
          "Showing " + filtered.length + " of " + candidates.length + " " + noun;
      }

      if (filtered.length === 0) {
        grid.innerHTML = "";
        if (emptyState) emptyState.hidden = false;
        return;
      }

      if (emptyState) emptyState.hidden = true;

      grid.innerHTML = filtered
        .map(function (c) {
          const outcome = Store.getCandidateScreeningOutcome(c, data);
          const unlocked = Store.isManifestoUnlocked(c, data);
          const profileUrl = "candidate.html?id=" + encodeURIComponent(c.id);

          const topBadge = c.isSample
            ? '<span class="badge badge--sample">Sample Entry — Update After Screening</span>'
            : '<span class="badge ' + outcome.badgeClass + '">' + escapeHtml(outcome.label) + "</span>";

          const pressOutcome = Store.getPressScreeningOutcome(c, data);
          const scoreDisplay =
            outcome.publishedScore !== null
              ? outcome.publishedScore + "%"
              : "Pending Screening";
          const pressRowMarkup = pressOutcome.applicable
            ? '<div class="candidate-card-score-strip" style="margin-top: -0.45rem;">' +
              '  <span class="candidate-card-score-label">Press Screening (Exec)</span>' +
              '  <span class="candidate-card-score-val">' +
              escapeHtml(
                pressOutcome.publishedScore !== null
                  ? pressOutcome.publishedScore + "%"
                  : pressOutcome.state === "completed"
                  ? "Cleared"
                  : "Pending (TBA)"
              ) +
              "</span>" +
              "</div>"
            : "";

          const summaryMarkup = unlocked
            ? '<p class="candidate-summary">' + escapeHtml(c.manifestoSummary) + "</p>"
            : '<p class="candidate-summary">Manifesto will be published after EHSIEC Screening (' +
              escapeHtml(screeningDate) +
              ") for cleared aspirants scoring " +
              escapeHtml(String(threshold)) +
              "% and above.</p>";

          const manifestoBtnMarkup = unlocked
            ? '<button type="button" class="btn btn-primary btn-sm" data-open-manifesto="' +
              escapeHtml(c.id) +
              '">Read Full Manifesto</button>'
            : '<button type="button" class="btn btn-locked btn-sm" data-open-manifesto="' +
              escapeHtml(c.id) +
              '">Manifesto Locked (After Screening)</button>';

          return (
            '<article class="candidate-card">' +
            '  <div class="candidate-card-top">' +
            topBadge +
            "  </div>" +
            '  <div class="candidate-identity">' +
            '    <div class="candidate-avatar" aria-hidden="true">' + Store.renderAvatarMarkup(c) + "</div>" +
            "    <div>" +
            '      <h3 class="candidate-name">' + escapeHtml(c.name) + "</h3>" +
            '      <p class="candidate-portfolio">' + escapeHtml(c.portfolio) + "</p>" +
            "    </div>" +
            "  </div>" +
            '  <div class="candidate-meta">' +
            '    <span class="meta-pill">' + escapeHtml(c.category) + "</span>" +
            '    <span class="meta-pill">' +
            escapeHtml(c.level) +
            (c.serviceLevel ? " · " + escapeHtml(c.serviceLevel) : "") +
            "</span>" +
            "  </div>" +
            '  <div class="candidate-card-score-strip">' +
            '    <span class="candidate-card-score-label">EHSIEC Screening</span>' +
            '    <span class="candidate-card-score-val">' + escapeHtml(scoreDisplay) + "</span>" +
            "  </div>" +
            pressRowMarkup +
            (c.tagline
              ? '  <p class="candidate-tagline">&ldquo;' + escapeHtml(c.tagline) + "&rdquo;</p>"
              : "") +
            summaryMarkup +
            '  <div class="candidate-card-actions">' +
            manifestoBtnMarkup +
            '    <a href="' +
            profileUrl +
            '" class="btn btn-secondary btn-sm">Screening Score &amp; Citation &rarr;</a>' +
            "  </div>" +
            "</article>"
          );
        })
        .join("");
    }

    function resetAllFilters() {
      state.category = "All";
      state.portfolioOrLevel = "All";
      state.query = "";
      if (searchInput) searchInput.value = "";

      tabButtons.forEach(function (btn) {
        const isAll = btn.getAttribute("data-category") === "All";
        btn.classList.toggle("is-active", isAll);
        btn.setAttribute("aria-selected", String(isAll));
      });

      populatePortfolioFilter();
      renderCandidates();
    }

    tabButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.category = btn.getAttribute("data-category") || "All";
        tabButtons.forEach(function (t) {
          const active = t === btn;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", String(active));
        });
        populatePortfolioFilter();
        renderCandidates();
      });
    });

    if (portfolioSelect) {
      portfolioSelect.addEventListener("change", function () {
        state.portfolioOrLevel = portfolioSelect.value;
        renderCandidates();
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.query = searchInput.value;
        renderCandidates();
      });
    }

    if (clearSearchBtn && searchInput) {
      clearSearchBtn.addEventListener("click", function () {
        searchInput.value = "";
        state.query = "";
        renderCandidates();
        searchInput.focus();
      });
    }

    if (resetBtn) resetBtn.addEventListener("click", resetAllFilters);
    if (emptyResetBtn) emptyResetBtn.addEventListener("click", resetAllFilters);

    // Manifesto Modal Logic
    const modal = document.getElementById("manifesto-modal");
    const modalAvatar = document.getElementById("modal-avatar");
    const modalName = document.getElementById("modal-candidate-name");
    const modalPortfolio = document.getElementById("modal-candidate-portfolio");
    const modalBody = document.getElementById("modal-body-content");
    const modalCloseBtn = document.getElementById("modal-close-btn");
    const modalDoneBtn = document.getElementById("modal-done-btn");
    let lastFocusedElement = null;

    function openManifestoModal(candidateId) {
      const candidate = candidates.find(function (c) {
        return c.id === candidateId;
      });
      if (!candidate || !modal) return;

      lastFocusedElement = document.activeElement;

      if (modalAvatar) modalAvatar.innerHTML = Store.renderAvatarMarkup(candidate);
      if (modalName) modalName.textContent = candidate.name;
      if (modalPortfolio) modalPortfolio.textContent = candidate.portfolio;

      const outcome = Store.getCandidateScreeningOutcome(candidate, data);
      const unlocked = Store.isManifestoUnlocked(candidate, data);
      const profileUrl = "candidate.html?id=" + encodeURIComponent(candidate.id);

      const badgesMarkup =
        '<div class="modal-badges">' +
        (candidate.isSample
          ? '<span class="badge badge--sample">Sample Entry — Update After Screening</span>'
          : "") +
        '<span class="badge ' + outcome.badgeClass + '">' + escapeHtml(outcome.label) + "</span>" +
        '<span class="badge badge--category">' + escapeHtml(candidate.category) + "</span>" +
        '<span class="badge badge--category">' +
        escapeHtml(candidate.level) +
        (candidate.serviceLevel ? " · " + escapeHtml(candidate.serviceLevel) : "") +
        "</span>" +
        "</div>";

      if (!unlocked) {
        const lockReason = !resultsPublished
          ? "Candidate manifestos are published by EHSIEC strictly after the Screening of Aspirants (" +
            screeningDate +
            "). Once screening results are released, manifestos will unlock for all qualified aspirants scoring " +
            threshold +
            "% and above."
          : outcome.state === "disqualified"
          ? "This aspirant did not attain the mandatory " +
            threshold +
            "% EHSIEC screening qualification threshold, so their manifesto is not published on the ballot directory."
          : "This aspirant's screening score has not been finalized yet. Their manifesto will unlock once EHSIEC records a qualifying score (" +
            threshold +
            "% and above).";

        if (modalBody) {
          modalBody.innerHTML =
            badgesMarkup +
            '<div class="lock-panel">' +
            '  <div class="lock-panel-icon" aria-hidden="true">' +
            '    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>' +
            "  </div>" +
            "  <h3>Manifesto Available After Screening</h3>" +
            "  <p>" + escapeHtml(lockReason) + "</p>" +
            '  <div style="margin-top: 1.1rem; display: flex; flex-wrap: wrap; justify-content: center; gap: 0.6rem;">' +
            '    <a href="' + profileUrl + '" class="btn btn-primary btn-sm">View Screening Score &amp; Citation</a>' +
            '    <a href="screening.html" class="btn btn-secondary btn-sm">General Screening Scores</a>' +
            "  </div>" +
            "</div>";
        }
      } else {
        const pointsMarkup = (candidate.manifestoPoints || [])
          .map(function (pt, idx) {
            return (
              '<li class="manifesto-point">' +
              "  <h4>" + (idx + 1) + ". " + escapeHtml(pt.title) + "</h4>" +
              "  <p>" + escapeHtml(pt.detail) + "</p>" +
              "</li>"
            );
          })
          .join("");

        const docLinkMarkup =
          candidate.manifestoFileUrl
            ? '<div class="doc-attachment">' +
              '  <div class="doc-attachment-meta"><strong>Uploaded Manifesto Document:</strong> ' +
              escapeHtml(candidate.manifestoFileName || "Manifesto Document") +
              "</div>" +
              '  <a href="' +
              escapeHtml(candidate.manifestoFileUrl) +
              '" target="_blank" rel="noopener noreferrer" download="' +
              escapeHtml(candidate.manifestoFileName || "manifesto") +
              '" class="btn btn-emerald btn-sm">Download / View File</a>' +
              "</div>"
            : "";

        if (modalBody) {
          modalBody.innerHTML =
            badgesMarkup +
            (candidate.visionStatement
              ? '<blockquote class="modal-vision">&ldquo;' + escapeHtml(candidate.visionStatement) + "&rdquo;</blockquote>"
              : "") +
            (candidate.bio
              ? '<div><h3 class="modal-section-label">Aspirant Profile</h3><p class="modal-bio">' +
                escapeHtml(candidate.bio) +
                "</p></div>"
              : "") +
            '<div><h3 class="modal-section-label">Key Manifesto Agenda</h3><ol class="manifesto-points">' +
            pointsMarkup +
            "</ol>" +
            docLinkMarkup +
            "</div>" +
            '<div><a href="' +
            profileUrl +
            '" class="btn btn-secondary btn-sm">Open Full Screening Score &amp; Citation Page &rarr;</a></div>';
        }
      }

      modal.classList.add("is-open");
      modal.setAttribute("aria-hidden", "false");
      document.body.classList.add("modal-open");
      if (modalCloseBtn) modalCloseBtn.focus();
    }

    function closeManifestoModal() {
      if (!modal || !modal.classList.contains("is-open")) return;
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("modal-open");
      if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
        lastFocusedElement.focus();
      }
    }

    grid.addEventListener("click", function (event) {
      const btn = event.target.closest("[data-open-manifesto]");
      if (!btn) return;
      openManifestoModal(btn.getAttribute("data-open-manifesto"));
    });

    if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeManifestoModal);
    if (modalDoneBtn) modalDoneBtn.addEventListener("click", closeManifestoModal);
    if (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) closeManifestoModal();
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && modal && modal.classList.contains("is-open")) {
        closeManifestoModal();
      }
    });

    populatePortfolioFilter();
    renderCandidates();
  }

  /* ------------------------------------------------------------------------
     Official Electoral Guidelines: Accordions & Keyword Search
     ------------------------------------------------------------------------ */
  function initGuidelines() {
    const container = document.getElementById("guidelines-accordion");
    const searchInput = document.getElementById("guideline-search");
    const clearBtn = document.getElementById("clear-guideline-search");
    const toggleAllBtn = document.getElementById("toggle-all-accordions");
    const matchCount = document.getElementById("guidelines-match-count");
    const emptyState = document.getElementById("guidelines-empty");
    const emptyResetBtn = document.getElementById("empty-reset-guidelines");

    if (!container) return;

    const items = Array.from(container.querySelectorAll("[data-guideline-item]"));

    items.forEach(function (item) {
      const panel = item.querySelector(".accordion-panel");
      if (panel) panel.dataset.originalHtml = panel.innerHTML;
    });

    function setItemOpen(item, open) {
      const trigger = item.querySelector(".accordion-trigger");
      const panel = item.querySelector(".accordion-panel");
      if (!trigger || !panel) return;
      item.classList.toggle("is-open", open);
      trigger.setAttribute("aria-expanded", String(open));
      panel.hidden = !open;
    }

    function updateToggleAllLabel() {
      if (!toggleAllBtn) return;
      const visibleItems = items.filter(function (it) {
        return !it.hidden;
      });
      const allOpen =
        visibleItems.length > 0 &&
        visibleItems.every(function (it) {
          return it.classList.contains("is-open");
        });
      toggleAllBtn.setAttribute("data-expanded", String(allOpen));
      toggleAllBtn.textContent = allOpen ? "Collapse All Sections" : "Expand All Sections";
    }

    function highlightTextNodes(rootElement, query) {
      if (!query) return;
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp("(" + escaped + ")", "gi");
      const walker = document.createTreeWalker(rootElement, NodeFilter.SHOW_TEXT, null);
      const textNodes = [];
      let current;
      while ((current = walker.nextNode())) {
        if (current.nodeValue && regex.test(current.nodeValue)) {
          textNodes.push(current);
        }
        regex.lastIndex = 0;
      }

      textNodes.forEach(function (node) {
        const frag = document.createDocumentFragment();
        const parts = node.nodeValue.split(regex);
        parts.forEach(function (part) {
          if (!part) return;
          if (part.toLowerCase() === query.toLowerCase()) {
            const mark = document.createElement("mark");
            mark.className = "search-hit";
            mark.textContent = part;
            frag.appendChild(mark);
          } else {
            frag.appendChild(document.createTextNode(part));
          }
        });
        if (node.parentNode) {
          node.parentNode.replaceChild(frag, node);
        }
      });
    }

    function applyGuidelineSearch() {
      const rawQuery = searchInput ? searchInput.value.trim() : "";
      const query = rawQuery.toLowerCase();

      if (clearBtn) clearBtn.hidden = rawQuery.length === 0;

      let visibleCount = 0;

      items.forEach(function (item, index) {
        const panel = item.querySelector(".accordion-panel");
        const titleEl = item.querySelector(".accordion-title");

        if (panel && panel.dataset.originalHtml !== undefined) {
          panel.innerHTML = panel.dataset.originalHtml;
        }

        if (!query) {
          item.hidden = false;
          visibleCount += 1;
          setItemOpen(item, index === 0);
          return;
        }

        const combinedText = (
          (titleEl ? titleEl.textContent : "") +
          " " +
          (panel ? panel.textContent : "")
        ).toLowerCase();

        if (combinedText.includes(query)) {
          item.hidden = false;
          visibleCount += 1;
          setItemOpen(item, true);
          if (panel) highlightTextNodes(panel, rawQuery);
        } else {
          item.hidden = true;
          setItemOpen(item, false);
        }
      });

      if (matchCount) {
        if (!query) {
          matchCount.textContent = "Showing all " + items.length + " guideline sections";
        } else {
          const noun = visibleCount === 1 ? "section" : "sections";
          matchCount.textContent =
            "Found " + visibleCount + " matching " + noun + ' for "' + rawQuery + '"';
        }
      }

      if (emptyState) emptyState.hidden = visibleCount > 0;
      updateToggleAllLabel();
    }

    items.forEach(function (item) {
      const trigger = item.querySelector(".accordion-trigger");
      if (!trigger) return;
      trigger.addEventListener("click", function () {
        const currentlyOpen = item.classList.contains("is-open");
        setItemOpen(item, !currentlyOpen);
        updateToggleAllLabel();
      });
    });

    if (toggleAllBtn) {
      toggleAllBtn.addEventListener("click", function () {
        const currentlyAllExpanded = toggleAllBtn.getAttribute("data-expanded") === "true";
        const targetOpen = !currentlyAllExpanded;
        items.forEach(function (item) {
          if (!item.hidden) setItemOpen(item, targetOpen);
        });
        updateToggleAllLabel();
      });
    }

    if (searchInput) searchInput.addEventListener("input", applyGuidelineSearch);

    function clearSearch() {
      if (searchInput) searchInput.value = "";
      applyGuidelineSearch();
      if (searchInput) searchInput.focus();
    }

    if (clearBtn) clearBtn.addEventListener("click", clearSearch);
    if (emptyResetBtn) emptyResetBtn.addEventListener("click", clearSearch);

    updateToggleAllLabel();
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */
  document.addEventListener("DOMContentLoaded", async function () {
    initNavigation();
    initCopyAccount();
    initGuidelines();

    const loaded = await Store.loadPortalData();
    const data = loaded.data;

    renderPortalOverview(data);
    renderNominationSection(data);
    renderTimetable(data);
    Store.renderFooterSignoff(data);
    initCandidatesDirectory(data);
  });
})();
