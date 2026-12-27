import { execFileSync } from "node:child_process";
import { cpSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";
import { renderResume } from "../src/resume.ts";
import { read, scratch } from "./helpers.ts";

const render = (resume_content: object, section_order: string[] = []) =>
  renderResume(Buffer.from(JSON.stringify({ resume_content, section_order })));
const header = { name: "Lee Park", email: "lee_park@example.org" };
const project = { name: "Flight", bullet_points: ["Measured drag"] };

test("count only values and measure raw bullets before escaping or punctuation", () => {
  const r = render(
    {
      header,
      projects: [project],
      skills: { Methods: ["A&B"] },
      skills_order: ["Methods"],
      education: null,
      extra_curriculars_and_achievements: ["Mentor"],
    },
    ["projects"],
  );
  expect(r.characters).toBe(
    [
      header.name,
      header.email,
      project.name,
      "Measured drag",
      "A&B",
      "Methods",
      "Mentor",
    ].join("").length,
  );
  expect(r.lengths).toEqual([13]);
  expect(r.tex.toString()).toContain(String.raw`\resumeItem{Measured drag.}`);
  expect(r.tex.toString()).toContain(String.raw`lee\_park@example.org`);
});

test("normalize section order, cap distinct courses and escape all text fields", () => {
  const data = {
    header,
    professional_summary: "Test engineer",
    education: [
      {
        program_name: "BEng",
        institution: "Lake",
        relevant_coursework: ["A", "B", "A", "C", "D", "E"],
      },
    ],
    relevant_experience: [
      {
        position_title: "Intern",
        bullet_points: [String.raw`\input{bad} 50% & #$~^`],
      },
    ],
    projects: [project],
    skills: { Other: ["CAD"], Core: ["C#"] },
    skills_order: ["Core"],
  };
  const tex = render(data, [
    "skills",
    "relevant_experience",
    "education",
    "projects",
  ]).tex.toString();
  expect(tex.match(/\\section\{[^}]+\}/g)).toEqual(
    [
      "Professional Summary",
      "Experience",
      "Projects",
      "Education",
      "Relevant Skills",
    ].map((s) => "\\section{" + s + "}"),
  );
  expect(tex).toContain("Relevant Coursework: A, B, C, D}");
  expect(tex).toContain(
    String.raw`\textbackslash{}input\{bad\} 50\% \& \#\$\textasciitilde{}\textasciicircum{}`,
  );
  expect(tex.indexOf("{Core}")).toBeLessThan(tex.indexOf("{Other}"));
  const noJob = render({ ...data, relevant_experience: null }).tex.toString();
  expect(noJob.indexOf("{Education}")).toBeLessThan(
    noJob.indexOf("{Projects}"),
  );
});

test("reject invalid fields, bad links and malformed nested entries", () => {
  for (const data of [
    { extraneous: "padding" },
    {
      relevant_experience: [
        {
          position_title: "Intern",
          start_date: "2020-05",
          bullet_points: ["Tested"],
        },
      ],
    },
    { skills: { Tools: [2] } },
    { skills_order: ["Unlisted"] },
    { projects: [{ ...project, link: "javascript:alert(1)" }] },
    { projects: [{ ...project, bullet_points: [] }] },
    { projects: [{ ...project, name: "\n" }] },
    { header: { name: "Lee" } },
    { education: [{ institution: "Lake" }] },
  ])
    expect(() => render({ header, projects: [project], ...data })).toThrow();
});

for (const name of ["student", "product"]) {
  test(
    "installed JSON workflow publishes the checked " + name + " TeX and PDF",
    () => {
      const dir = scratch();
      const root = join(dir, "installed skill");
      cpSync("skills/rezzy", root, { recursive: true });
      const base = resolve("tests/evaluation", name);
      const { expected } = JSON.parse(read(base + ".json"));
      const input = read(base + ".resume.json");
      const source = join(dir, "draft one.json");
      writeFileSync(source, input);
      const out = join(dir, "output");
      const run = (...args: string[]) =>
        execFileSync(
          process.execPath,
          [
            "--disallow-code-generation-from-strings",
            join(root, "scripts/build.mjs"),
            "--kind",
            "resume",
            "--source",
            source,
            ...args,
          ],
          {
            cwd: dir,
            input: expected.join("\n"),
            encoding: "utf8",
            stdio: "pipe",
            timeout: 180000,
          },
        );
      const publish = ["--out", out, "--base-state", "absent"];
      if (name === "student") {
        expect(run("--check")).toContain("action: 'expand'");
        expect(() => run(...publish)).toThrow(/expand/);
        publish.push("--no-more-evidence");
      }
      if (name === "product") {
        const shorter = JSON.parse(input);
        const jobs = shorter.resume_content.relevant_experience;
        jobs[0].bullet_points.pop();
        jobs[1].bullet_points.pop();
        writeFileSync(source, JSON.stringify(shorter));
        const alternate = join(dir, "alternate.json");
        jobs[0].bullet_points.push(
          "Built a React tool to replay failed label requests.",
        );
        writeFileSync(alternate, JSON.stringify(shorter));
        expect(run("--check")).toContain("action: 'expand'");
        publish.push(
          "--candidate",
          alternate,
          "--candidate",
          base + ".resume.json",
        );
      }
      const report = run(...publish);
      expect(report).toContain("action: 'ready'");
      expect(report).toContain("pages: 1");
      expect(report).not.toContain(expected[0]);
      const tex = read(join(out, "resume.tex"));
      expect(tex).toBe(renderResume(Buffer.from(input)).tex.toString());
      expect(tex).toContain(String.raw`\addtolength{\textwidth}{1.25in}`);
      expect(tex).toContain(", GPA: ");
      expect(tex).toContain(String.raw`\faLink`);
      expect(readdirSync(join(out, "history/resume/001")).sort()).toEqual([
        "resume.pdf",
        "resume.tex",
      ]);
      expect(read(join(out, "history/resume/001/resume.tex"))).toBe(tex);
    },
    180000,
  );
}

const backend = process.env.REZZY_RESUME_AGENT;
if (backend) {
  test("compare shared drafts against the local backend schema and Jake renderer", async () => {
    const { resumeContentSchema } = await import(resolve(backend, "types.ts"));
    const { jakeResumeLatex } = await import(
      resolve(backend, "templates/jake.ts")
    );
    for (const name of ["student", "product"]) {
      const input = read("tests/evaluation/" + name + ".resume.json");
      const { resume_content, section_order } = JSON.parse(input);
      const reference = jakeResumeLatex(
        resumeContentSchema.parse(resume_content),
        section_order,
      );
      const body = (tex: string) => tex.split("\\begin{document}")[1];
      expect(body(renderResume(Buffer.from(input)).tex.toString())).toBe(
        body(reference),
      );
    }
  });
}
