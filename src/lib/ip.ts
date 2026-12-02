import Discord, { PermissionFlagsBits } from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import query from "../../db/query.js";
import { formatAddress } from "../util/address.js";
import { COLORS, errorEmbed, notSetUpEmbed } from "../util/theme.js";
import { CommandOptions } from "../../types";

export const name = "ip";
export const description = "Get the server join IP";
export const data = new SlashCommandBuilder()
    .setName("ip")
    .setDescription("Get the Minecraft server address")
    .setDefaultMemberPermissions(PermissionFlagsBits.UseApplicationCommands);

export async function execute(options: CommandOptions) {
    const { pool, serverID, interaction } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent ip command`);

    let row;
    try {
        const rows = await query(pool, "SELECT url, port, name FROM guild_data WHERE guild_id = ?;", [serverID]);
        row = rows[0];
    } catch (err) {
        console.error(`Failed to fetch server info: ${err}`);
        return interaction.reply({
            embeds: [errorEmbed("Failed to get server information", "Please try again in a few minutes.")],
        });
    }

    if (!row?.url) {
        const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
        return interaction.reply({ embeds: [notSetUpEmbed(isAdmin)] });
    }

    const address = formatAddress(row.url, row.port);
    const serverName = row.name ? Discord.escapeMarkdown(row.name) : "the server";

    // Code block so the address is easy to copy, especially on mobile
    const joinEmbed = new Discord.EmbedBuilder()
        .setColor(COLORS.success)
        .setThumbnail(`https://eu.mc-api.net/v3/server/favicon/${encodeURIComponent(address)}`)
        .setTitle(`Join ${serverName}`)
        .setDescription(`\`\`\`\n${address}\n\`\`\``);
    return interaction.reply({ embeds: [joinEmbed] });
}
