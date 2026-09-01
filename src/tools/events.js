import { GuildScheduledEventEntityType, GuildScheduledEventPrivacyLevel } from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveChannelId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const eventTools = [
  {
    name: 'discord_list_scheduled_events',
    description: 'List upcoming and active scheduled events in the Discord server.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const events = await guild.scheduledEvents.fetch();

      const list = Array.from(events.values()).map((ev) => ({
        id: ev.id,
        name: ev.name,
        description: ev.description || null,
        scheduled_start_time: ev.scheduledStartAt ? ev.scheduledStartAt.toISOString() : null,
        scheduled_end_time: ev.scheduledEndAt ? ev.scheduledEndAt.toISOString() : null,
        status: ev.status,
        entity_type: ev.entityType,
        channel_id: ev.channelId || null,
        location: ev.entityMetadata?.location || null,
        user_count: ev.userCount || 0,
        creator: ev.creator ? { id: ev.creator.id, tag: ev.creator.tag } : null
      }));

      return {
        guild_id: guild.id,
        count: list.length,
        events: list
      };
    }
  },

  {
    name: 'discord_create_scheduled_event',
    description: 'Create a new scheduled event in the server (in a voice channel, stage channel, or external location).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Title of the event.' },
        description: { type: 'string', description: 'Event description.' },
        scheduled_start_time: { type: 'string', description: 'ISO 8601 start timestamp (e.g. "2026-09-10T18:00:00Z").' },
        scheduled_end_time: { type: 'string', description: 'ISO 8601 end timestamp (required for external events).' },
        entity_type: {
          type: 'string',
          enum: ['voice', 'stage', 'external'],
          description: 'Type of event location (default: "voice").'
        },
        channel_id: { type: 'string', description: 'Voice/stage channel ID (required if entity_type is voice or stage).' },
        location: { type: 'string', description: 'External location URL or description (required if entity_type is external).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['name', 'scheduled_start_time']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);

        let entityType = GuildScheduledEventEntityType.Voice;
        let channelId = undefined;
        let entityMetadata = undefined;

        if (args.entity_type === 'stage') {
          entityType = GuildScheduledEventEntityType.StageInstance;
          if (!args.channel_id) throw new Error('channel_id is required for stage events.');
          channelId = await resolveChannelId(guild, args.channel_id);
        } else if (args.entity_type === 'external') {
          entityType = GuildScheduledEventEntityType.External;
          if (!args.location) throw new Error('location is required for external events.');
          if (!args.scheduled_end_time) throw new Error('scheduled_end_time is required for external events.');
          entityMetadata = { location: args.location };
        } else {
          entityType = GuildScheduledEventEntityType.Voice;
          if (!args.channel_id) throw new Error('channel_id is required for voice events.');
          channelId = await resolveChannelId(guild, args.channel_id);
        }

        const event = await guild.scheduledEvents.create({
          name: args.name,
          description: args.description,
          scheduledStartTime: new Date(args.scheduled_start_time),
          scheduledEndTime: args.scheduled_end_time ? new Date(args.scheduled_end_time) : undefined,
          privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
          entityType,
          channel: channelId,
          entityMetadata
        });

        return {
          success: true,
          event_id: event.id,
          name: event.name,
          url: event.url,
          scheduled_start_time: event.scheduledStartAt.toISOString()
        };
      });
    }
  },

  {
    name: 'discord_delete_scheduled_event',
    description: 'Cancel and delete a scheduled event by event ID.',
    inputSchema: {
      type: 'object',
      properties: {
        event_id: { type: 'string', description: 'The scheduled event ID.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['event_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const event = await guild.scheduledEvents.fetch(args.event_id);
        if (!event) throw new Error(`Scheduled event "${args.event_id}" not found.`);

        await event.delete();
        return { success: true, deleted_event_id: args.event_id };
      });
    }
  }
];
