import { build } from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

await build({
  stdin: {
    contents: `
      export { executePineScript } from './src/engine/pine/runtime.ts';
      export { autoFixPineForTradingView, validatePineForTradingView, applyInputsToPineCode } from './src/engine/pine/validator.ts';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
  outfile: path.join(root, 'server/pine-engine.mjs'),
  minify: false,
});

console.log('✓ Built server/pine-engine.mjs from src/engine/pine/*.ts');
