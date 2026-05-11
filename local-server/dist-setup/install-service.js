var Service = require('node-windows').Service;
var path = require('path');

// Create a new service object
var svc = new Service({
  name: 'TechDineLocalServer',
  description: 'Hafiz Sons Local Node.js Server for Order Syncing.',
  script: path.join(__dirname, 'server.js'),
  env: [{
    name: "NODE_ENV",
    value: "production"
  }]
});

// Listen for the "install" event, which indicates the
// process is available as a service.
svc.on('install', function() {
  console.log('✅ Service Installed Successfully!');
  svc.start();
});

// Just in case this already exists, let's handle errors
svc.on('alreadyinstalled', function() {
  console.log('⚠️ Service is already installed.');
});

svc.install();
