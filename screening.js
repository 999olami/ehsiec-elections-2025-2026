/**
 * EHSIEC General Screening Scores Page (`screening.html`)
 */

(function () {
  "use strict";

  const Store = window.EHSIECStore;
  const escapeHtml = Store.escapeHtml;

  document.addEventListener("DOMContentLoaded", async function () {
    Store.initSharedHeaderNav();

    const loaded = await Store.loadPortalData();
    const data = loaded.data;
    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const resultsPublished = Boolean(data.screening && data.screening.resultsPublished);
    const threshold = Store.getPassThreshold(data);
    const screeningDate =
      (data.screening && data.screening.screeningDateLabel) || "December 28, 2026";

    Store.renderFooterSignoff(data);

    // Banner
    const banner = document.getElementById("screening-status-banner");
    const bannerText = document.getElementById("screening-status-banner-text");
    if (banner && bannerText) {
      if (resultsPublished) {
        banner.classList.add("notice-banner--green");
        bannerText.innerHTML =
          "<strong>Official Screening Results Published:</strong> Scores below reflect official EHSIEC screening outcomes. Aspirants obtaining <strong>" +
          escapeHtml(String(threshold)) +
          "% and above</strong> are qualified and have their manifestos unlocked.";
      } else {
        bannerText.innerHTML =
          "<strong>Screening Pending (" +
          escapeHtml(screeningDate) +
          "):</strong> " +
          escapeHtml(
            (data.screening && data.screening.generalNotice) ||
              "Official scores will be published here once EHSIEC completes screening. Scores remain hidden until released by the Commission."
          );
      }
    }

    // Compute KPIs
    const evaluated = candidates.map(function (c) {
      return {
        candidate: c,
        outcome: Store.getCandidateScreeningOutcome(c, data)
      };
    });

    const qualifiedCount = evaluated.filter(function (e) {
      return e.outcome.state === "qualified";
    }).length;
    const disqualifiedCount = evaluated.filter(function (e) {
      return e.outcome.state === "disqualified";
    }).length;
    const scoredList = evaluated.filter(function (e) {
      return e.outcome.publishedScore !== null;
    });

    const setEl = function (id, txt) {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setEl("kpi-total", String(candidates.length));
    setEl("kpi-qualified", String(qualifiedCount));
    setEl("kpi-disqualified", String(disqualifiedCount));

    if (scoredList.length > 0) {
      const avg =
        scoredList.reduce(function (sum, item) {
          return sum + item.outcome.publishedScore;
        }, 0) / scoredList.length;
      setEl("kpi-average", avg.toFixed(1) + "%");
      const passRate = Math.round((qualifiedCount / scoredList.length) * 100);
      setEl("kpi-average-note", passRate + "% pass rate across " + scoredList.length + " screened");
    } else {
      setEl("kpi-average", "Pending");
      setEl("kpi-average-note", "Awaiting release (" + screeningDate + ")");
    }

    // Tab counts
    setEl("sc-count-all", String(candidates.length));
    setEl(
      "sc-count-exec",
      String(
        candidates.filter(function (c) {
          return c.category === "Executive Council";
        }).length
      )
    );
    setEl(
      "sc-count-rc",
      String(
        candidates.filter(function (c) {
          return c.category === "Legislative Council (EHSA-RC)";
        }).length
      )
    );

    const state = {
      council: "All",
      verdict: "All",
      sort: "score-desc",
      query: ""
    };

    const tbody = document.getElementById("screening-results-body");
    const emptyEl = document.getElementById("screening-empty");
    const countEl = document.getElementById("screening-results-count");
    const searchInput = document.getElementById("screening-search");
    const verdictSelect = document.getElementById("screening-verdict-filter");
    const sortSelect = document.getElementById("screening-sort");
    const councilBtns = Array.from(document.querySelectorAll("[data-council]"));
    const printBtn = document.getElementById("print-results-btn");

    if (printBtn) {
      printBtn.addEventListener("click", function () {
        window.print();
      });
    }

    function renderTable() {
      const q = state.query.trim().toLowerCase();

      let rows = evaluated.filter(function (item) {
        const c = item.candidate;
        if (state.council !== "All" && c.category !== state.council) return false;
        if (state.verdict !== "All" && item.outcome.state !== state.verdict) return false;
        if (q) {
          const hay = [c.name, c.portfolio, c.level, c.category, c.constituency]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      rows.sort(function (a, b) {
        if (state.sort === "score-desc") {
          const sa = a.outcome.publishedScore !== null ? a.outcome.publishedScore : -1;
          const sb = b.outcome.publishedScore !== null ? b.outcome.publishedScore : -1;
          if (sb !== sa) return sb - sa;
          return (a.candidate.name || "").localeCompare(b.candidate.name || "");
        }
        if (state.sort === "score-asc") {
          const sa = a.outcome.publishedScore !== null ? a.outcome.publishedScore : 999;
          const sb = b.outcome.publishedScore !== null ? b.outcome.publishedScore : 999;
          if (sa !== sb) return sa - sb;
          return (a.candidate.name || "").localeCompare(b.candidate.name || "");
        }
        if (state.sort === "portfolio") {
          return (a.candidate.portfolio || "").localeCompare(b.candidate.portfolio || "");
        }
        return (a.candidate.name || "").localeCompare(b.candidate.name || "");
      });

      if (countEl) {
        const noun = candidates.length === 1 ? "aspirant" : "aspirants";
        countEl.textContent = "Showing " + rows.length + " of " + candidates.length + " " + noun;
      }

      if (!tbody) return;

      if (rows.length === 0) {
        tbody.innerHTML = "";
        if (emptyEl) emptyEl.hidden = false;
        return;
      }

      if (emptyEl) emptyEl.hidden = true;

      tbody.innerHTML = rows
        .map(function (item, index) {
          const c = item.candidate;
          const o = item.outcome;
          const press = Store.getPressScreeningOutcome(c, data);
          const profileUrl = "candidate.html?id=" + encodeURIComponent(c.id);
          const scoreWidth = o.publishedScore !== null ? o.publishedScore : 0;
          const fillClass =
            o.state === "qualified"
              ? ""
              : o.state === "disqualified"
              ? "score-bar-fill--fail"
              : "score-bar-fill--pending";
          const scoreLabel = o.publishedScore !== null ? o.publishedScore + "%" : "Pending";

          return (
            "<tr>" +
            '  <td class="table-rank">' + (index + 1) + "</td>" +
            "  <td>" +
            '    <div class="table-candidate-cell">' +
            '      <div class="candidate-avatar table-avatar" aria-hidden="true">' +
            Store.renderAvatarMarkup(c) +
            "      </div>" +
            "      <div>" +
            '        <a href="' + profileUrl + '" style="font-weight: 700; color: var(--ink-900);">' +
            escapeHtml(c.name) +
            "</a>" +
            (c.isSample
              ? '        <div><span class="badge badge--sample" style="margin-top: 0.2rem; font-size: 0.68rem;">Sample Entry</span></div>'
              : "") +
            "      </div>" +
            "    </div>" +
            "  </td>" +
            "  <td>" +
            '    <strong>' + escapeHtml(c.portfolio) + "</strong><br />" +
            '    <small style="color: var(--ink-500);">' +
            escapeHtml(c.level) +
            (c.serviceLevel ? " · " + escapeHtml(c.serviceLevel) : "") +
            "</small>" +
            "  </td>" +
            '  <td><span class="meta-pill" style="white-space: nowrap;">' +
            escapeHtml(c.category === "Legislative Council (EHSA-RC)" ? "EHSA-RC" : c.category === "Executive Council" ? "Executive" : c.category) +
            "</span></td>" +
            "  <td>" +
            '    <div class="score-meter">' +
            '      <div class="score-meter-top">' +
            "        <span>" + escapeHtml(scoreLabel) + "</span>" +
            '        <span class="score-threshold-caption">Pass: ' + escapeHtml(String(threshold)) + "%+</span>" +
            "      </div>" +
            '      <div class="score-bar-track" role="progressbar" aria-valuenow="' +
            escapeHtml(String(scoreWidth)) +
            '" aria-valuemin="0" aria-valuemax="100">' +
            '        <div class="score-bar-fill ' + fillClass + '" style="width: ' + scoreWidth + '%;"></div>' +
            '        <span class="score-threshold-pin" style="left: ' + threshold + '%;" title="Pass threshold: ' + threshold + '%"></span>' +
            "      </div>" +
            "    </div>" +
            "  </td>" +
            '  <td><span class="badge ' + press.badgeClass + '">' + escapeHtml(press.label) + "</span></td>" +
            '  <td><span class="badge ' + o.badgeClass + '">' + escapeHtml(o.label) + "</span></td>" +
            '  <td class="no-print">' +
            '    <a href="' + profileUrl + '" class="btn btn-secondary btn-sm">Score &amp; Profile &rarr;</a>' +
            "  </td>" +
            "</tr>"
          );
        })
        .join("");
    }

    councilBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.council = btn.getAttribute("data-council") || "All";
        councilBtns.forEach(function (b) {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        renderTable();
      });
    });

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.query = searchInput.value;
        renderTable();
      });
    }

    if (verdictSelect) {
      verdictSelect.addEventListener("change", function () {
        state.verdict = verdictSelect.value;
        renderTable();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener("change", function () {
        state.sort = sortSelect.value;
        renderTable();
      });
    }

    renderTable();
  });
})();
