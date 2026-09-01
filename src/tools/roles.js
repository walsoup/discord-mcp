import { getGuild, getDiscordClient } from '../discord/client.js';
import { resolveRoleId, resolveMember } from '../discord/resolvers.js';
import { namesToBitfield, bitfieldToNames } from '../discord/permissions.js';
import { opQueue } from '../discord/queue.js';

async function checkRoleHierarchy(guild, targetRoleId) {
  const client = getDiscordClient();
  const botMember = await guild.members.fetch(client.user.id);
  const targetRole = await guild.roles.fetch(targetRoleId);

  if (!targetRole) throw new Error(`Role with ID ${targetRoleId} not found.`);
  if (targetRole.id === guild.id) return targetRole; // @everyone

  if (botMember.roles.highest.position <= targetRole.position) {
    throw new Error(
      `Cannot modify role "${targetRole.name}" (position ${targetRole.position}) because it is higher than or equal to the bot's highest role "${botMember.roles.highest.name}" (position ${botMember.roles.highest.position}). In Discord, bots cannot manage roles at or above their highest role.`
    );
  }

  return targetRole;
}

export const roleTools = [
  {
    name: 'discord_list_roles',
    description: 'List all roles in the server with position, color, hoist, mentionable status, and permissions.',
    inputSchema: {
      type: 'object',
      properties: {
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      }
    },
    handler: async (args) => {
      const guild = await getGuild(args.guild_id);
      const roles = await guild.roles.fetch();
      const list = Array.from(roles.values())
        .map((r) => ({
          id: r.id,
          name: r.name,
          position: r.position,
          color: r.hexColor,
          hoist: r.hoist,
          mentionable: r.mentionable,
          managed: r.managed,
          member_count: r.members ? r.members.size : 0,
          permissions: bitfieldToNames(r.permissions.bitfield)
        }))
        .sort((a, b) => b.position - a.position);

      return {
        guild_id: guild.id,
        guild_name: guild.name,
        count: list.length,
        roles: list
      };
    }
  },

  {
    name: 'discord_create_role',
    description: 'Create a new server role with custom name, color, hoist, and permissions.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Role name.' },
        color: { type: 'string', description: 'Hex color string (e.g. "#FF5733" or "BLUE").' },
        hoist: { type: 'boolean', description: 'Display separately in sidebar (hoist).' },
        mentionable: { type: 'boolean', description: 'Allow anyone to mention this role.' },
        permissions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of permission flags (e.g. ["ViewChannel", "SendMessages", "ManageMessages"]).'
        },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['name']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const permBitfield = args.permissions ? namesToBitfield(args.permissions) : undefined;

        const role = await guild.roles.create({
          name: args.name,
          color: args.color,
          hoist: args.hoist,
          mentionable: args.mentionable,
          permissions: permBitfield
        });

        return {
          success: true,
          role: {
            id: role.id,
            name: role.name,
            position: role.position,
            color: role.hexColor
          }
        };
      });
    }
  },

  {
    name: 'discord_edit_role',
    description: 'Edit role attributes (name, color, hoist, mentionable, permissions, position).',
    inputSchema: {
      type: 'object',
      properties: {
        role_id: { type: 'string', description: 'Role ID or name to edit.' },
        name: { type: 'string', description: 'New role name.' },
        color: { type: 'string', description: 'New hex color.' },
        hoist: { type: 'boolean', description: 'Hoist status.' },
        mentionable: { type: 'boolean', description: 'Mentionable status.' },
        permissions: { type: 'array', items: { type: 'string' }, description: 'Permissions array.' },
        position: { type: 'number', description: 'Position order.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['role_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveRoleId(guild, args.role_id);
        const role = await checkRoleHierarchy(guild, resolvedId);

        const updates = {};
        if (args.name !== undefined) updates.name = args.name;
        if (args.color !== undefined) updates.color = args.color;
        if (args.hoist !== undefined) updates.hoist = args.hoist;
        if (args.mentionable !== undefined) updates.mentionable = args.mentionable;
        if (args.permissions !== undefined) updates.permissions = namesToBitfield(args.permissions);
        if (args.position !== undefined) updates.position = args.position;

        const updated = await role.edit(updates);
        return {
          success: true,
          role: { id: updated.id, name: updated.name, position: updated.position, color: updated.hexColor }
        };
      });
    }
  },

  {
    name: 'discord_delete_role',
    description: 'Delete a role from the server (hierarchy protected).',
    inputSchema: {
      type: 'object',
      properties: {
        role_id: { type: 'string', description: 'Role ID or name to delete.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['role_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const resolvedId = await resolveRoleId(guild, args.role_id);
        const role = await checkRoleHierarchy(guild, resolvedId);
        const name = role.name;
        await role.delete();
        return { success: true, deleted_role_id: resolvedId, name };
      });
    }
  },

  {
    name: 'discord_assign_role',
    description: 'Assign a role to a server member.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'User ID, mention, or username.' },
        role_id: { type: 'string', description: 'Role ID or role name.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id', 'role_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        const resolvedRoleId = await resolveRoleId(guild, args.role_id);
        await checkRoleHierarchy(guild, resolvedRoleId);

        await member.roles.add(resolvedRoleId);
        return {
          success: true,
          member_id: member.id,
          username: member.user.username,
          assigned_role_id: resolvedRoleId
        };
      });
    }
  },

  {
    name: 'discord_remove_role',
    description: 'Remove a role from a server member.',
    inputSchema: {
      type: 'object',
      properties: {
        member_id: { type: 'string', description: 'User ID, mention, or username.' },
        role_id: { type: 'string', description: 'Role ID or role name.' },
        guild_id: { type: 'string', description: 'Optional guild ID.' }
      },
      required: ['member_id', 'role_id']
    },
    handler: async (args) => {
      return await opQueue.enqueue(async () => {
        const guild = await getGuild(args.guild_id);
        const member = await resolveMember(guild, args.member_id);
        if (!member) throw new Error(`Member "${args.member_id}" not found.`);

        const resolvedRoleId = await resolveRoleId(guild, args.role_id);
        await checkRoleHierarchy(guild, resolvedRoleId);

        await member.roles.remove(resolvedRoleId);
        return {
          success: true,
          member_id: member.id,
          username: member.user.username,
          removed_role_id: resolvedRoleId
        };
      });
    }
  }
];
