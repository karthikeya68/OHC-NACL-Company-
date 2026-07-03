const { exec } = require('child_process');

console.log('===================================================');
console.log('             CareTaker System Launcher');
console.log('             (MySQL Edition)          ');
console.log('===================================================');

(async () => {
    console.log('[INFO] Starting CareTaker Web Server...');
    
    // Start Express App
    require('./app.js');

    // Open Browser
    setTimeout(() => {
        const url = 'http://localhost:9012';
        console.log(`[INFO] Application ready! Opening browser at ${url}`);
        exec(`start ${url}`);
    }, 1500);

})();
