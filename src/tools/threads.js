import { ChannelType } from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveChannelId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const threadTools = [
  {
    name: 'discord_create_thread',
    description: 'Create a new public or private thread in a text channel or attached to a message.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Parent channel ID or name.' },
        name: { type: 'string', description: 'Name of the thread.' },
        message_id: { type: 'string', description: 'Optional message ID to start the thread from.' },
        type: {
          type: 'string',
          enum: ['public', 'private'],
          description: 'Thread type (default: "public").'
        },
        auto_archive_duration: {
          type: 'number',
          enum: [60, 1440, 4320, 10080],
          description: 'Auto archive duration in minutes (60 = 1h, 1440 = 24h, 4320 = 3d, 10080 = 7d).'
        },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'name']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);

        if (!channel || (!channel.isTextBased() && channel.type !== ChannelType.GuildForum)) {
          throw new Error(`Channel "${args.channel_id}" cannot host threads.`);
        }

        let thread;
        if (args.message_id) {
          const message = await channel.messages.fetch(args.message_id);
          thread = await message.startThread({
            name: args.name,
            autoArchiveDuration: args.auto_archive_duration || 1440
          });
        } else {
          thread = await channel.threads.create({
            name: args.name,
            autoArchiveDuration: args.auto_archive_duration || 1440,
            type: args.type === 'private' ? ChannelType.PrivateThread : ChannelType.PublicThread
          });
        }

        return {
          success: true,
          thread_id: thread.id,
          name: thread.name,
          parent_id: thread.parentId,
          created_at: thread.createdAt ? thread.createdAt.toISOString() : new Date().toISOString()
        };
      });
    }
  },

  {
    name: 'discord_list_threads',
    description: 'List active and archived threads in the server or specific channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Optional channel ID to filter threads.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const active = await guild.channels.fetchActiveThreads();

      let threads = Array.from(active.threads.values());
      if (args.channel_id) {
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        threads = threads.filter((t) => t.parentId === resolvedId);
      }

      const list = threads.map((t) => ({
        id: t.id,
        name: t.name,
        parent_id: t.parentId,
        member_count: t.memberCount,
        message_count: t.messageCount,
        archived: t.archived,
        locked: t.locked,
        rate_limit: t.rateLimitPerUser || 0
      }));

      return {
        guild_id: guild.id,
        count: list.length,
        threads: list
      };
    }
  },

  {
    name: 'discord_edit_thread',
    description: 'Edit thread settings (archive, lock, rename, slowmode).',
    inputSchema: {
      type: 'object',
      properties: {
        thread_id: { type: 'string', description: 'Thread ID.' },
        name: { type: 'string', description: 'New thread name.' },
        archived: { type: 'boolean', description: 'Set archived status (true to archive, false to unarchive).' },
        locked: { type: 'boolean', description: 'Set locked status (true to lock).' },
        slowmode: { type: 'number', description: 'Slowmode in seconds.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['thread_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const thread = await guild.channels.fetch(args.thread_id);
        if (!thread || !thread.isThread()) throw new Error(`Thread with ID "${args.thread_id}" not found.`);

        const updates = {};
        if (args.name !== undefined) updates.name = args.name;
        if (args.archived !== undefined) updates.archived = args.archived;
        if (args.locked !== undefined) updates.locked = args.locked;
        if (args.slowmode !== undefined) updates.rateLimitPerUser = args.slowmode;

        const updated = await thread.edit(updates);
        return {
          success: true,
          thread_id: updated.id,
          name: updated.name,
          archived: updated.archived,
          locked: updated.locked
        };
      });
    }
  }
];
