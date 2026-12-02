import Discord, { MessageFlags } from "discord.js";

/**
 * Reply to an interaction regardless of whether it has already been replied to or deferred.
 * Never throws: failures (e.g. expired interaction) are logged instead.
 */
export async function safeReply(
    interaction: Discord.RepliableInteraction,
    payload: { content?: string; embeds?: Discord.EmbedBuilder[]; ephemeral?: boolean }
) {
    const { ephemeral, ...rest } = payload;
    try {
        if (interaction.deferred) {
            return await interaction.editReply(rest);
        }
        if (interaction.replied) {
            return await interaction.followUp({ ...rest, flags: ephemeral ? MessageFlags.Ephemeral : undefined });
        }
        return await interaction.reply({ ...rest, flags: ephemeral ? MessageFlags.Ephemeral : undefined });
    } catch (err) {
        console.error(`Failed to reply to interaction ${interaction.id}:`, err);
    }
}
