<p align="center"><img width=100 src="assets/logo.png"></p>
<h1 align="center">Steve</h1>
<h3 align="center">A Minecraft Server Status Panel</h3>
<p align="center">
    <a href="https://github.com/nathanlytang/Steve" alt="Version"><img src="https://img.shields.io/github/package-json/v/nathanlytang/Steve"/></a>
    <a href="https://github.com/nathanlytang/Steve" alt="License"><img src="https://img.shields.io/github/license/nathanlytang/Steve"/></a>
    <a href="https://github.com/nathanlytang/Steve" alt="Language"><img src="https://img.shields.io/github/languages/top/nathanlytang/Steve"/></a>   
</p>
<p align="center"><img src="assets/preview.png"></p>

---

Steve is a Discord bot that tracks your Minecraft servers.  Built in the Node.js environment and the [discord.js](https://discord.js.org/#/) library, Steve aims to provide an easily accessible and well displayed status panel for your server.

## Invite
Invite Steve to your Discord server [here](https://discord.com/api/oauth2/authorize?client_id=773117222380896276&permissions=2147503104&scope=applications.commands%20bot).  Run `/setup` and follow the setup instructions.

### Enable server querying
##### Vanilla Servers
- In your `server.properties file`, set `enable-query` to `true`.
- In `server.properties`, ensure `query.port` is the same as `server.port`.
- Ensure the query port is port forwarded if not using server port.
- Save and restart the server.
##### Bungeecord Servers
- In `config.yml`, set `query_enabled` to true.
- In `config.yml`, ensure `query_port` is the same as server port (`host` port)
- Ensure the query port is port forwarded if not using server port.
- Save and restart the proxy.
##### Unable to use Query
If you cannot enable query on your server (e.g. on Aternos), run `/setup query:False`. Steve will then use server pinging, which still shows the status and player count, but player lists may be partial.

### Use the Setup commands
Options can be combined, e.g. `/setup ip:play.example.com name:My Server`.

| Command                     | Description                                         |
| --------------------------- | --------------------------------------------------- |
| `/setup ip:<SERVER IP>`     | Set the server IP or domain (`host:port` accepted)  |
| `/setup port:<SERVER PORT>` | Set the server port (Default 25565)                 |
| `/setup name:<SERVER NAME>` | Give your server a name                             |
| `/setup footer:<MESSAGE>`   | Set a footer message for your status panel          |
| `/setup query:<True/False>` | Use query (default) or ping                         |
| `/setup clear:<SETTING>`    | Remove the saved IP, name or footer                 |


### Finish
Setup is complete!  Run `/status` to display the server status panel.  More commands can be found [here](/docs/usage/commands.md) or by typing `/help` in your Discord server.

---

## Self Host
If you would like to host the bot yourself, instructions on how to do so can be found [here](docs/setup/getting_started.md).

### Direct Links:
* [Getting Started](docs/setup/getting_started.md)
* [Database Setup](docs/setup/db_setup.md)
* [Additional Configuration](docs/setup/additional_configuration.md)
