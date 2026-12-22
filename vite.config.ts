import { defineConfig } from "vite";
export default defineConfig({
  resolve: { dedupe: ["react", "react-dom", "zod"] },
  server: {
    proxy: { "/runs": process.env.WERFT_RUNNER ?? "http://127.0.0.1:8010" },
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
