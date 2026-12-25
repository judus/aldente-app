import { defineConfig } from "vite";
export default defineConfig({
  define: { "import.meta.env.ALDENTE_CONNECTED": "true" },
  resolve: { dedupe: ["react", "react-dom", "zod"] },

  worker: {
    format: "es",
    rollupOptions: { output: { entryFileNames: "assets/worker-[hash].js" } },
  },
  build: {
    target: "es2022",
    cssCodeSplit: false,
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
