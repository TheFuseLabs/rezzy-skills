# Manual résumé strategy

For complete one-page résumés use the [pipeline](orchestration.md#one-page-résumé-pipeline). The guidance below covers manual drafting and the standalone renderer.

Choose a strategy before writing bullets. Count work entries separately from projects. Internships, co-ops or under two years of professional experience usually indicate early career. Look for clear ownership at two to six years and leadership or system-level impact for senior roles.

## Choose entries and allocate space

- Under two work entries, retain all supported jobs and projects where feasible. Reframe transferable work. Look for labs, fieldwork, hackathons and volunteering. Aim for four or five evidenced points per job and three to five per project when facts support them. Cut duplicated extras before reducing work bullets, then projects. Leave whitespace rather than inventing detail.
- Otherwise select by relevance and evidence. Aim for three to five points per job and two to three per project. Omit projects when work provides stronger, sufficient proof. Never turn a class project into employment.
- Identify each selected entry, confirmed fields, intended bullet count, the decisions to emphasize and omissions. Record the rationale for the strongest example in the handoff to the writer. Defer wording to the writer.

## Order and fixed fields

1. Professional Summary only when substantial cuts obscure relevant scope, typically with eight or more years of experience. Use two or three short, evidence-backed sentences.
2. Choose Education before Experience for thin early careers, mainly internships, short work histories or recent graduates with stronger credentials. Substantive relevant work can lead. Sort jobs newest first. Put Projects immediately after Experience whenever both are present, ahead of any trailing Education. Without work, put Education before Projects.
3. Education newest first. Keep degree status, institution, honors and dates. Mark enrollment as Present where appropriate and retain explicit expected graduation. Ask about stale expected dates. Keep month and year when known. Include supplied GPA of at least 3.0 on a four-point scale and two to four relevant supplied courses where useful.
4. Relevant Skills follows evidence sections. Group verified skills in role-specific categories. Extra Curriculars and Achievements comes last and only for distinct, supported activities. Include education, experience and skills whenever available. Omit empty sections.

## Writer handoff

Use the approved header, contact details and existing links. Never take a referee's email. Use the applicant's exact role and employer. Use past tense for completed or shipped work, including accomplishments in current roles. Use present tense for genuinely ongoing work and past tense throughout previous roles. Mixed tenses within a current role are valid when the evidence supports the distinction. Never infer completion or invent accomplishments, ownership, metrics or results. Lead with the most relevant point within each entry.

Write action, specific object, technical choice and supported result. Stop where the evidence ends. Use the job's terms only when equivalent. Prefer “Locked the event row before offering a cancelled seat to the next student” over “Helped build the booking system.” Never invent usage figures or strengthen “contributed” into “led.” Avoid repeated tools, vague impact and dangling fragments. End bullets with punctuation.

Preserve accomplishment framing and evidence-based tense through expansion, shortening, splitting and merging. Do not change completion status to fit the page.

If revising after a review, address the highest-impact issue first and preserve unaffected passages. On overflow remove repeated claims and generic tools, then compress the weakest example. Preserve the mechanism that makes the best example credible.

## Plan the first page

Rank evidence by the hiring decision it supports. For each requirement, name the best example, what the applicant personally changed, the constraint, how they checked it and any measured result. Leave missing facts blank. Separate the team's outcome from the applicant's contribution. Give the writer a count and one or two sentences of direction per entry. Keep an explicit list of relevant details held in reserve.

- With substantial experience, prioritize depth in the strongest roles. Treat counts as a starting allocation. Give a role additional points when each proves a different priority. Keep a project if it demonstrates something missing from work, such as maintaining an open-source tool or writing for developers. Choose one relevant verified link.
- With sparse work history, use project work at full depth. For a test fixture, distinguish design constraints, instrumentation, procedure and what the measurements revealed. Keep transferable work under Experience. Never duplicate a job as an activity, repeat GPA as an award or promote coursework into employment.
- Order skills and categories by relevance. Use specific labels an engineer would recognize. Group related tools together, preserve distinctions that matter to the role and remove noise. CI experience alone cannot establish GitHub Actions. Include coursework only if it adds evidence.
- Use the available page when the evidence supports it. The 2,650-character threshold is a minimum check, never a drafting target or a reason to stop mid-story. Inspect the first page even after a passing check. If useful detail remains and space permits, revise the initial allocation and check the richer draft afresh.

## Structured résumé draft

For a complete résumé use this JSON shape in private scratch space. The coordinator supplies fixed fields and order. The writer fills the approved entries. Use plain text, never TeX. Omit unused optional fields or set them to null. Use only confirmed contacts, city and province/state, and short printable link labels. Keep at least one contact and a nonempty bullet_points array per selected role or project. Use explicit Present only for confirmed current entries. When only the start is known, clarify status before using a date range. ISO months print as abbreviated month and year. Preserve expected graduation wording.

```json
{
  "section_order": [
    "education",
    "relevant_experience",
    "projects",
    "skills",
    "extracurriculars_and_achievements"
  ],
  "resume_content": {
    "header": {
      "name": "Erin Patel",
      "email": "erin@example.org",
      "phone": null,
      "location": "Toronto, ON",
      "links": [
        {
          "display_name": "example.org/erin",
          "url": "https://example.org/erin"
        }
      ]
    },
    "professional_summary": null,
    "education": [
      {
        "program_name": "BEng Mechanical Engineering",
        "institution": "North Lake University",
        "location": "Toronto, ON",
        "start_date": null,
        "end_date": "Expected May 2027",
        "gpa": "3.6/4.0",
        "relevant_coursework": ["Dynamics", "Controls"]
      }
    ],
    "relevant_experience": [
      {
        "position_title": "Test Intern",
        "company_name": "R&D Lab",
        "start_date": "2025-05",
        "end_date": "2025-08",
        "bullet_points": ["Built a fixture to measure deflection at 25% load."]
      }
    ],
    "projects": [
      {
        "name": "Drone",
        "link": "https://example.org/drone",
        "skills": ["CAD"],
        "bullet_points": [
          "Designed the landing gear for a student team's drone."
        ]
      }
    ],
    "skills": { "Design": ["CAD"], "Analysis": ["MATLAB"] },
    "skills_order": ["Design", "Analysis"],
    "extra_curriculars_and_achievements": [
      "Mentored students in the campus CAD club."
    ]
  }
}
```

List selected sections in section_order. The renderer uses the relative position of education and relevant_experience to choose the lead, places projects directly after work, puts any professional_summary first and closes with skills and activities. The order key for activities starts with `extracurriculars`, while the content field starts with `extra_curriculars`. Order categories with skills_order. Remaining categories follow their input order.
