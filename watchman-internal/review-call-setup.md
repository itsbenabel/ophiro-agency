# Review call booking: one-off setup

Private notes for Ben (not deployed). Page: https://ophiro.xyz/watchman/review

Until the Google keys below are in Vercel, the page shows "Booking opens soon" with your email, so it's safe to deploy first.

## What's already done
- Stripe product "Google Ads Review Call", $99 (live): `prod_VoTdwoSmNPcDcW`, price `price_1UmqgQLVL8jtG7CoPAefP1s4`. Adaptive Pricing is requested, as for Watchman.
- The booking page, the checkout, the confirmation page and the webhook handling.
- Watchman now offers the call (and the 3-month option only when it fits) and has a "Prepare my review pack" command.

## 1. Let the website read your calendars (about 10 minutes)
1. Go to https://console.cloud.google.com, create a project called "Ophiro booking", and enable the **Google Calendar API**.
2. **OAuth consent screen:** choose External, app name "Ophiro booking", add benabelads@gmail.com as a test user, then **Publish app**. If you leave it in Testing, the key stops working after 7 days.
3. **Credentials → Create credentials → OAuth client ID → Web application.** Add this redirect URI: `https://developers.google.com/oauthplayground`. Keep the client ID and secret.
4. Open https://developers.google.com/oauthplayground, click the cog, tick **Use your own OAuth credentials** and paste the ID and secret.
5. In the scope box, enter `https://www.googleapis.com/auth/calendar`. Authorise, signing in as **benabelads@gmail.com**, then choose **Exchange authorization code for tokens** and copy the **refresh token**.
6. In Vercel, go to Project, Settings, then Environment Variables, and add these three yourself (don't paste them in chat):
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REFRESH_TOKEN`

## 2. Include ben@ophiro.xyz
The website signs in as benabelads@gmail.com, so it can only see ben@ophiro.xyz if that calendar is shared with it:
- Open Google Calendar as **ben@ophiro.xyz**, go to Settings, then Share with specific people, and add benabelads@gmail.com with **See all event details**.

If you skip this, the site can't see that calendar. It logs a warning but still books around it, so you could be double-booked.

Bookings are written to benabelads@gmail.com, with ben@ophiro.xyz invited, so they show in both. The customer gets a Google invite with a Meet link.

## 3. Stripe webhook
In Stripe, open your existing webhook for `https://ophiro.xyz/api/watchman-webhook` and **add the event `checkout.session.expired`**. That releases the time when someone abandons checkout. Holds also clear themselves after 35 minutes as a backup.

## 4. Your hours (optional)
These are the defaults. Change any of them with a Vercel environment variable:

| Variable | Default |
|---|---|
| `REVIEW_TZ` | `Europe/London` (your Google calendars are set to Asia/Kolkata; set this to wherever you work from) |
| `REVIEW_HOURS` | `09:00-17:00` |
| `REVIEW_DAYS` | `1,2,3,4,5` (Mon to Fri) |
| `REVIEW_NOTICE_HOURS` | `24` |
| `REVIEW_DAYS_AHEAD` | `21` |
| `REVIEW_BUFFER_MIN` | `15` (gap kept around your other events) |

To limit how many calls you take, block time in your calendar. Any busy event hides those slots.

## 5. Test
Book a real slot yourself, refund it in Stripe and delete the event. Check:
- the invite arrives with a Meet link;
- your "Review call booked" email arrives;
- the slot disappears from the page.
