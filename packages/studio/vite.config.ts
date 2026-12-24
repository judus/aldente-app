import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  plugins: [
    {
      name: "studio-dependencies",
      apply: (_, env) => env.command === "build" && env.mode !== "poster",
      generateBundle(_, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type !== "chunk") continue;
          for (const id of file.moduleIds) {
            if (
              /\/(src\/poster|north-atlantic\/dist|@aldente-example\/poster)\//.test(
                id,
              )
            )
              this.error("Poster module included in Studio: " + id);
          }
        }
      },
    },
  ],
  resolve: { dedupe: ["react", "react-dom", "zod"] },
  server: {
    proxy: { "/runs": process.env.ALDENTE_RUNNER ?? "http://127.0.0.1:8010" },
  },
  worker: {
    format: "es",
    rollupOptions: { output: { entryFileNames: "assets/worker-[hash].js" } },
  },
  build: {
    target: "es2022",
    // The npm consumer rebundles the module graph and gives chunks new names.
    // Keep CSS explicit and let that bundler generate its own preload URLs.
    ...(mode === "poster" ? {} : { modulePreload: false, cssCodeSplit: false }),
    rollupOptions: {
      ...(mode === "poster"
        ? {}
        : {
            input: ["index.html", "src/mount.tsx"],
            preserveEntrySignatures: "strict" as const,
          }),
      output: {
        manualChunks(id) {
          if (
            id.includes("/@codemirror/") ||
            id.includes("/codemirror/") ||
            id.includes("/@lezer/")
          )
            return "codemirror";
          if (id.includes("/pdfjs-dist/") && !id.includes("?worker"))
            return "pdfjs";
          if (id.includes("node_modules"))
            return id.includes("/zod/")
              ? "schema"
              : id.includes("/@xyflow/") || id.includes("/d3-")
                ? "flow"
                : "vendor";
        },
      },
    },
  },
}));
