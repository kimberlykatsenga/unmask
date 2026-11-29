import { defineConfig } from "vite";

export default defineConfig({
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Three.js goes in its own file, which is only downloaded on devices
        // that get the 3D scene (see src/scene-gate.js).
        manualChunks(id) {
          if (id.includes("node_modules/three")) return "three3d";
        },
      },
    },
  },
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
