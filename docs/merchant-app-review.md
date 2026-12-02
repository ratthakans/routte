# App Review reply — ROUTTE: Merchant 1.0

Reply to Apple's Guideline 2.1 "Information Needed" message (submission of
Aug 1, build 9), and paste the same text into App Store Connect → App Review
Information → Notes so later submissions carry it.

Before sending, fill the three `⟨…⟩` placeholders and attach the screen
recording. Submit with the build that has **More → Delete account**
(build 17 or later), not build 16.

---

## Reply (English, paste as-is)

```
Hello,

Thank you for the review. The information requested is below.

1. SCREEN RECORDING
Attached: a recording on a physical iPhone running ⟨iOS version⟩. It starts
at launch and shows: sign in, the venue dashboard, the camera permission
prompt, the scan screen, recording a perk without scanning, the Perks,
My Place, Update and Insights tabs, contacting support, and deleting
the account (More → Delete account).

2. DEVICES TESTED
⟨iPhone model(s)⟩ on ⟨iOS version(s)⟩.

3. WHAT THE APP DOES AND WHO IT IS FOR
Routte Merchant is the companion app for venues (cafes, restaurants, shops,
studios) that are partners of Routte, a local day-planning app in Thailand.
It is used by venue owners and their staff at the counter. Members of Routte
carry a digital Passport; staff scan it in this app to apply the venue's
member perk and record the visit. Owners also use it to manage their perks,
set how many Routte guests they can take a day, keep their listing up to
date, post short live updates (e.g. "sold out of croissants today"), and see
how many members visited. The value for the venue is a simple way to
welcome Routte members and see the results, without a separate POS
integration.

4. HOW TO ACCESS THE MAIN FEATURES
Demo account (already linked to a test venue, "Routte Review Café"):
  Email: hello@orions.agency
  Password: entered in the Sign-In Information fields of App Review
Steps:
  - Sign in with the demo account. The app opens on the venue dashboard.
  - Apply a perk: on Home, tap "Record without scanning", choose the perk
    and save. No second device is needed.
  - Scan screen: "Scan member passport" opens the camera. A member's
    Passport QR code is only valid for 3 minutes and is shown on a member's
    own phone, so a live scan needs a second device with a Routte member
    account; the screen recording shows the camera and scan screen.
  - Perks tab: create or edit the venue's member perk.
  - My Place tab: edit the listing. Update tab: post a live note.
  - Insights tab: visits and perk use.
  - Delete account: More → Delete account (bottom of the screen). Please
    do not use it on the demo login; to test deletion, create a new account
    from the sign-in screen first.
New venues can also create an account from the sign-in screen; a venue then
needs to be approved by Routte before it appears to members.

5. EXTERNAL SERVICES
  - Supabase: sign-in, database and server functions
  - Stripe Connect: optional payouts and card charges for venues that
    choose to take payments through Routte (onboarding opens in Safari).
    These are payments for in-person food and drink at the venue, made and
    consumed at the venue, not digital goods (Guideline 3.1.3(e))
  - Resend: transactional email
The merchant app has no in-app purchases and no subscriptions.

6. REGIONAL DIFFERENCES
The app works the same in every region. Routte currently operates in
Chiang Mai, Thailand, so real partner venues are there today; the app
itself has no region-specific features or content restrictions.

7. REGULATED INDUSTRY
Not applicable. Routte Merchant does not operate in a regulated industry.
Card payments are processed by Stripe; the app does not store card details.

Thank you,
Routte team
```

---

## Before sending — checklist

- [ ] Merge PR #13 (Delete account), build and upload Merchant build 17+
- [x] Demo account hello@orions.agency is linked to Routte Review Café (demo venue)
- [x] Its password is already in App Review → Sign-In Information (check it still signs in)
- [ ] Screen recording on a real iPhone, starting from launch, covering
      every flow named in point 1 (finish with Delete account on a
      throwaway account, not the demo one)
- [ ] Device and iOS version filled in (points 1 and 2)
- [ ] Listing filled in: description, keywords, screenshots (6.9"),
      support URL, privacy policy URL
- [ ] App Privacy answers cover: email, venue details, camera (not stored),
      usage data
- [ ] Resubmit from the existing rejected submission with the new build
