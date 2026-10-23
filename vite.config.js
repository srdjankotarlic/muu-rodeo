import {defineConfig} from 'vite';
import {readdir,writeFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
export default defineConfig({
 server:{watch:{ignored:['**/release/**','**/screenshots/**','**/assets/icon.iconset/**','**/.openai/**']}},
 build:{rollupOptions:{output:{manualChunks(id){if(id.includes('node_modules/three'))return 'three';}}}},
 plugins:[{name:'offline-game',async closeBundle(){const root=resolve('dist');async function walk(dir){let out=[];for(const ent of await readdir(dir,{withFileTypes:true})){if(ent.name==='sw.js')continue;const path=resolve(dir,ent.name);if(ent.isDirectory())out.push(...await walk(path));else out.push('./'+relative(root,path).replaceAll('\\','/'));}return out;}const files=await walk(root),revision=files.find(f=>f.includes('/index-')&&f.endsWith('.js'))||'3';await writeFile(resolve(root,'sw.js'),`const CACHE=${JSON.stringify('muu-3-'+revision)},FILES=${JSON.stringify(files)};self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));});self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('muu-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match('./index.html'):Response.error())));});`);}}]
});
