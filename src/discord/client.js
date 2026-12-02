import { Client, GatewayIntentBits, Partials, Events } from 'discord.js';
import { isFixtureMode, getFixtureGuild, getFixtureClient } from './fixture.js';

let clientInstance = null;
let clientReadyPromise = null;

const PRIVILEGED_INTENTS = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildModeration,
  GatewayIntentBits.GuildEmojisAndStickers,
  GatewayIntentBits.GuildIntegrations,
  GatewayIntentBits.GuildWebhooks,
  GatewayIntentBits.GuildInvites,
  GatewayIntentBits.GuildVoiceStates,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.GuildMessageReactions,
  GatewayIntentBits.GuildScheduledEvents,
  GatewayIntentBits.DirectMessages,
  GatewayIntentBits.DirectMessageReactions,
  GatewayIntentBits.AutoModerationConfiguration,
  GatewayIntentBits.MessageContent,
  GatewayIntentBits.GuildMembers
];

const BASE_INTENTS = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildModeration,
  GatewayIntentBits.GuildEmojisAndStickers,
  GatewayIntentBits.GuildIntegrations,
  GatewayIntentBits.GuildWebhooks,
  GatewayIntentBits.GuildInvites,
  GatewayIntentBits.GuildVoiceStates,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.GuildMessageReactions,
  GatewayIntentBits.GuildScheduledEvents,
  GatewayIntentBits.DirectMessages,
  GatewayIntentBits.DirectMessageReactions,
  GatewayIntentBits.AutoModerationConfiguration
];

const CLIENT_PARTIALS = [
  Partials.Channel,
  Partials.Message,
  Partials.User,
  Partials.GuildMember,
  Partials.Reaction
];

export function isDiscordConfigured() {
  const token = process.env.DISCORD_BOT_TOKEN;
  return Boolean(token && token.trim());
}

export function isDiscordReady() {
  return Boolean(clientInstance && clientInstance.isReady());
}

async function loginClientWithFallback(token) {
  let client = new Client({ intents: PRIVILEGED_INTENTS, partials: CLIENT_PARTIALS });

  try {
    await new Promise((resolve, reject) => {
      client.once(Events.ClientReady, (readyClient) => {
        resolve(readyClient);
      });
      client.on('error', (err) => {
        console.error('[Discord MCP] Client error:', err);
      });
      client.login(token.trim()).catch(reject);
    });
    return { client, hasPrivileged: true };
  } catch (err) {
    if (err.code === 'DisallowedIntents' || err.message?.includes('disallowed') || err.message?.includes('intent')) {
      console.warn('[Discord MCP] Privileged intents (Message Content / Server Members) not enabled in Developer Portal. Falling back to base intents.');
      try {
        client.destroy();
      } catch (_) {}

      const fallbackClient = new Client({ intents: BASE_INTENTS, partials: CLIENT_PARTIALS });
      await new Promise((resolve, reject) => {
        fallbackClient.once(Events.ClientReady, (readyClient) => {
          resolve(readyClient);
        });
        fallbackClient.on('error', (fallbackErr) => {
          console.error('[Discord MCP] Client error:', fallbackErr);
        });
        fallbackClient.login(token.trim()).catch(reject);
      });
      return { client: fallbackClient, hasPrivileged: false };
    }
    throw err;
  }
}

/**
 * Get or initialize the Discord client singleton.
 */
export function getDiscordClient() {
  if (clientInstance) return clientInstance;

  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token || !token.trim()) {
    throw new Error('DISCORD_BOT_TOKEN environment variable is missing. Please set it in .env or pass it in MCP environment configuration.');
  }

  clientReadyPromise = loginClientWithFallback(token)
    .then(({ client }) => {
      clientInstance = client;
      return client;
    })
    .catch((err) => {
      console.error('[Discord MCP] Failed to log in to Discord:', err.message);
      throw err;
    });

  return clientInstance;
}

/**
 * Ensure Discord client is connected and ready.
 */
export async function ensureReady() {
  if (isFixtureMode()) {
    clientInstance = getFixtureClient();
    return clientInstance;
  }
  if (!clientInstance) {
    getDiscordClient();
  }
  if (!clientReadyPromise) {
    throw new Error('Discord bot is not initialized.');
  }
  return await clientReadyPromise;
}

/**
 * Fetch a guild by ID, or fallback to default DISCORD_GUILD_ID.
 */
export async function getGuild(guildId) {
  if (isFixtureMode()) {
    const fixture = getFixtureGuild();
    if (guildId && guildId !== fixture.id) {
      throw new Error(`Fixture mode only has guild ${fixture.id}.`);
    }
    return fixture;
  }
  const client = await ensureReady();
  const targetId = guildId || process.env.DISCORD_GUILD_ID;
  if (!targetId) {
    throw new Error('No guild_id provided and DISCORD_GUILD_ID is not configured in environment.');
  }

  const guild = await client.guilds.fetch(targetId).catch((err) => {
    throw new Error(`Failed to fetch guild ID "${targetId}": ${err.message}. Ensure the bot is invited to this server.`);
  });

  if (!guild) {
    throw new Error(`Guild "${targetId}" not found or bot is not a member.`);
  }

  return guild;
}

/**
 * Fetch a user by ID or mention.
 */
export async function getUser(userId) {
  const client = await ensureReady();
  const cleanId = String(userId).replace(/[<@!>]/g, '').trim();
  const user = await client.users.fetch(cleanId).catch((err) => {
    throw new Error(`Failed to fetch user ID "${userId}": ${err.message}`);
  });
  return user;
}

/**
 * Open or retrieve a direct message (DM) channel with a user.
 */
export async function getDMChannel(userId) {
  const user = await getUser(userId);
  const dmChannel = await user.createDM().catch((err) => {
    throw new Error(`Could not open DM channel with user ${user.tag} (${user.id}): ${err.message}. They may have DMs closed or blocked the bot.`);
  });
  return { user, dmChannel };
}

/**
 * List all guilds the bot is currently in.
 */
export async function listBotGuilds() {
  const client = await ensureReady();
  const guilds = await client.guilds.fetch();
  const list = [];
  for (const [id, oauthGuild] of guilds) {
    list.push({
      id: oauthGuild.id,
      name: oauthGuild.name,
      icon: oauthGuild.iconURL(),
      features: oauthGuild.features
    });
  }
  return list;
}
