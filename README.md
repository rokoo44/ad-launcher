# Ad Launcher

Bulk-launch Meta ads from your own computer. Drop in creatives, copy the settings from an
existing ad, and create the whole batch in one go.

Nothing is hosted. The app runs on your machine, only answers on your machine, and talks
directly to Meta with an access token that you create and that stays in a local file.

## What you need

- [Node.js](https://nodejs.org) 22 or newer
- A Facebook login with access to the ad accounts you want to use

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:3210.

## Connect your ad accounts

The app starts on demo data. Open the **Connection** tab and follow the four steps there:
create your own free Meta app, copy its App ID and App Secret, generate an access token, and
paste all three in. It takes about five minutes and you only do it once.

Your details are saved in `.env.local` in this folder. Never share that file. It is ignored by
git, but leave it out if you zip the folder for someone else.

## Good to know

- New ads are created paused unless you untick "Create ads paused".
- A real launch takes two clicks on the button, so you can't create ads by accident.
- The access token lasts about 60 days and renews itself when you use the app. If you don't
  open the app for two months, generate a new token on the Connection tab.
