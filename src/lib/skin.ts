import Discord, { MessageFlags, PermissionFlagsBits } from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import { CommandOptions, PlayerInfo, SkinInfo } from "../../types";

const USERNAME_PATTERN = /^[A-Za-z0-9_]{1,16}$/;

export const name = "skin";
export const description = "Get player skin";
export const data = new SlashCommandBuilder()
    .setName("skin")
    .setDescription("Get a player skin")
    .setDefaultMemberPermissions(PermissionFlagsBits.UseApplicationCommands)
    .addStringOption((option) =>
        option.setName("username").setDescription("Minecraft Player Username").setRequired(true).setMaxLength(16)
    );

function errorEmbed(title: string, description: string) {
    return new Discord.EmbedBuilder().setColor("#E74C3C").setTitle(title).setDescription(description);
}

export async function execute(options: CommandOptions) {
    const { serverID, interaction } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent skin command`);

    const user = interaction.options.getString("username", true).trim();

    // Validate before calling the API so the name can't alter the request path
    if (!USERNAME_PATTERN.test(user)) {
        return interaction.reply({
            embeds: [
                errorEmbed(
                    "Invalid username",
                    "Minecraft usernames are up to 16 characters and only contain letters, numbers and underscores."
                ),
            ],
            flags: MessageFlags.Ephemeral,
        });
    }

    await interaction.deferReply();

    // Get UUID from API
    let playerInfo: PlayerInfo;
    try {
        const uuidResponse = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(user)}`);
        if (uuidResponse.status === 404 || uuidResponse.status === 204) {
            return interaction.editReply({
                embeds: [errorEmbed("Player not found", `\`${user}\` is not a valid Minecraft username!`)],
            });
        }
        if (uuidResponse.status === 429) {
            return interaction.editReply({
                embeds: [errorEmbed("Too many requests", "Mojang is rate limiting requests.  Please try again in a minute.")],
            });
        }
        if (!uuidResponse.ok) {
            throw new Error(`Mojang profile lookup returned HTTP ${uuidResponse.status}`);
        }
        playerInfo = (await uuidResponse.json()) as PlayerInfo;
        if (!playerInfo?.id || !playerInfo?.name) {
            throw new Error("Mojang profile lookup returned no player");
        }
    } catch (err) {
        console.error(`Failed to fetch player profile: ${err}`);
        return interaction.editReply({
            embeds: [errorEmbed("Failed to get player skin", "Failed to get player skin.  Please try again in a few minutes.")],
        });
    }

    // Get skin texture URL from UUID; fall back to Crafatar if this fails
    let skin: string | null = null;
    try {
        const skinResponse = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${playerInfo.id}`);
        if (!skinResponse.ok) throw new Error(`Session server returned HTTP ${skinResponse.status}`);

        const skinInfo = (await skinResponse.json()) as SkinInfo;
        const textures = skinInfo.properties?.find((property) => property.name === "textures");
        if (textures) {
            const url: string | undefined = JSON.parse(Buffer.from(textures.value, "base64").toString()).textures?.SKIN?.url;
            skin = url ? url.replace(/^http:\/\//, "https://") : null;
        }
    } catch (err) {
        console.error(`Failed to get player skin texture: ${err}`);
    }

    // Create and send skin grab embed
    const playerName = Discord.escapeMarkdown(playerInfo.name);
    const skinEmbed = new Discord.EmbedBuilder()
        .setColor("#62B36F")
        .setTitle(`${playerName}'s Minecraft Skin`)
        .setThumbnail(`https://crafatar.com/renders/body/${playerInfo.id}?overlay=true`)
        .setImage(skin ?? `https://crafatar.com/skins/${playerInfo.id}`)
        .addFields({
            name: "Download",
            value: `To download this skin, click [here](${
                skin ?? `https://minecraft.tools/download-skin/${playerInfo.name}`
            } "${playerInfo.name}'s skin").`,
            inline: true,
        });
    return interaction.editReply({ embeds: [skinEmbed] });
}
