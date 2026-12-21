import js from "@eslint/js";
import globals from "globals";
import react from "@eslint-react/eslint-plugin";

export default [
  { ignores: ["frontend/dist/**", "verification/screenshots/**"] },
  js.configs.recommended,
  {
    languageOptions: { globals: globals.nodeBuiltin },
    rules: { "no-unused-vars": ["error", { argsIgnorePattern: "^_" }] },
  },
  {
    files: ["frontend/src/**/*.{jsx,js}"],
    plugins: { react },
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "no-unused-vars": [
        "error",
        { varsIgnorePattern: "^[A-Z]", argsIgnorePattern: "^_" },
      ],
      "react/no-missing-key": "error",
      "react/no-duplicate-key": "error",
    },
  },
];
