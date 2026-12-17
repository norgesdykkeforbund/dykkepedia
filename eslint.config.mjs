import nextPlugin from "@next/eslint-plugin-next";
import tseslint from "typescript-eslint";

export default [
  { ignores: [
    ".claude/**", ".next/**", ".next-*/**", "out/**", "dist/**", "build/**", "node_modules/**",
    "coverage/**", "playwright-report/**", "test-results/**", "data/**", "next-env.d.ts",
  ] },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: {
      "@next/next": nextPlugin,
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
    },
  },
  {
    // Links prefetch only on hover or keyboard focus (components/hover-prefetch-link.tsx): a plain next/link
    // prefetches every link in view, which made most of a visit's requests to Vercel (docs/roadmap-2026-12.md, cost).
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    ignores: ["components/hover-prefetch-link.tsx", "components/site-search.tsx", "components/map/add-here-menu.tsx"],
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "next/link", message: "Import Link from @/components/hover-prefetch-link: it prefetches on hover, not in view." }] }],
    },
  },
];
