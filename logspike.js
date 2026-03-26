#!/usr/bin/env node

import { parseArgs } from './src/args.js';
import { createTailer } from './src/tailer.js';
import { RollingWindow } from './src/detector.js';
import { createDispatcher } from './src/dispatcher.js';
import { log, die } from './src/logger.js';

const VERSION = '0.1.0';

async function main() {
  const args = parseArgs(process.argv.slice(2), VERSION);

  const pattern = new RegExp(args.pattern, 'i');
  const window  = new RollingWindow(args.window * 1000, args.threshold);
  const dispatch = createDispatcher(args);

  log('info', `logspike v${VERSION} started`);
  log('info', `pattern    : ${args.pattern}`);
  log('info', `threshold  : ${args.threshold} errors / ${args.window}s window`);
  log('info', `source     : ${args.source}`);
  if (args.webhook)   log('info', `webhook    : ${args.webhook}`);
  if (args.slack)     log('info', `slack      : configured`);
  if (args.pagerduty) log('info', `pagerduty  : configured`);
  log('info', '---');

  const tailer = createTailer(args);

  tailer.on('line', (line) => {
    if (!pattern.test(line)) return;

    const spikeCount = window.record(line);
    if (spikeCount !== null) {
      log('spike', `${spikeCount} errors in ${args.window}s window — dispatching alerts`);
      dispatch(spikeCount, args.window, window.getSamples()).catch(err => {
        log('error', `dispatch failed: ${err.message}`);
      });
    }
  });

  tailer.on('error', (err) => {
    log('error', err.message);
    if (args.source !== 'stdin') process.exit(1);
  });

  process.on('SIGINT',  () => { log('info', 'shutting down'); process.exit(0); });
  process.on('SIGTERM', () => { log('info', 'shutting down'); process.exit(0); });
}

main();