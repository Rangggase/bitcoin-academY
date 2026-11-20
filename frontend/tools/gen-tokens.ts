// Menulis src/design/tokens.css dari src/design/tokens.ts. Jalankan: npm.cmd run tokens
// (Node 23.6+ menjalankan TypeScript langsung dengan menghapus anotasi tipe.)
import { writeFileSync } from "node:fs";
import { tokensCss } from "../src/design/tokens.ts";

writeFileSync(new URL("../src/design/tokens.css", import.meta.url), tokensCss());
console.log("tokens.css ditulis");
