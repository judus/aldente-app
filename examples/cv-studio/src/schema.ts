import { z } from "zod";
import { parse } from "yaml";
const line = z.string().trim().min(1).max(4096);
const url = z.url({ protocol: /^https?$/ });
const list = z.array(line).max(32);
const project = z.object({
  name: line,
  description: line.optional(),
  note: line.optional(),
  technologies: list,
});
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const job = z.object({
  role: line,
  employer: line,
  location: line,
  from: month,
  to: month.nullable(),
  current: z.boolean(),
  responsibilities: list,
  technologies: list.optional(),
  engagement_context: line.optional(),
});
const pages = z.enum([
  "profile",
  "employment_history",
  "earlier_employment",
  "personal_projects",
  "professional_projects",
]);
export const schema = z.object({
  schema_version: z.literal(6),
  document_type: z.literal("CV"),
  page_order: z
    .array(pages)
    .length(5)
    .refine(
      (x) => x[0] === "profile" && new Set(x).size === 5,
      "Start with profile and include each section once",
    )
    .optional(),
  person: z.object({
    name: line,
    title: line,
    residence_permit: line.optional(),
    contact: z.object({
      location: line,
      country: line,
      email: z.email(),
      phone: line.regex(/^[+0-9 ()-]+$/),
    }),
    web: z.object({ website: url, github: url }),
  }),
  education: z.tuple([
    z.object({ qualification: line }),
    z.object({
      field: line,
      learning_method: line,
      since: z.union([line, z.int()]),
    }),
  ]),
  experience_and_focus: list.length(3),
  technical_stack: z.record(line, list),
  technical_stack_heading: line.optional(),
  agentic_systems: list.optional(),
  languages: z.array(z.object({ language: line, proficiency: line })).max(16),
  about_me: list,
  projects: z.object({
    personal: z
      .array(
        project.extend({
          repository: z.union([url, z.literal("private")]),
          website: url.nullish(),
        }),
      )
      .max(32),
    professional: z
      .array(project.extend({ employer: line.optional() }))
      .max(32),
  }),
  employment_history: z.array(job).max(64),
});
export type Cv = z.infer<typeof schema>;
export function readYaml(source: string) {
  if (new TextEncoder().encode(source).length > 65536)
    throw Error("Choose a YAML file up to 64 KiB");
  const raw: unknown = parse(source, {
    maxAliasCount: 0,
    strict: true,
    uniqueKeys: true,
  });
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw Error(
      "CV schema 6 · " + issue?.path.join(".") + " · " + issue?.message,
    );
  }
  return result.data;
}
