import Discord, { MessageFlags, PermissionsBitField, PermissionFlagsBits } from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import query from "../../db/query.js";
import { isNonPublicAddress, parseAddress } from "../util/address.js";
import { COLORS, errorEmbed, inlineCode, steveEmbed } from "../util/theme.js";
import { CommandOptions } from "../../types";

const MAX_NAME_LENGTH = 50;
const MAX_FOOTER_LENGTH = 50;

export const name = "setup";
export const permissions = PermissionsBitField.Flags.Administrator;
export const description = "Get server setup";
export const data = new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Set up Steve for your Minecraft server (run with no options for instructions)")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((option) =>
        option
            .setName("ip")
            .setDescription("Server address, e.g. play.example.com or play.example.com:25566")
            .setMaxLength(260)
    )
    .addIntegerOption((option) =>
        option
            .setName("port")
            .setDescription("Server port (default 25565), used for both query and ping")
            .setMinValue(1)
            .setMaxValue(65535)
    )
    .addStringOption((option) =>
        option.setName("name").setDescription("Server name shown in /ip").setMaxLength(MAX_NAME_LENGTH)
    )
    .addStringOption((option) =>
        option.setName("footer").setDescription("Short message shown under /status").setMaxLength(MAX_FOOTER_LENGTH)
    )
    .addBooleanOption((option) =>
        option.setName("query").setDescription("True to use query (full player list), False to use ping")
    )
    .addStringOption((option) =>
        option
            .setName("clear")
            .setDescription("Remove a saved setting")
            .addChoices(
                { name: "IP address", value: "url" },
                { name: "Name", value: "name" },
                { name: "Footer", value: "footer" }
            )
    );

type Column = "url" | "port" | "name" | "footer" | "query";

const CLEAR_LABELS: Record<string, string> = { url: "IP address", name: "Name", footer: "Footer" };

function instructionsEmbed() {
    return steveEmbed(COLORS.success, "Steve Setup")
        .setDescription(
            "Add any of these options to `/setup` to change a setting.  You can set several at once, e.g. `/setup ip:play.example.com name:My Server`."
        )
        .addFields(
            {
                name: "Options",
                value: [
                    "`ip` — Your server's public address (IP or domain)",
                    "`port` — Server port, if not 25565",
                    "`name` — Server name shown in `/ip`",
                    "`footer` — Short message shown under `/status`",
                    "`query` — Use query (True) or ping (False)",
                    "`clear` — Remove the IP, name or footer",
                ].join("\n"),
            },
            {
                name: "Enabling query (recommended)",
                value: [
                    "Query lets Steve show every online player.  Steve uses **one port** for both query and ping, so the query port must match the server port.",
                    "**Vanilla / Paper:** in `server.properties`, set `enable-query=true` and make `query.port` equal `server.port`.",
                    "**BungeeCord / Velocity:** enable query in the proxy config and make the query port equal the proxy port.",
                    "Save and restart the server.",
                ].join("\n"),
            },
            {
                name: "Can't enable query?",
                value: "Hosts like **Aternos** don't allow it.  Run `/setup query:False` and Steve will use ping instead.  Ping still shows the status and player count, but player lists may be partial.",
            }
        );
}

export async function execute(options: CommandOptions) {
    const { pool, serverID, interaction } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent setup command`);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const settingsModifiedEmbed = steveEmbed(COLORS.success, "Steve Setup").setDescription(
        "The following settings have been modified:"
    );
    const errorEmbeds: Discord.EmbedBuilder[] = [];

    function rejectInput(title: string, description: string) {
        errorEmbeds.push(errorEmbed(title, description));
    }

    /**
     * Update one column and record the result in the reply
     */
    async function updateSetting(column: Column, value: string | number, label: string, successMessage: string) {
        try {
            await query(pool, `UPDATE guild_data SET ${column} = ? WHERE guild_id = ?;`, [value, serverID]);
            console.log(`Successfully set ${column} for server ${serverID} (${interaction.guild?.name})`);
            settingsModifiedEmbed.addFields({ name: label, value: successMessage });
        } catch (err) {
            console.error(`Error setting ${column} for server ${serverID} (${interaction.guild?.name}):`, err);
            settingsModifiedEmbed.addFields({
                name: `⛔ ${label}`,
                value: `There was an error saving the ${label.toLowerCase()}.  Please try again in a few minutes.`,
            });
        }
    }

    const args = {
        ip: interaction.options.getString("ip"),
        port: interaction.options.getInteger("port"),
        name: interaction.options.getString("name"),
        footer: interaction.options.getString("footer"),
        query: interaction.options.getBoolean("query"),
        clear: interaction.options.getString("clear"),
    };

    if (Object.values(args).every((value) => value === null)) {
        return interaction.editReply({ embeds: [instructionsEmbed()] });
    }

    // Skip clearing a field that is also being set in the same command; the new value replaces it anyway
    const settingSameField =
        (args.clear === "url" && args.ip !== null) ||
        (args.clear === "name" && args.name !== null) ||
        (args.clear === "footer" && args.footer !== null);
    if (args.clear !== null && CLEAR_LABELS[args.clear] && !settingSameField) {
        const label = CLEAR_LABELS[args.clear];
        await updateSetting(args.clear as Column, "", label, `${label} removed.`);
    }

    if (args.query !== null) {
        await updateSetting(
            "query",
            args.query ? 1 : 0,
            "Query",
            args.query ? "Query enabled.  Steve will query your server." : "Query disabled.  Steve will ping your server instead."
        );
    }

    if (args.ip !== null) {
        const address = parseAddress(args.ip);
        if (!address) {
            rejectInput(
                "Invalid IP address",
                "That doesn't look like a valid IP address or domain (for example `play.example.com` or `203.0.113.5`).  The IP address was not changed."
            );
        } else if (isNonPublicAddress(address.host)) {
            rejectInput(
                "Private IP address",
                "That is a private or local address, so Steve can't reach it from the internet.  Port forward your server and use your public IP address or domain instead.  The IP address was not changed."
            );
        } else {
            await updateSetting("url", address.host, "IP address", `Server IP set to ${inlineCode(address.host)}`);
            // Accept "host:port" as a shorthand when no separate port was given
            if (address.port !== null && args.port === null) {
                args.port = address.port;
            }
        }
    }

    if (args.port !== null) {
        await updateSetting("port", String(args.port), "Port", `Server port set to ${inlineCode(args.port)}`);
    }

    if (args.name !== null) {
        const serverName = args.name.trim();
        if (serverName.length === 0) {
            rejectInput("Invalid name", "The server name can't be empty.  To remove it, use `/setup clear:Name`.");
        } else {
            await updateSetting("name", serverName, "Name", `Server name set to ${inlineCode(serverName)}`);
        }
    }

    if (args.footer !== null) {
        let footer = args.footer.trim();
        // Kept for backwards compatibility; /setup clear:Footer is the documented way
        if (footer === "remove" || footer === "delete") footer = "";
        await updateSetting(
            "footer",
            footer,
            "Footer",
            footer.length === 0 ? "Footer removed." : `Server footer set to ${inlineCode(footer)}`
        );
    }

    // Only show the "modified" embed if something was actually modified
    const embeds = settingsModifiedEmbed.data.fields?.length ? [settingsModifiedEmbed, ...errorEmbeds] : errorEmbeds;
    if (embeds.length === 0) {
        // e.g. an unknown "clear" value
        return interaction.editReply({ embeds: [instructionsEmbed()] });
    }
    return interaction.editReply({ embeds });
}
