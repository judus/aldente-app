import {
  PdfDocument,
  type NodeDefinition,
  type ExecutionContext as Context,
} from "@maduser/aldente/runtime";
import { cvCatalog } from "./catalog.js";
import { readYaml, type Cv } from "./schema.js";
import { render, type FontLoader } from "./render.js";
export { cvCatalog, readYaml };
export type { FontLoader };
export class Data {
  constructor(
    readonly cv: Cv,
    readonly settings?: Contents,
  ) {}
}
export class Edition extends Data {
  constructor(
    cv: Cv,
    settings: Contents,
    readonly credit: boolean,
  ) {
    super(cv, settings);
  }
}
function contents(c: Context) {
  const cv = structuredClone(c.getObject("document", Data).cv);
  const title = c.getString("role").trim(),
    heading = c.getString("stack_title").trim();
  if (title) cv.person.title = title;
  if (heading) cv.technical_stack_heading = heading;
  if (!c.getBool("agents")) delete cv.agentic_systems;
  const settings = {
    order: c.getString("order"),
    profile: c.getString("profile_title"),
    about: c.getBool("about"),
    permit: c.getBool("permit"),
    sections: {
      employment_history: {
        title: c.getString("recent_title"),
        show: c.getBool("recent"),
      },
      earlier_employment: {
        title: c.getString("earlier_title"),
        show: c.getBool("earlier"),
      },
      personal_projects: {
        title: c.getString("personal_title"),
        show: c.getBool("personal"),
      },
      professional_projects: {
        title: c.getString("professional_title"),
        show: c.getBool("professional"),
      },
    },
  };
  return { cv: new Data(cv, settings) };
}
type Contents = {
  order: string;
  profile: string;
  about: boolean;
  permit: boolean;
  sections: Record<
    | "employment_history"
    | "earlier_employment"
    | "personal_projects"
    | "professional_projects",
    { title: string; show: boolean }
  >;
};
function edition(c: Context) {
  const data = c.getObject("cv", Data);
  if (!data.settings)
    throw Error("Connect CV Sections & order before Personal projects");
  const cv = structuredClone(data.cv),
    items = cv.projects.personal;
  const first = c.getString("first");
  if (first !== "original") {
    const name = first === "custom" ? c.getString("lead_name").trim() : first;
    const index = items.findIndex((p) => p.name === name);
    if (index < 0) throw Error("Missing lead project · " + name);
    items.unshift(...items.splice(index, 1));
  }
  return { edition: new Edition(cv, data.settings, c.getBool("credit")) };
}
const themes: Record<string, readonly [string, string, string, string]> = {
  graphite: ["#191919", "#303030", "#515151", "#BBBBBB"],
  ocean: ["#122238", "#1459A6", "#445973", "#B7CFE9"],
  wine: ["#30212B", "#922B48", "#695562", "#D5BEC8"],
  forest: ["#18332A", "#286744", "#4C635A", "#B3CDC0"],
};
export class Palette {
  readonly ink: string;
  readonly accent: string;
  readonly muted: string;
  readonly line: string;
  readonly paper: string;
  constructor(c: Context) {
    const preset = c.getString("preset");
    const colors =
      preset === "custom"
        ? ([
            c.getString("ink"),
            c.getString("accent"),
            c.getString("muted"),
            c.getString("line"),
          ] as const)
        : themes[preset];
    if (!colors) throw Error("Unknown palette");
    [this.ink, this.accent, this.muted, this.line] = colors;
    this.paper = c.getString("paper");
    if (![...colors, this.paper].every((s) => /^#[\da-f]{6}$/i.test(s)))
      throw Error("Use six-digit hex colors");
  }
}
export class Typography {
  readonly body;
  readonly headings;
  readonly scale;
  readonly name;
  readonly title;
  readonly role;
  readonly caps;
  constructor(c: Context) {
    this.body = c.getString("body");
    this.headings = c.getString("headings");
    this.scale = c.getInt("scale") / 100;
    this.name = c.getInt("name_size");
    this.title = c.getInt("title_size");
    this.role = c.getInt("role_size");
    this.caps = c.getBool("caps");
  }
}
export class PageSetup {
  readonly format;
  readonly margin;
  readonly inset;
  readonly numbers;
  readonly links;
  readonly header;
  readonly caption;
  readonly email;
  readonly rules;
  readonly weight;
  readonly bookmarks;
  constructor(c: Context) {
    this.format = c.getString("format");
    this.margin = c.getInt("margin");
    this.inset = c.getInt("inset");
    this.numbers = c.getBool("numbers");
    this.links = c.getBool("links");
    this.header = c.getBool("header");
    this.caption = c.getString("caption");
    this.email = c.getBool("email");
    this.rules = c.getBool("rules");
    this.weight = c.getNumber("weight") / 100;
    this.bookmarks = c.getBool("bookmarks");
  }
}
export const cvSignals = {
  CvData: (v: unknown) => v instanceof Data,
  CvEdition: (v: unknown) => v instanceof Edition,
  CvPalette: (v: unknown) => v instanceof Palette,
  CvTypography: (v: unknown) => v instanceof Typography,
  CvPage: (v: unknown) => v instanceof PageSetup,
};
export function cvNodes(load: FontLoader) {
  const execute: Record<keyof typeof cvCatalog, NodeDefinition["execute"]> = {
    yaml_document_v1: (c) => ({
      document: new Data(readYaml(c.getString("yaml"))),
    }),
    cv_contents_v1: contents,
    cv_project_edition_v1: edition,
    document_page_v1: (c) => ({ page: new PageSetup(c) }),
    document_palette_v1: (c) => ({ palette: new Palette(c) }),
    document_typography_v1: (c) => ({ typography: new Typography(c) }),
    cv_render_v1: async (c) => ({
      pdf: new PdfDocument(
        await render(
          c.getObject("edition", Edition),
          c.getObject("palette", Palette),
          c.getObject("typography", Typography),
          c.getObject("page", PageSetup),
          c.getString("title"),
          c.getString("author"),
          load,
        ),
      ),
    }),
  };
  return Object.fromEntries(
    (Object.keys(cvCatalog) as (keyof typeof cvCatalog)[]).map((id) => [
      id,
      { schema: cvCatalog[id], execute: execute[id] },
    ]),
  );
}
export { cvReview } from "./sample.js";
