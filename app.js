// Startup file for DirectAdmin "Setup Node.js App" (Phusion Passenger).
// On every start it brings the database up to date, then starts serving. Passenger sets PORT; locally 3000.
require('dotenv').config();
const { migrate } = require('./scripts/migrate');
const { log } = require('./server/lib/log');
const app = require('./server/app');

const port = process.env.PORT || 3000;

migrate({ log: (msg) => log.info(`migrate: ${msg}`) })
  .catch((err) => log.error('migration failed; starting anyway so the site stays up', { err }))
  .finally(() => {
    app.listen(port, () => log.info('DrFix started', { port: String(port) }));
  });
