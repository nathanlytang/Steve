"""Migrate legacy env.json guild settings into the guild_data table.

Usage: jsontosql.py <host> <port> <database> <username>
The password is prompted for so it doesn't appear in the process list or shell history.
"""
import getpass
import json
import sys

import mariadb


def usage(prog_name):
    if len(sys.argv) != 5:
        print(f"Usage: {prog_name} <host> <port> <database> <username>")
        sys.exit(1)


def connect(argv):
    host, port, database, user = argv
    password = getpass.getpass("Database password: ")

    try:
        connection = mariadb.connect(
            host=host,
            port=int(port),
            database=database,
            user=user,
            password=password,
        )
    except mariadb.Error as e:
        print(f"Error connecting to MariaDB Platform: {e}")
        sys.exit(1)

    return connection, connection.cursor()


def main(connection, cursor):
    path = input("Path to JSON: ")
    with open(path, encoding="UTF-8") as json_file:
        data = json.load(json_file)

    count = 0
    try:
        for guild_id, guild in data.items():
            # INSERT IGNORE so re-running the migration doesn't fail on guilds that already exist
            cursor.execute(
                "INSERT IGNORE INTO guild_data (guild_id, query, port, url, name, footer) VALUES (?, ?, ?, ?, ?, ?)",
                (
                    guild_id,
                    guild.get("query", 1),
                    str(guild.get("port", "25565")),
                    guild.get("url", ""),
                    guild.get("serverName", ""),
                    guild.get("footer", ""),
                ),
            )
            count += cursor.rowcount

        connection.commit()
        print(f"JSON successfully converted to SQL.  Inserted {count} of {len(data)} guilds.")
    except (mariadb.Error, AttributeError, TypeError) as e:
        connection.rollback()
        print(f"Error: Unable to convert JSON to SQL, no changes were made: {e}")
        sys.exit(1)


if __name__ == "__main__":
    usage(sys.argv[0])
    connection, cursor = connect(sys.argv[1:])
    try:
        main(connection, cursor)
    finally:
        connection.close()
