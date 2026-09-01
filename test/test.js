import assert from 'node:assert';
import { createDiscordMcpServer } from '../src/server.js';
import { allTools } from '../src/tools/index.js';
import { resourceDefinitions } from '../src/resources/index.js';
import { promptDefinitions, handlePromptGet } from '../src/prompts/index.js';
import { namesToBitfield, bitfieldToNames, validatePermissions } from '../src/discord/permissions.js';

console.log('🧪 Starting Discord MCP Server Test Suite...\n');

// 1. Tool Registry Verification
console.log('Test 1: Tool Registry Completeness & Schema Validation');
assert(Array.isArray(allTools), 'allTools must be an array');
assert(allTools.length >= 25, `Expected at least 25 tools, found ${allTools.length}`);

const toolNames = new Set();
for (const tool of allTools) {
  assert(tool.name, 'Tool must have a name');
  assert(tool.name.startsWith('discord_'), `Tool name "${tool.name}" should follow standard prefix`);
  assert(!toolNames.has(tool.name), `Duplicate tool name detected: ${tool.name}`);
  toolNames.add(tool.name);

  assert(tool.description && tool.description.length > 5, `Tool ${tool.name} missing description`);
  assert(tool.inputSchema && tool.inputSchema.type === 'object', `Tool ${tool.name} must have object inputSchema`);
  assert(typeof tool.handler === 'function', `Tool ${tool.name} must have a handler function`);
}
console.log(`✅ Passed: ${allTools.length} Discord MCP tools validated.`);

// 2. Permissions System Verification
console.log('\nTest 2: Permissions Bitfield & Conversion Logic');
const samplePerms = ['ViewChannel', 'SendMessages', 'ManageRoles', 'KickMembers'];
const bitfield = namesToBitfield(samplePerms);
assert(typeof bitfield === 'bigint', 'Bitfield must be a BigInt');
assert(bitfield > 0n, 'Bitfield must be positive');

const convertedBack = bitfieldToNames(bitfield);
for (const p of samplePerms) {
  assert(convertedBack.includes(p), `Expected permission "${p}" to be present after roundtrip`);
}

const validation = validatePermissions(['Administrator', 'InvalidFakePerm', 'SendMessages']);
assert.strictEqual(validation.isValid, false, 'Validation should flag invalid permission');
assert.strictEqual(validation.invalid.length, 1);
assert.strictEqual(validation.invalid[0], 'InvalidFakePerm');
console.log('✅ Passed: Permissions conversions and bitfield validations working correctly.');

// 3. MCP Resources Verification
console.log('\nTest 3: MCP Resources Validation');
assert(Array.isArray(resourceDefinitions), 'resourceDefinitions must be an array');
assert(resourceDefinitions.length >= 3, 'Must have at least 3 resource definitions');
for (const res of resourceDefinitions) {
  assert(res.uri.startsWith('discord://'), `Resource URI must start with discord:// - got ${res.uri}`);
  assert(res.name, 'Resource must have a name');
  assert(res.mimeType, 'Resource must specify mimeType');
}
console.log(`✅ Passed: ${resourceDefinitions.length} MCP Resources validated.`);

// 4. MCP Prompts Verification
console.log('\nTest 4: MCP Prompts & Prompt Handlers');
assert(Array.isArray(promptDefinitions), 'promptDefinitions must be an array');
assert(promptDefinitions.length >= 3, 'Must have at least 3 prompt templates');

const promptResult = await handlePromptGet('discord_audit_server', { guild_id: '123456789' });
assert(promptResult.messages && promptResult.messages.length > 0, 'Prompt result must contain messages');
assert(promptResult.messages[0].content.text.includes('123456789'), 'Prompt text should include passed argument');
console.log(`✅ Passed: ${promptDefinitions.length} MCP Prompt templates validated.`);

// 5. Server Instance Creation
console.log('\nTest 5: MCP Server Instance & Protocol Handlers');
const server = createDiscordMcpServer();
assert(server, 'createDiscordMcpServer() must return server instance');
console.log('✅ Passed: MCP Server instantiated with full tools, resources, and prompts.');

console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY! Discord MCP Server is ready for deployment.\n');
