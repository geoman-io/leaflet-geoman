import * as esbuild from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const plugins: esbuild.Plugin[] = [
  {
    name: 'my-plugin',
    setup(build) {
      let count = 0;
      build.onEnd(({ errors, warnings }) => {
        count++;
        const message =
          errors.length === 0 && warnings.length === 0
            ? 'Build completed.'
            : `Build completed with ${errors.length} error(s) and ${warnings.length} warning(s).`;
        console.log(`[BUILD #${count.toString().padStart(3, '0')}]:`, message);
      });
    },
  },
];

// The ES module: imports Leaflet from 'leaflet', for bundlers and import maps
const buildOptions: esbuild.BuildOptions = {
  bundle: true,
  entryPoints: ['./src/js/index.ts'],
  format: 'esm',
  external: ['leaflet'],
  loader: {
    '.js': 'jsx',
    '.css': 'css',
    '.svg': 'dataurl',
  },
  outfile: './dist/leaflet-geoman.js',
  sourcemap: true,
  // Left for the app's bundler, which sets it for development or production
  define: { 'process.env.NODE_ENV': 'process.env.NODE_ENV' },
};

// Resolves 'leaflet' to the global `L` of Leaflet's leaflet-global.js
const leafletGlobal: esbuild.Plugin = {
  name: 'leaflet-global',
  setup(build) {
    build.onResolve({ filter: /^leaflet$/ }, () => ({
      path: 'leaflet',
      namespace: 'leaflet-global',
    }));
    build.onLoad({ filter: /.*/, namespace: 'leaflet-global' }, () => ({
      contents: 'module.exports = globalThis.L;',
      loader: 'js',
    }));
  },
};

// ./unstable leaves every package import to the consumer's bundler, so a
// package that bundles it and imports the same libraries itself, such as
// Leaflet-Geoman Pro, ships each of them once. Only packages Free depends on
// may be imported, since those are what a consumer installs with it.
const manifest = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
const installedWithFree = new Set([
  ...Object.keys(manifest.dependencies),
  ...Object.keys(manifest.peerDependencies),
]);
const externalPackages: esbuild.Plugin = {
  name: 'external-packages',
  setup(build) {
    build.onResolve({ filter: /^[^./]/ }, async (args) => {
      // the build.resolve call below, which finds the file
      if (args.pluginData === externalPackages) return undefined;
      const name = args.path.match(/^(@[^/]+\/)?[^/]+/)![0];
      if (!installedWithFree.has(name)) {
        return {
          errors: [
            {
              text: `'${args.path}' is from '${name}', which is not in dependencies or peerDependencies`,
            },
          ],
        };
      }
      if (args.path === name) {
        return { path: args.path, external: true };
      }
      // Node's ESM resolution needs the file of a subpath in a package
      // without an exports map, such as lodash/get.js for 'lodash/get'
      const resolved = await build.resolve(args.path, {
        kind: args.kind,
        resolveDir: args.resolveDir,
        pluginData: externalPackages,
      });
      if (resolved.errors.length > 0) {
        return { errors: resolved.errors };
      }
      const file = resolved.path.split(path.sep).join('/');
      const marker = `/node_modules/${name}/`;
      const at = file.lastIndexOf(marker);
      // such as a link: or file: dependency
      if (at < 0) {
        return {
          errors: [
            { text: `'${args.path}' resolved outside node_modules: ${file}` },
          ],
        };
      }
      const root = file.slice(0, at + marker.length);
      const { exports } = JSON.parse(
        fs.readFileSync(`${root}package.json`, 'utf8')
      );
      return {
        path: exports ? args.path : `${name}/${file.slice(root.length)}`,
        external: true,
      };
    });
    // Nothing from node_modules may be bundled, even through a relative path
    build.onEnd(({ metafile }) => {
      // no metafile when the build failed
      if (!metafile) return;
      const bundled = Object.keys(metafile.inputs).filter((input) =>
        input.includes('node_modules')
      );
      if (bundled.length > 0) {
        throw new Error(`./unstable bundles ${bundled.join(', ')}`);
      }
    });
  },
};

// The script build: adds Leaflet-Geoman to the global `L`
const globalOptions: esbuild.BuildOptions = {
  ...buildOptions,
  entryPoints: ['./src/js/global.ts'],
  format: 'iife',
  external: [],
  outfile: './dist/leaflet-geoman-global.js',
  // esbuild's default: development for the .js, production for the .min.js
  define: {},
};

// Keep demo script URLs and classic-script globals unchanged. Their sources
// are checked as isolated modules, but these browser scripts retain their
// original global/classic execution model.
const demoOptions: esbuild.BuildOptions = {
  entryPoints: [
    'demo/customcontrols.ts',
    'demo/demo-canvas.ts',
    'demo/demo.ts',
    'demo/devpanel/DevPanel.ts',
    'demo/devpanel/modules/EventLogger.ts',
    'demo/devpanel/modules/GeoJSONTools.ts',
    'demo/devpanel/modules/LayerInspector.ts',
    'demo/devpanel/modules/StateInspector.ts',
    'demo/events.ts',
    'demo/index.ts',
    'test-page.ts',
  ],
  outdir: '.',
  outbase: '.',
  sourcemap: true,
  tsconfigRaw: {
    compilerOptions: { target: 'ESNext' },
  },
};

