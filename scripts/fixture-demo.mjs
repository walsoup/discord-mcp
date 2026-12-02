process.env.DISCORD_MCP_FIXTURE = '1';

import { allTools, toolHandlers } from '../src/tools/index.js';

function line(text = '') {
  console.log(text);
}

async function call(name, args) {
  const handler = toolHandlers.get(name);
  if (!handler) throw new Error(`missing tool ${name}`);
  return handler(args);
}

line(`discord-mcp fixture demo`);
line(`tools registered: ${allTools.length}`);
line('discord connection: off');
line('');

const channels = await call('discord_list_channels', {});
line('discord_list_channels');
line(`guild ${channels.guild_name} (${channels.guild_id})  count ${channels.count}`);
for (const ch of channels.channels) {
  const label = ch.type === 'text' || ch.type === 'announcement' ? `#${ch.name}` : ch.name;
  line(`  ${String(ch.type).padEnd(8)} ${label}  pos ${ch.position}`);
}

const roles = await call('discord_list_roles', {});
line('');
line('discord_list_roles');
line(`count ${roles.count}`);
for (const role of roles.roles) {
  const perms = (role.permissions || []).slice(0, 3).join(', ') || 'none';
  line(`  ${role.name}  pos ${role.position}  ${perms}`);
}

const sent = await call('discord_send_message', {
  channel_id: 'general',
  content: 'fixture ping — stored in memory, not sent to Discord'
});
line('');
line('discord_send_message #general');
line(`  success ${sent.success}`);
line(`  channel #${sent.channel_name} (${sent.channel_id})`);
line(`  message_id ${sent.message_id}`);

const history = await call('discord_get_messages', { channel_id: 'general', limit: 5 });
line('');
line(`discord_get_messages #${history.channel_name}  count ${history.count}`);
for (const msg of history.messages) {
  line(`  ${msg.author.username}: ${msg.content}`);
}
