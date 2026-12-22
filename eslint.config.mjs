import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({ baseDirectory: __dirname });

// The app is four modules on a shared base (src/lib, src/components/ui). These
// rules are what keep them separate:
//  - a module reaches another only through its index (`@/modules/mind`), so it
//    can call exported functions but never import the other's tables;
//  - Home never imports Money: no money outside the Money tab;
//  - the shared base knows nothing about modules, and nothing imports routes.
// Routes (src/app) and the shell compose modules, so they are not restricted.
const MODULES = ["home", "body", "mind", "money"];

const noRoutes = {
  regex: "^@/app/",
  message: "Routes compose modules, not the other way round. Move the shared code into the module.",
};

const moduleBoundaries = MODULES.map((name) => {
  const others = MODULES.filter((m) => m !== name).join("|");
  return {
    files: [`src/modules/${name}/**/*.{ts,tsx}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            noRoutes,
            {
              regex: `^@/modules/(${others})/`,
              message: "Import another module only through its index, and never its tables.",
            },
            {
              regex: `^(\\.\\./)+(modules/)?(${others})(/|$)`,
              message: "Use the @/modules/<name> index to reach another module.",
            },
            ...(name === "home"
              ? [{ regex: "^@/modules/money$", message: "Money is never shown outside the Money tab." }]
              : []),
          ],
        },
      ],
    },
  };
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // The `_` prefix is this codebase's convention for deliberately unused
      // bindings (dropped rest-destructure keys, ignored params).
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  ...moduleBoundaries,
  {
    files: ["src/lib/**/*.{ts,tsx}", "src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            noRoutes,
            { regex: "^@/modules/", message: "The shared base must not depend on a module." },
          ],
        },
      ],
    },
  },
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "build/**",
      "public/**",
      "graphify-out/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
