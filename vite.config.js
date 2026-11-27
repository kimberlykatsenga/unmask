import { defineConfig } from "vite";

export default defineConfig({
  test: {
    environment: "node",
    coverage: {
      provider: "v8",
      include: [
        "src/engine.js",
        "src/rules.js",
        "src/storage.js",
        "src/samples.js",
      ],
    },
  },
});
