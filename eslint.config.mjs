import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// The app is a module for each tab, and one for getting started, on a shared
// base (src/lib, src/components/ui). These rules are what keep them separate:
//  - a module reaches another only through its index (`@/modules/mind`), so it
//    can call exported functions but never import the other's tables;
//    Home shows a few figures from Money this way, worked out by Money;
//  - the shared base knows nothing about modules, and nothing imports routes.
// Routes (src/app) and the shell compose modules, so they are not restricted.
const MODULES = ["home", "body", "mind", "money", "start"];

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
          ],
        },
      ],
    },
  };
});

const eslintConfig = [
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      // Rules that came with Next 16 and that older screens don't meet yet. They
      // ask for a different way of writing, not a fix: the compiler leaves such
      // a component as it is. The other new ones are on.
      "react-hooks/globals": "off",
      "react-hooks/immutability": "off",
      "react-hooks/incompatible-library": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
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
