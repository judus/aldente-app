import { defineConfig } from "vite";
export default defineConfig({
  plugins: [
    {
      name: "studio-dependencies",
      apply: (_, env) => env.command === "build" && env.mode === "laravel",
      generateBundle(_, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type !== "chunk") continue;
          for (const id of file.moduleIds) {
            if (
              /\/(src\/poster|backend\/dist|@werft\/poster-engine)\//.test(id)
            )
              this.error("Poster module included in Studio: " + id);
          }
        }
      },
    },
  ],
  resolve: { dedupe: ["react", "react-dom", "zod"] },
  server: {
    proxy: { "/runs": process.env.WERFT_RUNNER ?? "http://127.0.0.1:8010" },
  },
  worker: {
    format: "es",
    rollupOptions: { output: { entryFileNames: "assets/worker-[hash].js" } },
  },
  build: {
    target: "es2022",
    rollupOptions: {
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
});
