// Builds the plugins that ship with the app from plugins-src/<name>/index.ts into plugins/tools/<name>.plugin.js.
// The result is committed and compiled into the exe (src-tauri/src/bundled.rs); `npm run build` rebuilds it first.
import { build } from 'esbuild';

for (const name of ['providers']) {
  await build({ entryPoints: [`plugins-src/${name}/index.ts`], bundle: true, format: 'esm', target: 'es2022', minify: true, charset: 'utf8', outfile: `plugins/tools/${name}.plugin.js`, logLevel: 'warning' });
}
