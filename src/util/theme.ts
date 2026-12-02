import Discord from "discord.js";

export const COLORS = {
    success: 0x62b36f,
    error: 0xe74c3c,
    neutral: 0x95a5a6,
} as const;

export const ICON_URL = "https://i.imgur.com/gb5oeQt.png";
export const FOOTER_CREDIT = "Made by Alienics 👾";

/**
 * Embed with Steve's author line and the given colour
 */
export function steveEmbed(color: number, author = "Steve") {
    return new Discord.EmbedBuilder().setColor(color).setAuthor({ name: author, iconURL: ICON_URL });
}

/**
 * Standard error embed
 */
export function errorEmbed(title: string, description: string) {
    return new Discord.EmbedBuilder().setColor(COLORS.error).setTitle(title).setDescription(description);
}

/**
 * Shown when a command needs settings that haven't been configured yet
 */
export function notSetUpEmbed(isAdmin: boolean) {
    return steveEmbed(COLORS.error).setDescription(
        isAdmin
            ? "Steve has not been set up on this server yet!  Run `/setup` to get started."
            : "Steve has not been set up on this server yet!  Ask a server administrator to run `/setup`."
    );
}

/**
 * Wrap a value in inline code, replacing backticks that would break the span
 */
export function inlineCode(value: string | number) {
    return `\`${String(value).replace(/`/g, "'")}\``;
}
