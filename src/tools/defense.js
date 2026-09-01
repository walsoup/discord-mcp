import { ChannelType } from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveChannelId, resolveMember } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const defenseTools = [
  {
    name: 'discord_lockdown_channel',
    description: 'Emergency lockdown: Instantly prevent @everyone from sending messages in a channel or an entire category.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'The text channel or category ID/name to lock down.' },
        reason: { type: 'string', description: 'Lockdown reason (e.g. "Raid mitigation", "Incident containment").' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const target = await guild.channels.fetch(resolvedId);
        if (!target) throw new Error(`Target channel "${args.channel_id}" not found.`);

        const everyoneRole = guild.roles.everyone;

        if (target.type === ChannelType.GuildCategory) {
          // Lock down all channels under this category
          const children = guild.channels.cache.filter((c) => c.parentId === target.id);
          for (const [, child] of children) {
            if (child.isTextBased()) {
              await child.permissionOverwrites.edit(everyoneRole, { SendMessages: false, SendMessagesInThreads: false, AddReactions: false }, { reason: args.reason });
            }
          }
          return {
            success: true,
            action: 'CATEGORY_LOCKDOWN',
            category_name: target.name,
            channels_locked: children.size,
            reason: args.reason || 'No reason provided'
          };
        } else if (target.isTextBased()) {
          await target.permissionOverwrites.edit(everyoneRole, { SendMessages: false, SendMessagesInThreads: false, AddReactions: false }, { reason: args.reason });
          return {
            success: true,
            action: 'CHANNEL_LOCKDOWN',
            channel_name: target.name,
            reason: args.reason || 'No reason provided'
          };
        } else {
          throw new Error('Lockdown is only supported on text channels and categories.');
        }
      });
    }
  },

  {
    name: 'discord_unlock_channel',
    description: 'Remove emergency lockdown: Restore @everyone permissions to send messages in a channel or category.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'The text channel or category ID/name to unlock.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const target = await guild.channels.fetch(resolvedId);
        if (!target) throw new Error(`Target channel "${args.channel_id}" not found.`);

        const everyoneRole = guild.roles.everyone;

        if (target.type === ChannelType.GuildCategory) {
          const children = guild.channels.cache.filter((c) => c.parentId === target.id);
          for (const [, child] of children) {
            if (child.isTextBased()) {
              await child.permissionOverwrites.edit(everyoneRole, { SendMessages: null, SendMessagesInThreads: null, AddReactions: null });
            }
          }
          return {
            success: true,
            action: 'CATEGORY_UNLOCKED',
            category_name: target.name,
            channels_unlocked: children.size
          };
        } else if (target.isTextBased()) {
          await target.permissionOverwrites.edit(everyoneRole, { SendMessages: null, SendMessagesInThreads: null, AddReactions: null });
          return {
            success: true,
            action: 'CHANNEL_UNLOCKED',
            channel_name: target.name
          };
        } else {
          throw new Error('Unlock is only supported on text channels and categories.');
        }
      });
    }
  },

  {
    name: 'discord_quarantine_member',
    description: 'Emergency Quarantine: Apply max timeout (28 days) and remove non-default roles from a compromised or rogue account.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'Member user ID, mention, or username.' },
        reason: { type: 'string', description: 'Reason for quarantine.' },
        strip_roles: { type: 'boolean', description: 'Whether to strip all removable roles (default: true).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        // 28 days timeout
        const timeoutMs = 28 * 24 * 60 * 60 * 1000;
        await member.timeout(timeoutMs, `[QUARANTINE] ${args.reason || 'Emergency quarantine'}`);

        let strippedCount = 0;
        if (args.strip_roles !== false) {
          const removableRoles = member.roles.cache.filter((r) => r.id !== guild.id && !r.managed);
          strippedCount = removableRoles.size;
          for (const [, role] of removableRoles) {
            await member.roles.remove(role, 'Emergency quarantine role strip').catch(() => {});
          }
        }

        return {
          success: true,
          action: 'MEMBER_QUARANTINED',
          member_id: member.id,
          username: member.user.username,
          timeout_days: 28,
          roles_stripped: strippedCount,
          reason: args.reason || 'Emergency quarantine'
        };
      });
    }
  },

  {
    name: 'discord_bulk_slowmode',
    description: 'Apply or clear slowmode cooldown (in seconds) across multiple channels at once.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of channel IDs or names.'
        },
        slowmode_seconds: {
          type: 'number',
          description: 'Slowmode cooldown in seconds (0 to disable, up to 21600 seconds/6h).'
        },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_ids', 'slowmode_seconds']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const results = [];

        for (const chId of args.channel_ids) {
          const resolved = await resolveChannelId(guild, chId);
          const channel = await guild.channels.fetch(resolved);
          if (channel && channel.isTextBased()) {
            await channel.setRateLimitPerUser(args.slowmode_seconds);
            results.push({ channel_id: channel.id, name: channel.name, slowmode: args.slowmode_seconds });
          }
        }

        return {
          success: true,
          updated_channels_count: results.length,
          channels: results
        };
      });
    }
  }
];
