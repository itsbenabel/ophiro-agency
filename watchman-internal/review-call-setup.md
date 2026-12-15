# Review call: setup

Private notes for Ben (not deployed). Page: https://ophiro.xyz/watchman/review

How it works: the buyer pays $99 on the page. Only after Stripe confirms payment does the page show your cal.com link, with their name and email already filled in. They also get an email with a link back to that page, and you get a "Review call paid" email.

## Done
- Stripe product "Google Ads Review Call", $99 (live): `prod_VoTdwoSmNPcDcW`, price `price_1UmqgQLVL8jtG7CoPAefP1s4`.
- The page, the payment, the paid-only link and the emails.

## You need to do
1. **In cal.com, create a 60-minute event** called "Google Ads review call with Ben Abel":
   - connect both Google calendars (benabelads@gmail.com and ben@ophiro.xyz) and set your hours;
   - turn on **Hidden** (Advanced tab) so it isn't listed on your public cal.com page;
   - optionally add a long-text booking question "What would you like help with?";
   - Google Meet or Cal Video as the location.
2. **In Vercel**, add an environment variable `REVIEW_CAL_URL` set to that event's link (for example `https://cal.com/yourname/google-ads-review`), then redeploy. Until then, paid buyers see "Ben will email you within one working day".
3. **Test:** pay once, check the link appears and the booking works, then refund in Stripe.

## Limits to know
The cal.com link itself isn't secret. Anyone who gets hold of it could book without paying. It's hidden from your profile and only shown after payment, so this should be rare. If a booking arrives with no matching "Review call paid" email, cancel it. Each booking carries the Stripe session in its metadata, so you can match them up.
