# Cloudkeep

## Play on Windows
1. Right-click Cloudkeep.zip and choose **Extract All**. Don't run it from inside the ZIP.
2. Open the extracted folder and double-click **index.html** (Chrome, Edge or Firefox).
3. Press Play. No installation or server is needed.

## Controls
- Click, tap, Space or Enter: drop a platform
- P or Escape: pause
- Speaker button: mute

## Rules
Line up each platform with the one below. Overhang is cut off, and a complete miss ends the game.
Perfect drops build a combo; every third one in a row widens the platform.

## Files
- index.html, styles.css, game.js: the game
- assets/images/: artwork the game loads
- assets/audio/music-data.js: your music, loaded as a script so it works from disk and on YouTube
- assets/fonts/: Fredoka font (SIL Open Font License)
- assets/originals/: your 10 images and MP3, kept for reference; the game does not load them.
  You can delete this folder before uploading to YouTube to make the bundle smaller.

## YouTube Playables
The SDK is loaded first in index.html. Inside YouTube the game uses the SDK for readiness, audio state,
pause/resume, cloud save and best score, and hides its own mute button. Elsewhere it uses localStorage,
the Page Visibility API and its own mute button.

**This project has not been certified or run in the official YouTube test suite.**
Before submitting:
1. ZIP the files with index.html at the root and load them in the Playables test suite.
2. Check load, audio toggle, pause/resume and cloud save there.
3. Test in the YouTube app on real Android and iOS devices.
4. Review the design, accessibility, localization (the game is English only) and policy requirements:
   https://developers.google.com/youtube/gaming/playables/certification/requirements
