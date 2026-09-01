import { getGuild } from '../discord/client.js';
import { resolveChannelId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const pollTools = [
  {
    name: 'discord_create_poll',
    description: 'Create a native Discord interactive poll in a channel with up to 10 choices, custom duration, and optional multi-select.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Target channel ID or name.' },
        question: { type: 'string', description: 'The poll question or topic.' },
        answers: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string', description: 'Answer text.' },
              emoji: { type: 'string', description: 'Optional emoji for this answer (e.g. "🚀" or "🍎").' }
            },
            required: ['text']
          },
          description: 'Array of choices/answers (2 to 10 options).'
        },
        duration_hours: {
          type: 'number',
          enum: [1, 4, 8, 24, 72, 168],
          description: 'Duration in hours: 1, 4, 8, 24 (1 day), 72 (3 days), or 168 (1 week). Default: 24.'
        },
        allow_multiselect: {
          type: 'boolean',
          description: 'Allow users to pick more than one option (default: false).'
        },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'question', 'answers']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);

        if (!channel || !channel.isTextBased()) {
          throw new Error(`Channel "${args.channel_id}" is not a valid text channel.`);
        }

        if (!Array.isArray(args.answers) || args.answers.length < 2 || args.answers.length > 10) {
          throw new Error('Polls require between 2 and 10 answer choices.');
        }

        const pollAnswers = args.answers.map((a) => ({
          text: a.text,
          emoji: a.emoji || undefined
        }));

        const message = await channel.send({
          poll: {
            question: { text: args.question },
            answers: pollAnswers,
            duration: args.duration_hours || 24,
            allowMultiselect: Boolean(args.allow_multiselect)
          }
        });

        return {
          success: true,
          message_id: message.id,
          channel_id: channel.id,
          question: args.question,
          answers_count: pollAnswers.length,
          duration_hours: args.duration_hours || 24
        };
      });
    }
  },

  {
    name: 'discord_get_poll_results',
    description: 'Retrieve current voting breakdown and results for a native Discord poll.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID where poll is located.' },
        message_id: { type: 'string', description: 'Message ID of the poll.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id']
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const resolvedId = await resolveChannelId(guild, args.channel_id);
      const channel = await guild.channels.fetch(resolvedId);
      if (!channel || !channel.isTextBased()) throw new Error('Invalid channel');

      const message = await channel.messages.fetch(args.message_id);
      if (!message.poll) {
        throw new Error(`Message "${args.message_id}" does not contain a Discord poll.`);
      }

      const poll = message.poll;
      const results = poll.answers.map((ans) => ({
        id: ans.id,
        text: ans.text,
        emoji: ans.emoji ? ans.emoji.name : null,
        vote_count: ans.voteCount
      }));

      return {
        question: poll.question.text,
        is_finalized: poll.resultsFinalized,
        expires_at: poll.expiresAt ? poll.expiresAt.toISOString() : null,
        total_votes: poll.totalVotes || results.reduce((acc, curr) => acc + (curr.vote_count || 0), 0),
        answers: results
      };
    }
  },

  {
    name: 'discord_end_poll',
    description: 'Immediately end and finalize a live Discord poll.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Channel ID.' },
        message_id: { type: 'string', description: 'Message ID of the poll to end.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'message_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);
        const message = await channel.messages.fetch(args.message_id);

        if (!message.poll) throw new Error('Message is not a poll.');
        await message.poll.end();

        return {
          success: true,
          message_id: message.id,
          is_finalized: true
        };
      });
    }
  }
];
