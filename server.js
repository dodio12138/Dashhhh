const { startServer } = require('./src/server');

startServer().catch((error) => {
  console.error('failed to start server', error);
  process.exit(1);
});
