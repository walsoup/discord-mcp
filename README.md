# Discord MCP

An MCP server that gives a model Discord tools: channels, roles, messages, moderation, and the rest of the bot API.

![Fixture demo: list channels, list roles, send a message, read it back](docs/assets/demo.gif)

The GIF is `npm run demo`. That runs the real tool handlers against an in-memory guild. Nothing logs in to Discord.

## Features

- 82 tools, checked by `npm test`. Names start with `discord_`.
- Three resources (`discord://guild/.../snapshot`, roles, channel messages) and three prompts (audit, reorganize, announce).
- stdio MCP server. Point Claude, Cursor, or another client at `bin/index.js` and pass `DISCORD_BOT_TOKEN` plus `DISCORD_GUILD_ID`.

Live calls need a bot token, the Message Content and Server Members intents if you read chat or list members, and the bot's role above anything it should manage.

## How it works

`bin/index.js` starts the MCP server in `src/server.js`. Tool handlers live under `src/tools/` and talk to discord.js through `src/discord/client.js`.

`DISCORD_MCP_FIXTURE=1` (set by `scripts/fixture-demo.mjs`) makes `getGuild()` return a three-channel guild named Fixture Guild. `discord_send_message` appends to that memory. It does not open a gateway. Leave the variable unset for a real bot.

## Quick start

```
npm install
npm test
npm run demo
```

For a real server, copy `.env.example` to `.env` and set `DISCORD_BOT_TOKEN` and `DISCORD_GUILD_ID`. Client config:

```json
{
  "mcpServers": {
    "discord": {
      "command": "node",
      "args": ["C:/path/to/discord-mcp/bin/index.js"],
      "env": {
        "DISCORD_BOT_TOKEN": "your_token_here",
        "DISCORD_GUILD_ID": "your_guild_id_here"
      }
    }
  }
}
```

## License

MIT. See `LICENSE`.
