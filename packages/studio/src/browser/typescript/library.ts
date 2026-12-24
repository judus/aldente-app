import { TypeScriptSession } from "./language.js";
import { template, readSource } from "./template.js";
import {
  graphEngine,
  need,
  type Spec,
  type Project,
} from "@maduser/aldente/graph";
import {
  describeNode,
  installed,
  readSchema,
  type Installed,
} from "./schema.js";
import type { Analysis } from "./protocol.js";
import type { Workspace } from "../../workflows/workflows.js";

type Persist = (file: Installed, previous: string | null) => Promise<void>;

export class NodeLibrary {
  readonly language = "TypeScript";
  readonly extension = "ts";
  readonly template = template;
  readonly readSource = readSource;
  openCompiler() {
    return new TypeScriptSession();
  }

  private files = new Map<string, Installed>();
  private persist?: Persist;
  constructor(private readonly catalog: Record<string, Spec>) {}
  restore(rows: unknown[], persist: Persist) {
    const nodes = rows.map((row) => installed.parse(row));
    for (const node of nodes) {
      if (Object.hasOwn(this.catalog, node.name))
        throw Error("Node already registered: " + node.name);
      this.register(node, describeNode(node.schema));
    }
    this.persist = persist;
  }
  private register(file: Installed, spec: Spec) {
    this.files.set(file.name, file);
    this.catalog[file.name] = spec;
  }
  sourceName(type: string) {
    return this.files.get(type)?.name;
  }
  async source(name: string) {
    const file = this.files.get(name);
    if (!file) throw Error("Unknown TypeScript node " + name);
    return { name, source: file.source, revision: file.revision };
  }
  async install(
    source: string,
    compiled: NonNullable<Analysis["compiled"]>,
    previous: { name: string; revision: string | null },
    space: Workspace,
  ) {
    if (!this.persist) throw Error("Node library is not open");
    const schema = readSchema(compiled.schema);
    const name = schema.id;
    if (previous.revision && name !== previous.name)
      throw Error(
        "Keep the installed ID or import a new file with a different ID.",
      );
    if (!previous.revision && Object.hasOwn(this.catalog, name))
      throw Error(
        name +
          " already exists. Choose a different ID or edit its installed source.",
      );
    const file = installed.parse({
      schema,
      source,
      name,
      code: compiled.code,
      revision: crypto.randomUUID(),
    });
    const spec = describeNode(schema);
    const candidate = graphEngine({ ...this.catalog, [name]: spec });
    function check(doc: Project, title: string) {
      try {
        candidate.check(doc);
      } catch (e) {
        throw Error(
          "This change would invalidate “" +
            title +
            "”. Save incompatible changes under a new node ID. " +
            (e instanceof Error ? e.message : String(e)),
        );
      }
    }
    for (const f of space.files) {
      check(f.doc, f.name);
      if (f.saved) check(f.saved, f.name);
    }
    for (const r of space.releases) check(r.bundle, r.name);
    await this.persist(file, previous.revision);
    this.register(file, spec);
    return { type: name, name, source, revision: file.revision };
  }
  bindings(doc: Project) {
    const types = new Set(
      [doc.root, ...doc.definitions.map((d) => d.graph)].flatMap((graph) =>
        graph.nodes.map((n) => n.type),
      ),
    );
    return [...types].flatMap((type) => {
      const file = this.files.get(type);
      return file
        ? [
            {
              type,
              code: file.code,
              schema: need(this.catalog[type], "Missing node schema"),
            },
          ]
        : [];
    });
  }
}
