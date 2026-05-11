var Service = require('node-windows').Service;
var path = require('path');

// Create a new service object
var svc = new Service({
  name: 'TechDineLocalServer',
  script: path.join(__dirname, 'server.js')
});

// Listen for the "uninstall" event
svc.on('uninstall', function() {
  console.log('🗑️ Service Uninstalled Successfully.');
  console.log('The service exists: ', svc.exists);
});

// Uninstall the service.
svc.uninstall();
