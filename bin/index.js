#!/usr/bin/env node
import 'dotenv/config';
import { runStdioServer } from '../src/server.js';

runStdioServer().catch((err) => {
  console.error('[Discord MCP] Fatal error:', err);
  process.exit(1);
});
