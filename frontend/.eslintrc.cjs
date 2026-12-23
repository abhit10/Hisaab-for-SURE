module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    ecmaFeatures: { jsx: true },
  },
  extends: ["eslint:recommended", "plugin:react-hooks/recommended"],
  env: { browser: true, es2022: true },
  rules: {
    "no-unused-vars": "off",
    "no-undef": "off",
    "react-hooks/exhaustive-deps": "error",
  },
};
