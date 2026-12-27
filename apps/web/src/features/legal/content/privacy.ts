// The Privacy Policy (B325). A new vendor, a new kind of data or a changed keep time changes these
// words and `LEGAL_PAGES.updated.privacy` in the same PR.
import { PRODUCT_NAME } from "@jovi/shared";
import { contact, type LegalText, whoWeAre } from "./legal-text";

export const privacyText: LegalText = (facts) => ({
  intro: [
    `${PRODUCT_NAME} is an app for service businesses. Owners and techs use it to run jobs and split the money. This page says what data we keep, why, who gets it, and how to have it deleted.`,
    whoWeAre(facts),
  ],
  sections: [
    {
      title: `If you are a customer of a business that uses ${PRODUCT_NAME}`,
      blocks: [
        "The business decides what it saves about you. We keep it and use it for that business, to run its jobs. So ask the business first if you want to see, fix or delete it. You can also write to us, and we will pass it on to the business.",
      ],
    },
    {
      title: "What we keep",
      blocks: [
        {
          list: [
            "**Your account**: your name, email, phone if you give it, username if you pick one, and your password in a scrambled form we can't read back. Also when you logged in, how, and a scrambled ID of the app or browser you used",
            "**Your business**: its name, phone, address, logo, time zone, Google listing for reviews, job types, prices, and the people on the team. If you invite someone, their name, phone and email",
            "**Customers**: the name, phone, email and address that the business or its tech types in, notes, and answers to the questions of a job type",
            "**Jobs and money**: who did which job and when, its status, prices, parts, estimates, invoices, how it was paid (cash, card, check, Zelle or Venmo), each person's share, balances and settle-ups. Never card or bank numbers",
            "**Photos** of finished work that someone adds to a job. The app takes out hidden details, like where the photo was taken, before it is sent",
            "**Location**: see below",
            "**Feedback** you send us: your words, the screen you sent it from, the app version and the kind of phone or browser",
            "**Notifications**: the notices we show you, your choices about them, and the address your phone gives us for sending them",
            "**Technical records**: IP address, kind of app or browser, and which parts of the service were asked for and when",
            "**History**: who changed what and when. Names, phones, emails and addresses are not written in it, except the name and address of the business's Google listing, which are public",
          ],
        },
        "We get this from you, from the business you work for or hired, from your phone or browser, and from Google when someone picks an address or a business listing.",
      ],
    },
    {
      title: "Location",
      blocks: [
        "If a tech allows it, the phone's location is saved with the job at two moments: when they tap On the way and when they tap Arrived. When a tech opens a job offer, the phone may also send its location to show how far the job is. That one is not saved. We never read location in the background. A tech can say no, or turn it off in the phone's settings, and still use the app.",
      ],
    },
    {
      title: "What we use it for",
      blocks: [
        "To run the app: show jobs to the right people, work out the split, send emails and notifications, find addresses. To keep it safe: stop people from guessing passwords, spot a log in from a new device, find and fix problems. To answer you.",
        "We do not sell your data. We do not share it for ads. There are no ads and no ad or tracking tools in the app or on the web.",
      ],
    },
    {
      title: "Who can see it",
      blocks: [
        "**People in the business.** The owner sees the business's jobs, customers, team and money. A tech who gets a job offer sees the kind of job, the time and the city or ZIP. They see the customer's name, phone, address and notes only while the job is theirs, until they close it. A tech sees their own pay, not other techs' pay. One business can't see another business's data.",
        "**The customer.** Emails and invoices show the business's name, logo and postal address. These emails carry the email the business's owner logs in with, so the customer can see it. Replies go there. The \"on the way\" email names the tech. A receipt has a link: for 7 days after it was last sent, anyone with the link sees the customer's first name and last initial, the address, the job, the amount, how it was paid, the tech's first name and last initial, and the business's phone. After that it shows only how to reach the business.",
        "**Companies that work for us.** They get only what their part needs:",
        {
          list: [
            "**Supabase**: our database, files and log in sessions, in the United States",
            "**Google Cloud**: our servers, their technical records and our backups, in the United States",
            "**Google Maps**: what is typed when someone searches for an address or business, and the place they pick",
            "**Resend**: sends our emails, so it gets the email address, the owner's email for replies, and what the email says, with an invoice's PDF",
            "**Expo**, then **Apple** or **Google**: bring notifications to phones. They get the notice's words and the phone's notification address. An offer says the kind of job and the city or ZIP. An owner's evening summary has totals",
            "**Cloudflare**: passes on the emails and feedback that go to our support address",
            "**Sentry**: tells us when something in the app breaks, in the United States. It gets what went wrong and where in our code, the kind of phone or browser, the app version and random IDs, like the one of the business. We add no names, phones, emails or addresses, and our code takes out what looks like one from an error's words. A crash of the iPhone app itself is sent in the words iOS gives it",
            "**Have I Been Pwned**: tells us if a new password is on a list of leaked ones. It gets 5 characters of a scrambled form, never the password or who you are",
          ],
        },
        "**The law.** We give data to a court or the authorities when the law says we must.",
      ],
    },
    {
      title: "How long we keep it",
      blocks: [
        {
          list: [
            "Accounts, businesses, customers, jobs, photos and money records: until someone deletes them. They do not go away by themselves on a date",
            'Money records and the history of changes can\'t be edited or deleted, so the numbers can be trusted. When a person is deleted they show "Removed person"',
            "Big Excel files we make for you: 7 days",
            "Technical records of our servers and error reports: 30 days",
            "Backups: what is deleted leaves our backups within 90 days. We may keep one copy a month for 7 years, with people's names, phones, emails and addresses taken out. A business's own name and contact details stay in it",
          ],
        },
      ],
    },
    {
      title: "Delete your data",
      blocks: [
        "**Your account.** On the phone: Me, then Account. On the web: Settings, then Account. It removes your name, email, phone, username, password, saved locations and the words of your feedback. Your jobs and money records stay with the business, without your name, and so does the record of when you logged in. We keep a scrambled form of your username for good, so no one else can take it. A copy of feedback you sent may stay in our support mailbox: ask us to delete it. You can't delete while you have an open balance or a job in progress. If you are the only owner, the same goes for every tech's open balance and job in progress, and the business closes too: no one can open its data, but it is kept. Write to us if you want that data deleted.",
        "**Someone who worked for your business.** The owner can erase their data in Team on the web.",
        "**A customer.** The owner can have a customer's details erased once no job of theirs is open. There is no button for it yet: the owner writes to us. It removes the name, phone, email, address, notes, the words on estimates and invoices, and saved locations. The kind of job, dates, amounts, photos of the work, reasons typed for a changed amount or a job handed back, and a tech's note asking to fix the money of a job stay with the business.",
      ],
    },
    {
      title: "Your rights, in California and everywhere",
      blocks: [
        "You can ask us what data we have about you, get a copy, fix it, or have it deleted. We treat you the same when you do. Under Account you can download your jobs as an Excel file. For the rest, write to us from the email you log in with, so we know it is you. Someone else can ask for you if you tell us in writing that they may.",
        "In the words of California's privacy law (CCPA), we collect: identifiers (name, phone, email, IP address), customer and job records, work and pay records, precise location, photos, and use of the app. Log in details and precise location count as sensitive: we use them only to run the app and keep it safe. The sections above say where each comes from, why we use it, who gets it and how long we keep it. We do not sell personal information or share it for ads across other sites or apps, and we did not in the last 12 months.",
      ],
    },
    {
      title: "Emails",
      blocks: [
        `A business can use ${PRODUCT_NAME} to email its customers: when a tech is on the way, a receipt, an estimate, an invoice, and one request for a review after a job. They go only to an address given to that business. Each one has the business's postal address and an Unsubscribe link. Unsubscribe stops the "on the way" and review emails from that business. Receipts, estimates and invoices still come, as they are about work you asked for. We keep a scrambled form of the address so we remember.`,
        "We email people with an account about the account itself, like codes, and we email invites a business sends. We send no ads.",
      ],
    },
    {
      title: "Cookies and what your browser keeps",
      blocks: [
        'If you pick "Stay logged in for 30 days", one cookie keeps you logged in. Without it, your log in and a New job form you have not finished live in the browser tab and go when you close it. The browser also keeps a random ID, so we can warn you about a log in from a new device. None of it is for ads.',
        "The phone app keeps your log in, a random ID, the business you last picked, your schedule and its jobs (used for a day at most, and removed when you log out), a New job form you have not finished, job updates and photos that still wait to be sent, and files you download, until the phone clears them.",
      ],
    },
    {
      title: "Keeping it safe",
      blocks: [
        "Data travels encrypted. Each business's data is kept apart, and people see only what their role allows. No system is perfectly safe, so use a password you use nowhere else.",
      ],
    },
    {
      title: "Children",
      blocks: [`${PRODUCT_NAME} is for work. It is not for children.`],
    },
    {
      title: "Changes",
      blocks: ["When this page changes, we change the date at the top."],
    },
    contact(facts),
  ],
});
