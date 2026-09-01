export const promptDefinitions = [
  {
    name: 'discord_audit_server',
    description: 'Perform a comprehensive security, role hierarchy, and organization audit of a Discord server.',
    arguments: [
      {
        name: 'guild_id',
        description: 'Optional guild ID (uses configured default if omitted).',
        required: false
      }
    ]
  },
  {
    name: 'discord_plan_reorganization',
    description: 'Design an optimal channel, category, and role architecture tailored to the server purpose.',
    arguments: [
      {
        name: 'server_type',
        description: 'The theme or purpose of the server (e.g. "Software / Developer Community", "Gaming Guild", "Company HQ", "Content Creator").',
        required: true
      },
      {
        name: 'guild_id',
        description: 'Optional guild ID.',
        required: false
      }
    ]
  },
  {
    name: 'discord_send_announcement',
    description: 'Compose and format an official server announcement with an eye-catching embed.',
    arguments: [
      {
        name: 'channel_id',
        description: 'The target channel for the announcement.',
        required: true
      },
      {
        name: 'topic',
        description: 'The subject/news being announced.',
        required: true
      }
    ]
  }
];

export async function handlePromptGet(name, args = {}) {
  switch (name) {
    case 'discord_audit_server':
      return {
        description: 'Perform a full Discord server security and structure audit.',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Please perform a thorough audit of the Discord server (guild ID: ${args.guild_id || 'default'}).
1. Inspect the server snapshot and role hierarchy using discord_get_guild_info and discord_list_roles.
2. Check for security vulnerabilities (dangerous Administrator or MentionEveryone permissions on lower roles).
3. Review channel layout, category organization, naming consistency, and permissions.
4. Check AutoMod rules and active webhooks.
5. Provide a prioritized report of recommendations with exact actions to fix any issues.`
            }
          }
        ]
      };

    case 'discord_plan_reorganization':
      return {
        description: 'Plan a complete server reorganization.',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `I would like to redesign and reorganize my Discord server for a "${args.server_type}" community.
1. Use discord_get_guild_info to review our current structure.
2. Propose a modern, clean architecture with categories, text channels, voice channels, and roles.
3. Use cohesive emoji prefixes (e.g. 💬, 📢, 🤖, 🎮, 🔒).
4. After presenting the plan, be ready to execute it using discord_batch_create_structure or individual channel tools once approved.`
            }
          }
        ]
      };

    case 'discord_send_announcement':
      return {
        description: 'Draft and send a server announcement.',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Please help me draft an announcement regarding "${args.topic}" for channel ${args.channel_id}.
1. Format it with clean markdown and an attractive rich embed (title, description, key bullet points, color).
2. Show me the draft before sending, and once I confirm, send it using discord_send_message.`
            }
          }
        ]
      };

    default:
      throw new Error(`Prompt "${name}" not found.`);
  }
}
