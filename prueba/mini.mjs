import { _android } from 'playwright';
const [d] = await _android.devices(); console.log(d.model());
const c = await d.launchBrowser(); console.log('abrió'); const p = await c.newPage(); await p.goto('https://example.com'); console.log(await p.title()); await d.close();
