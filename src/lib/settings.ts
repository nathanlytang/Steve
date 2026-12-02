import Discord, { MessageFlags, PermissionFlagsBits, PermissionsBitField } from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import { query } from "../../db/query.js";
import { COLORS, errorEmbed, notSetUpEmbed, steveEmbed } from "../util/theme.js";
import { CommandOptions } from "../../types";

export const name = "settings";
export const permissions = PermissionsBitField.Flags.Administrator;
export const description = "Get server settings";
export const data = new SlashCommandBuilder()
    .setName("settings")
    .setDescription("Display the current server settings")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export async function execute(options: CommandOptions) {
    const { pool, serverID, interaction } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent settings command`);

    let row;
    try {
        const rows = await query(pool, "SELECT * FROM guild_data WHERE guild_id = ?;", [serverID]);
        row = rows[0];
    } catch (err) {
        console.error(`Failed to fetch server info: ${err}`);
        return interaction.reply({
            embeds: [errorEmbed("Failed to get server information", "Please try again in a few minutes.")],
            flags: MessageFlags.Ephemeral,
        });
    }

    // A missing row, or one with nothing filled in, means the guild has never been set up
    if (!row || (!row.name && !row.url && !row.footer)) {
        return interaction.reply({ embeds: [notSetUpEmbed(true)], flags: MessageFlags.Ephemeral });
    }

    const show = (value: string) => (value ? Discord.escapeMarkdown(value) : "*Not set*");
    const settingsEmbed = steveEmbed(COLORS.success, "Current Settings")
        .addFields(
            { name: "Server", value: show(row.name), inline: true },
            { name: "IP address", value: show(row.url), inline: true },
            { name: "Port", value: String(row.port), inline: true },
            { name: "Query", value: row.query ? "Enabled" : "Disabled (using ping)", inline: true },
            { name: "Footer", value: show(row.footer), inline: true }
        )
        .setFooter({ text: "Change these with /setup" });
    return interaction.reply({ embeds: [settingsEmbed], flags: MessageFlags.Ephemeral });
}
