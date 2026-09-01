import { ChannelType, OverwriteType } from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveChannelId, resolveCategoryId, resolveRoleId } from '../discord/resolvers.js';
import { stringToChannelType, channelTypeToString } from '../discord/snapshot.js';
import { namesToBitfield, bitfieldToNames } from '../discord/permissions.js';
import { opQueue } from '../discord/queue.js';

export const channelTools = [
  {
    name: 'discord_list_channels',
    description: 'List all categories and channels in the server with type, position, topic, and bitrate.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const channels = await guild.channels.fetch();
      const list = Array.from(channels.values())
        .filter(Boolean)
        .map((c) => ({
          id: c.id,
          name: c.name,
          type: channelTypeToString(c.type),
          parent_id: c.parentId || null,
          position: c.position,
          topic: c.topic || null,
          nsfw: Boolean(c.nsfw),
          rate_limit: c.rateLimitPerUser || 0
        }))
        .sort((a, b) => a.position - b.position);

      return {
        guild_id: guild.id,
        guild_name: guild.name,
        count: list.length,
        channels: list
      };
    }
  },

  {
    name: 'discord_get_channel',
    description: 'Get detailed information about a specific channel including permission overwrites.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const resolvedId = await resolveChannelId(guild, args.channel_id);
      const channel = await guild.channels.fetch(resolvedId);
      if (!channel) throw new Error(`Channel "${args.channel_id}" not found.`);

      const overwrites = [];
      if (channel.permissionOverwrites) {
        for (const [, ow] of channel.permissionOverwrites.cache) {
          overwrites.push({
            id: ow.id,
            type: ow.type === OverwriteType.Role ? 'role' : 'member',
            allow: bitfieldToNames(ow.allow.bitfield),
            deny: bitfieldToNames(ow.deny.bitfield)
          });
        }
      }

      return {
        id: channel.id,
        name: channel.name,
        type: channelTypeToString(channel.type),
        parent_id: channel.parentId || null,
        position: channel.position,
        topic: channel.topic || null,
        nsfw: Boolean(channel.nsfw),
        rate_limit: channel.rateLimitPerUser || 0,
        bitrate: channel.bitrate || null,
        user_limit: channel.userLimit || null,
        permission_overwrites: overwrites,
        created_at: channel.createdAt ? channel.createdAt.toISOString() : null
      };
    }
  },

  {
    name: 'discord_create_channel',
    description: 'Create a new text, voice, announcement, forum, stage, or category channel.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Channel name.' },
        type: {
          type: 'string',
          enum: ['text', 'voice', 'category', 'announcement', 'forum', 'stage', 'media'],
          description: 'Type of channel to create (default: "text").'
        },
        category_id: { type: 'string', description: 'Optional parent category ID or name.' },
        topic: { type: 'string', description: 'Channel topic/description.' },
        nsfw: { type: 'boolean', description: 'Age-restricted (NSFW) flag.' },
        slowmode: { type: 'number', description: 'Slowmode cooldown in seconds (0-21600).' },
        bitrate: { type: 'number', description: 'Bitrate for voice channels (e.g. 64000).' },
        user_limit: { type: 'number', description: 'User limit for voice channels (0-99).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['name']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const channelType = stringToChannelType(args.type || 'text');
        const parentId = args.category_id ? await resolveCategoryId(guild, args.category_id) : undefined;

        const options = {
          name: args.name,
          type: channelType,
          parent: parentId,
          topic: args.topic,
          nsfw: args.nsfw,
          rateLimitPerUser: args.slowmode,
          bitrate: args.bitrate,
          userLimit: args.user_limit
        };

        const created = await guild.channels.create(options);
        return {
          success: true,
          channel: {
            id: created.id,
            name: created.name,
            type: channelTypeToString(created.type),
            parent_id: created.parentId || null
          }
        };
      });
    }
  },

  {
    name: 'discord_create_category',
    description: 'Create a category channel to group other channels.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Category name (e.g. "💬 COMMUNITY CHANNELS").' },
        position: { type: 'number', description: 'Position order of the category.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['name']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const created = await guild.channels.create({
          name: args.name,
          type: ChannelType.GuildCategory,
          position: args.position
        });
        return {
          success: true,
          category: { id: created.id, name: created.name, position: created.position }
        };
      });
    }
  },

  {
    name: 'discord_edit_channel',
    description: 'Edit channel properties (name, topic, slowmode, category parent, nsfw, bitrate).',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        name: { type: 'string', description: 'New channel name.' },
        topic: { type: 'string', description: 'New topic.' },
        category_id: { type: 'string', description: 'Move to parent category ID/name (null to uncategorize).' },
        slowmode: { type: 'number', description: 'Slowmode in seconds.' },
        nsfw: { type: 'boolean', description: 'NSFW flag.' },
        bitrate: { type: 'number', description: 'Voice bitrate.' },
        user_limit: { type: 'number', description: 'Voice max users.' },
        position: { type: 'number', description: 'Channel position index.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        if (!channel) throw new Error(`Channel "${args.channel_id}" not found.`);

        const updates = {};
        if (args.name !== undefined) updates.name = args.name;
        if (args.topic !== undefined) updates.topic = args.topic;
        if (args.category_id !== undefined) {
          updates.parent = args.category_id ? await resolveCategoryId(guild, args.category_id) : null;
        }
        if (args.slowmode !== undefined) updates.rateLimitPerUser = args.slowmode;
        if (args.nsfw !== undefined) updates.nsfw = args.nsfw;
        if (args.bitrate !== undefined) updates.bitrate = args.bitrate;
        if (args.user_limit !== undefined) updates.userLimit = args.user_limit;
        if (args.position !== undefined) updates.position = args.position;

        const edited = await channel.edit(updates);
        return {
          success: true,
          channel: {
            id: edited.id,
            name: edited.name,
            parent_id: edited.parentId || null
          }
        };
      });
    }
  },

  {
    name: 'discord_delete_channel',
    description: 'Delete a channel or category from the server.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel or category ID to delete.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        if (!channel) throw new Error(`Channel "${args.channel_id}" not found.`);

        const name = channel.name;
        await channel.delete();
        return { success: true, deleted_channel_id: resolvedId, name };
      });
    }
  },

  {
    name: 'discord_set_channel_permissions',
    description: 'Set explicit permission overrides (allow/deny) for a role or user on a channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        target_id: { type: 'string', description: 'Target Role ID, Role name (e.g. "@everyone", "Member"), or User ID.' },
        type: { type: 'string', enum: ['role', 'member'], description: 'Whether target is a role or member (default: role).' },
        allow: { type: 'array', items: { type: 'string' }, description: 'Permissions to ALLOW (e.g. ["ViewChannel", "SendMessages"]).' },
        deny: { type: 'array', items: { type: 'string' }, description: 'Permissions to DENY (e.g. ["SendMessages", "AddReactions"]).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'target_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedChanId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedChanId);
        if (!channel) throw new Error(`Channel "${args.channel_id}" not found.`);

        const isRole = args.type !== 'member';
        const targetId = isRole ? await resolveRoleId(guild, args.target_id) : String(args.target_id).replace(/[<@!>]/g, '');

        const allowBf = namesToBitfield(args.allow || []);
        const denyBf = namesToBitfield(args.deny || []);

        await channel.permissionOverwrites.edit(targetId, {
          ...Object.fromEntries((args.allow || []).map((p) => [p, true])),
          ...Object.fromEntries((args.deny || []).map((p) => [p, false]))
        });

        return {
          success: true,
          channel_id: channel.id,
          target_id: targetId,
          allow: args.allow || [],
          deny: args.deny || []
        };
      });
    }
  }
];
