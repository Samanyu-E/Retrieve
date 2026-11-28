import { mkdir, copyFile } from "node:fs/promises";
await mkdir("public/vendor", { recursive: true });
await copyFile("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/vendor/pdf.worker.min.mjs");
await copyFile("node_modules/tesseract.js/dist/worker.min.js", "public/vendor/tesseract.worker.min.js");
