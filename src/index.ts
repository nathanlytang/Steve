import Discord, { ActivityType, IntentsBitField, MessageFlags, PermissionsBitField } from "discord.js";
import { REST } from "@discordjs/rest";
import { Routes } from "discord-api-types/v10";
import dotenv from "dotenv";
dotenv.config({ quiet: true });
import process from "process";
import path from "path";
import fs from "fs";
import url from "url";
import { Logger } from "log2discord";
import { pool } from "../db/index.js";
import query from "../db/query.js";
import { safeReply } from "./util/reply.js";
import { Command } from "../types";

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === "production";
const token = (isProduction ? process.env.DISCORD_TOKEN : process.env.NIGHTLY) as string;
const clientId = (isProduction ? process.env.CLIENT_ID : process.env.DEV_CLIENT) as string;
const guildId = process.env.DEV_GUILD as string;

const client = new Discord.Client({
    intents: [IntentsBitField.Flags.Guilds],
    presence: { activities: [{ name: `/status | /help`, type: ActivityType.Listening }], status: "online" },
});
const commandCollection = new Discord.Collection<string, Command>();
const commandData: unknown[] = [];
let invite = "";
let logger: Logger | undefined;

if (process.env.WEBHOOK) {
    logger = new Logger({
        webhook: process.env.WEBHOOK,
        icon: "https://i.imgur.com/gb5oeQt.png",
        name: "Steve (Logs)",
        pid: true,
        host: true,
        dateTime: {
            timeZone: process.env.TIMEZONE || "UTC",
            locale: process.env.LOCALE || "default",
        },
        jsonPretty: true,
    });
}

/**
 * Load every command module from ./lib into the command collection
 */
async function loadCommands() {
    const commandFiles = fs.readdirSync(path.join(__dirname, "lib")).filter((file) => file.endsWith(".js"));
    for (const file of commandFiles) {
        const command = (await import(`./lib/${file}`)) as Command;
        commandData.push(command.data.toJSON());
        commandCollection.set(command.data.name, command);
    }
}

/**
 * Register slash commands: globally in production, to the dev guild otherwise.
 * PUT is idempotent, so this keeps Discord in sync whenever commands change.
 */
async function registerCommands() {
    const rest = new REST({ version: "10" }).setToken(token);
    try {
        if (isProduction) {
            await rest.put(Routes.applicationCommands(clientId), { body: commandData });
        } else {
            await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commandData });
        }
        console.log(`Registered ${commandData.length} slash commands (${isProduction ? "global" : "dev guild"}).`);
    } catch (err) {
        console.error("Failed to register slash commands:", err);
    }
}

client.on("clientReady", async (readyClient) => {
    await createTable();
    await registerCommands();

    invite = `https://discord.com/oauth2/authorize?client_id=${readyClient.user.id}&permissions=2147503104&scope=applications.commands%20bot`;
    console.log(`Logged in as ${readyClient.user.tag}! Monitoring ${readyClient.guilds.cache.size} servers.`);
});

client.on("guildCreate", async (guild) => {
    // When the bot joins a server
    console.log(`Joined new guild: ${guild.id} (${guild.name})`);
    await addGuildToData(guild);

    if (!checkBotHasPermissions(guild)) return; // Check if bot has permission

    // Send welcome embed message
    const welcomeEmbed = new Discord.EmbedBuilder()
        .setColor("#62B36F")
        .setAuthor({ name: "Steve", iconURL: "https://i.imgur.com/gb5oeQt.png" })
        .setDescription(
            `Hello! I'm Steve, a bot designed to get and display your Minecraft server status!  Thanks for adding me to your server.  To view all my available commands, use \`/help\`.`
        )
        .setFooter({ text: "Made by Alienics#5796 👾" });
    await sendToSystemChannel(guild, { embeds: [welcomeEmbed] });
});

client.on("guildDelete", async (guild) => {
    // When the bot is kicked or guild is deleted
    console.log(`Left guild: ${guild.id} (${guild.name})`);

    // Remove guild data from database
    try {
        await query(pool, "DELETE FROM guild_data WHERE guild_id = ?;", [guild.id]);
    } catch (err) {
        console.error(`Failed to remove guild ${guild.id} from database:`, err);
    }
});

client.on("interactionCreate", async (interaction: Discord.Interaction) => {
    if (!interaction.isChatInputCommand() || !interaction.inCachedGuild()) return;
    const command = commandCollection.get(interaction.commandName);
    if (!command) return; // Check if command in commands folder

    // Ensure the guild has a row in the database
    try {
        const rows = await query(pool, "SELECT guild_id FROM guild_data WHERE guild_id = ?", [interaction.guildId]);
        if (rows.length === 0) {
            console.log(
                `Server ${interaction.guildId} (${interaction.guild.name}): Guild not found in database.  Adding to database.`
            );
            await addGuildToData(interaction.guild);
        }
    } catch (err) {
        console.error("Error while checking if guild exists:", err);
    }

    // Check if author has permission to execute commands
    if (command.permissions && !interaction.memberPermissions.has(command.permissions)) {
        const adminEmbed = new Discord.EmbedBuilder()
            .setColor("#E74C3C")
            .setAuthor({ name: "Steve", iconURL: "https://i.imgur.com/gb5oeQt.png" })
            .setDescription(`Only administrators can make changes to Steve!`);
        await safeReply(interaction, { embeds: [adminEmbed], ephemeral: true });
        return;
    }

    // Command handler
    try {
        await command.execute({ pool, serverID: interaction.guildId, interaction, invite });
    } catch (err) {
        console.error(`Error executing /${interaction.commandName}:`, err);
        logger?.error({ message: `Error executing /${interaction.commandName}`, error: err instanceof Error ? err : new Error(String(err)) });
        const errorEmbed = new Discord.EmbedBuilder()
            .setColor("#E74C3C")
            .setDescription("Something went wrong while running that command.  Please try again in a few minutes.");
        await safeReply(interaction, { embeds: [errorEmbed], ephemeral: true });
    }
});

