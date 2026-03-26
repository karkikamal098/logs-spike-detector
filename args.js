import { createReadStream, watchFile, statSync } from 'fs';
import { createInterface }                        from 'readline';
import { EventEmitter }                           from 'events';
import { spawn }                                  from 'child_process';
import { die, log }                               from './logger.js';

export function createTailer(args) {
  if (args.stdin)    return tailStdin();
  if (args.file)     return tailFile(args.file);
  if (args.journald) return tailJournald(args.journald);
}

function tailStdin() {
  const emitter = new EventEmitter();
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', line => emitter.emit('line', line));
  rl.on('close', () => {
    log('info', 'stdin closed');
    process.exit(0);
  });
  return emitter;
}

function tailFile(filePath) {
  const emitter = new EventEmitter();

  let fileSize = 0;
  try {
    fileSize = statSync(filePath).size;
  } catch {
    die(`cannot open file: ${filePath}`);
  }

  function streamFrom(start) {
    const stream = createReadStream(filePath, { start, encoding: 'utf8' });
    const rl     = createInterface({ input: stream, crlfDelay: Infinity });
    rl.on('line', line => {
      if (line.trim()) emitter.emit('line', line);
    });
    stream.on('end', () => {
      fileSize = statSync(filePath).size;
    });
    stream.on('error', err => emitter.emit('error', err));
  }

  streamFrom(fileSize);

  watchFile(filePath, { interval: 250 }, (curr, prev) => {
    if (curr.size > prev.size) {
      streamFrom(prev.size);
    } else if (curr.size < prev.size) {
      log('info', 'file rotated — re-reading from start');
      fileSize = 0;
      streamFrom(0);
    }
  });

  return emitter;
}

function tailJournald(unit) {
  const emitter = new EventEmitter();

  const child = spawn('journalctl', [
    '--unit', unit,
    '--follow',
    '--no-pager',
    '--output', 'short-iso',
    '--lines', '0',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  child.on('error', (err) => {
    if (err.code === 'ENOENT') {
      emitter.emit('error', new Error(
        'journalctl not found — journald tailing requires a systemd-based Linux host'
      ));
    } else {
      emitter.emit('error', err);
    }
  });

  const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
  rl.on('line', line => {
    if (line.trim()) emitter.emit('line', line);
  });

  child.stderr.on('data', d => {
    const msg = d.toString().trim();
    if (msg) log('warn', `journalctl: ${msg}`);
  });

  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      emitter.emit('error', new Error(`journalctl exited with code ${code}`));
    }
  });

  return emitter;
}