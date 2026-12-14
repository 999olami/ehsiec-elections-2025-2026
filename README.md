# EHSA-UI 2025/2026 General Elections Portal (EHSIEC)

Official static election portal for the **Environmental Health Students' Independent Electoral Commission (EHSIEC)** of the **Environmental Health Students' Association, University of Ibadan (EHSA-UI)**.

Built with plain HTML, CSS, and vanilla JavaScript — zero build steps and zero external runtime frameworks.

## Pages & Project Structure

```text
ehsiec-portal/
├── index.html              # Main election portal (overview, nomination, candidates, timetable, guidelines)
├── screening.html          # General Screening Scores sheet (all aspirants together + KPIs + print/PDF)
├── candidate.html          # Individual candidate screening score, rubric breakdown, citation & manifesto
├── admin.html              # EHSIEC Admin Console (edit dates, scores, citations, manifestos & publish)
├── 404.html                # Custom 404 page linking back to home
├── styles.css              # Mobile-first EHSA-UI green, white & gold design system
├── data-store.js           # Shared data loader, 51% screening logic & post-screening manifesto gate
├── app.js                  # Main portal script
├── screening.js            # General screening results page script
├── candidate.js            # Individual candidate screening score & profile script
├── admin.js                # Admin console, file uploads & GitHub live publish script
├── netlify.toml            # Netlify static deployment config (publishes root ".")
├── data/
│   ├── portal-data.json    # Single source of truth for dates, payment info, scores, citations & manifestos
│   ├── portal-data.js      # Offline/file:// fallback snapshot of portal-data.json
│   └── candidates.js       # Legacy standalone sample candidates file
└── assets/
    └── ehsa-logo.png       # Official EHSA-UI logo
```

## Using the EHSIEC Admin Console (`admin.html`)

1. Open `/admin.html` (or click **EHSIEC Admin** in the footer).
2. Sign in with the default passcode: **`EHSIEC2026`** (change it anytime under **Tab 4 → Change Admin Passcode**).
3. Inside the Admin Console you can:
   - **Tab 1 — Screening & Scores:** Toggle **Screening Results Published (Unlock Manifestos)** and enter percentage scores (0–100%) and remarks for all aspirants. Per EHSA-UI rules, aspirants scoring **51% and above** automatically qualify and unlock their manifestos; aspirants at **50% and below** remain disqualified with manifestos locked.
   - **Tab 2 — Candidates, Manifestos & Citations:** Add, edit, or delete aspirants; upload candidate portraits; paste or upload **Citation** files (`.pdf`, `.txt`, `.md`); and enter or upload **Manifesto** files (`.pdf`, `.txt`, `.md`) plus individual 4-part screening rubric scores.
   - **Tab 3 — Dates & Timetable:** Update any date, toggle `TBA`, add/reorder/delete milestones, or edit the official notice banner.
   - **Tab 4 — Nomination, Payment & Portal Info:** Update PalmPay payment details, sales window dates, hero text, and official sign-off commissioners.
   - **Tab 5 — GitHub Live Publish:** Connect a fine-grained GitHub token scoped only to your repo (`999olami/ehsiec-elections-2025-2026`, permission `Contents: Read and write`) to commit updates + uploaded files live with one click (auto-deploys Netlify in ~15 seconds), or download `portal-data.json` for manual upload / Netlify Drop.

## Deploying to Netlify

- **GitHub + Netlify (Recommended for Admin Live Publish):** Upload the files inside `ehsiec-portal/` to `999olami/ehsiec-elections-2025-2026`, then connect that repo in Netlify. `netlify.toml` publishes `.` automatically with no build command.
- **Netlify Drop:** Drag and drop the unzipped `ehsiec-portal/` folder onto [app.netlify.com/drop](https://app.netlify.com/drop).
