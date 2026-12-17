import { defineConfig } from "eslint/config";

export default defineConfig([
  { ignores: ["data/**", ".skills/**"] },
  {
    rules: {
      "no-unused-vars": ["error", { args: "none" }],
      "no-unreachable": "error",
      "no-dupe-keys": "error",
      "no-unsafe-finally": "error",
      eqeqeq: "error",
    },
  },
]);
