// The built ./unstable entry (pnpm run build): it leaves its libraries to the
// consumer's bundler, so they must be packages a consumer installs with Free,
// imported as Node's own ESM resolution finds them.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';

const entry = path.resolve('dist/leaflet-geoman-unstable.js');
const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'));

describe('./unstable entry', () => {
  it('bundles no library code', () => {
    const { sources } = JSON.parse(fs.readFileSync(`${entry}.map`, 'utf8'));
    expect(
      (sources as string[]).filter((s) => s.includes('node_modules'))
    ).to.deep.eq([]);
  });

  it('imports only packages installed with Free', async () => {
    const { metafile } = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      metafile: true,
      format: 'esm',
      packages: 'external',
      logLevel: 'silent',
    });
    const imported = Object.values(metafile.inputs).flatMap((input) =>
      input.imports.filter((i) => i.external).map((i) => i.path)
    );
    const packages = new Set(
      imported.map((p) => p.match(/^(@[^/]+\/)?[^/]+/)![0])
    );
    expect(packages.size).to.be.greaterThan(1);
    const installed = [
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ];
    expect([...packages].filter((p) => !installed.includes(p))).to.deep.eq([]);
  });

  it("loads with Node's ESM resolution", () => {
    const { status, stderr } = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const m = await import(${JSON.stringify(pathToFileURL(entry).href)});
        if (typeof m.PM !== 'object' || typeof m.EditLine !== 'function') process.exit(2);`,
      ],
      { encoding: 'utf8' }
    );
    // a Node warning may go to stderr; a failed load reports an Error
    expect(stderr).not.to.contain('Error');
    expect(status).to.eq(0);
  });
});
