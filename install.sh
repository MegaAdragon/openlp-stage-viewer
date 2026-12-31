#!/bin/sh
# SPDX-FileCopyrightText: 2026 Dominik Zipperle
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Installs this add-on in OpenLP on macOS, or updates it. In a git clone it gets the newest version first.
# Run it as the user who runs OpenLP, because every user has their own OpenLP data folder.
set -e

main() {
    if [ "$(uname)" != Darwin ]; then
        echo 'This script is only for macOS. The README says which folder to copy on other systems.' >&2
        exit 1
    fi
    if [ "$(id -u)" -eq 0 ]; then
        echo 'Run this without sudo, as the user who runs OpenLP.' >&2
        exit 1
    fi
    if pgrep -x -i openlp > /dev/null; then
        echo 'Quit OpenLP first, then run this again.' >&2
        exit 1
    fi
    data="$HOME/Library/Application Support/openlp/Data"
    if [ ! -d "$data" ]; then
        echo "Found no OpenLP data in $data. Start OpenLP once as this user, or check which user runs it." >&2
        exit 1
    fi
    cd "$(dirname "$0")"
    if [ -d .git ]; then
        git pull --ff-only
    fi
    mkdir -p "$data/contrib/plugins"
    for plugin in plugin/*/; do
        name=$(basename "$plugin")
        rsync -a --delete --exclude __pycache__ --exclude .DS_Store "$plugin" "$data/contrib/plugins/$name/"
        echo "Installed $name. Start OpenLP to use it."
    done
}

# The shell reads all of main before it starts, so an update may replace this file while it runs.
main "$@"
exit
