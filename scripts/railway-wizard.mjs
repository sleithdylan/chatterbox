#!/usr/bin/env node
// Interactive, human-in-the-loop walkthrough for publishing a Railway
// template for this repo. Not application code, maintainer tooling only.
// Does not call Railway's API; Railway has no repo-file-only deploy-button
// mechanism, so this just prompts through the manual dashboard steps and
// emits the README badge markdown once you have a real template code.
//
// Usage: node scripts/railway-wizard.mjs

import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { execSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const TOTAL_STAGES = 7;

const rl = createInterface({ input: stdin, output: stdout });

async function ask(question) {
  const answer = await rl.question(`${question} `);
  return answer.trim();
}

async function confirm(question) {
  const answer = await ask(`${question} (y/n)`);
  return /^y(es)?$/i.test(answer);
}

function stage(n, title) {
  console.log(`\n[Stage ${n}/${TOTAL_STAGES}] ${title}\n`);
}

// Cross-platform browser open, including WSL (where neither `open` nor
// `xdg-open` reaches the host browser, but `cmd.exe /c start` does).
function openUrl(url) {
  const isWsl =
    process.platform === 'linux' &&
    existsSync('/proc/version') &&
    /microsoft/i.test(readFileSync('/proc/version', 'utf8'));

  let cmd;
  let args;
  if (process.platform === 'win32') {
    cmd = 'cmd';
    args = ['/c', 'start', '', url];
  } else if (isWsl) {
    cmd = 'cmd.exe';
    args = ['/c', 'start', url];
  } else if (process.platform === 'darwin') {
    cmd = 'open';
    args = [url];
  } else {
    cmd = 'xdg-open';
    args = [url];
  }

  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
    console.log(`Opened: ${url}`);
  } catch {
    console.log(`Open this URL manually: ${url}`);
  }
}

const ENV_VARS = [
  ['NODE_ENV', 'set to production'],
  ['PORT', 'Railway injects its own PORT — leave this unset unless you need a fixed value'],
  ['APP_NAME', 'service name used in logs + X-App-Name header'],
  ['DISCORD_BOT_TOKEN', 'from the Discord Developer Portal'],
  ['DISCORD_CLIENT_ID', 'Discord application (client) ID'],
  ['DISCORD_GUILDS', 'JSON array: [{"name":"...","guildId":"..."}]'],
  ['OWNER_DISCORD_USER_ID', "Discord user ID of the bot's owner"],
  [
    'PERSONA_DATA_JSON',
    'JSON object matching persona-data.example.ts — see README "Deploy on Railway"',
  ],
  ['ANTHROPIC_API_KEY', 'Anthropic API key for Claude'],
  ['FISH_API_KEY', 'Fish Audio API key'],
  ['FISH_VOICE_ID', 'Fish Audio voice ID to clone'],
  ['OWNER_FISH_VOICE_ID', 'optional — leave unset unless you are the owner'],
  ['REPLY_LANGUAGE', 'default Auto (matches the speaker\'s own language)'],
  ['ATTENTION_WINDOW_SECONDS', 'default 600'],
  ['TTS_STREAM_PLAYBACK', 'default false'],
  ['APPEAR_OFFLINE', 'default false'],
  ['WAKE_ON_GREETING', 'default false'],
  ['TRANSCRIPT_RETENTION_DAYS', 'default 30'],
];

