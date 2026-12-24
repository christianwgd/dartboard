# Install as an app

Dartboard runs in the browser, and you can put it on the home screen. It then has its own icon and opens full screen.

| Device | How |
| --- | --- |
| iPhone, iPad | Safari: Share → Add to Home Screen |
| Mac | Safari: File → Add to Dock |
| Android | Chrome: menu → Add to Home screen |
| Computer with Chrome or Edge | the install icon in the address bar |

Open the installed app once while you are connected and sign in there.

## Without a connection

With [HTTPS](reverse-proxy.md) the device keeps a copy of the app, so Dartboard also opens when the Wi-Fi or the server is
down. Browsers do not allow this on plain `http://` addresses, except on the server itself.

- **Carry on scoring.** A match you opened on this device before can be resumed, right where it was, including the darts
  of the turn in progress.
- **Nothing gets lost.** The scoring screen shows *Offline* and how many turns wait. They are sent by themselves once the
  server is back. If the match went on elsewhere meanwhile, the scores on the server win and the app tells you.
- **Train.** [Training games](training.md) can be started and finished; the results are sent later. Open the Training page
  once while connected, so the device knows who you are.
- **What needs the server:** signing in, starting a match, statistics and watching.

Signing out removes the matches kept on the device. Turns that are still waiting stay, and are sent when the match is
opened again.

## Updates

After you update the server, the app loads the new version when you open it or go to another page. It never reloads in the
middle of a match.
