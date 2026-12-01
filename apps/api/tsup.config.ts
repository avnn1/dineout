import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts", "src/vercel.ts"],
  format: ["esm"],
  target: "node20",
  outDir: "dist",
  clean: true,
  splitting: false,
  noExternal: ["@dineout/shared"],
});
