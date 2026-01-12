# Anki Card Maker for BKRS

A Chrome extension for quickly creating Anki cards from the Chinese-Russian dictionary BKRS.info.

## Features

### Core Functionality

- **Automatic Data Extraction**: The extension automatically extracts from BKRS word pages:
  - Chinese characters
  - Pinyin (transcription)
  - Translation with formatting
  - Audio file URL (if available)

- **Interactive Interface**:
  - Edit all fields before adding a card
  - Select deck and card model
  - Saves last selected deck and model
  - Play audio directly in the interface

- **Automatic Translation**:
  - Translate translation to Ukrainian, Belarusian, or Kazakh
  - Auto-translate on card load (optional)
  - Toggle between original and translated text

- **Text Length Validation**:
  - Warning when translation exceeds 300 characters
  - Automatically disables save button when limit exceeded

- **Context Menu**:
  - Select a Chinese word on any webpage
  - Right-click → "Create Anki card"
  - Automatically opens BKRS page with that word

- **Status Notifications**:
  - Successful card addition
  - Duplicate warnings
  - Error information

## Required Software

### 1. Anki Desktop

Download and install Anki Desktop from the official website:
- **Website**: https://apps.ankiweb.net/
- **Supported Platforms**: Windows, macOS, Linux
- **Recommended Version**: 2.1.54 or newer

### 2. AnkiConnect

AnkiConnect is an Anki add-on that allows third-party applications to interact with Anki through an HTTP API.

#### Installing AnkiConnect

1. **Open Anki Desktop**

2. **Go to the Add-ons menu**:
   - Click `Tools` → `Add-ons`

3. **Install the add-on**:
   - Click the `Get Add-ons...` button
   - Enter the code: **2055492159**
   - Click `OK`

4. **Restart Anki**:
   - Close and reopen Anki Desktop
   - AnkiConnect is now active and listening on `http://localhost:8765`

5. **Verify installation** (optional):
   - Open your browser
   - Navigate to: `http://localhost:8765`
   - You should see the message "AnkiConnect v.6"

#### Configuring CORS (if needed)

If the extension cannot connect to AnkiConnect, you may need to configure CORS:

1. In Anki Desktop, go to `Tools` → `Add-ons`
2. Select `AnkiConnect` → `Config`
3. Ensure the configuration includes:
   ```json
   {
       "webCorsOriginList": [
           "chrome-extension://*",
           "http://localhost"
       ]
   }
   ```
4. Click `OK` and restart Anki

### 3. Google Chrome or Edge

The extension works in Chromium-based browsers:
- Google Chrome
- Microsoft Edge
- Brave
- Opera
- Other Chromium browsers

## Installing the Extension

### Developer Mode (for testing)

1. **Download the code**:
   ```bash
   git clone <repository-url>
   cd Anki
   ```

2. **Open Chrome/Edge**:
   - Navigate to `chrome://extensions/` (or `edge://extensions/`)

3. **Enable Developer mode**:
   - Toggle the "Developer mode" switch in the top right corner

4. **Load the extension**:
   - Click `Load unpacked`
   - Select the folder with the extension files

5. **Verify installation**:
   - The extension will appear in the list
   - The extension icon will be visible in the browser toolbar

## Usage

### Creating a Card from BKRS Page

1. **Open a word page on BKRS.info**:
   - For example: https://bkrs.info/slovo.php?ch=你好

2. **The extension automatically**:
   - Extracts data from the page
   - Displays a card in the top right corner

3. **Review and edit the data**:
   - Chinese characters
   - Pinyin
   - Translation
   - Audio

4. **Select deck and model**:
   - Choose from dropdown lists
   - Selection is automatically saved for future cards

5. **Optional: translate the meaning**:
   - Select translation language (Ukrainian, Belarusian, Kazakh)
   - Click "Translate" or enable auto-translate
   - Toggle between original and translated text

6. **Save the card**:
   - Click `Save`
   - The extension adds the card to Anki
   - A success or error notification appears

### Creating a Card via Context Menu

1. **Select a Chinese word** on any webpage

2. **Right-click** → `Create Anki card`

3. **BKRS page automatically opens** with that word

4. **Proceed as described above**

## Card Structure

An Anki card is created with the following data:

- **Front**: Chinese characters
- **Back**: Pinyin + Translation (with HTML formatting)
- **Audio**: MP3 file (if available)

### Translation Format

Translation is automatically formatted while preserving structure:
- Parts of speech (verb, noun, etc.) are highlighted in italics and green
- Meanings are numbered
- Examples are displayed with indentation
- Chinese characters in examples are highlighted in dark blue
- Pinyin in examples is displayed in gray

## Settings

### Default Deck and Model Settings

The extension automatically remembers the last selected deck and card model. These settings persist between sessions.

### Auto-translate Settings

- Select translation language from the list
- Enable "Auto-translate" checkbox
- Future cards will be automatically translated on load

## Support

### Known Limitations

- Works only with BKRS.info word pages
- Requires running Anki Desktop with AnkiConnect
- Translation available only for Ukrainian, Belarusian, and Kazakh languages
- Maximum translation length: 300 characters

### Troubleshooting

**Extension doesn't create cards:**
- Ensure Anki Desktop is running
- Verify AnkiConnect is installed and active
- Check `http://localhost:8765` is accessible in your browser

**"Connection refused" error:**
- Start Anki Desktop
- Ensure AnkiConnect is not blocked by firewall

**"Duplicate card" error:**
- A card with the same Chinese characters already exists in the selected deck
- Anki blocks duplicates by default

**Translation doesn't work:**
- Translation uses Google Translate API
- Check your Internet connection
- Try again after a few seconds

## License

This project is provided as is, without any warranties.

## Authors

Developed with the assistance of GitHub Copilot.

## Contact

To contact the author: [@Fetfrum](https://t.me/Fetfrum) on Telegram
