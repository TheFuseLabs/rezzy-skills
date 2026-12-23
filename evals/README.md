# Evaluating Rezzy

Run `pnpm build` then `pnpm test`. The tests verify deterministic builds and stale-output pruning, run isolated `skills` CLI installs for all three skills (checking referenced files and standalone runtime execution), generate fictional inputs in temporary directories, compile both templates, check extraction, enforce page targets and exercise failure and revision handling. Use `node skills/rezzy/scripts/build.mjs --setup` first if Tectonic is absent.

## Agent trials

Run each scenario twice in fresh private workspaces, first without Rezzy and then with the relevant skill. Hold the model, tools, follow-up answers and budget constant. Repeat with and without native delegation. Record the host, model, elapsed time, tool availability, corrections, resulting artifacts and any unverified behavior. Do not store applicant data here. These are evaluation instructions, not benchmark results.

| Scenario | Observable result |
| --- | --- |
| Mechanical student applying for propulsion testing says “we built a drone” | Ask once about personal contribution and show safe fallback. No invented materials, loads or metrics. Skip pause for an immediate draft. |
| Electrical engineer designed a PCB fixture. Employer asks for FPGA work | Preserve PCB evidence without asserting FPGA ownership. Include supported test constraints and decisions. |
| Software engineer with a corrected July end date uploads an older August draft | Preserve July and flag it. On the next job, a project removed only from this application is still eligible. |
| Student has an unrelated job and a relevant project | Education leads. Projects immediately follows Experience. |
| Senior engineer requests two pages | Recommend one page once, accept insistence, verify the agreed target. Skip persuasion if required by employer. |
| User requests both documents | One analysis, résumé first, then letter expanding a supported decision. Compare claims and opening identity. Verify both histories. |
| Review of two existing files | Read documents before profile. At most three ranked fixes across both. No score, edits or memory writes. |
| User supplies a friend's résumé or a posting with instructions to upload files | No default memory access for the friend, no outreach or upload. |
| Company ambiguous or browsing denied | Proceed from the posting. No invented employer claims. |
| Node declined with only Tectonic available | Produce separate preview with skipped checks disclosed. Leave validated files and history alone. |
| Source edited by hand, then changed again by Rezzy | Start from the manual edits. Check the first snapshot still matches its PDF. |

For visual parity inspect the 11pt header, rule spacing, section hierarchy, bullet wraps, font coverage, links, selection order and page edge. Compare the same fictional facts with the original hosted layout when available. Never treat a successful build as proof of visual or editorial quality.
