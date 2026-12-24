import ts from "typescript";
import catalog from "../../../../graph/dist/catalog.d.ts?raw";
import context from "../../../../runtime/dist/context.d.ts?raw";
import sdk from "./sdk.d.ts?raw";
import type { Analysis, Request, Reply, Issue } from "./protocol.js";

const main = "/node.ts";
const contract = "/contract.ts";
const files = new Map<string, ts.IScriptSnapshot>();
function put(name: string, source: string) {
  files.set(name, ts.ScriptSnapshot.fromString(source));
}
const libraries = import.meta.glob<string>(
  [
    "../../../../../node_modules/typescript/lib/lib.es*.d.ts",
    "!../../../../../node_modules/typescript/lib/lib.esnext*.d.ts",
    "../../../../../node_modules/typescript/lib/lib.decorators*.d.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);
for (const [path, text] of Object.entries(libraries))
  put(path.slice(path.lastIndexOf("/")), text);
put("/catalog.d.ts", catalog);
put("/context.d.ts", context);
put("/sdk.d.ts", sdk);
put(
  contract,
  `import {schema,execute} from "./node";
schema satisfies NodeSchema;
execute satisfies (ctx:ExecutionContext)=>Outputs|Promise<Outputs>;`,
);
let version = 0;
let current: string | undefined;
const service = ts.createLanguageService({
  getCompilationSettings: () => ({
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noUncheckedIndexedAccess: true,
    skipLibCheck: true,
    types: [],
    isolatedModules: true,
    verbatimModuleSyntax: true,
  }),
  getCurrentDirectory: () => "/",
  getDefaultLibFileName: () => "/lib.es2023.d.ts",
  getScriptFileNames: () => [main, contract, "/sdk.d.ts"],
  getScriptVersion: (name) => (name === main ? String(version) : "0"),
  getScriptSnapshot: (path) => files.get(path),
  fileExists: (path) => files.has(path),
  readFile: (path) => {
    const snapshot = files.get(path);
    return snapshot?.getText(0, snapshot.getLength());
  },
});

// Extract only literal data. Import, checking, installation and restore must never evaluate user code.
function literal(expr: ts.Expression): unknown {
  if (ts.isStringLiteralLike(expr)) return expr.text;
  if (ts.isNumericLiteral(expr)) return Number(expr.text);
  if (
    ts.isPrefixUnaryExpression(expr) &&
    expr.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expr.operand)
  )
    return -Number(expr.operand.text);
  if (expr.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (expr.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isArrayLiteralExpression(expr)) return expr.elements.map(literal);
  if (ts.isObjectLiteralExpression(expr))
    return Object.fromEntries(
      expr.properties.map((property) => {
        if (
          !ts.isPropertyAssignment(property) ||
          !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
        )
          throw Error("Use literal field names and values in schema.");
        return [property.name.text, literal(property.initializer)];
      }),
    );
  throw Error(
    "Use only literal data in schema. Put calculations in execute().",
  );
}
function issue(d: ts.Diagnostic): Issue {
  const from = d.file?.fileName === main ? (d.start ?? 0) : 0;
  return {
    from,
    to: from + (d.file?.fileName === main ? (d.length ?? 0) : 0),
    message: ts.flattenDiagnosticMessageText(d.messageText, "\n"),
  };
}
function analyze({ source, position, build }: Request): Analysis {
  if (current !== source) {
    current = source;
    version++;
    put(main, source);
  }
  if (position !== undefined) {
    const result = service.getCompletionsAtPosition(main, position, {});
    return {
      issues: [],
      completions: result?.entries.map((x) => x.name) ?? [],
    };
  }
  const issues = [
    ...service.getSyntacticDiagnostics(main),
    ...service.getSemanticDiagnostics(main),
    ...service.getSemanticDiagnostics(contract),
  ]
    .slice(0, 30)
    .map(issue);
  if (issues.length) return { issues };
  const file = service.getProgram()?.getSourceFile(main);
  if (!file) throw Error("TypeScript source unavailable");
  let schema: unknown;
  function reject(node: ts.Node, message: string) {
    issues.push({ from: node.getStart(file), to: node.end, message });
  }
  function inspect(node: ts.Node) {
    if (
      ts.isImportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      node.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isExportDeclaration(node) && node.moduleSpecifier)
    )
      reject(node, "Nodes must be self-contained. Remove external imports.");
    ts.forEachChild(node, inspect);
  }
  inspect(file);
  for (const statement of file.statements) {
    if (
      !ts.isVariableStatement(statement) ||
      !(statement.declarationList.flags & ts.NodeFlags.Const) ||
      !statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    )
      continue;
    for (const entry of statement.declarationList.declarations) {
      if (
        ts.isIdentifier(entry.name) &&
        entry.name.text === "schema" &&
        entry.initializer
      ) {
        try {
          schema = literal(entry.initializer);
        } catch (e) {
          reject(entry, e instanceof Error ? e.message : String(e));
        }
      }
    }
  }
  if (
    !file.statements.some(
      (statement) =>
        ts.isFunctionDeclaration(statement) &&
        statement.name?.text === "execute" &&
        statement.body &&
        statement.modifiers?.some(
          (m) => m.kind === ts.SyntaxKind.ExportKeyword,
        ),
    )
  )
    issues.push({
      from: 0,
      to: 0,
      message: "Export a function named execute with a body.",
    });
  if (!schema && !issues.length)
    issues.push({
      from: 0,
      to: 0,
      message: "Declare export const schema: NodeSchema = { … }.",
    });
  if (!build || issues.length) return { issues };
  const code = service
    .getEmitOutput(main)
    .outputFiles.find((f) => f.name.endsWith(".js"))?.text;
  if (!code) throw Error("TypeScript produced no JavaScript.");
  return { issues, compiled: { schema, code } };
}
self.onmessage = ({ data }: MessageEvent<Request>) => {
  let reply: Reply;
  try {
    reply = { id: data.id, ...analyze(data) };
  } catch (e) {
    reply = { id: data.id, error: e instanceof Error ? e.message : String(e) };
  }
  self.postMessage(reply);
};
