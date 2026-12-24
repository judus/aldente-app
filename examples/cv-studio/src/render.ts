import { PDFDocument, PageSizes } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { drawing, outline, W } from "./drawing.js";
import type { Edition, PageSetup, Palette, Typography } from "./index.js";
export type FontLoader = (name: string) => Uint8Array;
function date(value: string | null) {
  return value
    ? new Date(value + "-01T00:00:00Z").toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : "Present";
}
export async function render(
  edition: Edition,
  p: Palette,
  t: Typography,
  l: PageSetup,
  title: string,
  author: string,
  load: FontLoader,
) {
  const { cv: d, settings: c } = edition;
  if (!c) throw Error("Missing CV settings");
  const person = d.person,
    contact = person.contact,
    doc = await PDFDocument.create();
  doc.setTitle(title.trim() || person.name + " | Curriculum vitae");
  doc.setAuthor(author.trim() || person.name);
  doc.registerFontkit(fontkit);
  const font = (family: string, style: string) =>
    doc.embedFont(load(family + "-" + style + ".ttf"), {
      subset: true,
      features: { liga: false, kern: false },
    });
  const fonts = {
    R: await font(t.body, "Regular"),
    B: await font(t.headings, "Bold"),
    I: await font(t.body, "Italic"),
  };
  const formats = {
    A4: PageSizes.A4,
    A5: PageSizes.A5,
    LETTER: PageSizes.Letter,
    LEGAL: PageSizes.Legal,
  };
  const sheet = formats[l.format as keyof typeof formats];
  const jobs = ["employment_history", "earlier_employment"] as const,
    projects = ["personal_projects", "professional_projects"] as const;
  const order =
    c.order === "projects"
      ? [...projects, ...jobs]
      : c.order === "business"
        ? [...[...projects].reverse(), ...jobs]
        : c.order === "jobs"
          ? [...jobs, ...[...projects].reverse()]
          : (d.page_order?.slice(1) ?? [...jobs, ...[...projects].reverse()]);
  const sections = (order as (keyof typeof c.sections)[]).filter(
    (key) => c.sections[key].show,
  );
  const headings = [
    person.name,
    ...sections.map((key) => c.sections[key].title),
  ];
  const pad = (n: number) => String(n).padStart(2, "0");
  function page(n: number, heading: string) {
    const b = drawing(doc.addPage([sheet[0], sheet[1]]), n, fonts, p, t, l);
    const { txt, rule, L, E } = b;
    if (l.header) {
      txt(
        L,
        40,
        n === 1 ? l.caption : person.name.toUpperCase(),
        9,
        "B",
        p.accent,
      );
      if (n !== 1) txt(E, 40, person.title, 9, "R", p.muted, undefined, true);
      rule(52);
    }
    if (l.email || l.numbers) rule(799);
    if (l.email)
      txt(L, 818, contact.email, 8.5, "R", p.muted, "mailto:" + contact.email);
    if (l.numbers)
      txt(
        E,
        818,
        pad(n) + "   /   " + pad(headings.length),
        9,
        "B",
        p.accent,
        undefined,
        true,
      );
    txt(L, 95, heading, n === 1 ? t.name : t.title, "B");
    return b;
  }
  const { L, E, txt, section, width, para } = page(1, person.name);
  const phone = contact.phone.replace(/^00/, "+"),
    middle = (W - Math.max(width(phone), width(contact.email))) / 2;
  txt(L, 120, person.title, t.role, "R", p.accent);
  txt(L, 147, contact.location + ", " + contact.country);
  txt(middle, 147, contact.email, 10, "R", p.ink, "mailto:" + contact.email);
  if (c.permit && person.residence_permit)
    txt(L, 167, "Residence permit " + person.residence_permit);
  txt(middle, 167, phone, 10, "R", p.ink, "tel:" + phone.replaceAll(" ", ""));
  [person.web.website, person.web.github].forEach((url, i) =>
    txt(
      E,
      147 + i * 20,
      url.replace(/^https?:\/\//, ""),
      10,
      "B",
      p.accent,
      url,
      true,
    ),
  );
  section(204, c.profile);
  let y = para(227, d.experience_and_focus.join(" "), 10.6, 15) + 12;
  section(y, d.technical_stack_heading ?? "Technical stack");
  const rows = Object.entries(d.technical_stack).map(([k, values]) => ({
    label:
      k === "cms"
        ? "CMS"
        : k.replace(/_stack$/, "").replace(/^./, (x) => x.toUpperCase()),
    values,
  }));
  const x = Math.max(162, ...rows.map((r) => L + width(r.label, 10, "B") + 18));
  const ai = d.agentic_systems?.length;
  y += 5;
  for (const r of rows) {
    y += ai ? 17 : 19;
    txt(L, y, r.label, 10, "B");
    txt(x, y, r.values.join("  ·  "));
  }
  if (ai) {
    section((y += 29), "Agentic systems & AI engineering");
    y += 22;
    for (const item of d.agentic_systems ?? []) {
      txt(L, y, "•", 10, "B", p.accent);
      y = para(y, item, 10, 16, L + 12);
    }
  }
  section((y += ai ? 12 : 36), "Education");
  const [degree, study] = d.education;
  txt(L, y + 23, degree.qualification, 10.3);
  txt(
    L,
    y + 42,
    study.field +
      ", " +
      study.learning_method.toLowerCase() +
      " since " +
      study.since,
    10.3,
  );
  section((y += ai ? 70 : 79), "Languages");
  d.languages.forEach((a, i) => {
    const at = y + 23 + i * (ai ? 16 : 18);
    txt(L, at, a.language, 10, "B");
    txt(162, at, a.proficiency);
  });
  if (c.about) {
    section(
      (y += ai
        ? 34 + 16 * d.languages.length
        : Math.max(107, 34 + 18 * d.languages.length)),
      "About me",
    );
    y += 23;
    for (const line of d.about_me) y = para(y, line) + 6;
  }
  if (edition.credit)
    txt(L, 780, "Created with AlDente Studio", 8.5, "I", p.muted);
  sections.forEach((key, i) => {
    const n = i + 2,
      { txt, wrap, rule } = page(n, c.sections[key].title);
    const earlier = key === "earlier_employment";
    const items =
      key === "personal_projects"
        ? d.projects.personal
        : key === "professional_projects"
          ? d.projects.professional
          : earlier
            ? d.employment_history.slice(6)
            : d.employment_history.slice(0, 6);
    function row(a: (typeof items)[number], y: number, draw: boolean) {
      const write = (...args: Parameters<typeof txt>) => {
        if (draw) txt(...args);
      };
      function body(value: string, size: number, lead: number, col = p.ink) {
        const lines = wrap(value, size);
        if (
          key === "employment_history" &&
          lines.length > 1 &&
          !lines.at(-1)?.includes(" ")
        ) {
          const words = lines.at(-2)?.split(" ") ?? [],
            tail = words
              .splice(-3)
              .concat(lines.at(-1) ?? "")
              .join(" ");
          if (words.length && width(tail, size) <= E - L)
            lines.splice(-2, 2, words.join(" "), tail);
        }
        for (const line of lines) {
          write(L, y, line, size, "R", col);
          y += lead;
        }
      }
      if ("role" in a) {
        const compact = earlier || !!a.engagement_context;
        write(L, y, a.role, earlier ? 11 : 12.5, "B");
        write(
          E,
          y,
          date(a.from) + " – " + date(a.to),
          9,
          "B",
          p.accent,
          undefined,
          true,
        );
        write(
          L,
          (y += compact ? 14 : 18),
          a.employer + "   /   " + a.location,
          9.3,
          "B",
          p.muted,
        );
        y += compact ? 14 : 19;
        if (compact)
          body(
            [a.engagement_context, ...a.responsibilities]
              .filter(Boolean)
              .join(" "),
            9.5,
            12.6,
          );
        else {
          const step = a.current ? 2 : 1;
          for (let j = 0; j < a.responsibilities.length; j += step)
            body(a.responsibilities.slice(j, j + step).join(" "), 10, 13.7);
        }
        if (a.technologies) {
          y += 2;
          body(a.technologies.join("  ·  "), compact ? 8.3 : 9, 11.5, p.accent);
        }
      } else {
        write(L, y, a.name, 11, "B");
        if ("repository" in a) {
          const priv = a.repository === "private";
          write(
            E,
            y,
            priv ? "Private repository" : "GitHub",
            9,
            priv ? "R" : "B",
            priv ? p.muted : p.accent,
            priv ? undefined : a.repository,
            true,
          );
          if (a.website)
            write(
              E - (priv ? 105 : 49),
              y,
              a.website.replace(/^https?:\/\//, "").replace(/\/$/, ""),
              9,
              "B",
              p.accent,
              a.website,
              true,
            );
        } else write(E, y, a.employer ?? "", 9, "B", p.accent, undefined, true);
        y += 16;
        if (a.description) body(a.description, 9.8, 13.4);
        if (a.note) {
          write(L, y, a.note, 9.8, "I", p.muted);
          y += 13.4;
        }
        y += 1;
        body(a.technologies.join("  ·  "), 9, 12, p.accent);
      }
      return y;
    }
    if (items.length < 2)
      throw Error(
        "Page " + n + " needs at least two entries. Hide it or add entries.",
      );
    const available = 786 - items.reduce((sum, a) => sum + row(a, 0, false), 0);
    let start = Math.min(129, available - 14 * (items.length - 1));
    if (start < 125)
      throw Error(
        "Page " +
          n +
          " needs more space. Reduce text size, side margins or content.",
      );
    const gap = (available - start) / (items.length - 1);
    items.forEach((item, j) => {
      if (j) rule(start - gap / 2 - 5);
      start = row(item, start, true) + gap;
    });
  });
  if (l.bookmarks) outline(doc, headings);
  return doc.save();
}
