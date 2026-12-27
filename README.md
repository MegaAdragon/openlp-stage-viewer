# OpenLP Stage Control

An add-on for [OpenLP](https://openlp.org) that lets the operator choose what the stage display shows: lyrics for the band,
slides and a timer for the speaker, a clock, or a short message.

![Control page with the view buttons, the timer, a message and a preview of the stage](docs/control-page.jpg)

## Requirements

- OpenLP 3.1 on macOS (not tested on Windows or Linux)
- A stage display with a web browser, on the same network as OpenLP

## Install

1. Quit OpenLP.
2. Copy the folder `plugin/stagecontrol` into `~/Library/Application Support/openlp/Data/contrib/plugins/`. Create
   `contrib/plugins` if it does not exist.
3. Start OpenLP.

## Use

1. In OpenLP, choose **Tools > Stage Control** to open the control page.
2. Open the address shown there in the browser on the stage display.
3. Pick a view. **Automatic** shows lyrics during songs, slides for everything else, and a clock when nothing is live.

The timer and messages are on the same page. Notes you add to an item in OpenLP's service also appear on stage.

The add-on follows OpenLP's language and comes in English and German. To add another, translate a copy of
`plugin/stagecontrol/i18n/en.json`.
