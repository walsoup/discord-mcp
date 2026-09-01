import { getGuild } from '../discord/client.js';
import { opQueue } from '../discord/queue.js';

export const onboardingTools = [
  {
    name: 'discord_get_onboarding',
    description: 'Retrieve server onboarding configuration, prompts, questions, and default channels.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      if (!guild.onboarding) {
        return { guild_id: guild.id, onboarding_enabled: false };
      }

      const onboarding = await guild.onboarding.fetch().catch(() => null);
      if (!onboarding) {
        return { guild_id: guild.id, onboarding_enabled: false };
      }

      return {
        guild_id: guild.id,
        enabled: onboarding.enabled,
        mode: onboarding.mode,
        default_channel_ids: onboarding.defaultChannelIds,
        prompts: (onboarding.prompts || []).map((p) => ({
          id: p.id,
          title: p.title,
          single_select: p.singleSelect,
          required: p.required,
          options: p.options.map((o) => ({ id: o.id, title: o.title, description: o.description }))
        }))
      };
    }
  },

  {
    name: 'discord_set_vanity_url',
    description: 'Set custom vanity invite URL code for Level 3 boosted server.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'The custom vanity code (e.g. "my-awesome-server").' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['code']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        await guild.setVanityCode(args.code);
        return {
          success: true,
          vanity_code: args.code,
          vanity_url: `https://discord.gg/${args.code}`
        };
      });
    }
  }
];
