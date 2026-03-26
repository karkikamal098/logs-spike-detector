const RESET  = '\x1b[0m';
const GRAY   = '\x1b[90m';
const RED    = '\x1b[31m';
const YELLOW = '\x1b[33m';
const GREEN  = '\x1b[32m';
const CYAN   = '\x1b[36m';
const BOLD   = '\x1b[1m';

const LEVELS = {
  info:  `${GRAY}info ${RESET}`,
  warn:  `${YELLOW}warn ${RESET}`,
  error: `${RED}error${RESET}`,
  spike: `${BOLD}${RED}SPIKE${RESET}`,
  alert: `${GREEN}alert${RESET}`,
};

export function log(level, msg) {
  const ts    = new Date().toISOString();
  const label = LEVELS[level] ?? level;
  console.error(`${GRAY}${ts}${RESET}  ${label}  ${msg}`);
}

export function die(msg) {
  log('error', msg);
  process.exit(2);
}