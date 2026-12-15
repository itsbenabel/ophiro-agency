# Publishing the Watchman Grok Bot template

Private notes for Ben. This folder is listed in `.vercelignore`, so it is never put on the website.

Buyers get Watchman by clicking "Add Watchman to Grok Bot" on their confirmation page. That button opens a Grok Bot template link, which you create once by following the steps below. Every buyer gets the same template. Each copy then personalises itself in its first chat: it reads the buyer's account, interviews them and saves a business profile on its own computer.

Grok's help pages say a template carries the Bot's identity, description, skills and routines. Your computer, logins and chat history never carry over. The help pages don't say whether files or memory carry over, so put nothing in either that a buyer shouldn't see.

## 1. Build the Bot

Use a fresh Bot, not Zed: Zed has your client rules and memory.

1. In Grok Bot, click **+** at the top of the sidebar, name it **Watchman** and choose **Create**. Give it the Watchman avatar if you have one.
2. Don't connect Google Ads or any other app to this Bot. Buyers connect their own.
3. Open `watchman-skill.md` in this folder, copy all of it, and paste it into the chat with this line above it:

   > Save everything below as a skill called Watchman, exactly as written. Don't run it, don't create any routines and don't save anything else.

4. Check it saved: send "What skills do you have?" and confirm Watchman is listed.
5. Don't create routines. Each buyer's copy creates its own after the setup chat, at the buyer's chosen times. Routines in the template might start running before Google Ads is connected.

## 2. Publish it

1. Click the Bot's name at the top of the chat, then **Share → Create a copy**. Grok Bot builds a template and posts it in the chat.
2. On the template card, choose **Publish**, then **Copy link**.
3. If you see "Your team doesn't allow public templates", a team admin has to turn on **Public template sharing**.

## 3. Test it before selling

Do this from a second Grok Bot account, as a buyer would:

1. Open the link, choose **Add to Grok Bot**, and check the copy has the Watchman skill.
2. Connect Google Ads with a login that can see Dental Excellence through the Ophiro MCC. Try a **read-only** user if you can: Zed hasn't been able to confirm that a read-only user connects.
3. Send "Set me up" and check that it:
   - lists the accounts and asks for the MCC ID;
   - works out the business from the data before asking anything;
   - saves `watchman/profile.md`;
   - asks before creating routines, and starts each routine prompt with the read-only line;
   - runs a first performance summary.
4. Paste a settings message (from the onboarding page on the test site) and check it only asks about gaps.
5. Reply to a report ("that search term is fine") and check it adds the rule to the profile.
6. Time the whole thing. That gives the honest setup time for the sales page.
7. Note anything odd and send it to Claude.

## 4. Switch it on

Send the template link to Claude. It goes in `watchman/thanks/index.html` as `templateUrl` (it is the `{{GROK_TEMPLATE_URL}}` placeholder). Until then, the confirmation page shows "Link coming soon".

Anyone with the link can add the Bot. It's only shown on the paid confirmation page and in the access email, and the terms forbid sharing it. Expect a small amount of leakage.

## 5. Updating Watchman later

1. Regenerate the skill text after any template change in `api/_kit/build.js`:

   ```bash
   node -e "process.stdout.write(require('./api/_kit/build').skill())" > watchman-internal/watchman-skill.md
   ```

2. In your Watchman Bot, paste the new text with "Replace the Watchman skill with everything below, exactly as written."
3. Choose **Share → Update template**. New buyers get the new version. Existing buyers probably keep their copy (this isn't confirmed), so email them the new skill text or ask them to re-add the template. Their profile is a separate file, so it survives.
