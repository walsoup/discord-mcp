import { ChannelType } from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveChannelId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const forumTools = [
  {
    name: 'discord_list_forum_tags',
    description: 'List all available tags configured on a Forum channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Forum channel ID or name.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const resolvedId = await resolveChannelId(guild, args.channel_id);
      const channel = await guild.channels.fetch(resolvedId);

      if (!channel || channel.type !== ChannelType.GuildForum) {
        throw new Error(`Channel "${args.channel_id}" is not a Forum channel.`);
      }

      const tags = (channel.availableTags || []).map((t) => ({
        id: t.id,
        name: t.name,
        moderated: t.moderated,
        emoji: t.emoji ? (t.emoji.name || t.emoji.id) : null
      }));

      return {
        forum_id: channel.id,
        forum_name: channel.name,
        tags_count: tags.length,
        tags
      };
    }
  },

  {
    name: 'discord_create_forum_post',
    description: 'Create a new post / thread in a Discord Forum channel with title, message content, and tags.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Forum channel ID or name.' },
        title: { type: 'string', description: 'The title/topic of the forum post.' },
        content: { type: 'string', description: 'The body text of the first message in the post.' },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of tag IDs or tag names to attach to this post.'
        },
        auto_archive_duration: {
          type: 'number',
          enum: [60, 1440, 4320, 10080],
          description: 'Auto-archive duration in minutes (default: 1440 = 24h).'
        },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'title', 'content']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);

        if (!channel || channel.type !== ChannelType.GuildForum) {
          throw new Error(`Channel "${args.channel_id}" is not a Forum channel.`);
        }

        let appliedTags = undefined;
        if (args.tags && args.tags.length > 0 && channel.availableTags) {
          appliedTags = [];
          for (const userTag of args.tags) {
            const clean = String(userTag).toLowerCase().trim();
            const matched = channel.availableTags.find((t) => t.id === userTag || t.name.toLowerCase() === clean);
            if (matched) appliedTags.push(matched.id);
          }
        }

        const thread = await channel.threads.create({
          name: args.title,
          autoArchiveDuration: args.auto_archive_duration || 1440,
          appliedTags,
          message: { content: args.content }
        });

        return {
          success: true,
          post_id: thread.id,
          title: thread.name,
          forum_id: channel.id,
          created_at: thread.createdAt ? thread.createdAt.toISOString() : new Date().toISOString()
        };
      });
    }
  }
];
