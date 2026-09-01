import { ChannelType, StageInstancePrivacyLevel } from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveChannelId, resolveMember } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const stageTools = [
  {
    name: 'discord_start_stage',
    description: 'Start a live Stage Instance in a Stage channel with a specified topic.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Stage channel ID or name.' },
        topic: { type: 'string', description: 'Topic of the live stage event.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id', 'topic']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const channel = await guild.channels.fetch(resolvedId);

        if (!channel || channel.type !== ChannelType.GuildStageVoice) {
          throw new Error(`Channel "${args.channel_id}" is not a Stage channel.`);
        }

        const stageInstance = await guild.stageInstances.create(channel.id, {
          topic: args.topic,
          privacyLevel: StageInstancePrivacyLevel.GuildOnly
        });

        return {
          success: true,
          stage_id: stageInstance.id,
          channel_id: channel.id,
          topic: stageInstance.topic
        };
      });
    }
  },

  {
    name: 'discord_end_stage',
    description: 'End an active Stage Instance in a Stage channel.',
    inputSchema: {
      type: 'object',
      properties: {
        channel_id: { type: 'string', description: 'Stage channel ID or name.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['channel_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveChannelId(guild, args.channel_id);
        const stageInstance = await guild.stageInstances.fetch(resolvedId).catch(() => null);

        if (!stageInstance) {
          throw new Error(`No active stage instance found for channel "${args.channel_id}".`);
        }

        await stageInstance.delete();
        return { success: true, ended_stage_channel_id: resolvedId };
      });
    }
  },

  {
    name: 'discord_set_speaker_status',
    description: 'Move a member to/from speaker status on a Stage channel (suppress or unsuppress).',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'Member user ID or username.' },
        suppressed: { type: 'boolean', description: 'True to make them audience (suppressed), False to promote to speaker.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id', 'suppressed']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        if (!member.voice.channelId) {
          throw new Error('Member is not connected to a voice or stage channel.');
        }

        await member.voice.setSuppressed(Boolean(args.suppressed));
        return {
          success: true,
          member_id: member.id,
          username: member.user.username,
          suppressed: Boolean(args.suppressed)
        };
      });
    }
  },

  {
    name: 'discord_server_mute_voice',
    description: 'Server mute or unmute a member in voice/stage channels.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'Member user ID, mention, or username.' },
        mute: { type: 'boolean', description: 'True to server mute, False to unmute.' },
        reason: { type: 'string', description: 'Reason for mute.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id', 'mute']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        if (!member.voice.channelId) {
          throw new Error('Member is not connected to any voice channel.');
        }

        await member.voice.setMute(Boolean(args.mute), args.reason);
        return {
          success: true,
          member_id: member.id,
          username: member.user.username,
          server_muted: Boolean(args.mute)
        };
      });
    }
  },

  {
    name: 'discord_server_deafen_voice',
    description: 'Server deafen or undeafen a member in voice/stage channels.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'Member user ID, mention, or username.' },
        deaf: { type: 'boolean', description: 'True to server deafen, False to undeafen.' },
        reason: { type: 'string', description: 'Reason for deafen.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id', 'deaf']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        if (!member.voice.channelId) {
          throw new Error('Member is not connected to any voice channel.');
        }

        await member.voice.setDeaf(Boolean(args.deaf), args.reason);
        return {
          success: true,
          member_id: member.id,
          username: member.user.username,
          server_deafened: Boolean(args.deaf)
        };
      });
    }
  }
];
