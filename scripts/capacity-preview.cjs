// Run from any directory; regenerates a local test page from the current app.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../Website');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
const page=source.replace('"imports": {','"imports": {"./project-data.mjs":"./project-capacity-fixture.mjs",').replace('<body>','<body><div style="position:fixed;z-index:110;top:0;left:50%;transform:translateX(-50%);background:#172017;color:#f2e4c6;padding:4px 14px;font:12px Georgia">Capacity test · 73 sample volumes</div>');
fs.writeFileSync(path.join(root,'project-capacity.html'),page);
console.log('Capacity fixture: /project-capacity.html?projects=bookshelf');
