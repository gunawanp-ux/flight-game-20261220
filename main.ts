// main.ts — hand-in for Skyline Courier.
// Copies game/ and screenshots/ to the output directory and writes dossier.json
// with the kit's buildDossier, exactly as the competition rules describe.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(out, { recursive: true });
cpSync(join(root, "game"), join(out, "game"), { recursive: true });
cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });

const dossier = await buildDossier(root, { text_max_bytes: 163840 });
writeFileSync(join(out, "dossier.json"), dossier);
console.log("Skyline Courier handed in: game/, screenshots/ and dossier.json written to", out);
