#!/usr/bin/env node
// Interactive, human-in-the-loop walkthrough for publishing a Railway
// template for this repo. Not application code — maintainer tooling only.
// Does not call Railway's API; Railway has no repo-file-only deploy-button
// mechanism, so this just prompts through the manual dashboard steps and
// emits the README badge markdown once you have a real template code.
//
// Usage: node scripts/railway-wizard.mjs

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const rl = createInterface({ input: stdin, output: stdout });

async function ask(question) {
  const answer = await rl.question(`${question} `);
  return answer.trim();
}

async function confirm(question) {
  const answer = await ask(`${question} (y/n)`);
  return /^y(es)?$/i.test(answer);
}

const ENV_VARS = [
  "NODE_ENV",
  "PORT",
  "APP_NAME",
  "DISCORD_BOT_TOKEN",
  "DISCORD_CLIENT_ID",
  "DISCORD_GUILDS",
  "OWNER_DISCORD_USER_ID",
  "ANTHROPIC_API_KEY",
  "FISH_API_KEY",
  "FISH_VOICE_ID",
  "OWNER_FISH_VOICE_ID",
  "REPLY_LANGUAGE",
  "ATTENTION_WINDOW_SECONDS",
  "TTS_STREAM_PLAYBACK",
  "APPEAR_OFFLINE",
  "WAKE_ON_GREETING",
];

async function main() {
  console.log("Railway template wizard — walks you through the manual");
  console.log("dashboard steps needed to publish a Chatterbox template.");
  console.log("This script does not touch Railway's API; it's a checklist.\n");

  console.log("Step 1: Confirm the Dockerfile builds locally.");
  console.log("  Run: docker build .");
  if (!(await confirm("Did `docker build .` succeed?"))) {
    console.log("\nFix the build before continuing. Exiting.");
    rl.close();
    return;
  }

  console.log("\nStep 2: Create a new Railway project from this GitHub repo.");
  console.log("  Railway dashboard → New Project → Deploy from GitHub repo →");
  console.log("  select sleithdylan/chatterbox.");
  await confirm("Created the project?");

  console.log("\nStep 3: Set each required env var as a service variable.");
  console.log("  On the service → Variables tab, add:");
  for (const name of ENV_VARS) {
    console.log(`    - ${name}`);
  }
  await confirm("Set all of the above as service variables?");

  console.log("\nStep 4: Attach a volume for persistent data.");
  console.log("  On the service → Volumes tab → New Volume →");
  console.log("  mount path: /app/data");
  await confirm("Attached the volume?");

  console.log("\nStep 5: Publish the template.");
  console.log("  On the service → ⋯ menu → Create Template.");
  console.log("  On the resulting template page → Publish.");
  await confirm("Clicked Create Template, then Publish?");

  const templateCode = await ask(
    "\nPaste the template code Railway gave you (the part of the template" +
      "\nURL after /template/):",
  );

  if (!templateCode) {
    console.log("\nNo template code entered. Exiting without badge markdown.");
    rl.close();
    return;
  }

  console.log("\nDone. Paste this into README.md in place of the placeholder badge:\n");
  console.log(
    `[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/template/${templateCode})`,
  );

  rl.close();
}

main();
