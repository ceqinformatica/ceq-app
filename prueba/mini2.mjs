import { chromium } from 'playwright';
try { const b = await chromium.connectOverCDP('http://localhost:9222'); const c = b.contexts()[0]; const p = c.pages()[0] ?? await c.newPage(); await p.goto('https://example.com'); console.log('CDP', await p.title()); } catch (e) { console.log('CDP mal', String(e).slice(0, 500)); }
process.exit(0);
