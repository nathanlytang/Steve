import Discord, { PermissionsBitField, PermissionFlagsBits } from "discord.js";
import { SlashCommandBuilder } from "@discordjs/builders";
import query from "../../db/query.js";
import { isNonPublicAddress, parseAddress } from "../util/address.js";
import { CommandOptions } from "../../types";

const MAX_NAME_LENGTH = 50;
const MAX_FOOTER_LENGTH = 50;

export const name = "setup";
export const permissions = PermissionsBitField.Flags.Administrator;
export const description = "Get server setup";
export const data = new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Get setup information for Steve")
    .setDefaultMemberPermissions(PermissionFlagsBits.UseApplicationCommands)
    .addStringOption((option) =>
        option.setName("ip").setDescription("Minecraft server IP address").setMaxLength(260)
    )
    .addIntegerOption((option) =>
        option.setName("port").setDescription("Minecraft server port number").setMinValue(1).setMaxValue(65535)
    )
    .addStringOption((option) =>
        option.setName("name").setDescription("Minecraft server name").setMaxLength(MAX_NAME_LENGTH)
    )
    .addStringOption((option) =>
        option.setName("footer").setDescription("Minecraft server footer").setMaxLength(MAX_FOOTER_LENGTH)
    )
    .addBooleanOption((option) => option.setName("query").setDescription("Enable or disable query"));

type Column = "url" | "port" | "name" | "footer" | "query";

export async function execute(options: CommandOptions) {
    const { pool, serverID, interaction } = options;
    console.log(`Server ${serverID} (${interaction.guild?.name}) sent setup command`);

    await interaction.deferReply();

    const settingsModifiedEmbed = new Discord.EmbedBuilder()
        .setColor("#2ECC71")
        .setAuthor({ name: "Steve Setup", iconURL: "https://i.imgur.com/gb5oeQt.png" })
        .setDescription(`The following settings have been modified:`);
    const errorEmbeds: Discord.EmbedBuilder[] = [];

    function rejectInput(title: string, description: string) {
        errorEmbeds.push(new Discord.EmbedBuilder().setColor("#E74C3C").setTitle(title).setDescription(description));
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
            settingsModifiedEmbed.addFields({ name: `⛔ ${label}`, value: `There was an error setting the ${label.toLowerCase()}!` });
        }
    }

    const args = {
        ip: interaction.options.getString("ip"),
        port: interaction.options.getInteger("port"),
        name: interaction.options.getString("name"),
        footer: interaction.options.getString("footer"),
        query: interaction.options.getBoolean("query"),
    };

    if (Object.values(args).every((value) => value === null)) {
        // Display setup instructions
        const setupEmbed = new Discord.EmbedBuilder()
            .setColor("#62B36F")
            .setAuthor({ name: "Steve Setup Instructions", iconURL: "https://i.imgur.com/gb5oeQt.png" })
            .setDescription(`Follow these commands to set Steve up for your server!`)
            .addFields({
                name: "Vanilla",
                value: "- In your `server.properties` file, set `enable-query` to `true`.\n- In `server.properties`, ensure `query.port` is the same as `server.port`.\n- Ensure the query port is port forwarded if not using server port.\n- Save and restart the server.",
            })
            .addFields({
                name: "Bungeecord",
                value: "- In `config.yml`, set `query_enabled` to `true`.\n- In `config.yml`, ensure `query_port` is the same as server port (`host` port)\n- Ensure the query port is port forwarded if not using server port.\n- Save and restart the proxy.",
            })
            .addFields(
                {
                    name: "Commands",
                    value: `/setup ip <Server IP>\n/setup port <Query Port>\n/setup name <Server name>\n/setup footer <Footer message>\n`,
                    inline: true,
                },
                {
                    name: "Description",
                    value: "Set the server IP (IP or URL accepted)\nSet the server port (Default 25565)\nSet your server name\nSet a footer message\n",
                    inline: true,
                },
                {
                    name: "Unable to use Query?",
                    value: `If you cannot enable query on your server, run \`/setup query <True|False>\` to enable or disable querying.  When query is disabled, Steve will instead use server pinging.  Note that this may break some functionality (Player list will not be shown on Bungeecord servers).  If you are using a service like **Aternos**, server querying *must* be set to \`False\`.`,
                },
                { name: "Note", value: "Do not include the `<` and the `>` characters when using the setup commands." }
            );
        return interaction.editReply({ embeds: [setupEmbed] });
    }

    if (args.query !== null) {
        await updateSetting(
            "query",
            args.query ? 1 : 0,
            "Query",
            args.query
                ? "Server querying enabled!  Server querying will be used instead of ping."
                : "Server querying disabled!  Server pinging will be used instead."
        );
    }

    if (args.ip !== null) {
        const address = parseAddress(args.ip);
        if (!address) {
            rejectInput(
                "Invalid IP Address",
                "That doesn't look like a valid IP address or domain (for example `play.example.com` or `203.0.113.5`).  No changes to the IP address have been made."
            );
        } else if (isNonPublicAddress(address.host)) {
            rejectInput(
                "Invalid IP Address",
                "The IP address entered is a private or local address, so Steve cannot reach your server.  Please port forward your server and use your public IP address or domain instead.  No changes to the IP address have been made."
            );
        } else {
            await updateSetting("url", address.host, "IP address", `Server IP set to \`${address.host}\``);
            // Accept "host:port" as a shorthand when no separate port was given
            if (address.port !== null && args.port === null) {
                args.port = address.port;
            }
        }
    }

    if (args.port !== null) {
        await updateSetting("port", String(args.port), "Port", `Server port set to \`${args.port}\``);
    }

    if (args.name !== null) {
        const serverName = args.name.trim();
        if (serverName.length === 0) {
            rejectInput("Invalid name", "The server name cannot be empty.  No changes to the name have been made.");
        } else {
            await updateSetting("name", serverName, "Name", `Server name set to \`${serverName}\``);
        }
    }

    if (args.footer !== null) {
        let footer = args.footer.trim();
        // Magic words clear the footer
        if (footer === "remove" || footer === "delete") footer = "";
        await updateSetting(
            "footer",
            footer,
            "Footer",
            footer.length === 0 ? "Server footer successfully removed!" : `Server footer set to \`${footer}\``
        );
    }

    // Only show the "modified" embed if something was actually modified
    const embeds = settingsModifiedEmbed.data.fields?.length ? [settingsModifiedEmbed, ...errorEmbeds] : errorEmbeds;
    return interaction.editReply({ embeds });
}