if (process.env.DEV) {
  // Watch in dev mode (non-minified for easier debugging)
  const ctx = await esbuild.context({
    ...buildOptions,
    minify: false,
    plugins,
  });
  const globalCtx = await esbuild.context({
    ...globalOptions,
    plugins: [leafletGlobal],
  });
  await globalCtx.watch();
  const demoCtx = await esbuild.context(demoOptions);
  await demoCtx.watch();
  await ctx.watch();
  console.log('watching...');
  const { hosts, port } = await ctx.serve({
    port: 5500,
    servedir: '.',
    fallback: './index.html',
  });
  console.log(`Serving app at http://${hosts[0] || 'localhost'}:${port}/demo`);
} else {
  // Clean /dist folder
  fs.rmSync('./dist', { recursive: true, force: true });

  // Build the non-minified bundle (leaflet-geoman.js + leaflet-geoman.css)
  await esbuild.build({ ...buildOptions, minify: false, plugins });

  // Build the minified bundle (leaflet-geoman.min.js). It is not in the
  // package's exports, so only pages that load it by URL, such as through an
  // import map, use it: built as production, like the script build's .min.js.
  await esbuild.build({
    ...buildOptions,
    minify: true,
    outfile: './dist/leaflet-geoman.min.js',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins,
  });

  // ./unstable for @geoman-io packages, which bundle and minify it themselves.
  // It contains all of the main entry, so they import it instead of `.`.
  // Its dependencies are left to their bundler (see externalPackages).
  await esbuild.build({
    ...buildOptions,
    entryPoints: ['./src/js/unstable.ts'],
    outfile: './dist/leaflet-geoman-unstable.js',
    metafile: true,
    plugins: [...plugins, externalPackages],
  });
  // The e2e fixture loads ./unstable through a bundler, as @geoman-io
  // packages do, since a browser can't resolve its package imports
  await esbuild.build({
    bundle: true,
    entryPoints: ['./dist/leaflet-geoman-unstable.js'],
    format: 'esm',
    external: ['leaflet'],
    outfile: './cypress/fixtures/unstable-bundle.js',
    define: { 'process.env.NODE_ENV': '"development"' },
  });

  // Build the script build and its minified version
  await esbuild.build({ ...globalOptions, plugins: [leafletGlobal] });
  await esbuild.build({
    ...globalOptions,
    minify: true,
    outfile: './dist/leaflet-geoman-global.min.js',
    plugins: [leafletGlobal],
  });

  // The other builds also emit the CSS; ship only leaflet-geoman.css
  for (const name of [
    'leaflet-geoman.min',
    'leaflet-geoman-unstable',
    'leaflet-geoman-global',
    'leaflet-geoman-global.min',
  ]) {
    fs.rmSync(`./dist/${name}.css`, { force: true });
    fs.rmSync(`./dist/${name}.css.map`, { force: true });
  }

  // Replace incorrect closing tag in <\/style>
  const data = fs.readFileSync('./dist/leaflet-geoman.css', 'utf8');
  const result = data.replace(/<\\\/style>/g, '</style>');
  fs.writeFileSync('./dist/leaflet-geoman.css', result, 'utf8');

  await esbuild.build(demoOptions);

  // Copy types
  fs.copyFileSync('leaflet-geoman.d.ts', './dist/leaflet-geoman.d.ts');

  // Generate the types of ./unstable from the source
  // (execSync, so Windows finds tsc.cmd)
  execSync('tsc -p tsconfig.unstable.json', { stdio: 'inherit' });
  // Node's ESM resolution, which TypeScript applies to consumers using
  // NodeNext, needs the file extension in relative imports
  for (const entry of fs.readdirSync('./dist/types', {
    recursive: true,
    encoding: 'utf8',
  })) {
    const file = path.join('./dist/types', entry);
    if (!file.endsWith('.d.ts')) continue;
    // Stylesheet imports are for the bundler; in types they fail under
    // noUncheckedSideEffectImports
    const source = fs
      .readFileSync(file, 'utf8')
      .replace(/^import ['"][^'"]+\.css['"];\r?\n/gm, '');
    const dir = path.dirname(file);
    const resolved = source.replace(
      /((?:from|import|declare module)\s*\(?\s*['"])(\.{1,2}\/[^'"]*)(['"])/g,
      (match, start: string, specifier: string, end: string) => {
        if (fs.existsSync(path.join(dir, `${specifier}.d.ts`))) {
          return `${start}${specifier}.js${end}`;
        }
        if (fs.existsSync(path.join(dir, specifier, 'index.d.ts'))) {
          return `${start}${specifier}/index.js${end}`;
        }
        // Files such as L.PM.Edit have dots in their names, so test for the
        // extensions an import can carry
        if (/\.(js|json|css)$/.test(specifier)) return match;
        // Left as it is, it would type its imports as any
        throw new Error(`${file}: cannot resolve '${specifier}'`);
      }
    );
    fs.writeFileSync(file, resolved);
  }
}
