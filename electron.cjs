const {app,BrowserWindow,Menu,shell}=require('electron');
const path=require('path');
app.name='Muu Rodeo';
app.whenReady().then(()=>{
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Muu Rodeo',submenu:[{role:'about'},{type:'separator'},{role:'quit'}]},{label:'Игра',submenu:[{role:'reload'},{role:'togglefullscreen'}]},{label:'Прозор',submenu:[{role:'minimize'},{role:'close'}]}]));
 const win=new BrowserWindow({width:1440,height:940,minWidth:800,minHeight:600,backgroundColor:'#193c31',title:'MUU. — Кабловски родео',webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true},show:false});
 win.loadFile(path.join(__dirname,'dist/index.html'));
 win.once('ready-to-show',()=>win.show());
 win.webContents.setWindowOpenHandler(({url})=>{if(/^https:\/\//.test(url))shell.openExternal(url);return {action:'deny'};});
 win.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith('file://'))event.preventDefault();});
});
app.on('window-all-closed',()=>app.quit());
