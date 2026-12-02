#!/bin/bash
# Back up the Steve database to a timestamped .sql file.
#
# Usage: backup.sh -u <user> -h <host> [-d <database>] [-o <backup dir>]
# The password is read from the DB_PASSWORD environment variable (or prompted for),
# so it never appears in the process list or shell history.
set -euo pipefail

DATABASE=stevebot          # Default database name
BACKUP=/opt/Steve/backups  # Default backup location

usage() {
    echo "Usage: $0 -u <user> -h <host> [-d <database>] [-o <backup dir>]" >&2
    echo "Set DB_PASSWORD in the environment, or you will be prompted for it." >&2
    exit 1
}

username=""
host=""
while getopts u:h:d:o: flag; do
    case "${flag}" in
        u) username=${OPTARG} ;;
        h) host=${OPTARG} ;;
        d) DATABASE=${OPTARG} ;;
        o) BACKUP=${OPTARG} ;;
        *) usage ;;
    esac
done

if [ -z "$username" ] || [ -z "$host" ]; then
    usage
fi

if [ -z "${DB_PASSWORD:-}" ]; then
    read -r -s -p "Database password for $username: " DB_PASSWORD
    echo
fi

DATE=$(date +"%Y-%m-%d-T%H-%M-%S")
FILE="$BACKUP/steve-bot-data-$DATE.sql"

mkdir -p "$BACKUP"
chmod 700 "$BACKUP"

echo "Backup process started - $DATE"
# MYSQL_PWD keeps the password off the command line
if MYSQL_PWD="$DB_PASSWORD" mysqldump --user="$username" --host="$host" "$DATABASE" > "$FILE"; then
    chmod 600 "$FILE"
    echo "Backup successful.  Backup stored in $FILE."
else
    echo "Failed to back up database. Aborting." >&2
    rm -f "$FILE"
    exit 1
fi
