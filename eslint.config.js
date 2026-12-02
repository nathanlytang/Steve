import js from "@eslint/js";
import globals from "globals";
import tsPlugin from "@typescript-eslint/eslint-plugin";

export default [
    { ignores: ["dist/", "node_modules/", "backups/"] },
    js.configs.recommended,
    ...tsPlugin.configs["flat/recommended"],
    {
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: globals.node,
        },
        rules: {
            eqeqeq: ["error", "always"],
            semi: ["warn", "always"],
            // mcquery and mcping-js have no types
            "@typescript-eslint/no-explicit-any": "off",
            "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": "allow-with-description" }],
        },
    },
];
