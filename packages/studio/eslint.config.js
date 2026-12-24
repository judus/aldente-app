import ts from "typescript-eslint";
export default [
  ...ts.configs.recommended,
  { rules: { "@typescript-eslint/no-non-null-assertion": "error" } },
];