client.on("error", (err) => {
    console.error("Discord client error:", err);
    logger?.error({ message: err.message, error: err });
});

/**
 * Create a new entry in database table with new guild information
 * @param {Discord.Guild} guild
 */
async function addGuildToData(guild: Discord.Guild) {
    try {
        // IGNORE: a stale row may already exist if a previous guildDelete was missed
        const sql = "INSERT IGNORE INTO guild_data (guild_id) VALUES (?);";
        return await query(pool, sql, [guild.id]);
    } catch (err) {
        console.error(`Error adding guild to database for guild ${guild.id} (${guild.name}):`, err);
    }
}

/**
 * Create database table if not exists
 */
async function createTable() {
    try {
        const sql = `CREATE TABLE IF NOT EXISTS guild_data (
            guild_id VARCHAR(255) NOT NULL,
            query BOOLEAN NOT NULL DEFAULT 1,
            port VARCHAR(5) NOT NULL DEFAULT '25565',
            url VARCHAR(2048) DEFAULT '',
            name VARCHAR(50) DEFAULT '',
            footer VARCHAR(50) DEFAULT '',
            PRIMARY KEY ( guild_id )) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`;
        await query(pool, sql, []);
    } catch (err) {
        console.error("Failed to create database table:", err);
    }
}

/**
 * Send a message to a guild's system channel, if one exists and is usable. Never throws.
 */
async function sendToSystemChannel(guild: Discord.Guild, payload: string | Discord.MessageCreateOptions) {
    if (!guild.systemChannel) {
        console.log(`Server ${guild.id} (${guild.name}): No system channel to send messages to.`);
        return;
    }
    try {
        await guild.systemChannel.send(payload);
    } catch (err) {
        console.log(`Server ${guild.id} (${guild.name}): Unable to send to system channel: ${err}`);
    }
}

/**
 * Check if the bot has required guild permissions
 * @param {Discord.Guild} guild
 * @returns boolean
 */
function checkBotHasPermissions(guild: Discord.Guild): boolean {
    const me = guild.members.me;
    if (!me?.permissions.has(PermissionsBitField.Flags.ViewChannel)) {
        console.log(`Server ${guild.id} (${guild.name}): No permission to view channel.`);
        return false;
    }
    if (!me.permissions.has(PermissionsBitField.Flags.SendMessages)) {
        console.log(`Server ${guild.id} (${guild.name}): No permission to send messages.`);
        return false;
    }
    if (!me.permissions.has(PermissionsBitField.Flags.UseApplicationCommands)) {
        console.log(`Server ${guild.id} (${guild.name}): No permission to send application commands.`);
        sendToSystemChannel(
            guild,
            "Please enable the `Use Application Commands` permission for the Steve role in your Discord server settings!"
        );
        return false;
    }
    if (!me.permissions.has(PermissionsBitField.Flags.EmbedLinks)) {
        console.log(`Server ${guild.id} (${guild.name}): No permission to embed links.`);
        sendToSystemChannel(
            guild,
            "Please enable the `Embed Links` permission for the Steve role in your Discord server settings!"
        );
        return false;
    }
    return true;
}

/**
 * Close the Discord connection and database pool, then exit
 */
async function shutdown(code: number) {
    try {
        await client.destroy();
        await pool.end();
    } catch (err) {
        console.error("Error during shutdown:", err);
    }
    process.exit(code);
}

// Node.js signal event listeners
process.on("SIGTERM", () => {
    console.log("SIGTERM signal received.");
    shutdown(0);
});

process.on("SIGINT", () => {
    console.log("SIGINT signal received.");
    shutdown(0);
});

process.on("warning", (e: Error) => {
    if (e.name === "ExperimentalWarning" || e.name === "DeprecationWarning") {
        return console.log(`${e.name}: ${e.message}`);
    }

    console.warn("Warn:", e.stack);
    logger?.error({ message: e.message, error: e });
});

process.on("unhandledRejection", (reason: unknown) => {
    console.error("Unhandled rejection:", reason);
    const message = reason instanceof Error ? reason.message : String(reason);
    logger?.error({ message, error: reason instanceof Error ? reason : new Error(message) });
});

process.on("uncaughtException", (err: Error) => {
    // Process state is unknown after an uncaught exception: log, then exit and let the supervisor restart us
    console.error("Uncaught exception:", err);
    logger?.error({ message: err.message, error: err });
    setTimeout(() => process.exit(1), 1000);
});

// Commands must be loaded before logging in so no interaction arrives before they exist
await loadCommands();
await client.login(token);