async function main() {
  console.log('Railway template wizard — walks you through the manual');
  console.log('dashboard steps needed to publish a Chatterbox template.');
  console.log("This script does not touch Railway's API; it's a checklist.");

  stage(1, 'Confirm persona-data.ts exists (for the local docker build below)');
  const personaPath = path.join(REPO_ROOT, 'src/claude-reply/persona-data.ts');
  if (existsSync(personaPath)) {
    console.log(`Found ${path.relative(REPO_ROOT, personaPath)} — good.`);
  } else {
    console.log(`Missing: ${path.relative(REPO_ROOT, personaPath)}`);
    console.log('The Docker build imports this file at build time; a missing file fails');
    console.log('`docker build` itself, not container start. Create it with:');
    console.log('  cp src/claude-reply/persona-data.example.ts src/claude-reply/persona-data.ts');
    console.log('then fill in your own persona before continuing.');
    if (!(await confirm('Created persona-data.ts and ready to continue?'))) {
      console.log('\nExiting. Re-run once persona-data.ts exists.');
      rl.close();
      return;
    }
  }
  console.log('\nNote: Railway builds from a plain git checkout, so persona-data.ts (gitignored)');
  console.log(
    "won't be there even though it is on your machine. That's what the PERSONA_DATA_JSON",
  );
  console.log('variable in Stage 4 is for — set it there, not just locally.');

  stage(2, 'Confirm the Dockerfile builds locally');
  console.log('Running `docker build .` — this can take a minute...\n');
  try {
    execSync('docker build .', { cwd: REPO_ROOT, stdio: 'inherit' });
    console.log('\nBuild succeeded.');
  } catch {
    console.log('\n`docker build .` failed — see output above.');
    if (!(await confirm('Continue anyway?'))) {
      console.log('\nFix the build before continuing. Exiting.');
      rl.close();
      return;
    }
  }

  stage(3, 'Create a new Railway project from this GitHub repo');
  console.log('On the Railway dashboard: New Project → Deploy from GitHub repo →');
  console.log('select sleithdylan/chatterbox.');
  openUrl('https://railway.app/new');
  await confirm('Created the project?');

  stage(4, 'Set each required env var as a service variable');
  console.log('On the service → Variables tab, add:\n');
  for (const [name, note] of ENV_VARS) {
    console.log(`  - ${name}  (${note})`);
  }
  console.log('\nThese are your own secrets — type them straight into the Railway UI,');
  console.log('not into this terminal.');
  await confirm('\nSet all of the above as service variables?');

  stage(5, 'Attach a volume for persistent data');
  console.log('On the service → Volumes tab → New Volume →');
  console.log('mount path: /app/data');
  console.log('(matches the `data` volume in docker-compose.yml — persists data/consent.json)');
  await confirm('Attached the volume?');

  stage(6, 'Verify the deploy is healthy before publishing a template');
  console.log('Wait for the deploy to finish, then check:');
  console.log('  - Deployments tab shows a successful/active deploy');
  console.log('  - GET /health on the public domain returns 200');
  await confirm('Deploy is up and healthy?');

  stage(7, 'Publish the template');
  console.log('On the service → ⋯ menu → Create Template.');
  console.log('On the resulting template page → Publish.');
  await confirm('Clicked Create Template, then Publish?');

  const templateCode = await ask(
    '\nPaste the template code Railway gave you (the part of the template' +
      '\nURL after /template/):',
  );

  if (!templateCode) {
    console.log('\nNo template code entered. Exiting without badge markdown.');
    rl.close();
    return;
  }

  const badgeMarkdown = `[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/template/${templateCode})`;

  console.log('\nDone. README badge markdown:\n');
  console.log(badgeMarkdown);

  const readmePath = path.join(REPO_ROOT, 'README.md');
  if (
    existsSync(readmePath) &&
    (await confirm(
      '\nWrite this into README.md now, replacing the placeholder badge? (file only, not committed)',
    ))
  ) {
    const readme = readFileSync(readmePath, 'utf8');
    const placeholder =
      '[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/template/<TEMPLATE_CODE>)';
    if (readme.includes(placeholder)) {
      writeFileSync(readmePath, readme.replace(placeholder, badgeMarkdown));
      console.log('Updated README.md. Review the diff and commit when ready.');
    } else {
      console.log("Couldn't find the placeholder badge line in README.md — paste the");
      console.log('markdown above in by hand.');
    }
  }

  rl.close();
}

main();
