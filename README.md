# OpenLP Stage Control

An add-on for [OpenLP](https://openlp.org) that lets the operator choose what the stage display shows: lyrics for the band,
slides and a timer for the speaker, a clock, or a short message.

![Control page with the view buttons, the timer, a message and a preview of the stage](docs/control-page.jpg)

## Requirements

- OpenLP 3.1 (only tested on macOS)
- A stage display with a web browser, on the same network as OpenLP

## Install

1. Download this repository as a ZIP file (**Code > Download ZIP**) and unpack it, or clone it:

   ```bash
   git clone https://github.com/MegaAdragon/openlp-stage-viewer.git
   ```

2. Quit OpenLP and install the add-on:
   - **macOS:** run `sh install.sh` in the downloaded folder, as the user who runs OpenLP.
   - **Other systems, or without the script:** copy the folder `plugin/stagecontrol` into OpenLP's plugin folder. Create the
     plugin folder if it does not exist.

     | System  | Plugin folder                                                |
     |---------|--------------------------------------------------------------|
     | macOS   | `~/Library/Application Support/openlp/Data/contrib/plugins`  |
     | Windows | `%APPDATA%\openlp\data\contrib\plugins`                      |
     | Linux   | `~/.local/share/openlp/contrib/plugins`                      |

3. Start OpenLP.

To update a clone on macOS, quit OpenLP and run `sh install.sh` again. It gets the newest version first. Otherwise download
the add-on again and repeat the steps above.

## Use

1. In OpenLP, choose **Tools > Stage Control** to open the control page.
2. Open the address shown there in the browser on the stage display.
3. Pick a view. **Automatic** shows lyrics during songs, slides for everything else, and a clock when nothing is live.

The timer and messages are on the same page. Notes you add to an item in OpenLP's service also appear on stage.

The add-on follows OpenLP's language and comes in English and German. To add another, translate a copy of
`plugin/stagecontrol/i18n/en.json` in the downloaded folder and install the add-on again.

## License

Copyright 2026 Dominik Zipperle. Licensed under the [GNU General Public License](LICENSE), version 3 or later.
