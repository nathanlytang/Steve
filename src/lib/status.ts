import Discord, { PermissionFlagsBits } from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import path from "path";
import url from "url";
//@ts-ignore No types available
import Query from "mcquery/lib/index.js";
//@ts-ignore No types available
import mcping from "mcping-js";
import query from "../../db/query.js";
import { CommandOptions } from "../../types";

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FAVICON = path.join(__dirname, "../../assets/favicon.png");
const TIMEOUT_MS = 4000;
const MAX_LISTED_PLAYERS = 20;

export const name = "status";
export const description = "Get server status";
export const data = new SlashCommandBuilder()
    .setName("status")
    .setDescription("Get current Minecraft server status")
    .setDefaultMemberPermissions(PermissionFlagsBits.UseApplicationCommands);

interface ServerStatus {
    version: string;
    online: number;
    max: number;
    players: string[] | null;
    favicon?: string;
}

/**
 * Server List Ping. Resolves with the raw status response.
 */
function pingServer(host: string, port: number): Promise<any> {
    return new Promise((resolve, reject) => {
        const server = new mcping.MinecraftServer(host, port);
        server.ping(TIMEOUT_MS, -1, (err: Error | null, res: any) => (err ? reject(err) : resolve(res)));
    });
}

/**
 * GameSpy4 full stat query. Always closes the UDP socket.
 */
async function queryServer(host: string, port: number): Promise<any> {
    const q = new Query(host, port, { timeout: TIMEOUT_MS });
    try {
        await q.connect();
        return await new Promise((resolve, reject) => {
            q.full_stat((err: Error | null, stat: any) => (err ? reject(err) : resolve(stat)));
        });
    } finally {
        try {
            q.close();
        } catch {
            // Socket was never opened or is already closed
        }
    }
}

/**
 * Get a normalised server status using either query or ping
 */
async function getStatus(host: string, port: number, useQuery: boolean): Promise<ServerStatus> {
    if (useQuery) {
        const stat = await queryServer(host, port);
        // Ping is only used for the favicon here, so failure is not fatal
        const ping = await pingServer(host, port).catch(() => null);
        return {
            version: String(stat.version || "Unknown"),
            online: Number(stat.numplayers) || 0,
            max: Number(stat.maxplayers) || 0,
            players: Array.isArray(stat.player_) ? stat.player_.map(String) : null,
            favicon: ping?.favicon,
        };
    }

    const res = await pingServer(host, port);
    return {
        version: String(res.version?.name || "Unknown"),
        online: Number(res.players?.online) || 0,
        max: Number(res.players?.max) || 0,
        // Vanilla servers only send a sample of up to 12 players
        players: Array.isArray(res.players?.sample) ? res.players.sample.map((p: { name: string }) => p.name) : null,
        favicon: res.favicon,
    };
}

/**
 * Remove Minecraft § formatting codes (colours, bold, etc.)
 */
function stripFormatting(text: string): string {
    return text.replace(/§[0-9a-fk-or]/gi, "");
}

/**
 * Format the player list, 4 names per line
 */
function formatPlayerList(status: ServerStatus): string {
    if (status.online === 0) return "No current players";
    if (status.online > MAX_LISTED_PLAYERS) return "Too many to show!";
    if (!status.players || status.players.length === 0) return "Unknown";

    // Escape so names like Cool_Guy_1 aren't rendered as markdown
    const names = status.players
        .slice(0, MAX_LISTED_PLAYERS)
        .map((player) => Discord.escapeMarkdown(stripFormatting(player)));
    const lines: string[] = [];
    for (let i = 0; i < names.length; i += 4) {
        lines.push(names.slice(i, i + 4).join(", "));
    }
    const hidden = status.online - names.length;
    if (hidden > 0) lines.push(`…and ${hidden} more`);
    return lines.join("\n");
}

/**
 * Build the favicon attachment from a base64 data URI, falling back to the default icon
 */
function faviconAttachment(favicon?: string): Discord.AttachmentBuilder {
    const base64 = favicon?.split(",")[1];
    if (base64) {
        return new Discord.AttachmentBuilder(Buffer.from(base64, "base64"), { name: "favicon.png" });
    }
    return new Discord.AttachmentBuilder(DEFAULT_FAVICON, { name: "favicon.png" });
}

export async function execute(options: CommandOptions) {
    const { pool, serverID, interaction } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent status command`);

    await interaction.deferReply();

    // Get server settings
    let row;
    try {
        const rows = await query(pool, "SELECT url, port, query, footer FROM guild_data WHERE guild_id = ?", [serverID]);
        row = rows[0];
    } catch (err) {
        console.error(`Failed to fetch server info: ${err}`);
        const fetchFailEmbed = new Discord.EmbedBuilder()
            .setColor("#E74C3C")
            .setTitle("Failed to get server information")
            .setDescription("Failed to get server information.  Please try again in a few minutes.");
        return interaction.editReply({ embeds: [fetchFailEmbed] });
    }

    if (!row || !row.url) {
        return interaction.editReply({
            content: `Your server IP has not been set up!  Please use \`/setup\` to get the setup information.`,
        });
    }

    // Contact the Minecraft server
    let status: ServerStatus;
    try {
        status = await getStatus(row.url, Number(row.port), Boolean(row.query));
    } catch (err) {
        console.log(`Server ${serverID} (${interaction.guild?.name}): Minecraft server unreachable: ${err}`);
        const offlineEmbed = new Discord.EmbedBuilder()
            .setColor("#E74C3C")
            .setTitle("Server Status")
            .addFields(
                { name: "Status", value: `Offline`, inline: true },
                { name: "Version", value: `Unknown`, inline: true },
                { name: "Players", value: `None`, inline: true }
            );
        return interaction.editReply({ embeds: [offlineEmbed] });
    }

    // Create and send server online embed
    const statusEmbed = new Discord.EmbedBuilder()
        .setColor("#2ECC71")
        .setTitle("Minecraft Server Status")
        .setThumbnail("attachment://favicon.png")
        .addFields(
            { name: "Status", value: `Online`, inline: true },
            { name: "Version", value: Discord.escapeMarkdown(stripFormatting(status.version)) || "Unknown", inline: true },
            { name: "Players", value: `${status.online}/${status.max}`, inline: true },
            { name: "List", value: formatPlayerList(status), inline: true }
        );
    if (row.footer) {
        statusEmbed.setFooter({ text: row.footer });
    }
    return interaction.editReply({ embeds: [statusEmbed], files: [faviconAttachment(status.favicon)] });
}
