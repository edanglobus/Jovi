// The Terms of Service (B325). Changed words change `LEGAL_PAGES.updated.terms` too.
import { PRODUCT_NAME } from "@jovi/shared";
import { contact, type LegalText, whoWeAre } from "./legal-text";

export const termsText: LegalText = (facts) => ({
  intro: [
    `These are the rules for using ${PRODUCT_NAME}. By making an account or using the app you agree to them. If you use it for a business, you agree for that business too, and you say that you may.`,
    whoWeAre(facts),
  ],
  sections: [
    {
      title: `What ${PRODUCT_NAME} does`,
      blocks: [
        "It helps a service business take jobs, send them to techs, bill customers and split the money. It is a tool. The work is between the business and its customer, and the pay is between the business and its techs. We are not part of either.",
      ],
    },
    {
      title: "Your account",
      blocks: [
        "You must be 18 or older. Give your real name and an email you can open. Keep your password to yourself, and tell us if someone else gets in. You are responsible for what is done with your account.",
      ],
    },
    {
      title: "If you run a business",
      blocks: [
        {
          list: [
            "Follow the laws and licenses for your work, and for how you hire, pay and tax the people who work for you",
            "Save only customer details you may use, and use them for the job",
            "Add a customer's email only if they gave it to you, and keep your business's postal address right: it goes on every email we send to your customers",
            "Check your estimates and invoices, with their tax, before you send them. They are yours, not ours",
          ],
        },
      ],
    },
    {
      title: "Money",
      blocks: [
        `${PRODUCT_NAME} writes down who paid what, the split and the balances. It does not take, hold or move money. You pay each other outside the app. Check the numbers before you pay. The app gives no tax or legal advice.`,
      ],
    },
    {
      title: "Price",
      blocks: [
        "The app takes no payment today. We will not charge you unless you agree to a price first.",
      ],
    },
    {
      title: "Your data",
      blocks: [
        "What you and your business put in stays yours. You let us store and use it to run the app, as the Privacy Policy says. An owner can export jobs to Excel at any time on the web.",
      ],
    },
    {
      title: "Please don't",
      blocks: [
        {
          list: [
            "Break the law, or send spam or lies through the app",
            "Look at or copy data that is not yours, or try to get past the app's limits",
            "Attack, overload or copy the service",
          ],
        },
      ],
    },
    {
      title: "When things stop",
      blocks: [
        "The app may be down at times, and we may change it. You can stop using it at any time, and delete your account once nothing in it is open. We may close an account that breaks these rules or puts others at risk.",
      ],
    },
    {
      title: "No promises, and limits",
      blocks: [
        `We work to keep ${PRODUCT_NAME} right and running, but we give it "as is", with no warranty. As far as the law allows, we are not responsible for lost profit, lost jobs or lost data, or for what a business, tech or customer does. Some places do not allow these limits, so they may not all apply to you.`,
      ],
    },
    ...(facts.governingState
      ? [{ title: "Law", blocks: [`The law of ${facts.governingState} applies to these terms.`] }]
      : []),
    {
      title: "Changes",
      blocks: [
        `When these terms change, we change the date at the top. If you keep using ${PRODUCT_NAME} after that, the new terms apply.`,
      ],
    },
    contact(facts),
  ],
});
