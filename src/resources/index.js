import { getGuildSnapshot } from '../discord/snapshot.js';
import { getGuild, getDiscordClient } from '../discord/client.js';
import { bitfieldToNames } from '../discord/permissions.js';

export const resourceDefinitions = [
  {
    uri: 'discord://guild/{guild_id}/snapshot',
    name: 'Discord Guild Structure Snapshot',
    mimeType: 'application/json',
    description: 'Real-time structural snapshot of a Discord server: categories, channels, topic descriptions, permissions, and roles.'
  },
  {
    uri: 'discord://guild/{guild_id}/roles',
    name: 'Discord Server Roles Hierarchy',
    mimeType: 'application/json',
    description: 'Detailed list of server roles, their hierarchy positions, colors, and bitfield permission sets.'
  },
  {
    uri: 'discord://channel/{channel_id}/messages',
    name: 'Discord Channel Message History',
    mimeType: 'text/plain',
    description: 'Recent message history from a specified text channel formatted for LLM context.'
  }
];

export async function handleResourceRead(uri) {
  // 1. Snapshot: discord://guild/{guild_id}/snapshot
  const snapshotMatch = uri.match(/^discord:\/\/guild\/([^/]+)\/snapshot$/);
  if (snapshotMatch) {
    const guildId = snapshotMatch[1];
    const snapshot = await getGuildSnapshot(guildId === 'default' ? undefined : guildId);
    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify(snapshot, null, 2)
        }
      ]
    };
  }

  // 2. Roles: discord://guild/{guild_id}/roles
  const rolesMatch = uri.match(/^discord:\/\/guild\/([^/]+)\/roles$/);
  if (rolesMatch) {
    const guildId = rolesMatch[1];
    const guild = await getGuild(guildId === 'default' ? undefined : guildId);
    const roles = await guild.roles.fetch();
    const sorted = Array.from(roles.values())
      .sort((a, b) => b.position - a.position)
      .map((r) => ({
        id: r.id,
        name: r.name,
        position: r.position,
        color: r.hexColor,
        hoist: r.hoist,
        mentionable: r.mentionable,
        permissions: bitfieldToNames(r.permissions.bitfield),
        member_count: r.members ? r.members.size : 0
      }));

    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify({ guild_id: guild.id, guild_name: guild.name, roles: sorted }, null, 2)
        }
      ]
    };
  }

  // 3. Messages: discord://channel/{channel_id}/messages
  const messagesMatch = uri.match(/^discord:\/\/channel\/([^/]+)\/messages$/);
  if (messagesMatch) {
    const channelId = messagesMatch[1];
    const client = getDiscordClient();
    const channel = await client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased()) {
      throw new Error(`Channel ${channelId} not found or is not a text-based channel.`);
    }

    const messages = await channel.messages.fetch({ limit: 50 });
    const formatted = Array.from(messages.values())
      .reverse()
      .map((m) => `[${m.createdAt.toISOString()}] ${m.author.tag} (${m.author.id}): ${m.content}`)
      .join('\n');

    return {
      contents: [
        {
          uri,
          mimeType: 'text/plain',
          text: formatted || '(No recent messages found in this channel)'
        }
      ]
    };
  }

  throw new Error(`Resource URI "${uri}" not recognized.`);
}
