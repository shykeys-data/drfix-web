// Startup file for DirectAdmin "Setup Node.js App" (Phusion Passenger).
// Passenger sets PORT; locally we fall back to 3000.
require('dotenv').config();
const app = require('./server/app');

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`DrFix running on port ${port}`);
});
