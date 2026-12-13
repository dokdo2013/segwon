import tseslint from "typescript-eslint";
import hana from "@dokdo2013/hana-ui-eslint";

export default [
  { ignores: ["dist", "node_modules", ".venv", ".wrangler", "pipeline", "workers", "scripts", "functions", "tests", "deps"] },
  ...tseslint.configs.recommended,
  hana.configs.strict,
  {
    files: ["src/mapview.ts", "src/map-naver.ts", "src/map-osm.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
  {
    files: ["src/brand-ui.ts"],
    rules: {
      "@hana/no-hardcoded-color": "off",
    },
  },
];
