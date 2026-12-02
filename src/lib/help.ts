import { PermissionFlagsBits } from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import { COLORS, FOOTER_CREDIT, steveEmbed } from "../util/theme.js";
import { CommandOptions } from "../../types";

export const name = "help";
export const description = "Steve Help Command";
export const data = new SlashCommandBuilder()
    .setName("help")
    .setDescription("Get command information for Steve")
    .setDefaultMemberPermissions(PermissionFlagsBits.UseApplicationCommands);

export function execute(options: CommandOptions) {
    const { serverID, interaction, invite } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent help command`);

    // One "command — description" line each, so it lines up on mobile too
    const helpEmbed = steveEmbed(COLORS.success)
        .setDescription(
            "Steve is a Discord bot for Minecraft communities!  Get your server address and server status all in one place."
        )
        .addFields(
            {
                name: "Commands",
                value: [
                    "`/status` — Get the server status and who's online",
                    "`/ip` — Get the server address",
                    "`/skin <username>` — Show a player's Minecraft skin",
                    "`/help` — Show this message",
                ].join("\n"),
            },
            {
                name: "Admin commands",
                value: [
                    "`/setup` — Set the server address, port, name and footer",
                    "`/settings` — Show the current settings",
                    "`/leave` — Remove Steve from this server",
                ].join("\n"),
            },
            { name: "Invite", value: `Invite me to your Discord server [here](${invite} "Invite Steve").` }
        )
        .setFooter({ text: FOOTER_CREDIT });
    return interaction.reply({ embeds: [helpEmbed] });
}
