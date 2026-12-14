/**
 * EHSA-UI 2025/2026 General Elections — Candidates & Manifestos Data
 * ------------------------------------------------------------------
 * HOW TO UPDATE THIS FILE (No HTML editing required):
 * 1. After Screening of Aspirants (December 28, 2026), replace the 3 sample
 *    entries below with the cleared aspirants.
 * 2. Keep `category` as either:
 *      - "Executive Council"
 *      - "Legislative Council (EHSA-RC)"
 * 3. Set `isSample: false` and `status: "Cleared by EHSIEC"` once verified.
 * 4. Optional photo: place a square portrait image inside `assets/candidates/`
 *    and set `photo: "assets/candidates/filename.jpg"`. Leave `photo: ""` to
 *    automatically display the candidate's monogram badge.
 */

window.EHSIEC_CANDIDATES = [
  {
    id: "sample-president-01",
    name: "Adebayo Oluwaseun (Sample)",
    portfolio: "President",
    category: "Executive Council",
    level: "400L",
    serviceLevel: "Serving at 500L",
    constituency: "Department-Wide",
    isSample: true,
    status: "Sample Entry — Update After Screening",
    photo: "",
    tagline: "Advancing Public Health Leadership & Student Welfare",
    bio: "400-level Environmental Health Sciences student with prior service on the EHSA Academic & Welfare Committees. Sample profile illustrating the Executive Council presidential layout.",
    manifestoSummary:
      "Strengthening laboratory and field-work advocacy, modernizing student dues transparency, and expanding inter-university environmental health collaborations.",
    visionStatement:
      "A unified, academically vibrant, and accountable EHSA-UI where every undergraduate and postgraduate member is equipped to lead in environmental and public health practice.",
    manifestoPoints: [
      {
        title: "Academic & Fieldwork Support",
        detail:
          "Establish a peer-mentored study bank, seminar series with registered Environmental Health Officers (EHOs), and structured Industrial Training (IT) placement guidance for 300L and 400L students."
      },
      {
        title: "Transparent Financial Reporting",
        detail:
          "Publish mid-semester and end-of-tenure income and expenditure summaries alongside digital verification of Financial Secretary dues receipts."
      },
      {
        title: "Campus & Community Health Outreach",
        detail:
          "Coordinate quarterly environmental sanitation, water-quality awareness, and vector-control drives within the University of Ibadan and host communities."
      },
      {
        title: "Inclusive Representation",
        detail:
          "Hold open town-hall consultations every semester with class representatives and postgraduate tracks to align executive projects with student priorities."
      }
    ]
  },
  {
    id: "sample-welfare-02",
    name: "Chidinma Okafor (Sample)",
    portfolio: "Director of Welfare",
    category: "Executive Council",
    level: "200L",
    serviceLevel: "Serving at 300L",
    constituency: "Department-Wide",
    isSample: true,
    status: "Sample Entry — Update After Screening",
    photo: "",
    tagline: "Responsive Care, Safer Spaces, Stronger Community",
    bio: "200-level Environmental Health Sciences student and class welfare liaison. Sample profile demonstrating a mid-level Executive Council portfolio entry.",
    manifestoSummary:
      "Improving classroom ventilation and hygiene monitoring, introducing a structured student welfare desk, and facilitating fresher onboarding across the department.",
    visionStatement:
      "Ensuring that student wellbeing, accessibility, and timely welfare intervention remain at the core of everyday departmental life.",
    manifestoPoints: [
      {
        title: "Departmental Welfare Desk",
        detail:
          "Operate a confidential welfare channel for students facing academic, accommodation, or health challenges, linking them promptly with university support units."
      },
      {
        title: "Fresher Orientation & Integration",
        detail:
          "Launch a buddy pairing program matching incoming 100L and Direct Entry students with senior mentors for smooth course registration and campus navigation."
      },
      {
        title: "Healthy Learning Environment",
        detail:
          "Work with departmental leadership to maintain clean lecture spaces, functional first-aid kits during practicals, and safe drinking-water points during association events."
      }
    ]
  },
  {
    id: "sample-rc-300l-03",
    name: "Ibrahim Sulaiman (Sample)",
    portfolio: "300L Representative",
    category: "Legislative Council (EHSA-RC)",
    level: "300L",
    serviceLevel: "300L Constituency",
    constituency: "300L Undergraduate (2 Seats)",
    isSample: true,
    status: "Sample Entry — Update After Screening",
    photo: "",
    tagline: "Principled Oversight & Accountable Constituency Voice",
    bio: "300-level undergraduate aspirant for the EHSA Representative Council (EHSA-RC). Sample profile illustrating how legislative council candidates appear in the directory.",
    manifestoSummary:
      "Championing constitutional oversight, timely budget scrutiny, and consistent feedback loops between 300L students and the Representative Council.",
    visionStatement:
      "A vigilant, responsive legislative arm that protects constitutional order and amplifies the day-to-day concerns of every constituency member.",
    manifestoPoints: [
      {
        title: "Regular Constituency Briefings",
        detail:
          "Share clear summaries of EHSA-RC sittings, resolutions, and approved budgets with 300L colleagues within 72 hours of each parliamentary session."
      },
      {
        title: "Budget & Project Accountability",
        detail:
          "Scrutinize executive budget proposals thoroughly to guarantee value for student dues and transparent tracking of approved departmental projects."
      },
      {
        title: "Industrial Training Readiness Motion",
        detail:
          "Sponsor legislative motions supporting early departmental workshops and documentation briefings ahead of the mandatory 400L Industrial Training period."
      }
    ]
  }
];
