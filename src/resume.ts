import { readFileSync } from "node:fs";

const raw = String.raw;

function fieldsOf(value: unknown, fields?: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error(
      "Expected a resume object with " +
        (fields?.join(", ") ?? "skill categories"),
    );
  for (const key of Object.keys(value)) {
    if (fields && !fields.includes(key))
      throw Error("Unknown resume field: " + key);
  }
  return value as Record<string, unknown>;
}

function list(value: unknown, field: string): unknown[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw Error("Expected an array for " + field);
  return value;
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim() || /[\p{Cc}]/u.test(value))
    throw Error("Expected nonempty single-line text for " + field);
  return value;
}

function strings(value: unknown, field: string) {
  return list(value, field).map((v) => text(v, field));
}

function escape(value: string) {
  return value.replace(/[\\#$%&_{}~^]/g, (c) => {
    if (c === "\\") return raw`\textbackslash{}`;
    if (c === "~") return raw`\textasciitilde{}`;
    if (c === "^") return raw`\textasciicircum{}`;
    return "\\" + c;
  });
}

function field(row: Record<string, unknown>, key: string, required = false) {
  return !required && row[key] == null ? "" : escape(text(row[key], key));
}

function url(value: unknown) {
  const link = text(value, "URL");
  const full = /^https?:\/\//i.test(link) ? link : "https://" + link;
  const parsed = URL.parse(full);
  if (
    !parsed ||
    parsed.username ||
    parsed.password ||
    /[\s\\{}]/.test(link) ||
    (/^[a-z][\w+.-]*:/i.test(link) && full !== link)
  )
    throw Error("Supply a valid HTTP or HTTPS link");
  return escape(full);
}

function dates(row: Record<string, unknown>) {
  const format = (key: string) => {
    const date = field(row, key);
    if (/^\d{4}-(0[1-9]|1[0-2])(?:-\d\d)?$/.test(date))
      return new Date(date.slice(0, 7) + "-01").toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
    return /^(current|present)$/i.test(date) ? "Present" : date;
  };
  const start = format("start_date");
  const end = format("end_date");
  if (start && !end)
    throw Error("Supply end_date or confirm Present for an ongoing entry");
  return start ? start + " - " + end : end;
}

function sentence(value: string) {
  return escape(/[.!?]$/.test(value) ? value : value + ".");
}

function items(values: string[]) {
  return values.map((v) => raw`\resumeItem{${sentence(v)}}`).join("\n");
}

function valueChars(value: unknown): number {
  if (typeof value === "string") return value.length;
  if (!value || typeof value !== "object") return 0;
  return Object.values(value).reduce((sum, v) => sum + valueChars(v), 0);
}

const sections = [
  "professional_summary",
  "relevant_experience",
  "projects",
  "education",
  "skills",
  "extracurriculars_and_achievements",
];

