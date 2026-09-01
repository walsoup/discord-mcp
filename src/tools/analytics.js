import { getGuild } from '../discord/client.js';
import { resolveChannelId } from '../discord/resolvers.js';

export const analyticTools = [
  {
    name: 'discord_search_messages',
    description: 'Search messages in a channel with keyword matching, author filters, and attachment checks.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        query: { type: 'string', description: 'Keyword or phrase to search for.' },
        author_id: { type: 'string', description: 'Optional user ID to filter by author.' },
        has_attachment: { type: 'boolean', description: 'Optional filter for messages with attachments.' },
        limit: { type: 'number', description: 'Max messages to search through (1-100, default: 50).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const resolvedId = await resolveChannelId(guild, args.channel_id);
      const channel = await guild.channels.fetch(resolvedId);
      if (!channel || !channel.isTextBased()) throw new Error('Invalid text channel.');

      const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 100);
      const messages = await channel.messages.fetch({ limit });

      const filtered = Array.from(messages.values()).filter((msg) => {
        if (args.query && !msg.content.toLowerCase().includes(args.query.toLowerCase())) {
          return false;
        }
        if (args.author_id && msg.author.id !== String(args.author_id).replace(/[<@!>]/g, '')) {
          return false;
        }
        if (args.has_attachment !== undefined) {
          const hasAtt = msg.attachments.size > 0;
          if (hasAtt !== args.has_attachment) return false;
        }
        return true;
      });

      const formatted = filtered.map((m) => ({
        id: m.id,
        author: { id: m.author.id, username: m.author.username, tag: m.author.tag },
        content: m.content,
        attachments: m.attachments.map((a) => ({ name: a.name, url: a.url })),
        created_at: m.createdAt.toISOString()
      }));

      return {
        channel_id: channel.id,
        channel_name: channel.name,
        matched_count: formatted.length,
        messages: formatted
      };
    }
  },

  {
    name: 'discord_export_transcript',
    description: 'Export clean Markdown or JSON transcript of recent messages from a channel or thread (ideal for summaries or incident reports).',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel or Thread ID.' },
        format: { type: 'string', enum: ['markdown', 'json'], description: 'Output format (default: "markdown").' },
        limit: { type: 'number', description: 'Number of messages to export (1-100, default: 50).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const resolvedId = await resolveChannelId(guild, args.channel_id);
      const channel = await guild.channels.fetch(resolvedId);
      if (!channel || !channel.isTextBased()) throw new Error('Invalid channel.');

      const limit = Math.min(Math.max(Number(args.limit) || 50, 1), 100);
      const messages = await channel.messages.fetch({ limit });
      const chronological = Array.from(messages.values()).reverse();

      if (args.format === 'json') {
        return {
          channel_id: channel.id,
          channel_name: channel.name,
          exported_at: new Date().toISOString(),
          messages: chronological.map((m) => ({
            id: m.id,
            author: m.author.tag,
            author_id: m.author.id,
            timestamp: m.createdAt.toISOString(),
            content: m.content,
            attachments: m.attachments.map((a) => a.url)
          }))
        };
      }

      // Markdown format
      let md = `# Transcript: #${channel.name} (${channel.id})\n`;
      md += `*Generated: ${new Date().toUTCString()} — ${chronological.length} messages*\n\n---\n\n`;

      for (const m of chronological) {
        const time = m.createdAt.toISOString().replace('T', ' ').substring(0, 19);
        md += `**${m.author.username}** \`[${time}]\`:\n${m.content || '*(No text content)*'}\n`;
        if (m.attachments.size > 0) {
          md += `*Attachments:* ${m.attachments.map((a) => `[${a.name}](${a.url})`).join(', ')}\n`;
        }
        md += '\n';
      }

      return {
        channel_id: channel.id,
        channel_name: channel.name,
        message_count: chronological.length,
        transcript_markdown: md
      };
    }
  },

  {
    name: 'discord_channel_analytics',
    description: 'Summarize activity metrics in a channel: active participants, message rate, and top contributors.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID or name.' },
        sample_size: { type: 'number', description: 'Number of recent messages to analyze (10-100, default: 50).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const resolvedId = await resolveChannelId(guild, args.channel_id);
      const channel = await guild.channels.fetch(resolvedId);
      if (!channel || !channel.isTextBased()) throw new Error('Invalid text channel.');

      const limit = Math.min(Math.max(Number(args.sample_size) || 50, 10), 100);
      const messages = await channel.messages.fetch({ limit });

      const userCounts = new Map();
      let botCount = 0;
      let totalReactions = 0;
      let totalAttachments = 0;

      for (const [, m] of messages) {
        if (m.author.bot) botCount++;
        const author = m.author.username;
        userCounts.set(author, (userCounts.get(author) || 0) + 1);
        totalAttachments += m.attachments.size;
        for (const [, r] of m.reactions.cache) {
          totalReactions += r.count;
        }
      }

      const topUsers = Array.from(userCounts.entries())
        .map(([user, count]) => ({ user, message_count: count }))
        .sort((a, b) => b.message_count - a.message_count);

      return {
        channel_id: channel.id,
        channel_name: channel.name,
        sample_messages: messages.size,
        unique_participants: userCounts.size,
        bot_messages: botCount,
        total_attachments: totalAttachments,
        total_reactions: totalReactions,
        top_contributors: topUsers.slice(0, 5)
      };
    }
  }
];
