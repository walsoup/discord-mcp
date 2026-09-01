import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema
} from '@modelcontextprotocol/sdk/types.js';

import { allTools, toolHandlers } from './tools/index.js';
import { resourceDefinitions, handleResourceRead } from './resources/index.js';
import { promptDefinitions, handlePromptGet } from './prompts/index.js';
import { ensureReady } from './discord/client.js';

export function createDiscordMcpServer() {
  const server = new Server(
    {
      name: 'discord-mcp',
      version: '1.0.0'
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {}
      }
    }
  );

  // 1. Tools: List
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: allTools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema
      }))
    };
  });

  // 2. Tools: Call
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const handler = toolHandlers.get(name);

    if (!handler) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Unknown tool: ${name}` }]
      };
    }

    try {
      const result = await handler(args || {});
      return {
        content: [
          {
            type: 'text',
            text: typeof result === 'string' ? result : JSON.stringify(result, null, 2)
          }
        ]
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Error executing ${name}: ${err.message}` }]
      };
    }
  });

  // 3. Resources: List
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return { resources: resourceDefinitions };
  });

  // 4. Resources: Read
  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    try {
      return await handleResourceRead(request.params.uri);
    } catch (err) {
      throw new Error(`Failed to read resource: ${err.message}`);
    }
  });

  // 5. Prompts: List
  server.setRequestHandler(ListPromptsRequestSchema, async () => {
    return { prompts: promptDefinitions };
  });

  // 6. Prompts: Get
  server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    try {
      return await handlePromptGet(request.params.name, request.params.arguments);
    } catch (err) {
      throw new Error(`Failed to get prompt: ${err.message}`);
    }
  });

  return server;
}

export async function runStdioServer() {
  const server = createDiscordMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[Discord MCP] Server running on stdio transport.');
}
