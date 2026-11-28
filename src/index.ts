import 'dotenv/config';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { startDiscordBot } from './discord-bot/bot';
import { loadEnv } from './env';
import { logger } from './logger';

const log = logger.child({ module: 'index' });

const env = loadEnv();
const app = createApp(env);

serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  log.info(`${env.APP_NAME} listening on http://localhost:${info.port}`);
});

try {
  await startDiscordBot(env);
} catch (error: unknown) {
  log.error({ error }, 'Failed to start the Discord bot');
}

export default app;