export function renderResume(input: Buffer) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.toString("utf8"));
  } catch {
    throw Error(
      "Invalid resume JSON. Supply a single object with resume_content and section_order.",
    );
  }
  const draft = fieldsOf(parsed, ["resume_content", "section_order"]);
  const order = strings(draft.section_order, "section_order");
  if (
    order.some((key) => !sections.includes(key)) ||
    new Set(order).size !== order.length
  )
    throw Error("Use unique, supported section_order entries");
  const r = fieldsOf(draft.resume_content, [
    "header",
    "professional_summary",
    "education",
    "relevant_experience",
    "projects",
    "skills",
    "skills_order",
    "extra_curriculars_and_achievements",
  ]);
  const h = fieldsOf(r.header, ["name", "location", "phone", "email", "links"]);
  const contacts = [field(h, "location"), field(h, "phone")].filter(Boolean);
  const email = field(h, "email");
  if (email) contacts.push(raw`\href{mailto:${email}}{\underline{${email}}}`);
  for (const value of list(h.links, "links")) {
    const link = fieldsOf(value, ["url", "display_name"]);
    contacts.push(
      raw`\href{${url(link.url)}}{\underline{${field(link, "display_name", true)}}}`,
    );
  }
  if (!contacts.length) throw Error("Supply a header contact");
  const header = raw`\begin{center}\textbf{\Huge \scshape ${field(h, "name", true)}} \\ \vspace{1pt}\small ${contacts.join(" $|$ ")}\end{center}`;
  const summary =
    r.professional_summary == null
      ? ""
      : raw`\section{Professional Summary}\begin{itemize}[leftmargin=0.15in,label={}]\small{\item{${sentence(text(r.professional_summary, "professional_summary"))}}}\end{itemize}`;
  const coursework = new Set<string>();
  const education = list(r.education, "education").map((value) => {
    const row = fieldsOf(value, [
      "program_name",
      "institution",
      "location",
      "start_date",
      "end_date",
      "gpa",
      "relevant_coursework",
    ]);
    for (const course of strings(
      row.relevant_coursework,
      "relevant_coursework",
    ))
      coursework.add(escape(course));
    const gpa = field(row, "gpa");
    return raw`\resumeSubheading{${field(row, "program_name", true)}}{${dates(row)}}{${field(row, "institution", true)}${gpa ? ", GPA: " + gpa : ""}}{${field(row, "location")}}`;
  });
  const lengths: number[] = [];
  function bullets(row: Record<string, unknown>) {
    const points = strings(row.bullet_points, "bullet_points");
    if (!points.length)
      throw Error("Supply bullet_points for each job and project");
    for (const point of points) lengths.push(point.length);
    return [
      "",
      raw`\resumeItemListStart`,
      items(points),
      raw`\resumeItemListEnd`,
    ].join("\n");
  }
  const jobs = list(r.relevant_experience, "relevant_experience").map(
    (value) => {
      const row = fieldsOf(value, [
        "position_title",
        "company_name",
        "start_date",
        "end_date",
        "bullet_points",
      ]);
      return (
        raw`\resumeSubheading{${field(row, "position_title", true)}}{${dates(row)}}{${field(row, "company_name")}}{}` +
        bullets(row)
      );
    },
  );
  let linked = false;
  const projects = list(r.projects, "projects").map((value) => {
    const row = fieldsOf(value, ["name", "link", "skills", "bullet_points"]);
    let name = raw`\textbf{${field(row, "name", true)}}`;
    if (row.link != null) {
      linked = true;
      name = raw`\href{${url(row.link)}}{${name}} \faLink`;
    }
    const tools = strings(row.skills, "project skills").map(escape).join(", ");
    return (
      raw`\resumeProjectHeadingNoDate{${name}${tools ? raw` $|$ \emph{${tools}}` : ""}}` +
      bullets(row)
    );
  });
  const skills = fieldsOf(r.skills ?? {});
  const preferred = strings(r.skills_order, "skills_order");
  if (
    preferred.some((key) => !Object.hasOwn(skills, key)) ||
    new Set(preferred).size !== preferred.length
  )
    throw Error("Use unique existing categories in skills_order");
  const rows = [];
  for (const key of new Set([...preferred, ...Object.keys(skills)])) {
    const values = strings(skills[key], key);
    if (!values.length) throw Error("Supply skills in each category");
    rows.push(
      raw`\textbf{${escape(text(key, "category"))}}{: ${values.map(escape).join(", ")}}`,
    );
  }
  const extras = strings(
    r.extra_curriculars_and_achievements,
    "extra_curriculars_and_achievements",
  );
  function group(title: string, entries: string[]) {
    return entries.length
      ? [
          raw`\section{${title}}\resumeSubHeadingListStart`,
          ...entries,
          raw`\resumeSubHeadingListEnd`,
        ].join("\n")
      : "";
  }
  let schools = group("Education", education);
  if (coursework.size >= 2)
    schools +=
      "\n" +
      raw`\begin{itemize}[leftmargin=0.15in,label={},itemsep=0pt,parsep=0pt,topsep=0pt]\item\small{Relevant Coursework: ${[...coursework].slice(0, 4).join(", ")}}\end{itemize}`;
  const educationFirst =
    !jobs.length ||
    (order.includes("education") &&
      (!order.includes("relevant_experience") ||
        order.indexOf("education") < order.indexOf("relevant_experience")));
  const body = [
    summary,
    educationFirst && schools,
    group("Experience", jobs),
    group("Projects", projects),
    !educationFirst && schools,
    rows.length &&
      raw`\section{Relevant Skills}\begin{itemize}[leftmargin=0.15in,label={}]\small{\item{${rows.join(" \\\\\n")}}}\end{itemize}`,
    extras.length &&
      [
        raw`\section{Extra Curriculars and Achievements}\resumeItemListStartTight`,
        items(extras),
        raw`\resumeItemListEndTight`,
      ].join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
  if (!body) throw Error("Supply at least one resume section");
  const template = readFileSync(
    new URL(
      import.meta.url.endsWith(".ts")
        ? "../skills/rezzy/assets/resume.tex"
        : "../assets/resume.tex",
      import.meta.url,
    ),
    "utf8",
  );
  const preamble = template.split(raw`\begin{document}`)[0];
  const tex = [
    preamble +
      (linked ? raw`\usepackage{fontawesome5}` + "\n" : "") +
      raw`\begin{document}`,
    header,
    body,
    raw`\end{document}`,
  ].join("\n");
  const withoutBullets = (value: unknown) =>
    list(value, "entries").map((entry) => {
      const { bullet_points, ...fields } = fieldsOf(entry);
      return fields;
    });
  return {
    tex: Buffer.from(tex),
    characters: valueChars(r),
    lengths,
    fixed: {
      header: h,
      education: r.education,
      jobs: withoutBullets(r.relevant_experience),
      projects: withoutBullets(r.projects),
      educationFirst,
      summary: Boolean(summary),
      skills: rows.length > 0,
      extras: extras.length > 0,
    },
  };
}
