# Ad Launcher

Bulk-launch Meta ads from your own computer. Drop in creatives, copy the settings from an
existing ad, and create the whole batch in one go.

Nothing is hosted. The app runs on your machine, only answers on your machine, and talks
directly to Meta with an access token that you create and that stays in a local file.

## What you need

- [Node.js](https://nodejs.org) 22 or newer
- A Facebook login with access to the ad accounts you want to use

## Run it

Download this folder (the green **Code** button on GitHub, then **Download ZIP**, or `git clone`).
Open Terminal in the folder and install it:

```bash
npm install
```

**On a Mac**, build the app once. It needs Apple's command line tools, which macOS offers to
install the first time.

```bash
npm run mac-app
```

After that, open **Ad Launcher** from Applications like any other app. No Terminal needed again.

**On Windows or Linux**, start it and open http://localhost:3210 in your browser:

```bash
npm run dev
```

## First run: the guided setup

The first time Ad Launcher opens, it walks you through connecting your Meta ad accounts. There
are four steps, each one shows you where to click on Meta's website, and it takes about ten
minutes. You do it once.

1. Create your own free Meta app
2. Switch it to Live
3. Copy its App ID and App secret
4. Generate an access token

When it finishes you'll see your ad accounts listed, and the app is ready to upload.

Your details are saved in `.env.local` in this folder. Never share that file. It is ignored by
git, but leave it out if you zip the folder for someone else.

## Good to know

- New ads are created paused unless you untick "Create ads paused".
- A real launch takes two clicks on the button, so you can't create ads by accident.
- The access token lasts about 60 days and renews itself when you use the app. If you don't
  open the app for two months, generate a new token on the Connection tab.
