#!/bin/bash

# Fancy menu function
# https://unix.stackexchange.com/questions/146570/arrow-key-enter-menu
function select_option() {

    # little helpers for terminal print control and key input
    ESC=$(printf "\033")
    cursor_blink_on() { printf "$ESC[?25h"; }
    cursor_blink_off() { printf "$ESC[?25l"; }
    cursor_to() { printf "$ESC[$1;${2:-1}H"; }
    print_option() { printf "   $1 "; }
    print_selected() { printf "  $ESC[7m $1 $ESC[27m"; }
    get_cursor_row() {
        IFS=';' read -sdR -p $'\E[6n' ROW COL
        echo ${ROW#*[}
    }
    key_input() {
        read -s -n3 key 2>/dev/null >&2
        if [[ $key = $ESC[A ]]; then echo up; fi
        if [[ $key = $ESC[B ]]; then echo down; fi
        if [[ $key = "" ]]; then echo enter; fi
    }

    # initially print empty new lines (scroll down if at bottom of screen)
    for opt; do printf "\n"; done

    # determine current screen position for overwriting the options
    local lastrow=$(get_cursor_row)
    local startrow=$(($lastrow - $#))

    # ensure cursor and input echoing back on upon a ctrl+c during read -s
    trap "cursor_blink_on; stty echo; printf '\n'; exit" 2
    cursor_blink_off

    local selected=0
    while true; do
        # print options by overwriting the last lines
        local idx=0
        for opt; do
            cursor_to $(($startrow + $idx))
            if [ $idx -eq $selected ]; then
                print_selected "$opt"
            else
                print_option "$opt"
            fi
            ((idx++))
        done

        # user key control
        case $(key_input) in
        enter) break ;;
        up)
            ((selected--))
            if [ $selected -lt 0 ]; then selected=$(($# - 1)); fi
            ;;
        down)
            ((selected++))
            if [ $selected -ge $# ]; then selected=0; fi
            ;;
        esac
    done

    # cursor position back to normal
    cursor_to $lastrow
    printf "\n"
    cursor_blink_on

    return $selected
}

function message_abort() {
    echo -e "${RED}Aborting: $1${NC}" >&2
    exit 1
}

function message_success() {
    echo -e "${GREEN}$1${NC}"
    echo
}

# Prompt showing the current value as the default
function message_option() {
    echo -e "$1 ${YELLOW}[$2]${NC}:"
}

# Prompt for a secret without showing the current value
function message_secret() {
    if [ -n "$2" ]; then
        echo -e "$1 ${YELLOW}[press Enter to keep current]${NC}:"
    else
        echo -e "$1:"
    fi
}

# Run a MySQL statement as root; MYSQL_PWD keeps the password off the command line
function mysql_root() {
    MYSQL_PWD="$mysql_password" mysql --user=root -e "$1"
}

# Only allow simple identifiers in database and user names, since they go into SQL statements
function require_identifier() {
    [[ "$2" =~ ^[A-Za-z0-9_]+$ ]] || message_abort "$1 may only contain letters, numbers and underscores."
}

# Escape a value for use inside a single-quoted SQL string (backslashes, then single quotes)
function sql_escape() {
    local value=${1//\\/\\\\}
    printf "%s" "${value//\'/\'\'}"
}

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Global variables
install_path="/opt/Steve"
config_file="$install_path/.env"
db_user_host="127.0.0.1" # Host the database user connects from (the bot runs on this machine)
min_node_major=22

# Exit if not executing in root
if [[ $EUID -ne 0 ]]; then
    message_abort "This script must be executed with root privileges (sudo)."
fi

# Options
echo -e "Setup script for the Steve Discord Bot.  Select an option using arrow keys and enter to confirm:\n"
options=("1. Install - Use this if you have never installed Steve." "2. Reconfigure - Use this if you wish to reconfigure settings.")
select_option "${options[@]}"
choice=$?
if [ $choice -eq 0 ]; then # Install from scratch
    [ -d "$install_path" ] && message_abort "Could not clone repository, directory '$install_path' already exists."

    # Install dependencies
    apt update && apt install -y mariadb-server git curl || message_abort "Failed to install dependencies."
    if ! command -v node >/dev/null; then
        apt install -y nodejs || message_abort "Failed to install Node.js."
    fi
    node_major=$(node -p "process.versions.node.split('.')[0]")
    if [ "$node_major" -lt "$min_node_major" ]; then
        message_abort "Node.js $min_node_major or newer is required (found $(node -v)).  Install a newer version from https://nodejs.org or NodeSource, then re-run this script."
    fi

    # Clone repository and install modules
    git clone https://github.com/nathanlytang/Steve.git "$install_path" || message_abort "Failed to clone repository."
    cd "$install_path" || exit 1
    corepack enable || message_abort "Failed to enable corepack (needed for pnpm)."
    { pnpm install --frozen-lockfile && pnpm run build; } || message_abort "Failed to install and build Steve."

    # Defaults
    DB_HOST='127.0.0.1'
    DB_PORT='3306'
    DB_DATABASE='stevebot'
    DB_USERNAME='stevebotuser'
    DB_PASSWORD=''
    DISCORD_TOKEN=''
    CLIENT_ID=''

elif [ $choice -eq 1 ]; then # Reconfigure
    [ ! -d "$install_path" ] && message_abort "Installation of Steve Discord Bot could not be found."
    cd "$install_path" || exit 1

    # Get environment variables
    set -o allexport
    # shellcheck source=/dev/null
    source "$config_file"
    set +o allexport
fi

# Configure MariaDB/MySQL
echo "Logging into MySQL with root"
read -r -s -p "Enter MySQL root password: " mysql_password
echo

# Test connection to database
while ! mysql_root ";" 2>/dev/null; do
    read -r -s -p "Can't connect, please retry: " mysql_password
    echo
done
message_success "MySQL login successful."

# Database
message_option "Database host" "$DB_HOST"
read -r -p "> " NEW_DB_HOST && echo
NEW_DB_HOST=${NEW_DB_HOST:-"$DB_HOST"}
message_option "Database port" "$DB_PORT"
read -r -p "> " NEW_DB_PORT && echo
NEW_DB_PORT=${NEW_DB_PORT:-"$DB_PORT"}

if [ $choice -eq 0 ]; then
    message_option "Database name" "$DB_DATABASE"
    read -r -p "> " NEW_DB_DATABASE && echo
    NEW_DB_DATABASE=${NEW_DB_DATABASE:-"$DB_DATABASE"}
    require_identifier "Database name" "$NEW_DB_DATABASE"

    # Create database only on installation
    echo "Creating a new database..."
    mysql_root "CREATE DATABASE \`$NEW_DB_DATABASE\`;" || message_abort "Failed to create new database."
    message_success "New database '$NEW_DB_DATABASE' successfully created."
else
    # Database names cannot be changed after creation
    NEW_DB_DATABASE=$DB_DATABASE
fi

# Database user
message_option "Username for the database user" "$DB_USERNAME"
read -r -p "> " NEW_DB_USERNAME && echo
NEW_DB_USERNAME=${NEW_DB_USERNAME:-"$DB_USERNAME"}
require_identifier "Username" "$NEW_DB_USERNAME"

# Check if username changed
if [ "$NEW_DB_USERNAME" != "$DB_USERNAME" ] && [ $choice -eq 1 ]; then
    require_identifier "Existing username" "$DB_USERNAME"
    mysql_root "RENAME USER '$DB_USERNAME'@'$db_user_host' TO '$NEW_DB_USERNAME'@'$db_user_host';" \
        || message_abort "Unable to update username."
    message_success "Username successfully updated."
fi

# Get password (hidden, and the current one is never printed)
message_secret "Password for the database user" "$DB_PASSWORD"
read -r -s -p "> " NEW_DB_PASSWORD && echo
NEW_DB_PASSWORD=${NEW_DB_PASSWORD:-"$DB_PASSWORD"}
[ -z "$NEW_DB_PASSWORD" ] && message_abort "A database password is required."
escaped_password=$(sql_escape "$NEW_DB_PASSWORD")

if [ $choice -eq 0 ]; then
    echo "Creating a new database user..."
    mysql_root "CREATE USER '$NEW_DB_USERNAME'@'$db_user_host' IDENTIFIED BY '$escaped_password';" \
        || message_abort "Failed to create new user."
    message_success "New user '$NEW_DB_USERNAME' successfully created."

    echo "Assigning database permissions to user..."
    mysql_root "GRANT ALL PRIVILEGES ON \`$NEW_DB_DATABASE\`.* TO '$NEW_DB_USERNAME'@'$db_user_host'; FLUSH PRIVILEGES;" \
        || message_abort "Failed to grant permissions to user '$NEW_DB_USERNAME' on database '$NEW_DB_DATABASE'."
    message_success "Permissions successfully granted to user '$NEW_DB_USERNAME' on database '$NEW_DB_DATABASE'."
elif [ "$NEW_DB_PASSWORD" != "$DB_PASSWORD" ]; then
    mysql_root "ALTER USER '$NEW_DB_USERNAME'@'$db_user_host' IDENTIFIED BY '$escaped_password'; FLUSH PRIVILEGES;" \
        || message_abort "Unable to update password."
    message_success "Password successfully updated."
fi

# Discord settings
message_secret "Discord bot token" "$DISCORD_TOKEN"
read -r -s -p "> " NEW_DISCORD_TOKEN && echo
NEW_DISCORD_TOKEN=${NEW_DISCORD_TOKEN:-"$DISCORD_TOKEN"}

message_option "Discord bot client ID" "$CLIENT_ID"
read -r -p "> " NEW_CLIENT_ID && echo
NEW_CLIENT_ID=${NEW_CLIENT_ID:-"$CLIENT_ID"}

# Write variables to .env, keeping any other settings (WEBHOOK, TIMEZONE, etc.) already in the file
echo "Updating environment variables configuration..."
managed_keys="CLIENT_ID|DISCORD_TOKEN|DB_HOST|DB_PORT|DB_DATABASE|DB_USERNAME|DB_PASSWORD"
tmp_file=$(mktemp)
if [ -f "$config_file" ]; then
    grep -Ev "^($managed_keys)=" "$config_file" >"$tmp_file" || true
fi
{
    echo "CLIENT_ID=$NEW_CLIENT_ID"
    echo "DISCORD_TOKEN=$NEW_DISCORD_TOKEN"
    echo "DB_HOST=$NEW_DB_HOST"
    echo "DB_PORT=$NEW_DB_PORT"
    echo "DB_DATABASE=$NEW_DB_DATABASE"
    echo "DB_USERNAME=$NEW_DB_USERNAME"
    echo "DB_PASSWORD=$NEW_DB_PASSWORD"
} >>"$tmp_file"
{ install -m 600 "$tmp_file" "$config_file" && rm -f "$tmp_file"; } || message_abort "Failed to write $config_file."
message_success "Configuration successfully updated."

echo "Exiting setup program."
exit 0
