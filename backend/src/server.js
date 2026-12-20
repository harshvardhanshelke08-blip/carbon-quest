import app from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.port, () => {
  console.log(
    `Carbon Quest API running on http://localhost:${env.port} (${env.nodeEnv})`
  );
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${env.port} is already in use. Update PORT in backend/.env to an available port.`
    );
    process.exit(1);
  }
  console.error('Failed to start server:', error);
  process.exit(1);
});
