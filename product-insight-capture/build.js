// build.js
// Run: node build.js
// Merges capture.js into content.js and inlines capture.css
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'content');

const css = fs.readFileSync(path.join(dir, 'capture.css'), 'utf-8');
let captureJs = fs.readFileSync(path.join(dir, 'capture.js'), 'utf-8');
let contentJs = fs.readFileSync(path.join(dir, 'content.js'), 'utf-8');

// Inline CSS into capture.js
captureJs = captureJs.replace('__CAPTURE_CSS__', css);

// Remove export from capture.js
captureJs = captureJs.replace('export class CapturePopup', 'class CapturePopup');

// Remove import from content.js
contentJs = contentJs.replace("import { CapturePopup } from './capture.js';\n", '');

// Merge
const merged = '// Built by build.js — do not edit directly\n' + captureJs + '\n\n' + contentJs;
fs.writeFileSync(path.join(dir, 'content.js'), merged);
console.log('Built content.js with inlined CSS');
