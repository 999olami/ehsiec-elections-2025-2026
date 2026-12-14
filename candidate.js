/**
 * EHSIEC Individual Candidate Page (`candidate.html?id=<id>`)
 * Displays: Individual Screening Score & Rubric Breakdown, Official Citation,
 * and Post-Screening Gated Manifesto (unlocked only when screening results are
 * published AND score >= 51%).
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

    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get("id");
    const candidate =
      candidates.find(function (c) {
        return c.id === requestedId;
      }) || candidates[0];

    const heroInner = document.getElementById("profile-hero-inner");
    const contentEl = document.getElementById("candidate-profile-content");
    const crumbEl = document.getElementById("crumb-candidate-name");
    const switcherEl = document.getElementById("candidate-switcher-list");

    if (!candidate) {
      if (heroInner) {
        heroInner.innerHTML =
          '<div><h1 class="subpage-title">No Aspirant Selected</h1><p class="subpage-desc">No candidate profiles are currently registered in the portal.</p></div>';
      }
      if (contentEl) {
        contentEl.innerHTML =
          '<div class="empty-state"><h3>No candidate records found</h3><p>Add aspirants from the EHSIEC Admin Console.</p><a href="index.html" class="btn btn-primary btn-sm">Return to Portal</a></div>';
      }
      return;
    }

    document.title = candidate.name + " — Screening Score & Profile | EHSIEC";
    if (crumbEl) crumbEl.textContent = candidate.name;

    const outcome = Store.getCandidateScreeningOutcome(candidate, data);
    const unlocked = Store.isManifestoUnlocked(candidate, data);

    // Render Hero Header
    if (heroInner) {
      heroInner.innerHTML =
        '<div class="profile-identity">' +
        '  <div class="candidate-avatar profile-avatar-lg" aria-hidden="true">' +
        Store.renderAvatarMarkup(candidate) +
        "  </div>" +
        "  <div>" +
        '    <div style="display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 0.45rem;">' +
        (candidate.isSample
          ? '<span class="badge badge--sample">Sample Entry — Update After Screening</span>'
          : "") +
        '      <span class="badge ' + outcome.badgeClass + '">' + escapeHtml(outcome.label) + "</span>" +
        "    </div>" +
        '    <h1 class="subpage-title">' + escapeHtml(candidate.name) + "</h1>" +
        '    <p class="subpage-desc" style="color: var(--gold-400); font-weight: 700; margin-top: 0.2rem;">' +
        escapeHtml(candidate.portfolio) +
        " · " +
        escapeHtml(candidate.category) +
        "</p>" +
        '    <p class="subpage-desc" style="margin-top: 0.25rem;">' +
        escapeHtml(candidate.level) +
        (candidate.serviceLevel ? " (" + escapeHtml(candidate.serviceLevel) + ")" : "") +
        (candidate.constituency ? " · " + escapeHtml(candidate.constituency) : "") +
        "</p>" +
        "  </div>" +
        "</div>" +
        '<div class="no-print" style="display: flex; flex-wrap: wrap; gap: 0.55rem;">' +
        '  <button type="button" class="btn btn-gold btn-sm" id="print-candidate-btn">Print Score Sheet</button>' +
        '  <a href="screening.html" class="btn btn-hero-outline btn-sm">All Screening Scores</a>' +
        "</div>";

      const printBtn = document.getElementById("print-candidate-btn");
      if (printBtn) {
        printBtn.addEventListener("click", function () {
          window.print();
        });
      }
    }

    // Build Left Column: Individual Screening Score Card + Bio
    const scoreBigClass =
      outcome.state === "disqualified"
        ? "score-big-number--fail"
        : outcome.state === "pending"
        ? "score-big-number--pending"
        : "";
    const scoreBigText =
      outcome.publishedScore !== null ? outcome.publishedScore + "%" : "Pending";
    const fillPct = outcome.publishedScore !== null ? outcome.publishedScore : 0;
    const fillClass =
      outcome.state === "qualified"
        ? ""
        : outcome.state === "disqualified"
        ? "score-bar-fill--fail"
        : "score-bar-fill--pending";

    const breakdownItems =
      candidate.screening && Array.isArray(candidate.screening.breakdown)
        ? candidate.screening.breakdown
        : [];

    const breakdownHtml =
      breakdownItems.length > 0
        ? '<ul class="breakdown-list">' +
          breakdownItems
            .map(function (row) {
              const maxVal = Number(row.max) || 25;
              const rawVal =
                resultsPublished && row.score !== null && row.score !== undefined && row.score !== ""
                  ? Number(row.score)
                  : null;
              const pct = rawVal !== null ? Math.min(100, Math.max(0, (rawVal / maxVal) * 100)) : 0;
              return (
                '<li class="breakdown-item">' +
                '  <div class="breakdown-row">' +
                '    <span class="breakdown-label">' + escapeHtml(row.label) + "</span>" +
                '    <span class="breakdown-val">' +
                (rawVal !== null ? escapeHtml(String(rawVal)) + " / " + escapeHtml(String(maxVal)) : "Pending / " + escapeHtml(String(maxVal))) +
                "</span>" +
                "  </div>" +
                '  <div class="score-bar-track" style="height: 7px;">' +
                '    <div class="score-bar-fill ' + (rawVal === null ? "score-bar-fill--pending" : "") + '" style="width: ' + pct + '%;"></div>' +
                "  </div>" +
                "</li>"
              );
            })
            .join("") +
          "</ul>"
        : '<p style="color: var(--ink-500); font-size: 0.88rem; margin: 0;">Detailed score breakdown not provided.</p>';

    const screeningRemarks =
      (candidate.screening && candidate.screening.remarks) ||
      "Awaiting official screening remarks from EHSIEC.";

    const pressOutcome = Store.getPressScreeningOutcome(candidate, data);
    const pressDateLabel =
      (data.screening && data.screening.pressScreeningDateLabel) || "TBA";

    const pressCardHtml = pressOutcome.applicable
      ? '  <article class="card-panel" id="individual-press-screening">' +
        '    <h2 class="card-panel-title"><span>Press Screening (Executive Only)</span><span class="badge ' + pressOutcome.badgeClass + '">' + escapeHtml(pressOutcome.label) + "</span></h2>" +
        '    <div class="score-big-box" style="margin-bottom: 0.85rem;">' +
        '      <div class="score-big-row" style="margin-bottom: ' + (pressOutcome.publishedScore !== null ? "0.65rem" : "0") + ';">' +
        '        <span class="score-big-number ' + (pressOutcome.publishedScore === null ? "score-big-number--pending" : "") + '">' +
        escapeHtml(
          pressOutcome.publishedScore !== null
            ? pressOutcome.publishedScore + "%"
            : pressOutcome.state === "completed"
            ? "Cleared"
            : "Pending"
        ) +
        "</span>" +
        '        <span class="score-threshold-caption">Schedule: <strong>' + escapeHtml(pressDateLabel) + "</strong></span>" +
        "      </div>" +
        (pressOutcome.publishedScore !== null
          ? '      <div class="score-bar-track" role="progressbar" aria-valuenow="' + escapeHtml(String(pressOutcome.publishedScore)) + '" aria-valuemin="0" aria-valuemax="100">' +
            '        <div class="score-bar-fill" style="width: ' + pressOutcome.publishedScore + '%;"></div>' +
            "      </div>"
          : "") +
        "    </div>" +
        '    <p style="margin: 0; font-size: 0.89rem; color: var(--ink-700);"><strong>Press Panel Remarks:</strong> ' +
        escapeHtml(pressOutcome.remarks) +
        "</p>" +
        "  </article>"
      : '  <article class="card-panel" id="individual-press-screening">' +
        '    <h2 class="card-panel-title"><span>Press Screening</span><span class="badge badge--completed">Not Applicable</span></h2>' +
        '    <p style="margin: 0; font-size: 0.89rem; color: var(--ink-600);">Press Screening applies exclusively to <strong>Executive Council</strong> aspirants and is not required for Legislative Council (EHSA-RC) candidates.</p>' +
        "  </article>";

    const leftColumn =
      "<div>" +
      '  <article class="card-panel" id="individual-screening-score">' +
      '    <h2 class="card-panel-title"><span>EHSIEC Screening Score</span><span class="badge ' + outcome.badgeClass + '">' + escapeHtml(outcome.label) + "</span></h2>" +
      '    <div class="score-big-box">' +
      '      <div class="score-big-row">' +
      '        <span class="score-big-number ' + scoreBigClass + '">' + escapeHtml(scoreBigText) + "</span>" +
      '        <span class="score-threshold-caption">EHSIEC Pass Mark: <strong>' + escapeHtml(String(threshold)) + "%+</strong></span>" +
      "      </div>" +
      '      <div class="score-bar-track" role="progressbar" aria-valuenow="' + escapeHtml(String(fillPct)) + '" aria-valuemin="0" aria-valuemax="100">' +
      '        <div class="score-bar-fill ' + fillClass + '" style="width: ' + fillPct + '%;"></div>' +
      '        <span class="score-threshold-pin" style="left: ' + threshold + '%;" title="Pass threshold: ' + threshold + '%"></span>' +
      "      </div>" +
      "    </div>" +
      '    <h3 class="modal-section-label">Screening Assessment Breakdown</h3>' +
      breakdownHtml +
      '    <div class="rule-callout ' + (outcome.state === "qualified" ? "" : "rule-callout--gold") + '" style="margin-top: 1rem;">' +
      "      <strong>EHSIEC Screening Remarks:</strong> " + escapeHtml(screeningRemarks) +
      "    </div>" +
      '    <div class="no-print" style="margin-top: 1rem;">' +
      '      <a href="screening.html" class="btn btn-secondary btn-sm" style="width: 100%;">Compare on General Screening Sheet &rarr;</a>' +
      "    </div>" +
      "  </article>" +
      pressCardHtml +
      (candidate.bio
        ? '  <article class="card-panel">' +
          '    <h2 class="card-panel-title">Aspirant Profile</h2>' +
          (candidate.tagline
            ? '    <p class="candidate-tagline" style="margin-bottom: 0.75rem;">&ldquo;' + escapeHtml(candidate.tagline) + "&rdquo;</p>"
            : "") +
          '    <p style="margin: 0; color: var(--ink-700); font-size: 0.93rem;">' + escapeHtml(candidate.bio) + "</p>" +
          "  </article>"
        : "") +
      "</div>";

    // Build Right Column: Official Citation + Post-Screening Manifesto
    const citationObj = candidate.citation || {};
    const citationText = citationObj.text || "";
    const citationDocMarkup = citationObj.fileUrl
      ? '<div class="doc-attachment">' +
        '  <div class="doc-attachment-meta"><strong>Uploaded Citation Document:</strong> ' +
        escapeHtml(citationObj.fileName || "Candidate Citation") +
        "</div>" +
        '  <a href="' +
        escapeHtml(citationObj.fileUrl) +
        '" target="_blank" rel="noopener noreferrer" download="' +
        escapeHtml(citationObj.fileName || candidate.id + "-citation") +
        '" class="btn btn-emerald btn-sm">Download / View Citation</a>' +
        "</div>"
      : "";

    const citationCard =
      '<article class="card-panel" id="candidate-citation">' +
      '  <h2 class="card-panel-title"><span>Official Candidate Citation</span><span class="badge badge--category">Biography &amp; Citation</span></h2>' +
      (citationText
        ? '<div class="citation-prose">' + Store.formatParagraphs(citationText) + "</div>"
        : '<p style="color: var(--ink-500); margin: 0;">Official citation has not been uploaded yet by EHSIEC.</p>') +
      citationDocMarkup +
      "</article>";

    let manifestoBodyHtml = "";
    if (!unlocked) {
      const lockMsg = !resultsPublished
        ? "Official candidate manifestos are released by EHSIEC strictly after Screening of Aspirants (" +
          screeningDate +
          "). Once screening results are published, manifestos will unlock automatically for candidates who obtain " +
          threshold +
          "% and above."
        : outcome.state === "disqualified"
        ? "Because this aspirant scored below the mandatory " +
          threshold +
          "% EHSIEC screening qualification mark, their manifesto is not published for the general election."
        : "This aspirant's screening score is still pending publication. Their manifesto will unlock automatically once a qualifying score (" +
          threshold +
          "% and above) is published.";

      manifestoBodyHtml =
        '<div class="lock-panel">' +
        '  <div class="lock-panel-icon" aria-hidden="true">' +
        '    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>' +
        "  </div>" +
        "  <h3>Manifesto Locked Until Post-Screening Clearance</h3>" +
        "  <p>" + escapeHtml(lockMsg) + "</p>" +
        "</div>";
    } else {
      const pointsHtml = (candidate.manifestoPoints || [])
        .map(function (pt, idx) {
          return (
            '<li class="manifesto-point">' +
            "  <h4>" + (idx + 1) + ". " + escapeHtml(pt.title) + "</h4>" +
            "  <p>" + escapeHtml(pt.detail) + "</p>" +
            "</li>"
          );
        })
        .join("");

      const manifestoDocMarkup = candidate.manifestoFileUrl
        ? '<div class="doc-attachment">' +
          '  <div class="doc-attachment-meta"><strong>Uploaded Manifesto Document:</strong> ' +
          escapeHtml(candidate.manifestoFileName || "Candidate Manifesto") +
          "</div>" +
          '  <a href="' +
          escapeHtml(candidate.manifestoFileUrl) +
          '" target="_blank" rel="noopener noreferrer" download="' +
          escapeHtml(candidate.manifestoFileName || candidate.id + "-manifesto") +
          '" class="btn btn-emerald btn-sm">Download / View Manifesto</a>' +
          "</div>"
        : "";

      manifestoBodyHtml =
        (candidate.visionStatement
          ? '<blockquote class="modal-vision" style="margin-bottom: 1rem;">&ldquo;' +
            escapeHtml(candidate.visionStatement) +
            "&rdquo;</blockquote>"
          : "") +
        (candidate.manifestoSummary
          ? '<p style="margin: 0 0 1rem; color: var(--ink-700); font-size: 0.94rem;">' +
            escapeHtml(candidate.manifestoSummary) +
            "</p>"
          : "") +
        (pointsHtml
          ? '<h3 class="modal-section-label">Key Manifesto Agenda</h3><ol class="manifesto-points">' +
            pointsHtml +
            "</ol>"
          : "") +
        manifestoDocMarkup;
    }

    const manifestoCard =
      '<article class="card-panel" id="candidate-manifesto">' +
      '  <h2 class="card-panel-title"><span>Candidate Manifesto</span>' +
      (unlocked
        ? '<span class="badge badge--cleared">Published (Post-Screening)</span>'
        : '<span class="badge badge--locked">Locked Until Screening</span>') +
      "</h2>" +
      manifestoBodyHtml +
      "</article>";

    if (contentEl) {
      contentEl.innerHTML = leftColumn + "<div>" + manifestoCard + citationCard + "</div>";
    }

    // Switcher
    if (switcherEl) {
      switcherEl.innerHTML = candidates
        .map(function (c) {
          const isCurrent = c.id === candidate.id;
          return (
            '<a href="candidate.html?id=' +
            encodeURIComponent(c.id) +
            '" class="tab-btn ' +
            (isCurrent ? "is-active" : "") +
            '">' +
            escapeHtml(c.name) +
            ' <span class="tab-count">' +
            escapeHtml(c.portfolio) +
            "</span></a>"
          );
        })
        .join("");
    }
  });
})();
