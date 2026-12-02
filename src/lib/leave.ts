import Discord, {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    MessageFlags,
    PermissionFlagsBits,
    PermissionsBitField,
} from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import { CommandOptions } from "../../types";

const CONFIRM_TIMEOUT_MS = 30_000;

export const name = "leave";
export const permissions = PermissionsBitField.Flags.Administrator;
export const description = "Leave the server";
export const data = new SlashCommandBuilder()
    .setName("leave")
    .setDescription("Trigger Steve to leave this Discord server")
    .setDefaultMemberPermissions(PermissionFlagsBits.UseApplicationCommands);

export async function execute(options: CommandOptions) {
    const { serverID, interaction, invite } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent leave command`);

    // Ask for confirmation, since leaving also deletes this server's settings
    const confirmEmbed = new Discord.EmbedBuilder()
        .setColor("#E74C3C")
        .setAuthor({ name: "Steve", iconURL: "https://i.imgur.com/gb5oeQt.png" })
        .setTitle("Remove Steve from this server?")
        .setDescription(
            "Steve will leave this server and **delete its saved settings** (IP, port, name and footer). This cannot be undone."
        );
    const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId("leave_confirm").setLabel("Remove Steve").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId("leave_cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary)
    );
    const response = await interaction.reply({
        embeds: [confirmEmbed],
        components: [buttons],
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });

    let click;
    try {
        click = await response.resource!.message!.awaitMessageComponent({
            componentType: ComponentType.Button,
            filter: (i) => i.user.id === interaction.user.id,
            time: CONFIRM_TIMEOUT_MS,
        });
    } catch {
        // Timed out
        const timeoutEmbed = new Discord.EmbedBuilder()
            .setColor("#95A5A6")
            .setDescription("No response, so Steve is staying. Run `/leave` again if you still want to remove Steve.");
        return interaction.editReply({ embeds: [timeoutEmbed], components: [] });
    }

    if (click.customId === "leave_cancel") {
        const cancelEmbed = new Discord.EmbedBuilder().setColor("#62B36F").setDescription("Cancelled. Steve is staying!");
        return click.update({ embeds: [cancelEmbed], components: [] });
    }

    await click.update({ embeds: [new Discord.EmbedBuilder().setColor("#62B36F").setDescription("Leaving…")], components: [] });

    // Public goodbye so the rest of the server knows what happened
    const leaveEmbed = new Discord.EmbedBuilder()
        .setColor("#62B36F")
        .setAuthor({ name: "Steve", iconURL: "https://i.imgur.com/gb5oeQt.png" })
        .setDescription(`Goodbye! Click [here](${invite} "Invite Steve") to invite me again.`);
    await interaction.followUp({ embeds: [leaveEmbed] });
    return interaction.guild?.leave();
}
