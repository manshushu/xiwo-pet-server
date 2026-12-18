'use strict';

const fs=require('fs');
const path=require('path');
const os=require('os');
const {spawn}=require('child_process');

// No production or existing class files are loaded. Both endpoints bind to loopback only.
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xiwo-training-preview-'));
const port=process.argv[2]||'43161';
const password='Training-Test-716';
process.env.XIWO_DATA_DIR=dir;
process.env.XIWO_BIND_HOST='127.0.0.1';
process.env.PORT=port;
const data=require('../src/services/data-store');
data.updateStudent(1,s=>{
    s.passwordHash=require('bcryptjs').hashSync(password,8);
    s.displayName='训练营测试同学';
    s.pet.hasChosenStarter=true;
    s.pet.level=1;
});
const child=spawn(process.execPath,[path.join(__dirname,'../src/server.js')],{stdio:'inherit',windowsHide:true});
console.log('本机预览 http://127.0.0.1:'+port+'/student/login.html · s01 / '+password);
console.log('教师预览 http://127.0.0.1:'+port+'/teacher/');
process.on('SIGINT',()=>child.kill());
process.on('SIGTERM',()=>child.kill());
child.on('exit',code=>process.exitCode=code||0);
