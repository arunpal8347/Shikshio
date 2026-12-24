const fs = require('fs');
const path = require('path');

const externalsPath = path.join(
  __dirname,
  '..',
  'node_modules',
  '@expo',
  'cli',
  'build',
  'src',
  'start',
  'server',
  'metro',
  'externals.js'
);

if (fs.existsSync(externalsPath)) {
  let content = fs.readFileSync(externalsPath, 'utf8');
  if (!content.includes('!x.includes(":")')) {
    const updated = content.replace(
      /\.includes\(x\)/,
      '.includes(x) && !x.includes(":")'
    );
    if (updated !== content) {
      fs.writeFileSync(externalsPath, updated, 'utf8');
      console.log('Patched @expo/cli externals.js for Windows node: built-in modules.');
    }
  }
}
