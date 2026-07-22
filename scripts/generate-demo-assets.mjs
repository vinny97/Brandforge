import sharp from "sharp";
import { fileURLToPath } from "node:url";

const logo = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" rx="120" fill="#6F4E37"/><circle cx="256" cy="230" r="122" fill="#F4EDE4"/><path d="M177 221h158v57c0 56-35 91-79 91s-79-35-79-91z" fill="#C45A2D"/><path d="M335 238h26c44 0 44 72 0 72h-28" fill="none" stroke="#F4EDE4" stroke-width="25"/><text x="256" y="450" text-anchor="middle" fill="#F4EDE4" font-family="Arial" font-weight="700" font-size="30">DEMO ASSET</text></svg>`;
const product = `<svg width="1200" height="1200" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#E7C39F"/><stop offset="1" stop-color="#8D4B32"/></linearGradient></defs><rect width="1200" height="1200" fill="url(#g)"/><ellipse cx="770" cy="930" rx="310" ry="70" fill="#4D2B20" opacity=".28"/><path d="M610 340h390v400c0 150-88 235-195 235s-195-85-195-235z" fill="#F6E6D1"/><path d="M1000 450h70c130 0 130 220 0 220h-75" fill="none" stroke="#F6E6D1" stroke-width="65"/><circle cx="805" cy="485" r="150" fill="#6F4E37"/><text x="72" y="1120" fill="#FFF" font-family="Arial" font-weight="700" font-size="30">CANAL STREET COFFEE · DEMO PRODUCT IMAGE</text></svg>`;
await sharp(Buffer.from(logo))
  .png()
  .toFile(fileURLToPath(new URL("../public/demo/canal-street-coffee-logo-demo.png", import.meta.url)));
await sharp(Buffer.from(product))
  .png()
  .toFile(fileURLToPath(new URL("../public/demo/canal-street-coffee-product-demo.png", import.meta.url)));
