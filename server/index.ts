import { createApp } from './app.js';
import { SERVER_CONFIG } from './config.js';

const app = createApp();

app.listen(SERVER_CONFIG.port, () => {
  console.info(
    `UrbanAQ Assist server listening on http://localhost:${SERVER_CONFIG.port} (${SERVER_CONFIG.nodeEnv})`,
  );
});

