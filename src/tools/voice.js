import { ChannelType } from 'discord.js';
import { getGuild } from '../discord/client.js';
import { resolveMember, resolveChannelId } from '../discord/resolvers.js';
import { opQueue } from '../discord/queue.js';

export const voiceTools = [
  {
    name: 'discord_get_voice_states',
    description: 'List all members currently connected to voice channels and stage channels across the server.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const voiceStates = guild.voiceStates.cache;

      const list = Array.from(voiceStates.values()).map((vs) => ({
        user_id: vs.id,
        username: vs.member?.user.username,
        tag: vs.member?.user.tag,
        nickname: vs.member?.nickname,
        channel_id: vs.channelId,
        channel_name: vs.channel?.name,
        mute: vs.mute,
        deaf: vs.deaf,
        self_mute: vs.selfMute,
        self_deaf: vs.selfDeaf,
        streaming: vs.streaming,
        self_video: vs.selfVideo
      }));

      return {
        guild_id: guild.id,
        connected_members_count: list.length,
        members: list
      };
    }
  },

  {
    name: 'discord_move_voice_member',
    description: 'Move a member to a different voice channel, or disconnect them from voice (pass channel_id: null).',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'Member user ID or username.' },
        channel_id: { type: 'string', description: 'Destination voice channel ID (or empty string/null to disconnect).' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        if (!member.voice.channelId) {
          throw new Error(`Member "${member.user.tag}" is not currently in any voice channel.`);
        }

        let targetChannelId = null;
        if (args.channel_id && args.channel_id.trim() !== '') {
          targetChannelId = await resolveChannelId(guild, args.channel_id);
        }

        await member.voice.setChannel(targetChannelId);
        return {
          success: true,
          member_id: member.id,
          username: member.user.username,
          action: targetChannelId ? `Moved to voice channel ${targetChannelId}` : 'Disconnected from voice'
        };
      });
    }
  }
];
