# Commands
Below are all the commands that can be executed by the bot.

## General Commands
Commands that can be executed by anybody in the server.
### Help

Displays all the commands available.

<img src="../assets/preview_help.png" style="display: block; border-radius: 10px / 7px; ">

### Status
Displays the status of your Minecraft server: online/offline, version, player count and player list.  If query is enabled but not responding, Steve falls back to ping automatically.

<img src="../assets/preview_status.png" style="display: block; border-radius: 10px / 7px; ">

### IP / Join
Displays the address of the Minecraft server, ready to copy.

<img src="../assets/preview_ip.png" style="display: block; border-radius: 10px / 7px; ">

### Skin
Specify a Minecraft player name (Eg. `/skin username:Alienics_`) to display their Minecraft skin.

<img src="../assets/preview_skin.png" style="display: block; border-radius: 10px / 7px; ">

## Administrator Only Commands
Only Discord users with the administrator permission can execute these commands.  They are hidden from other members by default, and their replies are only visible to you.
### Setup

If used without arguments (`/setup`), Steve will display setup instructions.  Using any of the following arguments will change the settings.

<img src="../assets/preview_setup.png" style="display: block; border-radius: 10px / 7px; ">

##### Available arguments
You can combine several arguments in one command, e.g. `/setup ip:play.example.com name:My Server`.

* `ip` - Set the public IP address or domain of your Minecraft server.  A port can be included.  Eg. `/setup ip:play.example.com` or `/setup ip:play.example.com:25566`
* `port` - Set the port of your server if not default (25565).  This port is used for both query and ping.  Eg. `/setup port:25566`
* `query` - Use server querying (`True`, default) or pinging (`False`).  Eg. `/setup query:False`
* `name` - Set the name of your Minecraft server (max 50 characters).  Eg. `/setup name:Your Server`
* `footer` - Set a short message (max 50 characters) shown under `/status`.  Eg. `/setup footer:Come play with us!`
* `clear` - Remove the saved IP address, name or footer.  Eg. `/setup clear:Footer`


### Settings
Displays your current setup without changing settings.

<img src="../assets/preview_settings.png" style="display: block; border-radius: 10px / 7px; ">

### Leave
Steve will leave your server and delete its saved settings.  You'll be asked to confirm first.

<img src="../assets/preview_leave.png" style="display: block; border-radius: 10px / 7px; ">
