import { register } from "node:module";

/**
 * Node worker preload hook: maps Next.js's `"server-only"` guard to an empty
 * module without passing `--conditions=react-server` globally.
 *
 * Passing `--conditions=react-server` breaks `react-dom/server` (`renderToStaticMarkup`)
 * in React 19 + Node 22 because `react-dom/server` exports a stripped stub under
 * the `react-server` condition.
 */
const hooksSource = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return {
      shortCircuit: true,
      url: "data:text/javascript,export default {};",
    };
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(hooksSource)}`);
